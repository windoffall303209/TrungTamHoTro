import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../src/database/prisma.service.js";
import { AiDocumentAnswerStore } from "../../src/domains/learning/ai/ai-document-answer-store.js";
import { AiDocumentExtractionStore } from "../../src/domains/learning/ai/ai-document-extraction-store.js";
import {
  AiMaterialTutorService,
  SHARED_MATERIAL_PRESET_OWNER,
  estimatePdfPageCount,
  extractCanonicalYoutubeWatchUrl,
  extractPptxSlides,
} from "../../src/domains/learning/ai/ai-material-tutor.service.js";
import type { ContentMaterialService } from "../../src/domains/learning/content/content-material.service.js";
import type { LearningMaterial } from "../../src/domains/learning/core/learning.types.js";
import type { AiProviderService } from "../../src/domains/system/ai/ai-provider.service.js";
import { SystemService } from "../../src/domains/system/core/system.service.js";

interface SimulatedAnswerRow {
  id: string;
  ownerId: string | null;
  isSharedPreset: boolean;
  entryKind: string;
  materialId: string | null;
  sourceVersion: number | null;
  parentAnswerId: string | null;
  presetKey: string | null;
  question: string | null;
  language: string | null;
  state: string;
  version: number;
  result: unknown;
  followUpPresets: unknown;
  fromCache: boolean;
  leaseToken: string | null;
  leaseExpiresAt: Date | null;
  createdAt: Date;
}

interface SimulatedExtractionRow {
  id: string;
  ownerId: string;
  state: string;
  version: number;
  pages: unknown;
  leaseToken: string | null;
  leaseExpiresAt: Date | null;
}

// Tạo giả lập Prisma dùng chung hai bảng sẵn có ai_document_extractions và ai_document_answers (+0 bảng mới).
function createMaterialAiPrismaHarness(): {
  prisma: PrismaService;
  answerRows: Map<string, SimulatedAnswerRow>;
  extractionRows: Map<string, SimulatedExtractionRow>;
} {
  const answerRows = new Map<string, SimulatedAnswerRow>();
  const extractionRows = new Map<string, SimulatedExtractionRow>();
  let seq = 0;

  const prisma = {
    isStartupConnectionEnabled: () => true,
    learningClass: {
      findUnique: () => Promise.resolve({ status: "ACTIVE" }),
    },
    aiDocumentExtraction: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(structuredClone(extractionRows.get(where.id) ?? null)),
      create: ({ data }: { data: Partial<SimulatedExtractionRow> & { id: string; ownerId: string } }) => {
        if (extractionRows.has(data.id)) {
          return Promise.reject(Object.assign(new Error("Duplicate extraction"), { code: "P2002" }));
        }
        const created: SimulatedExtractionRow = {
          id: data.id,
          ownerId: data.ownerId,
          state: data.state ?? "GENERATING",
          version: 1,
          pages: data.pages ?? null,
          leaseToken: data.leaseToken ?? null,
          leaseExpiresAt: data.leaseExpiresAt ?? null,
        };
        extractionRows.set(data.id, created);
        return Promise.resolve(structuredClone(created));
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; version?: number; state?: string; leaseToken?: string | null };
        data: Record<string, unknown>;
      }) => {
        const current = extractionRows.get(where.id);
        if (!current) return Promise.resolve({ count: 0 });
        if (where.version !== undefined && current.version !== where.version) return Promise.resolve({ count: 0 });
        if (where.state !== undefined && current.state !== where.state) return Promise.resolve({ count: 0 });
        if (where.leaseToken !== undefined && current.leaseToken !== where.leaseToken) {
          return Promise.resolve({ count: 0 });
        }
        extractionRows.set(where.id, {
          ...current,
          state: typeof data.state === "string" ? data.state : current.state,
          pages: "pages" in data ? (typeof data.pages === "symbol" ? null : structuredClone(data.pages)) : current.pages,
          leaseToken: "leaseToken" in data ? (data.leaseToken as string | null) : current.leaseToken,
          leaseExpiresAt:
            "leaseExpiresAt" in data ? (data.leaseExpiresAt as Date | null) : current.leaseExpiresAt,
          version: current.version + 1,
        });
        return Promise.resolve({ count: 1 });
      },
    },
    aiDocumentAnswer: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(structuredClone(answerRows.get(where.id) ?? null)),
      findFirst: ({ where }: { where: Record<string, unknown> }) => {
        for (const row of answerRows.values()) {
          if (where.id && row.id !== where.id) continue;
          if (where.ownerId && row.ownerId !== where.ownerId) continue;
          if (where.entryKind && row.entryKind !== where.entryKind) continue;
          return Promise.resolve(structuredClone(row));
        }
        return Promise.resolve(null);
      },
      findMany: ({ where }: { where: Record<string, unknown> }) => {
        const matched = [...answerRows.values()]
          .filter((row) => {
            if (where.ownerId && row.ownerId !== where.ownerId) return false;
            if (where.entryKind && row.entryKind !== where.entryKind) return false;
            if (where.materialId && row.materialId !== where.materialId) return false;
            if (where.sourceVersion !== undefined && row.sourceVersion !== where.sourceVersion) return false;
            if (typeof where.state === "string" && row.state !== where.state) return false;
            return true;
          })
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        return Promise.resolve(structuredClone(matched));
      },
      create: ({ data }: { data: Partial<SimulatedAnswerRow> & { id: string; ownerId?: string | null } }) => {
        if (answerRows.has(data.id)) {
          return Promise.reject(Object.assign(new Error("Duplicate answer"), { code: "P2002" }));
        }
        seq += 1;
        const created: SimulatedAnswerRow = {
          id: data.id,
          ownerId: data.ownerId ?? null,
          isSharedPreset: Boolean(data.isSharedPreset),
          entryKind: data.entryKind ?? "DIRECT_ANSWER",
          materialId: data.materialId ?? null,
          sourceVersion: data.sourceVersion ?? null,
          parentAnswerId: data.parentAnswerId ?? null,
          presetKey: data.presetKey ?? null,
          question: data.question ?? null,
          language: data.language ?? null,
          state: data.state ?? "GENERATING",
          version: 1,
          result: Array.isArray(data.result) || (data.result && typeof data.result === "object")
            ? structuredClone(data.result)
            : null,
          followUpPresets: Array.isArray(data.followUpPresets)
            ? structuredClone(data.followUpPresets)
            : null,
          fromCache: Boolean(data.fromCache),
          leaseToken: data.leaseToken ?? null,
          leaseExpiresAt: data.leaseExpiresAt ?? null,
          createdAt: new Date(1_700_000_000_000 + seq * 1_000),
        };
        answerRows.set(data.id, created);
        return Promise.resolve(structuredClone(created));
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; version?: number; state?: string; leaseToken?: string | null };
        data: Record<string, unknown>;
      }) => {
        const current = answerRows.get(where.id);
        if (!current) return Promise.resolve({ count: 0 });
        if (where.version !== undefined && current.version !== where.version) return Promise.resolve({ count: 0 });
        if (where.state !== undefined && current.state !== where.state) return Promise.resolve({ count: 0 });
        if (where.leaseToken !== undefined && current.leaseToken !== where.leaseToken) {
          return Promise.resolve({ count: 0 });
        }
        const nextResult =
          "result" in data
            ? data.result && typeof data.result === "object" && !("Symbol" in Object(data.result))
              ? structuredClone(data.result)
              : null
            : current.result;
        const nextFollowUps =
          "followUpPresets" in data
            ? Array.isArray(data.followUpPresets)
              ? structuredClone(data.followUpPresets)
              : null
            : current.followUpPresets;
        answerRows.set(where.id, {
          ...current,
          state: typeof data.state === "string" ? data.state : current.state,
          parentAnswerId:
            "parentAnswerId" in data
              ? ((data.parentAnswerId as string | null) ?? null)
              : current.parentAnswerId,
          question: "question" in data ? ((data.question as string | null) ?? null) : current.question,
          result: nextResult,
          followUpPresets: nextFollowUps,
          leaseToken: "leaseToken" in data ? (data.leaseToken as string | null) : current.leaseToken,
          leaseExpiresAt:
            "leaseExpiresAt" in data ? (data.leaseExpiresAt as Date | null) : current.leaseExpiresAt,
          version: current.version + 1,
        });
        return Promise.resolve({ count: 1 });
      },
    },
  } as unknown as PrismaService;

  return { prisma, answerRows, extractionRows };
}

// Khởi tạo đối tượng LearningMaterial mẫu cho các kịch bản kiểm thử hỏi đáp AI.
function buildMaterial(overrides?: Partial<LearningMaterial>): LearningMaterial {
  return {
    id: "mat-pdf-01",
    classId: "class-01",
    ownerId: "usr-instructor",
    name: "Kien-truc-REST.pdf",
    mimeType: "application/pdf",
    sizeBytes: 240_000,
    folder: "Chương 1",
    tags: ["REST"],
    version: 1,
    visibility: "PUBLISHED",
    scope: "CLASS",
    createdAt: "2026-12-08T00:00:00.000Z",
    ...overrides,
  };
}

describe("AiMaterialTutorService - Hỏi đáp tài liệu đa lượt trên bảng ai_document_answers (+0 bảng mới)", () => {
  it("lưu cây câu hỏi mẫu nối tiếp đa lượt vào ai_document_answers, ăn cache 100% giữa các học viên và không rò rỉ sang AiDocumentAnswerStore.list", async () => {
    const { prisma, answerRows } = createMaterialAiPrismaHarness();
    const material = buildMaterial();

    const learning = {
      listMaterials: vi.fn().mockResolvedValue([material]),
      createMaterialAccess: vi.fn().mockResolvedValue({
        url: "/materials/mat-pdf-01/download?expires=999999&signature=ok",
      }),
      readMaterialDownload: vi.fn().mockResolvedValue({
        fileName: material.name,
        mimeType: material.mimeType,
        buffer: Buffer.from("%PDF-1.4 REST architectural constraints"),
      }),
    };

    const ai = {
      resolveTask: vi.fn().mockResolvedValue({ providerId: "gemini", model: "gemini-2.5-flash" }),
      extractDocumentPages: vi.fn().mockResolvedValue([
        { page: 1, text: "REST quy định giao tiếp phi trạng thái (Stateless) giữa client và server." },
        { page: 2, text: "Phương thức PUT thay thế toàn bộ tài nguyên, còn PATCH cập nhật một phần." },
      ]),
      answerMaterialConversation: vi.fn().mockImplementation(
        (input: {
          question: string;
          chunks: Array<{ id: string; page: number; text: string }>;
          history?: Array<{ userPrompt: string; aiReply: string }>;
        }) => {
          const depth = (input.history?.length ?? 0) + 1;
          return Promise.resolve({
            answer: `Giải thích tầng ${depth} cho: ${input.question}`,
            insufficientContext: false,
            citations: [input.chunks[0]!],
            followUpOptions: [
              {
                label: `Đi sâu ràng buộc Stateless (tầng ${depth})`,
                prompt: `Từ giải thích tầng ${depth}, tại sao máy chủ không lưu session của client?`,
              },
              {
                label: `So sánh PUT và PATCH (tầng ${depth})`,
                prompt: `Từ giải thích tầng ${depth}, tài liệu phân biệt PUT với PATCH như thế nào?`,
              },
              {
                label: `Ứng dụng thiết kế URI chuẩn (tầng ${depth})`,
                prompt: `Từ giải thích tầng ${depth}, quy tắc đặt tên endpoint trong tài liệu là gì?`,
              },
            ],
            model: "gemini-2.5-flash",
          });
        },
      ),
    };

    const service = new AiMaterialTutorService(
      learning as unknown as ContentMaterialService,
      ai as unknown as AiProviderService,
      prisma,
      new AiDocumentExtractionStore(prisma),
    );

    // Lượt 1: Học viên A bấm câu hỏi mẫu gốc OVERVIEW_SUMMARY -> OCR 1 lần, gọi AI 1 lần, lưu nút gốc + 3 lựa chọn mẫu nối tiếp.
    const turnA1 = await service.askMaterialTutor(material.id, "learner-a", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY",
    });
    expect(turnA1.turn.fromCache).toBe(false);
    expect(turnA1.turn.citations[0]?.page).toBeGreaterThanOrEqual(1);
    expect(turnA1.turn.followUpPresets.map((item) => item.key)).toEqual([
      "OVERVIEW_SUMMARY.F1",
      "OVERVIEW_SUMMARY.F2",
      "OVERVIEW_SUMMARY.F3",
    ]);
    expect(ai.extractDocumentPages).toHaveBeenCalledTimes(1);
    expect(ai.answerMaterialConversation).toHaveBeenCalledTimes(1);

    // Lượt 2: Học viên A bấm câu hỏi mẫu nối tiếp OVERVIEW_SUMMARY.F2 -> truyền đúng ngữ cảnh lượt 1, không OCR lại!
    const turnA2 = await service.askMaterialTutor(material.id, "learner-a", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY.F2",
    });
    expect(turnA2.turn.fromCache).toBe(false);
    expect(turnA2.turn.presetKey).toBe("OVERVIEW_SUMMARY.F2");
    expect(turnA2.turn.followUpPresets.map((item) => item.key)).toEqual([
      "OVERVIEW_SUMMARY.F2.F1",
      "OVERVIEW_SUMMARY.F2.F2",
      "OVERVIEW_SUMMARY.F2.F3",
    ]);
    expect(ai.extractDocumentPages).toHaveBeenCalledTimes(1);
    expect(ai.answerMaterialConversation).toHaveBeenCalledTimes(2);
    const secondCallInput = ai.answerMaterialConversation.mock.calls[1]?.[0] as
      | { history?: Array<{ userPrompt: string; aiReply: string }> }
      | undefined;
    expect(secondCallInput?.history).toEqual([
      {
        userPrompt: turnA1.turn.userPrompt,
        aiReply: turnA1.turn.aiReply,
      },
    ]);

    // Học viên B (và Giảng viên) bấm cùng nhánh OVERVIEW_SUMMARY -> OVERVIEW_SUMMARY.F2:
    // Trúng cache DB 100%, KHÔNG tải file và KHÔNG gọi AI thêm bất kỳ lần nào!
    learning.readMaterialDownload.mockClear();
    const turnB1 = await service.askMaterialTutor(material.id, "learner-b", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY",
    });
    const turnB2 = await service.askMaterialTutor(material.id, "learner-b", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY.F2",
    });
    expect(turnB1.turn.fromCache).toBe(true);
    expect(turnB1.turn.aiReply).toBe(turnA1.turn.aiReply);
    expect(turnB2.turn.fromCache).toBe(true);
    expect(turnB2.turn.aiReply).toBe(turnA2.turn.aiReply);
    expect(turnB2.turn.followUpPresets).toEqual(turnA2.turn.followUpPresets);
    expect(learning.readMaterialDownload).not.toHaveBeenCalled();
    expect(ai.answerMaterialConversation).toHaveBeenCalledTimes(2);

    // Kiểm tra dữ liệu thực lưu trong ai_document_answers: có đúng 2 bản ghi PRESET_CACHE dùng chung.
    const sharedPresetRows = [...answerRows.values()].filter(
      (row) => row.ownerId === SHARED_MATERIAL_PRESET_OWNER && row.isSharedPreset === true && row.entryKind === "PRESET_CACHE",
    );
    expect(sharedPresetRows).toHaveLength(2);
    expect(sharedPresetRows[1]?.parentAnswerId).toBe(sharedPresetRows[0]?.id);

    // Lịch sử hội thoại của từng học viên tách biệt nhau và khôi phục đủ followUpPresets.
    const stateB = await service.getMaterialTutorState(material.id, "learner-b", "LEARNER");
    expect(stateB.supported).toBe(true);
    expect(stateB.turns).toHaveLength(2);
    expect(stateB.turns[1]?.followUpPresets).toHaveLength(3);

    // Đảm bảo AiDocumentAnswerStore.list (API cũ của giảng viên) không bao giờ bị lẫn các dòng CHAT_TURN hoặc PRESET_CACHE.
    const legacyStore = new AiDocumentAnswerStore(prisma);
    const legacyList = await legacyStore.list({
      ownerId: "learner-b",
      materialId: material.id,
      version: 1,
    });
    expect(legacyList.items).toEqual([]);
  });

  it("hỗ trợ tệp văn bản TXT trực tiếp không tốn OCR, lấy mẫu đoạn đa ngôn ngữ và báo không hỗ trợ với liên kết video ngoài", async () => {
    const txtMaterial = buildMaterial({
      id: "mat-txt-en",
      name: "english-notes.txt",
      mimeType: "text/plain",
      sizeBytes: 1_200,
    });

    const learning = {
      listMaterials: vi.fn().mockResolvedValue([txtMaterial]),
      createMaterialAccess: vi.fn().mockResolvedValue({
        url: "/materials/mat-txt-en/download?expires=999999&signature=ok",
      }),
      readMaterialDownload: vi.fn().mockResolvedValue({
        fileName: txtMaterial.name,
        mimeType: txtMaterial.mimeType,
        buffer: Buffer.from(
          "Binary search requires a sorted array and runs in O(log n) worst-case time complexity.",
          "utf8",
        ),
      }),
    };

    const ai = {
      resolveTask: vi.fn().mockResolvedValue({ providerId: "openai", model: "gpt-4o-mini" }),
      extractDocumentPages: vi.fn(),
      answerMaterialConversation: vi.fn().mockImplementation(
        (input: { chunks: Array<{ id: string; page: number; text: string }> }) =>
          Promise.resolve({
            answer: "Thuật toán tìm kiếm nhị phân yêu cầu mảng đã sắp xếp với độ phức tạp $O(\\log n)$.",
            insufficientContext: false,
            citations: [input.chunks[0]!],
            followUpOptions: [
              {
                label: "Điều kiện tiên quyết của mảng đầu vào",
                prompt: "Điều gì xảy ra nếu áp dụng tìm kiếm nhị phân trên mảng chưa sắp xếp?",
              },
              {
                label: "Giải thích độ phức tạp O(log n)",
                prompt: "Vì sao mỗi bước chia đôi không gian tìm kiếm lại dẫn tới độ phức tạp logarit?",
              },
            ],
            model: "gpt-4o-mini",
          }),
      ),
    };

    const service = new AiMaterialTutorService(
      learning as unknown as ContentMaterialService,
      ai as unknown as AiProviderService,
    );

    // Câu hỏi mẫu tiếng Việt trên tài liệu tiếng Anh vẫn lấy được đoạn trích (nhờ fallback sampling) và không gọi OCR!
    const txtResult = await service.askMaterialTutor(txtMaterial.id, "learner-1", "LEARNER", {
      presetKey: "KEY_CONCEPTS",
    });
    expect(ai.extractDocumentPages).not.toHaveBeenCalled();
    expect(txtResult.turn.insufficientContext).toBe(false);
    expect(txtResult.turn.citations).toHaveLength(1);

    // Liên kết ngoài Google Drive/Facebook trả supported = false và chặn askMaterialTutor rõ ràng.
    const driveLecture = buildMaterial({
      id: "mat-drive",
      name: "Bài giảng lưu trên Drive",
      mimeType: "text/uri-list",
      tags: ["LECTURE", "lecture-url:https://drive.google.com/file/d/1abcDEF/view"],
    });
    learning.listMaterials.mockResolvedValueOnce([driveLecture]);
    const driveState = await service.getMaterialTutorState(driveLecture.id, "learner-1", "LEARNER");
    expect(driveState.supported).toBe(false);
    expect(driveState.unsupportedReason).toContain("Google Drive");

    learning.listMaterials.mockResolvedValueOnce([driveLecture]);
    await expect(
      service.askMaterialTutor(driveLecture.id, "learner-1", "LEARNER", {
        presetKey: "OVERVIEW_SUMMARY",
      }),
    ).rejects.toThrow(BadRequestException);

    // Thu hồi quyền xem tài liệu chặn ngay cả khi nhánh câu hỏi mẫu đã có sẵn trong cache.
    learning.listMaterials.mockResolvedValueOnce([txtMaterial]);
    learning.createMaterialAccess.mockRejectedValueOnce(new ForbiddenException("Đã ẩn học liệu"));
    await expect(
      service.askMaterialTutor(txtMaterial.id, "learner-2", "LEARNER", {
        presetKey: "KEY_CONCEPTS",
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("chuyển thẳng PDF dài 92 trang sang hỏi đáp đa phương thức trực tiếp và tự phục hồi khi trích xuất PDF ngắn gặp lỗi 503/409", async () => {
    const longPdfBuffer = Buffer.from(
      "%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Count 92 /Kids [] >> endobj\n%%EOF",
      "latin1",
    );
    expect(estimatePdfPageCount(longPdfBuffer)).toBe(92);

    const longPdfMaterial = buildMaterial({
      id: "mat-pdf-92p",
      name: "Dac-ta-22-luong-tuan-tu-Wind-Edu",
      mimeType: "application/pdf",
      sizeBytes: longPdfBuffer.length,
    });

    const shortPdfBuffer = Buffer.from(
      "%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Page >> endobj\n%%EOF",
      "latin1",
    );
    expect(estimatePdfPageCount(shortPdfBuffer)).toBe(2);

    const shortPdfMaterial = buildMaterial({
      id: "mat-pdf-short-503",
      name: "Phieu-toan-lop-4.pdf",
      mimeType: "application/pdf",
      sizeBytes: shortPdfBuffer.length,
    });

    const learning = {
      listMaterials: vi.fn().mockImplementation((_role: string, _courseId?: string, _actorId?: string, _limit?: number, targetId?: string) =>
        Promise.resolve(targetId === shortPdfMaterial.id ? [shortPdfMaterial] : [longPdfMaterial]),
      ),
      createMaterialAccess: vi.fn().mockImplementation((matId: string) =>
        Promise.resolve({ url: `/materials/${matId}/download?expires=999999&signature=ok` }),
      ),
      readMaterialDownload: vi.fn().mockImplementation((matId: string) =>
        Promise.resolve(
          matId === shortPdfMaterial.id
            ? { fileName: shortPdfMaterial.name, mimeType: "application/pdf", buffer: shortPdfBuffer }
            : { fileName: longPdfMaterial.name, mimeType: "application/pdf", buffer: longPdfBuffer },
        ),
      ),
    };

    const ai = {
      resolveTask: vi.fn().mockResolvedValue({ providerId: "ai-gemini", model: "gemini-2.5-flash" }),
      extractDocumentPages: vi
        .fn()
        .mockRejectedValueOnce(
          new ServiceUnavailableException("Provider tạm thời không phục vụ khi trích xuất tài liệu Gemini (503)."),
        )
        .mockRejectedValueOnce(new ConflictException("Bản trích xuất trước đang ở trạng thái UNCERTAIN.")),
      answerMaterialConversation: vi.fn(),
      answerDirectDocumentFile: vi.fn().mockResolvedValue({
        answer: "Tài liệu đặc tả 22 luồng tuần tự cốt lõi (UC-01 đến UC-22) chia làm 06 phân hệ nghiệp vụ.",
        insufficientContext: false,
        citations: [
          {
            id: "direct-p1-1",
            page: 1,
            text: "Tổng số phân hệ nghiệp vụ: 06 phân hệ; Tổng số chức năng đặc tả: 22 luồng tuần tự cốt lõi.",
          },
        ],
        followUpOptions: [
          { label: "Danh sách 06 phân hệ nghiệp vụ", prompt: "Tài liệu chia 22 chức năng vào 06 phân hệ nào?" },
          { label: "Cấu trúc kịch bản từng UC", prompt: "Mỗi luồng tuần tự UC được mô tả gồm những thành phần nào?" },
          { label: "Luồng ngoại lệ và hậu điều kiện", prompt: "Các luồng ngoại lệ được quy định ra sao trong tài liệu?" },
        ],
        model: "gemini-2.5-flash",
      }),
    };

    const service = new AiMaterialTutorService(
      learning as unknown as ContentMaterialService,
      ai as unknown as AiProviderService,
    );

    // 1. Tệp PDF 92 trang (>15 trang) đi thẳng qua answerDirectDocumentFile, KHÔNG gọi extractDocumentPages.
    const longRes = await service.askMaterialTutor(longPdfMaterial.id, "learner-1", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY",
    });
    expect(ai.extractDocumentPages).not.toHaveBeenCalled();
    expect(ai.answerDirectDocumentFile).toHaveBeenCalledTimes(1);
    expect(longRes.turn.citations[0]?.page).toBe(1);
    expect(longRes.turn.followUpPresets).toHaveLength(3);

    // 2. Tệp PDF ngắn gặp lỗi 503 (hoặc 409 UNCERTAIN) ở bước OCR tự động chuyển sang answerDirectDocumentFile thay vì ném lỗi ra UI.
    const fallback503 = await service.askMaterialTutor(shortPdfMaterial.id, "learner-1", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY",
    });
    expect(ai.extractDocumentPages).toHaveBeenCalledTimes(1);
    expect(ai.answerDirectDocumentFile).toHaveBeenCalledTimes(2);
    expect(fallback503.turn.aiReply).toContain("22 luồng tuần tự");

    const fallback409 = await service.askMaterialTutor(shortPdfMaterial.id, "learner-1", "LEARNER", {
      message: "Tóm tắt trang bìa tài liệu này giúp em.",
    });
    expect(ai.extractDocumentPages).toHaveBeenCalledTimes(2);
    expect(ai.answerDirectDocumentFile).toHaveBeenCalledTimes(3);
    expect(fallback409.turn.insufficientContext).toBe(false);
  });

  it("hỗ trợ hỏi đáp bài giảng YouTube công khai (không cần tải tệp bytes), slide PowerPoint (.pptx) kèm ghi chú và video .mp4 tải lên", async () => {
    const youtubeLecture = buildMaterial({
      id: "lec-yt-1",
      name: "Bài giảng Đạo hàm hàm hợp",
      mimeType: "text/uri-list",
      tags: ["LECTURE", "lecture-url:https://youtu.be/dQw4w9WgXcQ"],
    });
    expect(extractCanonicalYoutubeWatchUrl(youtubeLecture)).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );

    const zip = new JSZip();
    zip.file(
      "ppt/slides/slide1.xml",
      '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><a:p><a:r><a:t>Chương 1: Khái niệm Đạo hàm &amp; Tiếp tuyến</a:t></a:r></a:p></p:sld>',
    );
    zip.file(
      "ppt/notesSlides/notesSlide1.xml",
      '<?xml version="1.0" encoding="UTF-8"?><p:notes><a:p><a:r><a:t>Nhấn mạnh ý nghĩa hình học hệ số góc tiếp tuyến.</a:t></a:r></a:p></p:notes>',
    );
    zip.file(
      "ppt/slides/slide2.xml",
      '<?xml version="1.0" encoding="UTF-8"?><p:sld><a:p><a:r><a:t>Quy tắc tính đạo hàm hàm hợp (f(u))\' = f\'(u).u\'</a:t></a:r></a:p></p:sld>',
    );
    const pptxBuffer = await zip.generateAsync({ type: "nodebuffer" });
    const extractedSlides = await extractPptxSlides(pptxBuffer);
    expect(extractedSlides).toHaveLength(2);
    expect(extractedSlides[0]?.page).toBe(1);
    expect(extractedSlides[0]?.text).toContain("Khái niệm Đạo hàm & Tiếp tuyến");
    expect(extractedSlides[0]?.text).toContain("Nhấn mạnh ý nghĩa hình học");
    expect(extractedSlides[1]?.page).toBe(2);

    const pptxLecture = buildMaterial({
      id: "lec-pptx-1",
      name: "Slide-dao-ham.pptx",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      sizeBytes: pptxBuffer.length,
      tags: ["LECTURE"],
    });

    const mp4Buffer = Buffer.from("fake-mp4-video-bytes", "utf8");
    const mp4Lecture = buildMaterial({
      id: "lec-mp4-1",
      name: "Video-giai-bai-tap.mp4",
      mimeType: "video/mp4",
      sizeBytes: mp4Buffer.length,
      tags: ["LECTURE"],
    });

    const byId = new Map<string, LearningMaterial>([
      [youtubeLecture.id, youtubeLecture],
      [pptxLecture.id, pptxLecture],
      [mp4Lecture.id, mp4Lecture],
    ]);

    const learning = {
      listMaterials: vi.fn().mockImplementation((_role: string, _q?: string, _actor?: string, _p?: number, targetId?: string) => {
        const hit = targetId ? byId.get(targetId) : undefined;
        return Promise.resolve(hit ? [hit] : []);
      }),
      createMaterialAccess: vi.fn().mockImplementation((matId: string) => {
        if (matId === youtubeLecture.id) {
          return Promise.reject(new Error("Học liệu liên kết không có objectKey trên đĩa"));
        }
        return Promise.resolve({ url: `/materials/${matId}/download?expires=999999&signature=ok` });
      }),
      readMaterialDownload: vi.fn().mockImplementation((matId: string) =>
        Promise.resolve(
          matId === pptxLecture.id
            ? { fileName: pptxLecture.name, mimeType: pptxLecture.mimeType, buffer: pptxBuffer }
            : { fileName: mp4Lecture.name, mimeType: mp4Lecture.mimeType, buffer: mp4Buffer },
        ),
      ),
    };

    const ai = {
      resolveTask: vi.fn().mockResolvedValue({ providerId: "ai-gemini", model: "gemini-2.5-flash" }),
      extractDocumentPages: vi.fn(),
      answerMaterialConversation: vi.fn().mockImplementation(
        (input: { chunks: Array<{ id: string; page: number; text: string }> }) =>
          Promise.resolve({
            answer: "Slide trình bày ý nghĩa hình học của đạo hàm và công thức hàm hợp.",
            insufficientContext: false,
            citations: input.chunks.slice(0, 2),
            followUpOptions: [
              { label: "Ví dụ áp dụng công thức hàm hợp", prompt: "Cho ví dụ áp dụng quy tắc trên Slide 2." },
              { label: "Ý nghĩa hệ số góc tiếp tuyến", prompt: "Giải thích rõ hơn ghi chú về hệ số góc tiếp tuyến." },
              { label: "Các lỗi thường gặp khi đạo hàm", prompt: "Khi tính đạo hàm hàm hợp cần lưu ý điều gì?" },
            ],
            model: "gemini-2.5-flash",
          }),
      ),
      answerDirectDocumentFile: vi.fn().mockResolvedValue({
        answer: "Bài giảng video phân tích quy tắc đạo hàm hàm hợp ở phút [02:15].",
        insufficientContext: false,
        citations: [{ id: "direct-p1-1", page: 1, text: "[02:15] Công thức đạo hàm hàm hợp y' = f'(u).u'(x)." }],
        followUpOptions: [
          { label: "Giải thích ví dụ ở phút 02:15", prompt: "Phân tích kỹ hơn bước biến đổi ở phút 02:15." },
          { label: "Tóm tắt bài tập mẫu trong video", prompt: "Video có đưa ra bài tập mẫu nào không?" },
          { label: "Tổng hợp công thức cần nhớ", prompt: "Liệt kê các công thức xuất hiện trong bài giảng này." },
        ],
        model: "gemini-2.5-flash",
      }),
    };

    const service = new AiMaterialTutorService(
      learning as unknown as ContentMaterialService,
      ai as unknown as AiProviderService,
    );

    // 1. Bài giảng YouTube: supported = true, gọi thẳng answerDirectDocumentFile với youtubeUrl chuẩn hóa, không đụng createMaterialAccess!
    const ytState = await service.getMaterialTutorState(youtubeLecture.id, "learner-1", "LEARNER");
    expect(ytState.supported).toBe(true);
    const ytTurn = await service.askMaterialTutor(youtubeLecture.id, "learner-1", "LEARNER", {
      presetKey: "OVERVIEW_SUMMARY",
    });
    expect(learning.createMaterialAccess).not.toHaveBeenCalled();
    expect(ai.answerDirectDocumentFile).toHaveBeenCalledWith(
      expect.objectContaining({
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }),
    );
    expect(ytTurn.turn.citations[0]?.text).toContain("[02:15]");
    expect(ytTurn.turn.followUpPresets).toHaveLength(3);

    // 2. Bài giảng Slide PPTX: giải nén XML từng slide mà không tốn OCR và trả về trích dẫn Slide.
    const pptxTurn = await service.askMaterialTutor(pptxLecture.id, "learner-1", "LEARNER", {
      presetKey: "KEY_CONCEPTS",
    });
    expect(ai.extractDocumentPages).not.toHaveBeenCalled();
    expect(ai.answerMaterialConversation).toHaveBeenCalledTimes(1);
    expect(pptxTurn.turn.citations.some((cite) => cite.page === 1 || cite.page === 2)).toBe(true);

    // 3. Bài giảng Video MP4 tải lên: chuyển thẳng sang answerDirectDocumentFile với mimeType video/mp4.
    const mp4Turn = await service.askMaterialTutor(mp4Lecture.id, "learner-1", "LEARNER", {
      presetKey: "PRACTICAL_TAKEAWAYS",
    });
    expect(ai.answerDirectDocumentFile).toHaveBeenCalledTimes(2);
    expect(mp4Turn.turn.insufficientContext).toBe(false);
  });

  it("định tuyến riêng tác vụ LECTURE_QA cho bài giảng và áp dụng hạn mức hỏi đáp AI theo từng mục và theo ngày", async () => {
    const system = new SystemService();
    await system.updateSettings(
      {
        aiMaterialQaMaxPerMaterial: 1,
        aiMaterialQaMaxPerDay: 2,
        aiLectureQaMaxPerLecture: 2,
        aiLectureQaMaxPerDay: 2,
      },
      "usr-admin",
    );

    const materialA = buildMaterial({
      id: "mat-quota-a",
      classId: "cls-quota",
      name: "Tai-lieu-A.txt",
      mimeType: "text/plain",
      sizeBytes: 128,
      tags: ["MATERIAL"],
    });
    const lectureA = buildMaterial({
      id: "lec-quota-a",
      classId: "cls-quota",
      name: "Bai-giang-A.txt",
      mimeType: "text/plain",
      sizeBytes: 128,
      tags: ["LECTURE"],
    });
    const lectureB = buildMaterial({
      id: "lec-quota-b",
      classId: "cls-quota",
      name: "Bai-giang-B.txt",
      mimeType: "text/plain",
      sizeBytes: 128,
      tags: ["LECTURE"],
    });

    const byId = new Map<string, LearningMaterial>([
      [materialA.id, materialA],
      [lectureA.id, lectureA],
      [lectureB.id, lectureB],
    ]);

    const learning = {
      listMaterials: vi
        .fn()
        .mockImplementation((_role: string, _q?: string, _actor?: string, _p?: number, targetId?: string) => {
          const found = targetId ? byId.get(targetId) : undefined;
          return Promise.resolve(found ? [found] : []);
        }),
      createMaterialAccess: vi
        .fn()
        .mockResolvedValue({ url: "/materials/preview?expires=9999999999&signature=sig" }),
      readMaterialDownload: vi.fn().mockImplementation((id: string) =>
        Promise.resolve({
          buffer: Buffer.from(`Nội dung học tập của ${id}: định lý cơ bản và ví dụ minh họa.`, "utf8"),
          mimeType: "text/plain",
          fileName: byId.get(id)?.name ?? "file.txt",
        }),
      ),
    } as unknown as ContentMaterialService;

    const resolveTaskMock = vi.fn().mockResolvedValue({ providerId: "prov-doc", model: "doc-model" });
    const resolveLectureQaTaskMock = vi.fn().mockResolvedValue({ providerId: "prov-lec", model: "lec-model" });
    const answerMaterialConversationMock = vi.fn().mockResolvedValue({
      answer: "Câu trả lời bám sát nội dung.",
      insufficientContext: false,
      citations: [{ id: "c1", page: 1, text: "Định lý cơ bản và ví dụ minh họa." }],
      followUpOptions: [],
      model: "mock-model",
    });
    const ai = {
      resolveTask: resolveTaskMock,
      resolveLectureQaTask: resolveLectureQaTaskMock,
      answerMaterialConversation: answerMaterialConversationMock,
    } as unknown as AiProviderService;

    const service = new AiMaterialTutorService(learning, ai, undefined, undefined, system);

    // 1. Tài liệu: giới hạn 1 lượt/tài liệu -> lượt 1 thành công và trả quota còn 0/1, lượt 2 bị chặn ForbiddenException.
    const matState = await service.getMaterialTutorState(materialA.id, "learner-quota", "LEARNER");
    expect(matState.quota).toEqual({
      usedInItem: 0,
      maxPerItem: 1,
      remainingInItem: 1,
      usedToday: 0,
      maxPerDay: 2,
      remainingToday: 2,
    });
    const matTurn1 = await service.askMaterialTutor(materialA.id, "learner-quota", "LEARNER", {
      message: "Tóm tắt ngắn gọn tài liệu A giúp tôi.",
    });
    expect(resolveTaskMock).toHaveBeenCalledWith("DOCUMENT_QA");
    expect(answerMaterialConversationMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ task: "DOCUMENT_QA" }),
    );
    expect(matTurn1.quota?.remainingInItem).toBe(0);
    await expect(
      service.askMaterialTutor(materialA.id, "learner-quota", "LEARNER", {
        message: "Hỏi thêm lượt thứ 2 trên cùng tài liệu A.",
      }),
    ).rejects.toThrow(ForbiddenException);

    // 2. Bài giảng: gọi resolveLectureQaTask + task "LECTURE_QA", tách biệt quota ngày với tài liệu (2 lượt/ngày).
    await service.askMaterialTutor(lectureA.id, "learner-quota", "LEARNER", {
      message: "Tóm tắt bài giảng A.",
    });
    expect(resolveLectureQaTaskMock).toHaveBeenCalled();
    expect(answerMaterialConversationMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ task: "LECTURE_QA" }),
    );
    const lecTurn2 = await service.askMaterialTutor(lectureB.id, "learner-quota", "LEARNER", {
      message: "Tóm tắt bài giảng B.",
    });
    expect(lecTurn2.quota?.usedToday).toBe(2);
    expect(lecTurn2.quota?.remainingToday).toBe(0);

    // Lượt bài giảng thứ 3 trong ngày (trên bài giảng B vẫn còn hạn mức riêng 1/2) bị chặn bởi hạn mức ngày.
    await expect(
      service.askMaterialTutor(lectureB.id, "learner-quota", "LEARNER", {
        message: "Hỏi thêm một câu nữa cho bài giảng B.",
      }),
    ).rejects.toThrow("trong ngày hôm nay");
  });

  it("khôi phục đủ lịch sử hỏi đáp AI đã lưu theo tài khoản sau khi khởi tạo lại service và kể cả khi bài giảng tăng version do cập nhật metadata", async () => {
    const { prisma } = createMaterialAiPrismaHarness();
    const materialV1 = buildMaterial({
      id: "mat-persist-1",
      name: "Bài giảng chương 1.txt",
      mimeType: "text/plain",
      tags: ["LECTURE"],
      version: 1,
      sizeBytes: 256,
    });
    let currentMaterial = materialV1;

    const learning = {
      listMaterials: vi.fn().mockImplementation(() => Promise.resolve([currentMaterial])),
      createMaterialAccess: vi.fn().mockResolvedValue({
        url: "/materials/mat-persist-1/download?expires=999999&signature=ok",
      }),
      readMaterialDownload: vi.fn().mockResolvedValue({
        fileName: materialV1.name,
        mimeType: materialV1.mimeType,
        buffer: Buffer.from("Đạo hàm đo tốc độ biến thiên tức thời của hàm số.", "utf8"),
      }),
    } as unknown as ContentMaterialService;

    const answerMaterialConversation = vi.fn().mockResolvedValue({
      answer: "Đạo hàm biểu diễn tốc độ biến thiên tức thời.",
      insufficientContext: false,
      citations: [{ id: "c1", page: 1, text: "Đạo hàm đo tốc độ biến thiên tức thời." }],
      followUpOptions: [],
      model: "m1",
    });
    const ai = {
      resolveTask: vi.fn().mockResolvedValue({ providerId: "p1", model: "m1" }),
      resolveLectureQaTask: vi.fn().mockResolvedValue({ providerId: "p1", model: "m1" }),
      answerMaterialConversation,
    } as unknown as AiProviderService;

    // Lượt 1: người dùng hỏi trên phiên bản 1, dữ liệu được lưu xuống CSDL.
    const instanceBeforeRestart = new AiMaterialTutorService(
      learning,
      ai,
      prisma,
      new AiDocumentExtractionStore(prisma),
    );
    const customTurn = await instanceBeforeRestart.askMaterialTutor(materialV1.id, "user-persist", "LEARNER", {
      message: "Đạo hàm là gì?",
    });
    expect(customTurn.turn.followUpPresets).toEqual([]);
    expect(answerMaterialConversation).toHaveBeenCalledWith(
      expect.objectContaining({ includeFollowUps: false }),
    );

    // Mô phỏng khởi động lại máy chủ (instance mới, RAM trống) + giảng viên sửa metadata (đính kèm bài tập -> version tăng lên 2).
    currentMaterial = { ...materialV1, version: 2, tags: ["LECTURE", "assignmentId:asg-1"] };
    const instanceAfterRestart = new AiMaterialTutorService(
      learning,
      ai,
      prisma,
      new AiDocumentExtractionStore(prisma),
    );

    const restored = await instanceAfterRestart.getMaterialTutorState(
      materialV1.id,
      "user-persist",
      "LEARNER",
    );
    expect(restored.turns).toHaveLength(1);
    expect(restored.turns[0]?.userPrompt).toBe("Đạo hàm là gì?");
    expect(restored.turns[0]?.aiReply).toBe("Đạo hàm biểu diễn tốc độ biến thiên tức thời.");
    expect(restored.turns[0]?.sourceVersion).toBe(1);

    // Tài khoản khác không thấy lịch sử riêng của user-persist.
    const otherUserState = await instanceAfterRestart.getMaterialTutorState(
      materialV1.id,
      "user-other",
      "LEARNER",
    );
    expect(otherUserState.turns).toHaveLength(0);
  });
});
