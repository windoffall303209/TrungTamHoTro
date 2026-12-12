import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import mammoth from "mammoth";
import { fromBuffer as openZipFromBuffer, type Entry as ZipEntry, type ZipFile } from "yauzl";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { stripHiddenDocxText } from "../../../shared/utils/docx-hidden-text.js";
import { validateDocxArchive } from "../../../shared/validation/validate-docx-archive.js";
import type { AiInlineImage } from "../providers/ai-provider.types.js";
import { createAiClaimLease, isAiLeaseExpired } from "../operations/claim.policy.js";
import {
  chunkDocument,
  retrieveDocumentContext,
  type ContextChunk,
  type DocumentPage,
} from "../documents/ai-document-context.js";
import {
  AiProviderService,
  parseChatImageDataUrl,
  type ExamLanguage,
  type RawTutorFollowUpOption,
} from "../providers/ai-provider.service.js";
import { SystemService } from "../../system/system.service.js";
import { defaultSettings } from "../../system/system.shared.js";
import { MaterialService } from "../../materials/material.service.js";
import { id } from "../../../core/learning/learning.shared.js";
import type {
  LearningMaterial,
  MaterialAiCitationView,
  MaterialAiPresetKey,
  MaterialAiPresetPrompt,
  MaterialAiQuotaSnapshot,
  MaterialAiRootPresetKey,
  MaterialAiTutorAskResult,
  MaterialAiTutorState,
  MaterialAiTutorTurn,
} from "../../../shared/types/learning.types.js";
import { AiDocumentExtractionStore } from "../documents/ai-document-extraction-store.js";
import { decodeGradingText } from "../grading/ai-grading-source.js";

/** Chủ sở hữu định danh hệ thống dùng lưu các nút cache câu hỏi mẫu tài liệu ngay trong bảng ai_document_answers (+0 bảng mới). */
export const SHARED_MATERIAL_PRESET_OWNER: null = null;

/** Độ sâu tối đa của cây câu hỏi mẫu nối tiếp trên tài liệu. */
export const MATERIAL_AI_MAX_PRESET_DEPTH = 20;

/** Ngưỡng số trang PDF chuyển thẳng sang hỏi đáp đa phương thức trực tiếp thay vì chép nguyên văn từng trang ra JSON. */
export const DIRECT_MULTIMODAL_PDF_PAGE_THRESHOLD = 15;

const MAX_MATERIAL_AI_BYTES = 12 * 1024 * 1024;
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const OCR_MIMES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
const TEXT_MIMES = new Set(["text/plain", "text/markdown", "text/csv"]);
const DIRECT_MEDIA_MIMES = new Set([
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
]);
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);
const PPTX_ENTRY_LIMIT = 8 * 1024 * 1024;
const PPTX_TOTAL_LIMIT = 32 * 1024 * 1024;
const PPTX_ENTRY_COUNT_LIMIT = 2_048;
const MATERIAL_PRESET_PATH_PATTERN =
  /^(OVERVIEW_SUMMARY|KEY_CONCEPTS|PRACTICAL_TAKEAWAYS|SELF_CHECK_QUESTIONS)((?:\.F[1-3]){0,19})$/;
const MATERIAL_EXTRACTION_WARNING =
  "Nội dung được AI trích xuất từ học liệu; hãy đối chiếu trang trích dẫn trên khung xem tài liệu bên cạnh.";

/** Bộ câu hỏi mẫu khởi đầu cho phép học viên và giảng viên khai thác nhanh tài liệu với bộ nhớ đệm dùng chung. */
export const MATERIAL_AI_PRESETS: readonly MaterialAiPresetPrompt[] = Object.freeze([
  {
    key: "OVERVIEW_SUMMARY",
    label: "Tóm tắt nội dung cốt lõi",
    prompt: "Hãy tóm tắt các ý chính và nội dung cốt lõi nhất được trình bày trong tài liệu này.",
  },
  {
    key: "KEY_CONCEPTS",
    label: "Khái niệm & thuật ngữ trọng tâm",
    prompt: "Những khái niệm, định nghĩa, công thức hoặc quy tắc quan trọng nào cần nắm vững trong tài liệu này?",
  },
  {
    key: "PRACTICAL_TAKEAWAYS",
    label: "Điểm cần lưu ý & ứng dụng",
    prompt: "Tài liệu này nhấn mạnh những lưu ý quan trọng, ví dụ minh họa hoặc cách áp dụng thực tế nào?",
  },
  {
    key: "SELF_CHECK_QUESTIONS",
    label: "Trọng tâm tự ôn tập",
    prompt: "Dựa trên nội dung tài liệu, hãy tổng hợp các trọng tâm kiến thức người học nên tự kiểm tra để nắm chắc bài.",
  },
]);

interface StoredMaterialAnswerPayload {
  answer: string;
  insufficientContext: boolean;
  citations: MaterialAiCitationView[];
  warning: string;
  version: number;
  model?: string;
}

interface MemoryMaterialPresetNode {
  parentAnswerId: string | null;
  question: string;
  payload: StoredMaterialAnswerPayload;
  followUpPresets: MaterialAiPresetPrompt[];
}

interface MemoryMaterialChatTurn extends MaterialAiTutorTurn {
  ownerId: string;
  isLecture: boolean;
}

// Xác định một bản ghi học liệu thuộc loại Bài giảng (video/audio/liên kết bài giảng/tag bài giảng) hay Tài liệu thường.
export function isLectureMaterialRecord(
  material: Pick<LearningMaterial, "mimeType" | "tags">,
): boolean {
  const mime = (material.mimeType || "").trim().toLowerCase();
  if (mime === "text/uri-list" || mime.startsWith("video/") || mime.startsWith("audio/")) {
    return true;
  }
  const tags = Array.isArray(material.tags) ? material.tags : [];
  return tags.some((tag) => typeof tag === "string" && /lecture|video|bài giảng/i.test(tag));
}

// Tổng hợp số liệu hạn mức còn lại trên từng tài liệu/bài giảng và theo ngày cho người dùng hiện tại.
function buildMaterialQuotaSnapshot(
  usedInItem: number,
  maxPerItem: number,
  usedToday: number,
  maxPerDay: number,
): MaterialAiQuotaSnapshot {
  return {
    usedInItem,
    maxPerItem,
    remainingInItem: Math.max(0, maxPerItem - usedInItem),
    usedToday,
    maxPerDay,
    remainingToday: Math.max(0, maxPerDay - usedToday),
  };
}

interface ParsedMaterialPresetChain {
  rootKey: MaterialAiRootPresetKey;
  ancestorKeys: MaterialAiPresetKey[];
  depth: number;
}

// Kiểm tra khóa câu hỏi mẫu tài liệu thuộc tập gốc hoặc nhánh nối tiếp hợp lệ (.F1..F3).
export function isValidMaterialPresetKey(value: unknown): value is MaterialAiPresetKey {
  return typeof value === "string" && value.length <= 191 && MATERIAL_PRESET_PATH_PATTERN.test(value);
}

// Phân rã khóa câu hỏi mẫu tài liệu thành nút gốc và danh sách nút cha cần truy vết ngữ cảnh.
function parseMaterialPresetChain(presetKey: string): ParsedMaterialPresetChain | null {
  if (!isValidMaterialPresetKey(presetKey)) return null;
  const parts = presetKey.split(".");
  const rootKey = parts[0] as MaterialAiRootPresetKey;
  const ancestorKeys: MaterialAiPresetKey[] = [];
  for (let index = 1; index < parts.length; index += 1) {
    ancestorKeys.push(parts.slice(0, index).join(".") as MaterialAiPresetKey);
  }
  return {
    rootKey,
    ancestorKeys,
    depth: parts.length,
  };
}

// Sinh khóa băm SHA-256 định danh duy nhất một nút trong cây gợi ý mẫu của phiên bản tài liệu hiện tại.
function buildMaterialPresetCacheId(
  materialId: string,
  sourceVersion: number,
  presetKey: MaterialAiPresetKey,
  language: ExamLanguage,
): string {
  return createHash("sha256")
    .update(JSON.stringify(["material-preset-v1", materialId, sourceVersion, presetKey, language]))
    .digest("hex");
}

// Sinh danh sách câu hỏi mẫu nối tiếp (.F1..F3) từ kết quả gợi mở của AI trên tài liệu.
function buildMaterialFollowUpPresets(
  parentKey: MaterialAiPresetKey,
  depth: number,
  rawOptions: RawTutorFollowUpOption[] | undefined,
): MaterialAiPresetPrompt[] {
  if (depth >= MATERIAL_AI_MAX_PRESET_DEPTH || !Array.isArray(rawOptions) || rawOptions.length === 0) {
    return [];
  }
  return rawOptions
    .slice(0, 3)
    .map((option, index) => ({
      key: `${parentKey}.F${index + 1}` as MaterialAiPresetKey,
      label: option.label.trim(),
      prompt: option.prompt.trim(),
    }))
    .filter((item) => item.label.length >= 2 && item.prompt.length >= 4);
}

// Đọc và xác thực danh sách câu hỏi mẫu nối tiếp từ cột JSONB follow_up_presets của bảng ai_document_answers.
function parseStoredMaterialFollowUps(raw: unknown): MaterialAiPresetPrompt[] {
  if (!Array.isArray(raw)) return [];
  const list: MaterialAiPresetPrompt[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as { key?: unknown; label?: unknown; prompt?: unknown };
    if (!isValidMaterialPresetKey(record.key)) continue;
    const label = typeof record.label === "string" ? record.label.trim() : "";
    const prompt = typeof record.prompt === "string" ? record.prompt.trim() : "";
    if (label.length < 2 || prompt.length < 4) continue;
    list.push({ key: record.key, label, prompt });
    if (list.length >= 3) break;
  }
  return list;
}

// Đọc và xác thực payload câu trả lời kèm trích dẫn trang từ cột JSONB result của bảng ai_document_answers.
function parseStoredAnswerPayload(raw: unknown, expectedVersion?: number): StoredMaterialAnswerPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as {
    answer?: unknown;
    insufficientContext?: unknown;
    citations?: unknown;
    warning?: unknown;
    version?: unknown;
    model?: unknown;
  };
  const parsedVersion =
    typeof record.version === "number" && Number.isInteger(record.version) && record.version >= 1
      ? record.version
      : null;
  if (
    typeof record.answer !== "string" ||
    !record.answer.trim() ||
    typeof record.insufficientContext !== "boolean" ||
    parsedVersion === null ||
    (expectedVersion !== undefined && parsedVersion !== expectedVersion) ||
    !Array.isArray(record.citations)
  ) {
    return null;
  }
  const citations: MaterialAiCitationView[] = [];
  for (const entry of record.citations) {
    if (!entry || typeof entry !== "object") continue;
    const cite = entry as { id?: unknown; page?: unknown; text?: unknown };
    if (
      typeof cite.id !== "string" ||
      !cite.id ||
      typeof cite.page !== "number" ||
      !Number.isInteger(cite.page) ||
      cite.page < 1 ||
      typeof cite.text !== "string" ||
      !cite.text.trim()
    ) {
      continue;
    }
    citations.push({
      id: cite.id,
      page: cite.page,
      text: cite.text.slice(0, 600),
    });
  }
  return {
    answer: record.answer.trim(),
    insufficientContext: record.insufficientContext,
    citations,
    warning:
      typeof record.warning === "string" && record.warning.trim()
        ? record.warning
        : MATERIAL_EXTRACTION_WARNING,
    version: expectedVersion ?? parsedVersion,
    ...(typeof record.model === "string" && record.model ? { model: record.model } : {}),
  };
}

// Ước lượng nhanh số trang của tệp PDF từ cây /Pages (/Count N) và các đối tượng /Type /Page để định tuyến tài liệu dài.
export function estimatePdfPageCount(buffer: Buffer): number {
  if (!buffer.length) return 0;
  const raw = buffer.toString("latin1");
  const pageNodes = raw.match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 0;
  let maxTreeCount = 0;
  const forwardTreeRegex = /\/Type\s*\/Pages\b[\s\S]{0,300}?\/Count\s+(\d+)/g;
  const reverseTreeRegex = /\/Count\s+(\d+)[\s\S]{0,300}?\/Type\s*\/Pages\b/g;
  for (const regex of [forwardTreeRegex, reverseTreeRegex]) {
    let match = regex.exec(raw);
    while (match) {
      const parsed = Number(match[1]);
      if (Number.isInteger(parsed) && parsed > maxTreeCount && parsed <= 5_000) {
        maxTreeCount = parsed;
      }
      match = regex.exec(raw);
    }
  }
  return Math.max(pageNodes, maxTreeCount);
}

// Trích xuất và chuẩn hóa liên kết YouTube công khai (https://www.youtube.com/watch?v=ID) từ tags hoặc tên bài giảng.
export function extractCanonicalYoutubeWatchUrl(
  material: Pick<LearningMaterial, "mimeType" | "name" | "tags">,
): string | null {
  const tags = Array.isArray(material.tags) ? material.tags : [];
  const candidates: string[] = [];

  for (const tag of tags) {
    if (typeof tag !== "string") continue;
    if (tag.startsWith("lecture-url:")) {
      candidates.push(tag.slice("lecture-url:".length).trim());
    } else if (tag.startsWith("youtube:")) {
      const rawId = tag.slice("youtube:".length).trim();
      if (/^[A-Za-z0-9_-]{11}$/.test(rawId)) {
        return `https://www.youtube.com/watch?v=${rawId}`;
      }
    }
  }
  if (material.mimeType === "text/uri-list" && material.name) {
    candidates.push(material.name.trim());
  }

  for (const rawUrl of candidates) {
    if (!rawUrl || rawUrl.length > 2_048) continue;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
        continue;
      }
      const host = parsed.hostname.toLowerCase();
      if (!YOUTUBE_HOSTS.has(host)) continue;
      const videoId =
        host === "youtu.be"
          ? parsed.pathname.split("/")[1]
          : parsed.pathname === "/watch"
            ? parsed.searchParams.get("v")
            : /^\/(?:embed|shorts|live|v)\//.test(parsed.pathname)
              ? parsed.pathname.split("/")[2]
              : null;
      if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return `https://www.youtube.com/watch?v=${videoId}`;
      }
    } catch {
      continue;
    }
  }
  return null;
}

// Giải mã thực thể XML chuẩn trong các nút văn bản <a:t> của slide PowerPoint (.pptx).
function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// Rút trích các đoạn văn bản từ nội dung XML của một slide hoặc trang ghi chú PowerPoint.
function extractDrawingMlText(xml: string): string {
  const paragraphs: string[] = [];
  const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let pMatch = pRegex.exec(xml);
  while (pMatch) {
    const inner = pMatch[1] ?? "";
    const runs: string[] = [];
    const tRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
    let tMatch = tRegex.exec(inner);
    while (tMatch) {
      runs.push(decodeXmlEntities(tMatch[1] ?? ""));
      tMatch = tRegex.exec(inner);
    }
    const line = runs.join("").replace(/\s+/g, " ").trim();
    if (line) paragraphs.push(line);
    pMatch = pRegex.exec(xml);
  }
  return paragraphs.join("\n").trim();
}

// Giải nén an toàn tệp bài giảng PowerPoint (.pptx), chặn zip bomb/macro/XXE và trả về văn bản theo từng Slide 1..N.
export function extractPptxSlides(buffer: Buffer): Promise<DocumentPage[]> {
  return new Promise((resolve, reject) => {
    openZipFromBuffer(
      buffer,
      { lazyEntries: true, validateEntrySizes: false, strictFileNames: true },
      (openError, opened: ZipFile | undefined) => {
        let settled = false;
        let entries = 0;
        let declaredTotal = 0;
        let actualTotal = 0;
        const slideTexts = new Map<number, string>();
        const noteTexts = new Map<number, string>();

        // Đóng tệp nén đúng một lần và kết thúc Promise với danh sách slide hoặc lỗi xác thực.
        const finish = (error?: Error): void => {
          if (settled) return;
          settled = true;
          opened?.close();
          if (error) {
            reject(error);
            return;
          }
          const slideNumbers = new Set<number>([...slideTexts.keys(), ...noteTexts.keys()]);
          const sorted = [...slideNumbers].sort((a, b) => a - b).slice(0, 200);
          const pages: DocumentPage[] = [];
          for (const slideNo of sorted) {
            const body = slideTexts.get(slideNo) ?? "";
            const notes = noteTexts.get(slideNo) ?? "";
            const combined = [body, notes ? `Ghi chú giảng viên:\n${notes}` : ""]
              .filter(Boolean)
              .join("\n\n")
              .trim();
            if (combined) {
              pages.push({ page: slideNo, text: combined });
            }
          }
          resolve(pages);
        };

        if (openError || !opened) {
          finish(new BadRequestException("Tệp bài giảng PowerPoint (.pptx) không hợp lệ hoặc đã bị hỏng."));
          return;
        }

        opened.on("error", () =>
          finish(new BadRequestException("Tệp bài giảng PowerPoint (.pptx) không hợp lệ hoặc đã bị hỏng.")),
        );
        opened.on("entry", (entry: ZipEntry) => {
          entries += 1;
          declaredTotal += entry.uncompressedSize;
          if (/(?:^|\/)vbaProject\.bin$/i.test(entry.fileName) || /(?:^|\/)activeX\//i.test(entry.fileName)) {
            finish(new BadRequestException("Tệp PowerPoint chứa macro không được phép."));
            return;
          }
          if (
            entries > PPTX_ENTRY_COUNT_LIMIT ||
            entry.uncompressedSize > PPTX_ENTRY_LIMIT ||
            declaredTotal > PPTX_TOTAL_LIMIT
          ) {
            finish(new BadRequestException("Tệp PowerPoint có cấu trúc giải nén vượt giới hạn an toàn."));
            return;
          }
          if (entry.fileName.endsWith("/") && entry.uncompressedSize === 0 && entry.compressedSize === 0) {
            opened.readEntry();
            return;
          }

          const slideMatch = entry.fileName.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
          const noteMatch = entry.fileName.match(/^ppt\/notesSlides\/notesSlide(\d+)\.xml$/i);
          const isXmlEntry = /\.(?:xml|rels)$/i.test(entry.fileName);

          if (!isXmlEntry) {
            opened.readEntry();
            return;
          }

          opened.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) {
              finish(new BadRequestException("Tệp bài giảng PowerPoint (.pptx) không hợp lệ hoặc đã bị hỏng."));
              return;
            }
            let entryActual = 0;
            const chunks: Buffer[] = [];
            stream.on("data", (chunk: Buffer) => {
              entryActual += chunk.length;
              actualTotal += chunk.length;
              chunks.push(chunk);
              if (
                entryActual > PPTX_ENTRY_LIMIT ||
                actualTotal > PPTX_TOTAL_LIMIT ||
                entryActual > entry.uncompressedSize
              ) {
                stream.destroy();
                finish(new BadRequestException("Tệp PowerPoint có cấu trúc giải nén vượt giới hạn an toàn."));
              }
            });
            stream.on("error", () => {
              stream.destroy();
              finish(new BadRequestException("Tệp bài giảng PowerPoint (.pptx) không hợp lệ hoặc đã bị hỏng."));
            });
            stream.on("end", () => {
              if (settled) return;
              if (entryActual !== entry.uncompressedSize) {
                finish(new BadRequestException("Tệp PowerPoint có cấu trúc giải nén vượt giới hạn an toàn."));
                return;
              }
              const xml = Buffer.concat(chunks).toString("utf8");
              if (/<!(?:DOCTYPE|ENTITY)/i.test(xml)) {
                finish(new BadRequestException("Tệp PowerPoint chứa khai báo XML không an toàn."));
                return;
              }
              if (slideMatch) {
                const slideNo = Number(slideMatch[1]);
                if (Number.isInteger(slideNo) && slideNo >= 1) {
                  slideTexts.set(slideNo, extractDrawingMlText(xml));
                }
              } else if (noteMatch) {
                const noteNo = Number(noteMatch[1]);
                if (Number.isInteger(noteNo) && noteNo >= 1) {
                  noteTexts.set(noteNo, extractDrawingMlText(xml));
                }
              }
              opened.readEntry();
            });
          });
        });
        opened.on("end", () => finish());
        opened.readEntry();
      },
    );
  });
}

// Suy ra phân loại trích xuất học liệu/bài giảng (YouTube, Video/Audio, PPTX, OCR PDF/Ảnh, DOCX, TXT hoặc không hỗ trợ).
function classifyMaterialExtractionMode(
  mimeType: string,
  fileName: string,
  material?: Pick<LearningMaterial, "mimeType" | "name" | "tags">,
): "YOUTUBE" | "MEDIA" | "PPTX" | "OCR" | "DOCX" | "TEXT" | "UNSUPPORTED" {
  if (material && extractCanonicalYoutubeWatchUrl(material)) {
    return "YOUTUBE";
  }
  const normalizedMime = mimeType.trim().toLowerCase();
  if (normalizedMime === "text/uri-list") return "UNSUPPORTED";
  const dotIdx = fileName.lastIndexOf(".");
  const ext = dotIdx > 0 ? fileName.slice(dotIdx + 1).trim().toLowerCase() : "";
  if (
    DIRECT_MEDIA_MIMES.has(normalizedMime) ||
    (normalizedMime === "application/octet-stream" && /^(mp4|webm|mp3|wav|m4a|ogg)$/.test(ext))
  ) {
    return "MEDIA";
  }
  if (normalizedMime === PPTX_MIME || ext === "pptx") {
    return "PPTX";
  }
  if (OCR_MIMES.has(normalizedMime)) return "OCR";
  if (normalizedMime === DOCX_MIME || ext === "docx") {
    return "DOCX";
  }
  if (
    TEXT_MIMES.has(normalizedMime) ||
    ((ext === "txt" || ext === "md" || ext === "csv") &&
      (normalizedMime === "application/octet-stream" || normalizedMime === ""))
  ) {
    return "TEXT";
  }
  if (ext === "pdf" && normalizedMime === "application/octet-stream") return "OCR";
  return "UNSUPPORTED";
}

// Chia văn bản dài trích xuất từ DOCX/TXT thành các trang logic (~2.400 ký tự) để đánh số đoạn trích dẫn ổn định.
function splitPlainTextIntoPages(rawText: string, charsPerPage = 2_400): DocumentPage[] {
  const normalized = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n{2,}/);
  const pages: DocumentPage[] = [];
  let buffer = "";

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;
    if (buffer && buffer.length + trimmed.length + 2 > charsPerPage) {
      pages.push({ page: pages.length + 1, text: buffer });
      buffer = "";
      if (pages.length >= 200) break;
    }
    if (trimmed.length > charsPerPage) {
      for (let offset = 0; offset < trimmed.length && pages.length < 200; offset += charsPerPage) {
        const slice = trimmed.slice(offset, offset + charsPerPage).trim();
        if (slice) pages.push({ page: pages.length + 1, text: slice });
      }
    } else {
      buffer = buffer ? `${buffer}\n\n${trimmed}` : trimmed;
    }
  }
  if (buffer && pages.length < 200) {
    pages.push({ page: pages.length + 1, text: buffer });
  }
  return pages;
}

// Kết hợp xếp hạng từ khóa và lấy mẫu trải đều các đoạn tài liệu để câu hỏi tổng quát hoặc đa ngôn ngữ luôn đủ ngữ cảnh.
function selectMaterialQaChunks(
  query: string,
  history: Array<{ userPrompt: string; aiReply: string }>,
  allChunks: ContextChunk[],
  maxCharacters = 12_000,
  maxChunks = 8,
): ContextChunk[] {
  if (allChunks.length === 0) return [];
  const lastTurn = history.at(-1);
  const combinedQuery = lastTurn
    ? `${query}\n${lastTurn.userPrompt.slice(0, 300)}\n${lastTurn.aiReply.slice(0, 500)}`
    : query;

  const directMatches = retrieveDocumentContext(query, allChunks, maxCharacters, maxChunks);
  const selected: ContextChunk[] = [...directMatches];
  const seen = new Set(selected.map((item) => item.id));
  let usedChars = selected.reduce((sum, item) => sum + item.text.length, 0);

  if (selected.length < 3 && combinedQuery !== query) {
    const contextualMatches = retrieveDocumentContext(combinedQuery, allChunks, maxCharacters, maxChunks);
    for (const chunk of contextualMatches) {
      if (selected.length >= maxChunks) break;
      if (seen.has(chunk.id) || usedChars + chunk.text.length > maxCharacters) continue;
      selected.push(chunk);
      seen.add(chunk.id);
      usedChars += chunk.text.length;
    }
  }

  if (selected.length < 3) {
    const step = Math.max(1, Math.floor(allChunks.length / maxChunks));
    for (let index = 0; index < allChunks.length && selected.length < maxChunks; index += step) {
      const candidate = allChunks[index]!;
      if (seen.has(candidate.id) || usedChars + candidate.text.length > maxCharacters) continue;
      selected.push(candidate);
      seen.add(candidate.id);
      usedChars += candidate.text.length;
    }
    for (const candidate of allChunks) {
      if (selected.length >= maxChunks) break;
      if (seen.has(candidate.id) || usedChars + candidate.text.length > maxCharacters) continue;
      selected.push(candidate);
      seen.add(candidate.id);
      usedChars += candidate.text.length;
    }
  }

  return selected;
}

// Tạm dừng ngắn để đợi luồng sinh cache đồng thời hoàn tất thay vì gọi trùng sang AI provider.
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
/** Điều phối hỏi đáp AI hội thoại trên tài liệu kèm cây câu hỏi mẫu nối tiếp dùng chung trong bảng ai_document_answers (+0 bảng mới). */
export class AiMaterialTutorService {
  private readonly extractions: AiDocumentExtractionStore;
  private readonly memoryPresetCache = new Map<string, MemoryMaterialPresetNode>();
  private readonly memoryChatTurns: MemoryMaterialChatTurn[] = [];
  private readonly memoryDocPages = new Map<string, DocumentPage[]>();

  constructor(
    private readonly learning: MaterialService,
    private readonly ai: AiProviderService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() extractions?: AiDocumentExtractionStore,
    @Optional() private readonly system?: SystemService,
  ) {
    this.extractions = extractions ?? new AiDocumentExtractionStore(prisma);
  }

  /** Đọc trạng thái hỗ trợ AI, hạn mức còn lại, bộ câu hỏi mẫu gốc và lịch sử hội thoại theo phiên bản hiện tại của tài liệu/bài giảng. */
  async getMaterialTutorState(
    materialId: string,
    actorId: string,
    role: string,
  ): Promise<MaterialAiTutorState> {
    const material = await this.requireAccessibleMaterial(materialId, actorId, role);
    const isLecture = isLectureMaterialRecord(material);
    const limits = await this.resolveQuotaLimits(isLecture);
    const support = this.evaluateMaterialSupport(material);
    if (!support.supported) {
      return {
        supported: false,
        unsupportedReason: support.reason,
        materialVersion: material.version,
        presets: [],
        turns: [],
        quota: buildMaterialQuotaSnapshot(0, limits.maxPerItem, 0, limits.maxPerDay),
      };
    }

    if (material.mimeType !== "text/uri-list") {
      await this.learning.createMaterialAccess(materialId, role, "PREVIEW", actorId);
    }
    const turns = await this.loadUserChatTurns(actorId, materialId, material.version);
    const usedToday = await this.countUserDailyTurns(actorId, isLecture);
    if (material.mimeType !== "text/uri-list") {
      await this.learning.createMaterialAccess(materialId, role, "PREVIEW", actorId);
    } else {
      await this.requireAccessibleMaterial(materialId, actorId, role);
    }

    return {
      supported: true,
      materialVersion: material.version,
      presets: [...MATERIAL_AI_PRESETS],
      turns,
      quota: buildMaterialQuotaSnapshot(turns.length, limits.maxPerItem, usedToday, limits.maxPerDay),
    };
  }

  /** Xử lý lượt hỏi câu hỏi mẫu (gốc hoặc nối tiếp) có cache DB dùng chung hoặc câu hỏi tự nhập kèm kiểm soát hạn mức 2 tầng. */
  async askMaterialTutor(
    materialId: string,
    actorId: string,
    role: string,
    input: {
      presetKey?: MaterialAiPresetKey;
      message?: string;
      imageDataUrl?: string;
      language?: ExamLanguage;
    },
  ): Promise<MaterialAiTutorAskResult> {
    const requestedPresetKey = input.presetKey;
    if (requestedPresetKey !== undefined && !isValidMaterialPresetKey(requestedPresetKey)) {
      throw new BadRequestException("Câu hỏi gợi ý mẫu tài liệu không hợp lệ.");
    }
    const attachedImage = parseChatImageDataUrl(input.imageDataUrl);
    const rawMessage = input.message?.trim() ?? "";
    const customMessage = rawMessage || (attachedImage ? "Hãy phân tích hình ảnh này giúp tôi." : "");
    if (!requestedPresetKey && (customMessage.length < 2 || customMessage.length > 1_000)) {
      throw new BadRequestException("Nội dung câu hỏi cần từ 2 đến 1.000 ký tự.");
    }

    const material = await this.requireAccessibleMaterial(materialId, actorId, role);
    await this.assertWritableClass(material);
    const support = this.evaluateMaterialSupport(material);
    if (!support.supported) {
      throw new BadRequestException(
        support.reason ?? "Định dạng tài liệu này chưa hỗ trợ hỏi đáp AI trực tiếp.",
      );
    }

    const isLecture = isLectureMaterialRecord(material);
    const limits = await this.resolveQuotaLimits(isLecture);

    const isExternalLink = material.mimeType === "text/uri-list";
    if (!isExternalLink) {
      await this.learning.createMaterialAccess(materialId, role, "PREVIEW", actorId);
    }
    const existingTurns = await this.loadUserChatTurns(actorId, materialId, material.version);
    const usedToday = await this.countUserDailyTurns(actorId, isLecture);

    // Nếu người dùng bấm lại đúng nút câu hỏi mẫu đã hỏi trên phiên bản tài liệu hiện tại thì trả lại ngay không ghi trùng.
    if (requestedPresetKey) {
      const existingPresetTurn = existingTurns.find(
        (item) => item.presetKey === requestedPresetKey && item.sourceVersion === material.version,
      );
      if (existingPresetTurn) {
        if (!isExternalLink) {
          await this.learning.createMaterialAccess(materialId, role, "PREVIEW", actorId);
        }
        return {
          turn: existingPresetTurn,
          quota: buildMaterialQuotaSnapshot(existingTurns.length, limits.maxPerItem, usedToday, limits.maxPerDay),
        };
      }
    }

    if (existingTurns.length >= limits.maxPerItem) {
      throw new ForbiddenException(
        isLecture
          ? `Bạn đã dùng hết hạn mức ${limits.maxPerItem} lượt hỏi đáp AI cho bài giảng này.`
          : `Bạn đã dùng hết hạn mức ${limits.maxPerItem} lượt hỏi đáp AI cho tài liệu này.`,
      );
    }
    if (usedToday >= limits.maxPerDay) {
      throw new ForbiddenException(
        isLecture
          ? `Bạn đã dùng hết hạn mức ${limits.maxPerDay} lượt hỏi đáp AI bài giảng trong ngày hôm nay.`
          : `Bạn đã dùng hết hạn mức ${limits.maxPerDay} lượt hỏi đáp AI tài liệu trong ngày hôm nay.`,
      );
    }

    const language: ExamLanguage = input.language ?? "VI";

    const resolved = requestedPresetKey
      ? await this.resolveOrGeneratePresetAnswer(material, actorId, role, requestedPresetKey, language)
      : await this.generateCustomAnswer(material, actorId, role, customMessage, existingTurns, language, attachedImage);

    // Kiểm tra lại quyền xem và phiên bản tài liệu sau khi sinh/đọc cache trước khi ghi lượt hội thoại và trả cho client.
    const latestMaterial = await this.requireAccessibleMaterial(materialId, actorId, role);
    if (latestMaterial.version !== material.version) {
      throw new ConflictException("Phiên bản tài liệu vừa được cập nhật. Vui lòng tải lại tài liệu trước khi hỏi tiếp.");
    }
    if (latestMaterial.mimeType !== "text/uri-list") {
      await this.learning.createMaterialAccess(materialId, role, "PREVIEW", actorId);
    }

    const savedTurn = await this.persistUserChatTurn({
      ownerId: actorId,
      materialId: material.id,
      sourceVersion: material.version,
      isLecture,
      presetKey: requestedPresetKey ?? null,
      userPrompt: resolved.userPrompt,
      payload: resolved.payload,
      followUpPresets: resolved.followUpPresets,
      fromCache: resolved.fromCache,
      language,
    });

    return {
      turn: savedTurn,
      quota: buildMaterialQuotaSnapshot(
        existingTurns.length + 1,
        limits.maxPerItem,
        usedToday + 1,
        limits.maxPerDay,
      ),
    };
  }

  /** Kiểm tra nguồn bài giảng (YouTube/tệp) và dung lượng tối đa 12 MB trước khi cho phép hỏi đáp AI. */
  private evaluateMaterialSupport(material: LearningMaterial): { supported: boolean; reason?: string } {
    if (extractCanonicalYoutubeWatchUrl(material)) {
      return { supported: true };
    }
    if (material.mimeType === "text/uri-list") {
      return {
        supported: false,
        reason:
          "Bài giảng liên kết ngoài hiện hỗ trợ hỏi đáp AI trực tiếp với video YouTube công khai; với liên kết Google Drive hoặc Facebook, hãy tải tệp bài giảng lên hệ thống để sử dụng.",
      };
    }
    const mode = classifyMaterialExtractionMode(material.mimeType, material.name, material);
    if (mode === "UNSUPPORTED") {
      return {
        supported: false,
        reason:
          "Hỏi đáp AI hiện hỗ trợ bài giảng YouTube, slide PowerPoint (.pptx), video/âm thanh (.mp4, .webm, .mp3, .wav, .m4a), PDF, Word (.docx), Văn bản (.txt) và Hình ảnh (PNG, JPG, WebP).",
      };
    }
    if (material.sizeBytes > MAX_MATERIAL_AI_BYTES) {
      return {
        supported: false,
        reason: "Tài liệu vượt quá giới hạn 12 MB cho phép trích xuất ngữ cảnh AI. Hãy chia nhỏ tệp để sử dụng.",
      };
    }
    return { supported: true };
  }

  /** Truy vết chuỗi nút cha của một câu hỏi mẫu tài liệu trong ai_document_answers để lấy prompt xác thực và lịch sử ngữ cảnh. */
  private async resolveMaterialPresetLineage(
    material: LearningMaterial,
    presetKey: MaterialAiPresetKey,
    parsedChain: ParsedMaterialPresetChain,
    language: ExamLanguage,
    db: PrismaService | undefined,
  ): Promise<{
    targetPrompt: string;
    parentAnswerId: string | null;
    branchHistory: Array<{ userPrompt: string; aiReply: string }>;
  }> {
    const rootPreset = MATERIAL_AI_PRESETS.find((item) => item.key === parsedChain.rootKey);
    if (!rootPreset) {
      throw new BadRequestException("Câu hỏi gợi ý mẫu tài liệu không hợp lệ.");
    }
    if (parsedChain.ancestorKeys.length === 0) {
      return {
        targetPrompt: rootPreset.prompt,
        parentAnswerId: null,
        branchHistory: [],
      };
    }

    const branchHistory: Array<{ userPrompt: string; aiReply: string }> = [];
    let expectedPrompt = rootPreset.prompt;
    let lastAnswerId: string | null = null;
    let currentFollowUps: MaterialAiPresetPrompt[] = [];

    for (let index = 0; index < parsedChain.ancestorKeys.length; index += 1) {
      const ancestorKey = parsedChain.ancestorKeys[index]!;
      if (index > 0) {
        const matchedAncestor = currentFollowUps.find((item) => item.key === ancestorKey);
        if (!matchedAncestor) {
          throw new BadRequestException(
            "Nhánh câu hỏi gợi ý mẫu trước đó không tồn tại hoặc đã hết hiệu lực. Vui lòng chọn lại từ gợi ý gốc.",
          );
        }
        expectedPrompt = matchedAncestor.prompt;
      }

      const ancestorCacheId = buildMaterialPresetCacheId(
        material.id,
        material.version,
        ancestorKey,
        language,
      );

      if (db) {
        const ancestorRow = await db.aiDocumentAnswer.findUnique({ where: { id: ancestorCacheId } });
        const payload =
          ancestorRow?.state === "READY"
            ? parseStoredAnswerPayload(ancestorRow.result, material.version)
            : null;
        if (!ancestorRow || !payload) {
          throw new BadRequestException(
            "Gợi ý mẫu trước đó chưa sẵn sàng hoặc phiên bản tài liệu vừa thay đổi. Vui lòng chọn lại từ gợi ý gốc.",
          );
        }
        branchHistory.push({
          userPrompt: ancestorRow.question?.trim() || expectedPrompt,
          aiReply: payload.answer,
        });
        currentFollowUps = parseStoredMaterialFollowUps(ancestorRow.followUpPresets);
      } else {
        const memAncestor = this.memoryPresetCache.get(ancestorCacheId);
        if (!memAncestor) {
          throw new BadRequestException(
            "Gợi ý mẫu trước đó chưa sẵn sàng hoặc phiên bản tài liệu vừa thay đổi. Vui lòng chọn lại từ gợi ý gốc.",
          );
        }
        branchHistory.push({
          userPrompt: memAncestor.question.trim() || expectedPrompt,
          aiReply: memAncestor.payload.answer,
        });
        currentFollowUps = memAncestor.followUpPresets;
      }

      lastAnswerId = ancestorCacheId;
    }

    const targetOption = currentFollowUps.find((item) => item.key === presetKey);
    if (!targetOption) {
      throw new BadRequestException(
        "Lựa chọn câu hỏi gợi ý nối tiếp không tồn tại trong ngữ cảnh trả lời trước đó.",
      );
    }

    return {
      targetPrompt: targetOption.prompt,
      parentAnswerId: lastAnswerId,
      branchHistory,
    };
  }

  /** Đọc nút câu hỏi mẫu tài liệu từ cache dùng chung trong ai_document_answers hoặc giữ lease gọi AI đúng một lần. */
  private async resolveOrGeneratePresetAnswer(
    material: LearningMaterial,
    actorId: string,
    role: string,
    presetKey: MaterialAiPresetKey,
    language: ExamLanguage,
  ): Promise<{
    userPrompt: string;
    payload: StoredMaterialAnswerPayload;
    followUpPresets: MaterialAiPresetPrompt[];
    fromCache: boolean;
  }> {
    const parsedChain = parseMaterialPresetChain(presetKey);
    if (!parsedChain) {
      throw new BadRequestException("Câu hỏi gợi ý mẫu tài liệu không hợp lệ.");
    }
    const cacheId = buildMaterialPresetCacheId(material.id, material.version, presetKey, language);
    const db = this.database();

    if (!db) {
      const memHit = this.memoryPresetCache.get(cacheId);
      if (memHit) {
        return {
          userPrompt: memHit.question,
          payload: structuredClone(memHit.payload),
          followUpPresets: structuredClone(memHit.followUpPresets),
          fromCache: true,
        };
      }
      const lineage = await this.resolveMaterialPresetLineage(
        material,
        presetKey,
        parsedChain,
        language,
        undefined,
      );
      const generated = await this.generateMaterialAnswerWithFallback(
        material,
        actorId,
        role,
        lineage.targetPrompt,
        lineage.branchHistory,
        language,
        true,
      );
      const payload: StoredMaterialAnswerPayload = {
        answer: generated.answer,
        insufficientContext: generated.insufficientContext,
        citations: generated.citations.map((cite) => ({
          id: cite.id,
          page: cite.page,
          text: cite.text.slice(0, 600),
        })),
        warning: MATERIAL_EXTRACTION_WARNING,
        version: material.version,
        model: generated.model,
      };
      const followUpPresets = buildMaterialFollowUpPresets(
        presetKey,
        parsedChain.depth,
        generated.followUpOptions,
      );
      this.memoryPresetCache.set(cacheId, {
        parentAnswerId: lineage.parentAnswerId,
        question: lineage.targetPrompt,
        payload,
        followUpPresets,
      });
      return {
        userPrompt: lineage.targetPrompt,
        payload: structuredClone(payload),
        followUpPresets: structuredClone(followUpPresets),
        fromCache: false,
      };
    }

    const existing = await db.aiDocumentAnswer.findUnique({ where: { id: cacheId } });
    if (existing?.state === "READY" && existing.question?.trim()) {
      const cachedPayload = parseStoredAnswerPayload(existing.result, material.version);
      if (cachedPayload) {
        return {
          userPrompt: existing.question,
          payload: cachedPayload,
          followUpPresets: parseStoredMaterialFollowUps(existing.followUpPresets),
          fromCache: true,
        };
      }
    }

    const lineage = await this.resolveMaterialPresetLineage(
      material,
      presetKey,
      parsedChain,
      language,
      db,
    );

    const lease = createAiClaimLease();
    let claimed = false;
    let claimedVersion = 1;

    if (!existing) {
      try {
        await db.aiDocumentAnswer.create({
          data: {
            id: cacheId,
            ownerId: SHARED_MATERIAL_PRESET_OWNER,
            isSharedPreset: true,
            entryKind: "PRESET_CACHE",
            materialId: material.id,
            sourceVersion: material.version,
            parentAnswerId: lineage.parentAnswerId,
            presetKey,
            question: lineage.targetPrompt,
            language,
            state: "GENERATING",
            version: 1,
            leaseToken: lease.leaseToken,
            leaseExpiresAt: lease.leaseExpiresAt,
          },
        });
        claimed = true;
        claimedVersion = 1;
      } catch (error) {
        if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2002") {
          throw error;
        }
      }
    }

    if (!claimed) {
      const latest = await db.aiDocumentAnswer.findUnique({ where: { id: cacheId } });
      if (latest?.state === "READY") {
        const cachedPayload = parseStoredAnswerPayload(latest.result, material.version);
        if (cachedPayload) {
          return {
            userPrompt: latest.question?.trim() || lineage.targetPrompt,
            payload: cachedPayload,
            followUpPresets: parseStoredMaterialFollowUps(latest.followUpPresets),
            fromCache: true,
          };
        }
      }

      const canStealExpiredGenerating =
        latest?.state === "GENERATING" && isAiLeaseExpired(latest.leaseExpiresAt, new Date());
      if (
        latest &&
        (latest.state === "RETRY_AUTHORIZED" ||
          latest.state === "UNCERTAIN" ||
          canStealExpiredGenerating)
      ) {
        const reopened = await db.aiDocumentAnswer.updateMany({
          where: { id: cacheId, version: latest.version },
          data: {
            state: "GENERATING",
            parentAnswerId: lineage.parentAnswerId,
            question: lineage.targetPrompt,
            result: Prisma.DbNull,
            followUpPresets: Prisma.DbNull,
            leaseToken: lease.leaseToken,
            leaseExpiresAt: lease.leaseExpiresAt,
            version: { increment: 1 },
          },
        });
        if (reopened.count === 1) {
          claimed = true;
          claimedVersion = latest.version + 1;
        }
      }
    }

    if (!claimed) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        await sleep(500);
        const polled = await db.aiDocumentAnswer.findUnique({ where: { id: cacheId } });
        if (polled?.state === "READY") {
          const polledPayload = parseStoredAnswerPayload(polled.result, material.version);
          if (polledPayload) {
            return {
              userPrompt: polled.question?.trim() || lineage.targetPrompt,
              payload: polledPayload,
              followUpPresets: parseStoredMaterialFollowUps(polled.followUpPresets),
              fromCache: true,
            };
          }
        }
      }
      throw new ConflictException("Câu trả lời cho gợi ý mẫu này đang được chuẩn bị. Vui lòng bấm lại sau vài giây.");
    }

    try {
      const generated = await this.generateMaterialAnswerWithFallback(
        material,
        actorId,
        role,
        lineage.targetPrompt,
        lineage.branchHistory,
        language,
        true,
      );
      const payload: StoredMaterialAnswerPayload = {
        answer: generated.answer,
        insufficientContext: generated.insufficientContext,
        citations: generated.citations.map((cite) => ({
          id: cite.id,
          page: cite.page,
          text: cite.text.slice(0, 600),
        })),
        warning: MATERIAL_EXTRACTION_WARNING,
        version: material.version,
        model: generated.model,
      };
      const followUpPresets = buildMaterialFollowUpPresets(
        presetKey,
        parsedChain.depth,
        generated.followUpOptions,
      );
      await db.aiDocumentAnswer.updateMany({
        where: { id: cacheId, version: claimedVersion, state: "GENERATING", leaseToken: lease.leaseToken },
        data: {
          state: "READY",
          parentAnswerId: lineage.parentAnswerId,
          question: lineage.targetPrompt,
          result: payload as unknown as Prisma.InputJsonValue,
          followUpPresets: followUpPresets as unknown as Prisma.InputJsonValue,
          leaseToken: null,
          leaseExpiresAt: null,
          version: { increment: 1 },
        },
      });
      return {
        userPrompt: lineage.targetPrompt,
        payload,
        followUpPresets,
        fromCache: false,
      };
    } catch (error) {
      await db.aiDocumentAnswer.updateMany({
        where: { id: cacheId, version: claimedVersion, state: "GENERATING", leaseToken: lease.leaseToken },
        data: {
          state: "RETRY_AUTHORIZED",
          result: Prisma.DbNull,
          followUpPresets: Prisma.DbNull,
          leaseToken: null,
          leaseExpiresAt: null,
          version: { increment: 1 },
        },
      });
      throw error;
    }
  }

  /** Xử lý câu hỏi tự gõ riêng của người học/giảng viên dựa trên ngữ cảnh tài liệu và lịch sử hội thoại gần nhất. */
  private async generateCustomAnswer(
    material: LearningMaterial,
    actorId: string,
    role: string,
    customMessage: string,
    existingTurns: MaterialAiTutorTurn[],
    language: ExamLanguage,
    image?: AiInlineImage,
  ): Promise<{
    userPrompt: string;
    payload: StoredMaterialAnswerPayload;
    followUpPresets: MaterialAiPresetPrompt[];
    fromCache: boolean;
  }> {
    const history = existingTurns.slice(-6).map((turn) => ({
      userPrompt: turn.userPrompt,
      aiReply: turn.aiReply,
    }));
    const generated = await this.generateMaterialAnswerWithFallback(
      material,
      actorId,
      role,
      customMessage,
      history,
      language,
      false,
      image,
    );
    return {
      userPrompt: customMessage,
      payload: {
        answer: generated.answer,
        insufficientContext: generated.insufficientContext,
        citations: generated.citations.map((cite) => ({
          id: cite.id,
          page: cite.page,
          text: cite.text.slice(0, 600),
        })),
        warning: MATERIAL_EXTRACTION_WARNING,
        version: material.version,
        model: generated.model,
      },
      followUpPresets: [],
      fromCache: false,
    };
  }

  /** Sinh câu trả lời từ học liệu hoặc bài giảng (YouTube, Video/Audio, PPTX, PDF dài >15 trang, DOCX, TXT, Ảnh) kèm cơ chế dự phòng đa phương thức. */
  private async generateMaterialAnswerWithFallback(
    material: LearningMaterial,
    actorId: string,
    role: string,
    query: string,
    history: Array<{ userPrompt: string; aiReply: string }>,
    language: ExamLanguage,
    includeFollowUps: boolean,
    image?: AiInlineImage,
  ): Promise<{
    answer: string;
    insufficientContext: boolean;
    citations: Array<{ id: string; page: number; text: string }>;
    followUpOptions: RawTutorFollowUpOption[];
    model?: string;
  }> {
    const targetTask: "DOCUMENT_QA" | "LECTURE_QA" = isLectureMaterialRecord(material)
      ? "LECTURE_QA"
      : "DOCUMENT_QA";
    if (targetTask === "LECTURE_QA" && typeof this.ai.resolveLectureQaTask === "function") {
      await this.ai.resolveLectureQaTask();
    } else {
      await this.ai.resolveTask("DOCUMENT_QA");
    }
    const canDirectFileQa = typeof this.ai.answerDirectDocumentFile === "function";
    const youtubeUrl = extractCanonicalYoutubeWatchUrl(material);
    if (youtubeUrl) {
      if (!canDirectFileQa) {
        throw new BadRequestException(
          "Hỏi đáp trực tiếp trên video hoặc âm thanh bài giảng hiện cần cấu hình nhà cung cấp Gemini.",
        );
      }
      return this.ai.answerDirectDocumentFile({
        youtubeUrl,
        question: query,
        history,
        language,
        task: targetTask,
        includeFollowUps,
        image,
      });
    }

    const file = await this.loadMaterialBinary(material, actorId, role);
    const effectiveMime = (file.mimeType || material.mimeType || "").trim().toLowerCase();
    const effectiveName = file.fileName || material.name;
    const mode = classifyMaterialExtractionMode(effectiveMime, effectiveName, material);

    if (mode === "MEDIA") {
      if (!canDirectFileQa) {
        throw new BadRequestException(
          "Hỏi đáp trực tiếp trên video hoặc âm thanh bài giảng hiện cần cấu hình nhà cung cấp Gemini.",
        );
      }
      const dotIdx = effectiveName.lastIndexOf(".");
      const ext = dotIdx > 0 ? effectiveName.slice(dotIdx + 1).trim().toLowerCase() : "";
      const resolvedMediaMime = DIRECT_MEDIA_MIMES.has(effectiveMime)
        ? effectiveMime
        : ext === "webm"
          ? "video/webm"
          : ext === "mp3"
            ? "audio/mpeg"
            : ext === "wav"
              ? "audio/wav"
              : ext === "m4a"
                ? "audio/mp4"
                : ext === "ogg"
                  ? "audio/ogg"
                  : "video/mp4";
      return this.ai.answerDirectDocumentFile({
        file: {
          name: effectiveName,
          mimeType: resolvedMediaMime,
          buffer: file.buffer,
        },
        question: query,
        history,
        language,
        task: targetTask,
        includeFollowUps,
        image,
      });
    }

    const isPdf = effectiveMime === "application/pdf" || effectiveName.toLowerCase().endsWith(".pdf");
    const directMime = OCR_MIMES.has(effectiveMime) ? effectiveMime : "application/pdf";
    const estimatedPages = mode === "OCR" && isPdf ? estimatePdfPageCount(file.buffer) : 0;

    if (
      mode === "OCR" &&
      isPdf &&
      canDirectFileQa &&
      estimatedPages > DIRECT_MULTIMODAL_PDF_PAGE_THRESHOLD
    ) {
      return this.ai.answerDirectDocumentFile({
        file: {
          name: effectiveName,
          mimeType: directMime,
          buffer: file.buffer,
        },
        question: query,
        history,
        maxPageHint: estimatedPages,
        language,
        task: targetTask,
        includeFollowUps,
        image,
      });
    }

    try {
      const chunks = await this.extractChunksFromLoadedFile(
        material,
        file,
        mode,
        actorId,
        query,
        history,
      );
      return await this.ai.answerMaterialConversation({
        question: query,
        chunks,
        history,
        language,
        task: targetTask,
        includeFollowUps,
        image,
      });
    } catch (error) {
      const status =
        error && typeof error === "object" && "getStatus" in error && typeof error.getStatus === "function"
          ? Number((error as { getStatus: () => number }).getStatus())
          : 0;
      const shouldFallbackToDirect =
        mode === "OCR" &&
        canDirectFileQa &&
        (error instanceof ConflictException || status === 409 || status >= 500);
      if (!shouldFallbackToDirect) {
        throw error;
      }
      return this.ai.answerDirectDocumentFile({
        file: {
          name: effectiveName,
          mimeType: directMime,
          buffer: file.buffer,
        },
        question: query,
        history,
        ...(estimatedPages > 0 ? { maxPageHint: estimatedPages } : {}),
        language,
        task: targetTask,
        includeFollowUps,
        image,
      });
    }
  }

  /** Tải nội dung nhị phân đã kiểm tra chữ ký truy cập và giới hạn dung lượng 12 MB của học liệu. */
  private async loadMaterialBinary(
    material: LearningMaterial,
    actorId: string,
    role: string,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const access = await this.learning.createMaterialAccess(material.id, role, "PREVIEW", actorId);
    const url = new URL(access.url, "http://internal.invalid");
    const file = await this.learning.readMaterialDownload(
      material.id,
      Number(url.searchParams.get("expires")),
      url.searchParams.get("signature") ?? "",
      role,
      "PREVIEW",
      actorId,
    );
    if (!file.buffer.length || file.buffer.length > MAX_MATERIAL_AI_BYTES) {
      throw new BadRequestException("Tài liệu AI phải có dung lượng từ 1 byte đến 12 MB.");
    }
    return file;
  }

  /** Trích xuất văn bản theo trang/slide từ bộ đệm tệp đã nạp (PPTX, DOCX, TXT hoặc OCR có cache cho PDF ngắn/Ảnh) và chọn đoạn liên quan. */
  private async extractChunksFromLoadedFile(
    material: LearningMaterial,
    file: { buffer: Buffer; mimeType: string; fileName: string },
    mode: "YOUTUBE" | "MEDIA" | "PPTX" | "OCR" | "DOCX" | "TEXT" | "UNSUPPORTED",
    actorId: string,
    query: string,
    history: Array<{ userPrompt: string; aiReply: string }>,
  ): Promise<ContextChunk[]> {
    const checksum = createHash("sha256").update(file.buffer).digest("hex");
    let pages: DocumentPage[];

    if (mode === "PPTX") {
      pages = await extractPptxSlides(file.buffer);
    } else if (mode === "DOCX") {
      await validateDocxArchive(file.buffer);
      let rawText = "";
      try {
        const extracted = await mammoth.extractRawText({ buffer: await stripHiddenDocxText(file.buffer) });
        if (extracted.messages.some((msg) => msg.type === "error")) {
          throw new Error("DOCX extraction error");
        }
        rawText = decodeGradingText(Buffer.from(extracted.value, "utf8"));
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException("Không đọc được nội dung tệp Word (.docx). Hãy kiểm tra lại tệp.");
      }
      pages = splitPlainTextIntoPages(rawText);
    } else if (mode === "TEXT") {
      const rawText = decodeGradingText(file.buffer);
      pages = splitPlainTextIntoPages(rawText);
    } else if (mode === "OCR") {
      const selected = await this.ai.resolveTask("DOCUMENT_CONTEXT");
      const key = `ai-doc:${createHash("sha256")
        .update(JSON.stringify(["v1", material.id, material.version, checksum, selected]))
        .digest("hex")}`;
      if (this.database()) {
        const ocr = await this.extractions.generate(key, actorId, () =>
          this.ai.extractDocumentPages(
            {
              name: file.fileName || material.name,
              mimeType: OCR_MIMES.has(file.mimeType) ? file.mimeType : "application/pdf",
              buffer: file.buffer,
            },
            selected,
          ),
        );
        pages = ocr.pages;
      } else {
        const memPages = this.memoryDocPages.get(key);
        if (memPages) {
          pages = memPages;
        } else {
          pages = await this.ai.extractDocumentPages(
            {
              name: file.fileName || material.name,
              mimeType: OCR_MIMES.has(file.mimeType) ? file.mimeType : "application/pdf",
              buffer: file.buffer,
            },
            selected,
          );
          this.memoryDocPages.set(key, pages);
        }
      }
    } else {
      throw new BadRequestException(
        "Hỏi đáp AI hiện hỗ trợ bài giảng YouTube, slide PowerPoint (.pptx), video/âm thanh (.mp4, .webm, .mp3, .wav, .m4a), PDF, Word (.docx), Văn bản (.txt) và Hình ảnh (PNG, JPG, WebP).",
      );
    }

    if (!pages.length || !pages.some((page) => page.text.trim())) {
      throw new BadRequestException("Tài liệu không chứa văn bản có thể trích xuất để hỏi đáp.");
    }

    const allChunks = chunkDocument(
      { materialId: material.id, version: material.version, checksum, name: material.name },
      pages,
    );
    return selectMaterialQaChunks(query, history, allChunks);
  }

  /** Lưu lượt hội thoại hỏi đáp tài liệu/bài giảng của người dùng hiện tại vào ai_document_answers (entryKind = CHAT_TURN). */
  private async persistUserChatTurn(params: {
    ownerId: string;
    materialId: string;
    sourceVersion: number;
    isLecture: boolean;
    presetKey: MaterialAiPresetKey | null;
    userPrompt: string;
    payload: StoredMaterialAnswerPayload;
    followUpPresets: MaterialAiPresetPrompt[];
    fromCache: boolean;
    language: ExamLanguage;
  }): Promise<MaterialAiTutorTurn> {
    const turnId = id("mat-qa");
    const db = this.database();
    if (db) {
      const created = await db.aiDocumentAnswer.create({
        data: {
          id: turnId,
          ownerId: params.ownerId,
          entryKind: "CHAT_TURN",
          materialId: params.materialId,
          sourceVersion: params.sourceVersion,
          presetKey: params.presetKey,
          question: params.userPrompt,
          language: params.language,
          state: "READY",
          version: 1,
          result: params.payload as unknown as Prisma.InputJsonValue,
          followUpPresets:
            params.followUpPresets.length > 0
              ? (params.followUpPresets as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
          fromCache: params.fromCache,
        },
      });
      return {
        id: created.id,
        materialId: params.materialId,
        sourceVersion: params.sourceVersion,
        presetKey: params.presetKey,
        userPrompt: params.userPrompt,
        aiReply: params.payload.answer,
        insufficientContext: params.payload.insufficientContext,
        citations: params.payload.citations,
        followUpPresets: params.followUpPresets,
        warning: params.payload.warning,
        fromCache: params.fromCache,
        createdAt: created.createdAt.toISOString(),
      };
    }

    const memTurn: MemoryMaterialChatTurn = {
      id: turnId,
      ownerId: params.ownerId,
      isLecture: params.isLecture,
      materialId: params.materialId,
      sourceVersion: params.sourceVersion,
      presetKey: params.presetKey,
      userPrompt: params.userPrompt,
      aiReply: params.payload.answer,
      insufficientContext: params.payload.insufficientContext,
      citations: structuredClone(params.payload.citations),
      followUpPresets: structuredClone(params.followUpPresets),
      warning: params.payload.warning,
      fromCache: params.fromCache,
      createdAt: new Date().toISOString(),
    };
    this.memoryChatTurns.push(memTurn);
    const { ownerId: _ignored, isLecture: _ignoredLecture, ...publicTurn } = memTurn;
    void _ignored;
    void _ignoredLecture;
    return publicTurn;
  }

  /** Đọc toàn bộ lịch sử hội thoại hỏi đáp của người dùng hiện tại trên tài liệu/bài giảng (giữ nguyên kể cả sau khi cập nhật metadata làm tăng version). */
  private async loadUserChatTurns(
    ownerId: string,
    materialId: string,
    fallbackVersion: number,
  ): Promise<MaterialAiTutorTurn[]> {
    const db = this.database();
    if (db) {
      const rows = await db.aiDocumentAnswer.findMany({
        where: {
          ownerId,
          entryKind: "CHAT_TURN",
          materialId,
          state: "READY",
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 100,
      });
      const turns: MaterialAiTutorTurn[] = [];
      for (const row of rows) {
        const payload = parseStoredAnswerPayload(row.result);
        if (!payload || !row.question?.trim()) continue;
        turns.push({
          id: row.id,
          materialId,
          sourceVersion: row.sourceVersion ?? payload.version ?? fallbackVersion,
          presetKey: isValidMaterialPresetKey(row.presetKey) ? row.presetKey : null,
          userPrompt: row.question,
          aiReply: payload.answer,
          insufficientContext: payload.insufficientContext,
          citations: payload.citations,
          followUpPresets: parseStoredMaterialFollowUps(row.followUpPresets),
          warning: payload.warning,
          fromCache: row.fromCache,
          createdAt: row.createdAt.toISOString(),
        });
      }
      return turns;
    }

    return this.memoryChatTurns
      .filter((item) => item.ownerId === ownerId && item.materialId === materialId)
      .map(({ ownerId: _unused, isLecture: _unusedLecture, ...turn }) => {
        void _unused;
        void _unusedLecture;
        return structuredClone(turn);
      });
  }

  /** Đọc hạn mức hỏi đáp AI hiện hành do quản trị viên cấu hình cho Tài liệu hoặc Bài giảng. */
  private async resolveQuotaLimits(
    isLecture: boolean,
  ): Promise<{ maxPerItem: number; maxPerDay: number }> {
    const settings = this.system ? await this.system.getSettings() : defaultSettings();
    return isLecture
      ? {
          maxPerItem: settings.aiLectureQaMaxPerLecture,
          maxPerDay: settings.aiLectureQaMaxPerDay,
        }
      : {
          maxPerItem: settings.aiMaterialQaMaxPerMaterial,
          maxPerDay: settings.aiMaterialQaMaxPerDay,
        };
  }

  /** Đếm số lượt hỏi đáp AI (Tài liệu hoặc Bài giảng) người dùng đã thực hiện trong ngày hôm nay để áp dụng hạn mức ngày. */
  private async countUserDailyTurns(ownerId: string, isLecture: boolean): Promise<number> {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const db = this.database();
    if (db) {
      const rows = await db.aiDocumentAnswer.findMany({
        where: {
          ownerId,
          entryKind: "CHAT_TURN",
          state: "READY",
          createdAt: { gte: dayStart },
        },
        select: { materialId: true },
        take: 1_000,
      });
      if (!rows.length) return 0;
      const materialDelegate = (
        db as unknown as {
          material?: {
            findMany?: (args: {
              where: { id: { in: string[] } };
              select: { id: true; mimeType: true; tags: true };
            }) => Promise<Array<{ id: string; mimeType: string; tags: unknown }>>;
          };
        }
      ).material;
      if (!materialDelegate || typeof materialDelegate.findMany !== "function") {
        return rows.length;
      }
      const distinctIds = [
        ...new Set(
          rows
            .map((row) => row.materialId)
            .filter((value): value is string => typeof value === "string" && Boolean(value)),
        ),
      ];
      if (!distinctIds.length) return 0;
      const materials = await materialDelegate.findMany({
        where: { id: { in: distinctIds } },
        select: { id: true, mimeType: true, tags: true },
      });
      const lectureFlagById = new Map<string, boolean>();
      for (const item of materials) {
        const parsedTags = Array.isArray(item.tags)
          ? item.tags.filter((tag): tag is string => typeof tag === "string")
          : [];
        lectureFlagById.set(
          item.id,
          isLectureMaterialRecord({ mimeType: item.mimeType, tags: parsedTags }),
        );
      }
      return rows.filter((row) => Boolean(row.materialId && lectureFlagById.get(row.materialId) === isLecture)).length;
    }

    const dayStartMs = dayStart.getTime();
    return this.memoryChatTurns.filter(
      (item) =>
        item.ownerId === ownerId &&
        item.isLecture === isLecture &&
        Date.parse(item.createdAt) >= dayStartMs,
    ).length;
  }

  /** Xác nhận quyền xem tài liệu/bài giảng và trạng thái không bị cách ly của người dùng hiện tại. */
  private async requireAccessibleMaterial(
    materialId: string,
    actorId: string,
    role: string,
  ): Promise<LearningMaterial> {
    const material = (
      await this.learning.listMaterials(role, undefined, actorId, 1, materialId)
    ).find((item) => item.id === materialId);
    if (!material || material.quarantinedAt) {
      throw new NotFoundException("Không tìm thấy tài liệu được phép sử dụng cho AI.");
    }
    if ((role === "SYSTEM_ADMIN" || role === "CENTER_MANAGER") && material.visibility === "HIDDEN") {
      throw new ForbiddenException("Tài liệu đang ở trạng thái đã ẩn nên quản trị viên không thể xem hoặc tải xuống.");
    }
    return material;
  }

  /** Chặn sinh câu trả lời AI mới trên tài liệu thuộc lớp học đã đóng lưu trữ. */
  private async assertWritableClass(material: LearningMaterial): Promise<void> {
    const db = this.database();
    if (!material.classId || !db) return;
    const classItem = await db.learningClass.findUnique({
      where: { id: material.classId },
      select: { status: true },
    });
    if (classItem?.status === "CLOSED") {
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
    }
  }

  /** Trả về PrismaService khi kết nối PostgreSQL đang bật, ngược lại dùng bộ nhớ trong cho kiểm thử. */
  private database(): PrismaService | undefined {
    return this.prisma?.isStartupConnectionEnabled() ? this.prisma : undefined;
  }
}
