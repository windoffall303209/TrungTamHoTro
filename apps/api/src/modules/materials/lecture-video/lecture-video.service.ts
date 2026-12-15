import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import mammoth from "mammoth";
import { LearningRuntimeService } from "../../../core/learning/learning-runtime.service.js";
import type { UploadedMaterialFile } from "../../../core/learning/learning.shared.js";
import { readFileHead } from "../../../infrastructure/storage/file-streams.js";
import { stripHiddenDocxText } from "../../../shared/utils/docx-hidden-text.js";
import { validateDocxArchive } from "../../../shared/validation/validate-docx-archive.js";
import { readQuestionDocx } from "../../ai/generation/question-document-parser.js";
import { AiProviderService } from "../../ai/providers/ai-provider.service.js";
import type { AiInlineImage } from "../../ai/providers/ai-provider.types.js";
import { MaterialService } from "../material.service.js";
import type {
  LectureVideoDetailLevel,
  LectureVideoJobView,
  LectureVideoLanguage,
  LectureVideoScriptResult,
  LectureVideoSlide,
  LectureVideoTheme,
  LectureVideoVoice,
} from "./lecture-video.types.js";

const MAX_SOURCE_DOCUMENT_BYTES = 15 * 1024 * 1024;
const MAX_CONCURRENT_RENDERS = 2;
const JOB_TTL_MS = 30 * 60 * 1000;
const RENDER_TIMEOUT_MS = 6 * 60 * 1000;

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const SUPPORTED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const SUPPORTED_TEXT_MIMES = new Set(["text/plain", "text/markdown"]);

interface InternalRenderJob extends LectureVideoJobView {
  actorId: string;
  roleCode: string;
  createdAtMs: number;
}

/** Chuẩn hóa tên file đầu ra MP4 an toàn và giữ dấu tiếng Việt hợp lệ. */
function buildMp4FileName(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\0\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return `${cleaned || "Bai-giang-video-AI"}.mp4`;
}

/** Tìm đường dẫn script Python trong thư mục apps/api/scripts bất kể CWD là repo root hay apps/api. */
function resolveApiScriptPath(scriptName: string): string {
  const candidates = [
    resolve(process.cwd(), "scripts", scriptName),
    resolve(process.cwd(), "apps", "api", "scripts", scriptName),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new ServiceUnavailableException(`Không tìm thấy tiện ích hệ thống ${scriptName}.`);
}

/** Gọi script Python cục bộ để đọc văn bản từ tệp PDF mà không tốn chi phí OCR khi PDF có sẵn text. */
async function extractPdfTextLocally(pdfPath: string): Promise<{ text: string; pageCount: number }> {
  const scriptPath = resolveApiScriptPath("extract_pdf_text.py");
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn("python", [scriptPath, "--input", pdfPath], {
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      rejectPromise(new Error("Quá thời gian đọc tệp PDF."));
    }, 30_000);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      rejectPromise(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        rejectPromise(new Error(stderr.trim() || `Trích xuất PDF thất bại (mã ${code}).`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout.trim()) as {
          ok?: boolean;
          pageCount?: number;
          pages?: Array<{ page: number; text: string }>;
          error?: string;
        };
        if (!parsed.ok || !Array.isArray(parsed.pages)) {
          rejectPromise(new Error(parsed.error || "Không đọc được nội dung PDF."));
          return;
        }
        const combined = parsed.pages
          .filter((page) => page.text.trim().length > 0)
          .map((page) => `[Trang ${page.page}]\n${page.text.trim()}`)
          .join("\n\n");
        resolvePromise({ text: combined, pageCount: parsed.pageCount ?? parsed.pages.length });
      } catch (err) {
        rejectPromise(err instanceof Error ? err : new Error(String(err)));
      }
    });
  });
}

@Injectable()
/** Điều phối trích xuất tài liệu Toán học, sinh kịch bản AI và render video MP4 chạy nền lưu thành bài giảng lớp. */
export class LectureVideoService {
  private readonly logger = new Logger(LectureVideoService.name);
  private readonly jobs = new Map<string, InternalRenderJob>();
  private activeRenders = 0;

  constructor(
    private readonly ai: AiProviderService,
    private readonly materials: MaterialService,
    private readonly runtime: LearningRuntimeService,
  ) {}

  /** Xác minh giảng viên có quyền quản lý bài giảng trong lớp và lớp chưa đóng. */
  private async assertInstructorClassAccess(classId: string, actorId: string): Promise<void> {
    const normalizedClassId = classId.trim();
    if (!normalizedClassId) throw new BadRequestException("Thiếu mã lớp học.");
    const prisma = this.runtime.context.database();
    if (!prisma) return;
    const classItem = await prisma.learningClass.findUnique({
      where: { id: normalizedClassId },
      include: { instructors: true },
    });
    if (
      !classItem ||
      !classItem.instructors.some(
        (item) =>
          item.instructorId === actorId &&
          (item.role === "PRIMARY" || item.role === "CO_INSTRUCTOR"),
      )
    ) {
      throw new NotFoundException("Giảng viên không được phân công vào lớp học này.");
    }
    if (classItem.status === "CLOSED") {
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
    }
  }

  /** Dọn các job render đã quá hạn lưu trữ trong bộ nhớ. */
  private pruneExpiredJobs(): void {
    const now = Date.now();
    for (const [jobId, job] of this.jobs.entries()) {
      if (now - job.createdAtMs > JOB_TTL_MS && (job.status === "COMPLETED" || job.status === "FAILED")) {
        this.jobs.delete(jobId);
      }
    }
  }

  /** Đọc tài liệu có sẵn trong kho lớp học (đã kiểm tra quyền & checksum) rồi sinh kịch bản video bài giảng. */
  async generateScriptFromExistingMaterial(input: {
    classId: string;
    actorId: string;
    roleCode: string;
    materialId: string;
    detailLevel: LectureVideoDetailLevel;
    language: LectureVideoLanguage;
  }): Promise<LectureVideoScriptResult> {
    await this.assertInstructorClassAccess(input.classId, input.actorId);
    const matched = await this.materials.listMaterials(
      input.roleCode,
      undefined,
      input.actorId,
      1,
      input.materialId,
    );
    const target = matched.find((item) => item.id === input.materialId);
    if (!target) {
      throw new NotFoundException("Không tìm thấy tài liệu đã chọn hoặc bạn không có quyền truy cập.");
    }
    if (target.classId && target.classId !== input.classId) {
      throw new BadRequestException("Tài liệu đã chọn không thuộc lớp học hiện tại.");
    }
    const access = await this.materials.createMaterialAccess(
      target.id,
      input.roleCode,
      "DOWNLOAD",
      input.actorId,
    );
    const parsedUrl = new URL(access.url, "http://localhost");
    const expires = Number(parsedUrl.searchParams.get("expires") ?? "0");
    const signature = parsedUrl.searchParams.get("signature") ?? "";
    const downloaded = await this.materials.readMaterialDownload(
      target.id,
      expires,
      signature,
      input.roleCode,
      "DOWNLOAD",
      input.actorId,
    );
    const tempDir = await mkdtemp(join(tmpdir(), "lecture-video-src-"));
    const safeFileName = (downloaded.fileName || target.name || "document.bin")
      .replace(/[\\/:*?"<>|]+/g, "_")
      .slice(0, 120);
    const tempPath = join(tempDir, safeFileName);
    try {
      await writeFile(tempPath, downloaded.buffer);
      return await this.generateScriptFromDocument({
        classId: input.classId,
        actorId: input.actorId,
        file: {
          originalName: downloaded.fileName || target.name,
          mimeType: downloaded.mimeType || target.mimeType || "application/octet-stream",
          size: downloaded.buffer.length,
          path: tempPath,
        },
        detailLevel: input.detailLevel,
        language: input.language,
      });
    } finally {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Trích xuất văn bản hoặc ảnh đính kèm từ tệp tài liệu tải lên rồi gọi AI sinh kịch bản slide Toán học. */
  async generateScriptFromDocument(input: {
    classId: string;
    actorId: string;
    file: { originalName: string; mimeType: string; size: number; path: string };
    detailLevel: LectureVideoDetailLevel;
    language: LectureVideoLanguage;
  }): Promise<LectureVideoScriptResult> {
    await this.assertInstructorClassAccess(input.classId, input.actorId);
    if (input.file.size <= 0 || input.file.size > MAX_SOURCE_DOCUMENT_BYTES) {
      throw new BadRequestException("Tệp tài liệu phải có dung lượng từ 1 byte đến 15 MB.");
    }

    const lowerName = input.file.originalName.toLowerCase();
    const mime = input.file.mimeType.toLowerCase();
    const warnings: string[] = [];
    let documentText = "";
    let inlineImage: AiInlineImage | undefined;

    if (SUPPORTED_IMAGE_MIMES.has(mime) || /\.(png|jpe?g|webp)$/.test(lowerName)) {
      if (input.file.size > 4 * 1024 * 1024) {
        throw new BadRequestException("Ảnh chụp tài liệu không được vượt quá 4 MB.");
      }
      const imgBuffer = await readFile(input.file.path);
      const resolvedMime: AiInlineImage["mimeType"] =
        mime === "image/png" || lowerName.endsWith(".png")
          ? "image/png"
          : mime === "image/webp" || lowerName.endsWith(".webp")
            ? "image/webp"
            : "image/jpeg";
      inlineImage = { mimeType: resolvedMime, base64Data: imgBuffer.toString("base64") };
    } else if (mime === DOCX_MIME || lowerName.endsWith(".docx")) {
      const buffer = await readFile(input.file.path);
      try {
        // Ưu tiên parser OOXML nội bộ để giữ nguyên công thức Toán (<m:oMath>), bảng và danh sách đánh số trong Word.
        documentText = (await readQuestionDocx(buffer)).trim();
      } catch {
        await validateDocxArchive(buffer);
        try {
          const cleanBuffer = await stripHiddenDocxText(buffer);
          const extracted = await mammoth.extractRawText({ buffer: cleanBuffer });
          documentText = extracted.value.trim();
        } catch {
          throw new BadRequestException("Không đọc được nội dung tệp DOCX. Hãy kiểm tra tệp hoặc chuyển sang PDF.");
        }
      }
      if (documentText.length < 80) {
        warnings.push(
          "Tệp DOCX trích xuất được ít văn bản (có thể công thức đang lưu dạng ảnh/MathType). Để AI đọc chính xác 100%, hãy xuất tệp sang PDF rồi tải lên.",
        );
      }
    } else if (SUPPORTED_TEXT_MIMES.has(mime) || /\.(txt|md)$/.test(lowerName)) {
      documentText = (await readFile(input.file.path, "utf8")).trim();
    } else if (mime === "application/pdf" || lowerName.endsWith(".pdf")) {
      try {
        const localPdf = await extractPdfTextLocally(input.file.path);
        documentText = localPdf.text.trim();
      } catch (err) {
        this.logger.warn(`Local PDF extraction failed: ${err instanceof Error ? err.message : String(err)}`);
      }
      if (documentText.length < 40) {
        // Dự phòng gọi OCR Gemini (DOCUMENT_CONTEXT) cho PDF dạng ảnh scan / chữ viết tay.
        try {
          const contextTask = await this.ai.resolveTask("DOCUMENT_CONTEXT");
          const pdfBuffer = await readFile(input.file.path);
          const pages = await this.ai.extractDocumentPages(
            { name: input.file.originalName, mimeType: "application/pdf", buffer: pdfBuffer },
            contextTask,
          );
          documentText = pages.map((page) => `[Trang ${page.page}]\n${page.text}`).join("\n\n").trim();
          warnings.push("Tệp PDF dạng ảnh scan đã được đọc bằng OCR AI.");
        } catch {
          if (!documentText) {
            throw new BadRequestException(
              "Tệp PDF không chứa văn bản thuần và chưa cấu hình Gemini OCR (DOCUMENT_CONTEXT). Hãy dùng PDF có văn bản, DOCX, TXT hoặc ảnh chụp.",
            );
          }
        }
      }
    } else {
      throw new BadRequestException("Chỉ hỗ trợ tài liệu PDF, DOCX, TXT, Markdown hoặc ảnh PNG/JPEG/WebP.");
    }

    if (!documentText && !inlineImage) {
      throw new BadRequestException("Không trích xuất được nội dung nào từ tệp tài liệu tải lên.");
    }

    this.logger.log(
      `Generating lecture video script for "${input.file.originalName}" (extractedChars=${documentText.length}, hasImage=${Boolean(inlineImage)})`,
    );

    const generated = await this.ai.generateLectureVideoScript({
      fileName: input.file.originalName,
      documentText,
      detailLevel: input.detailLevel,
      language: input.language,
      image: inlineImage,
    });

    return {
      title: generated.title,
      summary: generated.summary,
      slides: generated.slides,
      model: generated.model,
      sourceFileName: input.file.originalName,
      warnings,
    };
  }

  /** Gọi AI tạo mới 1 slide hoặc tinh chỉnh 1 slide cụ thể cho bài giảng của lớp sau khi kiểm tra quyền giảng viên. */
  async assistSlide(input: {
    classId: string;
    actorId: string;
    mode: "CREATE" | "REFINE";
    instruction: string;
    lectureTitle: string;
    language: LectureVideoLanguage;
    existingHeadings: string[];
    targetSlide?: LectureVideoSlide;
  }): Promise<{ slide: LectureVideoSlide; model: string }> {
    await this.assertInstructorClassAccess(input.classId, input.actorId);
    if (input.mode === "REFINE" && !input.targetSlide) {
      throw new BadRequestException("Thiếu dữ liệu slide cần chỉnh sửa.");
    }
    return this.ai.assistLectureSlide({
      mode: input.mode,
      lectureTitle: input.lectureTitle,
      language: input.language,
      instruction: input.instruction,
      existingHeadings: input.existingHeadings,
      targetSlide: input.targetSlide,
    });
  }

  /** Khởi chạy tác vụ render video bài giảng MP4 bất đồng bộ và trả về jobId để frontend theo dõi tiến độ. */
  async startRenderJob(input: {
    classId: string;
    actorId: string;
    roleCode: string;
    title: string;
    slides: LectureVideoSlide[];
    voice: LectureVideoVoice;
    theme: LectureVideoTheme;
    visibility: "PUBLISHED" | "HIDDEN";
    attachedAssignmentIds: string[];
  }): Promise<LectureVideoJobView> {
    await this.assertInstructorClassAccess(input.classId, input.actorId);
    this.pruneExpiredJobs();
    if (this.activeRenders >= MAX_CONCURRENT_RENDERS) {
      throw new ConflictException("Hệ thống đang xử lý tối đa số video cùng lúc. Vui lòng thử lại sau ít phút.");
    }

    const jobId = randomUUID();
    const nowIso = new Date().toISOString();
    const job: InternalRenderJob = {
      jobId,
      classId: input.classId,
      actorId: input.actorId,
      roleCode: input.roleCode,
      status: "QUEUED",
      stage: "init",
      percent: 2,
      message: "Đang khởi tạo tiến trình tạo video bài giảng...",
      createdAt: nowIso,
      updatedAt: nowIso,
      createdAtMs: Date.now(),
    };
    this.jobs.set(jobId, job);

    void this.runRenderJob(job, input);
    return this.toPublicJobView(job);
  }

  /** Đọc trạng thái và tiến độ hiện tại của một job render video thuộc đúng giảng viên và lớp học. */
  getJobStatus(classId: string, jobId: string, actorId: string): LectureVideoJobView {
    this.pruneExpiredJobs();
    const job = this.jobs.get(jobId);
    if (!job || job.classId !== classId || job.actorId !== actorId) {
      throw new NotFoundException("Không tìm thấy tác vụ tạo video bài giảng.");
    }
    return this.toPublicJobView(job);
  }

  /** Thực thi script Python render MP4, cập nhật tiến độ theo thời gian thực và lưu thành bài giảng vào lớp. */
  private async runRenderJob(
    job: InternalRenderJob,
    input: {
      classId: string;
      actorId: string;
      roleCode: string;
      title: string;
      slides: LectureVideoSlide[];
      voice: LectureVideoVoice;
      theme: LectureVideoTheme;
      visibility: "PUBLISHED" | "HIDDEN";
      attachedAssignmentIds: string[];
    },
  ): Promise<void> {
    this.activeRenders += 1;
    const tempDir = await mkdtemp(join(tmpdir(), "wof-lecture-video-"));
    try {
      this.updateJob(job, {
        status: "RENDERING",
        stage: "init",
        percent: 5,
        message: "Đang chuẩn bị kịch bản và công cụ kết xuất Toán học...",
      });

      const scriptJsonPath = join(tempDir, "script.json");
      const outputMp4Path = join(tempDir, "lecture.mp4");
      await writeFile(
        scriptJsonPath,
        JSON.stringify({ title: input.title, slides: input.slides }, null, 2),
        "utf8",
      );

      const rendererScript = resolveApiScriptPath("render_lecture_video.py");
      const ttsConfig = await this.ai.resolveLectureTtsConfig();
      this.logger.log(
        `Starting lecture video render job ${job.jobId} (slides=${input.slides.length}, ttsPreferred=${ttsConfig.preferredEngine}, elevenKeys=${ttsConfig.elevenLabsKeys.length}, geminiKeys=${ttsConfig.geminiKeys.length}, openAiKeys=${ttsConfig.openAiKeys.length})`,
      );
      const renderResult = await this.spawnRendererProcess(rendererScript, {
        scriptJsonPath,
        outputMp4Path,
        voice: input.voice,
        theme: input.theme,
        ttsConfig,
        onProgress: (stage, percent, message) => {
          this.updateJob(job, { status: "RENDERING", stage, percent: Math.min(95, percent), message });
        },
      });

      this.updateJob(job, {
        status: "SAVING",
        stage: "saving",
        percent: 96,
        durationSec: renderResult.durationSec,
        message: "Đang lưu video bài giảng vào lớp học...",
      });

      const mp4Stat = await stat(outputMp4Path);
      const mp4FileName = buildMp4FileName(input.title);
      const upload: UploadedMaterialFile = {
        originalName: mp4FileName,
        mimeType: "video/mp4",
        size: mp4Stat.size,
        path: outputMp4Path,
        buffer: await readFileHead(outputMp4Path),
      };

      const attachmentTags = Array.from(
        new Set(input.attachedAssignmentIds.map((id) => id.trim()).filter(Boolean)),
      ).map((id) => `assignmentId:${id}`);

      const created = await this.materials.createMaterial(
        input.classId,
        {
          name: input.title.trim(),
          mimeType: "video/mp4",
          sizeBytes: mp4Stat.size,
          folder: "Chung",
          tags: ["LECTURE", "AI_VIDEO", ...attachmentTags],
          scope: "CLASS",
          visibility: input.visibility,
        },
        upload,
        input.actorId,
        input.roleCode,
      );

      this.updateJob(job, {
        status: "COMPLETED",
        stage: "done",
        percent: 100,
        durationSec: renderResult.durationSec,
        material: created,
        message: "Đã tạo và lưu video bài giảng thành công.",
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Không thể tạo video bài giảng.";
      this.logger.error(`Lecture video job ${job.jobId} failed: ${detail}`);
      this.updateJob(job, {
        status: "FAILED",
        stage: "error",
        message: detail,
        error: detail,
      });
    } finally {
      this.activeRenders = Math.max(0, this.activeRenders - 1);
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Chạy tiến trình Python render video và đọc từng dòng JSON tiến độ trên stdout. */
  private spawnRendererProcess(
    rendererScript: string,
    options: {
      scriptJsonPath: string;
      outputMp4Path: string;
      voice: LectureVideoVoice;
      theme: LectureVideoTheme;
      ttsConfig?: Awaited<ReturnType<AiProviderService["resolveLectureTtsConfig"]>>;
      onProgress: (stage: string, percent: number, message: string) => void;
    },
  ): Promise<{ durationSec?: number }> {
    return new Promise((resolvePromise, rejectPromise) => {
      const tts = options.ttsConfig;
      const childEnv: NodeJS.ProcessEnv = {
        ...process.env,
        PYTHONIOENCODING: "utf-8",
        ...(tts?.preferredEngine && tts.preferredEngine !== "auto"
          ? { TTS_PREFERRED_ENGINE: tts.preferredEngine }
          : {}),
        ...(tts?.elevenLabsKeys.length
          ? {
              ELEVENLABS_TTS_API_KEYS: JSON.stringify(tts.elevenLabsKeys),
              ...(tts.elevenLabsModel ? { ELEVENLABS_TTS_MODEL: tts.elevenLabsModel } : {}),
            }
          : {}),
        ...(tts?.geminiKeys.length
          ? {
              GEMINI_TTS_API_KEY: tts.geminiKeys[0],
              GEMINI_TTS_API_KEYS: JSON.stringify(tts.geminiKeys),
              ...(tts.geminiTtsModel ? { GEMINI_TTS_MODEL: tts.geminiTtsModel } : {}),
            }
          : {}),
        ...(tts?.openAiKeys.length
          ? {
              OPENAI_TTS_API_KEYS: JSON.stringify(tts.openAiKeys),
              ...(tts.openAiTtsModel ? { OPENAI_TTS_MODEL: tts.openAiTtsModel } : {}),
            }
          : {}),
      };
      const child = spawn(
        "python",
        [
          rendererScript,
          "--input",
          options.scriptJsonPath,
          "--output",
          options.outputMp4Path,
          "--voice",
          options.voice,
          "--theme",
          options.theme,
          "--tts-engine",
          "auto",
        ],
        {
          windowsHide: true,
          env: childEnv,
        },
      );

      let stdoutBuffer = "";
      let stderrTail = "";
      let lastErrorMessage = "";
      let doneDurationSec: number | undefined;

      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        rejectPromise(new Error("Quá thời gian kết xuất video bài giảng (tối đa 6 phút)."));
      }, RENDER_TIMEOUT_MS);

      const handleLine = (line: string): void => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const evt = JSON.parse(trimmed) as {
            type?: string;
            stage?: string;
            percent?: number;
            message?: string;
            durationSec?: number;
          };
          if (evt.type === "progress" && typeof evt.percent === "number") {
            options.onProgress(evt.stage ?? "rendering", evt.percent, evt.message ?? "Đang xử lý...");
          } else if (evt.type === "done") {
            doneDurationSec = evt.durationSec;
          } else if (evt.type === "error" && evt.message) {
            lastErrorMessage = evt.message;
          }
        } catch {
          // Bỏ qua dòng không phải JSON có cấu trúc.
        }
      };

      child.stdout.on("data", (chunk: Buffer) => {
        stdoutBuffer += chunk.toString("utf8");
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() ?? "";
        for (const line of lines) handleLine(line);
      });

      child.stderr.on("data", (chunk: Buffer) => {
        stderrTail = (stderrTail + chunk.toString("utf8")).slice(-1200);
      });

      child.on("error", (err) => {
        clearTimeout(timer);
        rejectPromise(err);
      });

      child.on("close", (code) => {
        clearTimeout(timer);
        if (stdoutBuffer.trim()) handleLine(stdoutBuffer);
        if (code !== 0) {
          rejectPromise(new Error(lastErrorMessage || stderrTail.trim() || `Tiến trình render video thoát với mã ${code}.`));
          return;
        }
        resolvePromise({ durationSec: doneDurationSec });
      });
    });
  }

  /** Cập nhật trạng thái job an toàn kèm dấu thời gian mới nhất. */
  private updateJob(job: InternalRenderJob, patch: Partial<LectureVideoJobView>): void {
    Object.assign(job, patch, { updatedAt: new Date().toISOString() });
  }

  /** Lọc bỏ trường nội bộ trước khi trả trạng thái job về client. */
  private toPublicJobView(job: InternalRenderJob): LectureVideoJobView {
    return {
      jobId: job.jobId,
      classId: job.classId,
      status: job.status,
      stage: job.stage,
      percent: job.percent,
      message: job.message,
      durationSec: job.durationSec,
      material: job.material,
      error: job.error,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }
}
