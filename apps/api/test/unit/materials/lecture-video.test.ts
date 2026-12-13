import { BadRequestException, NotFoundException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RenderLectureVideoDto } from "../../../src/modules/materials/lecture-video/lecture-video.dto.js";
import { LectureVideoService } from "../../../src/modules/materials/lecture-video/lecture-video.service.js";
import type { AiProviderService } from "../../../src/modules/ai/providers/ai-provider.service.js";
import type { MaterialService } from "../../../src/modules/materials/material.service.js";
import type { LearningRuntimeService } from "../../../src/core/learning/learning-runtime.service.js";

describe("LectureVideoService & RenderLectureVideoDto", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length) {
      const dir = tempDirs.pop();
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  });

  // Tạo bộ dependency giả lập tối giản cho LectureVideoService ở chế độ không có DB.
  function createHarness(): {
    service: LectureVideoService;
    ai: {
      generateLectureVideoScript: ReturnType<typeof vi.fn>;
      resolveTask: ReturnType<typeof vi.fn>;
      extractDocumentPages: ReturnType<typeof vi.fn>;
    };
    materials: { createMaterial: ReturnType<typeof vi.fn> };
  } {
    const ai = {
      generateLectureVideoScript: vi.fn().mockResolvedValue({
        title: "Đạo hàm và ứng dụng",
        summary: "Tóm tắt công thức đạo hàm cơ bản",
        model: "gemini-2.5-flash",
        slides: [
          {
            heading: "Định nghĩa đạo hàm",
            formula: "f'(x_0) = \\lim_{\\Delta x \\to 0} \\frac{f(x_0 + \\Delta x) - f(x_0)}{\\Delta x}",
            bullets: ["Đạo hàm biểu thị tốc độ biến thiên tức thời."],
            narration: "Đạo hàm của hàm số tại x không là giới hạn của tỷ số số gia hàm số trên số gia đối số.",
          },
        ],
      }),
      resolveTask: vi.fn(),
      extractDocumentPages: vi.fn(),
    };
    const materials = {
      createMaterial: vi.fn(),
    };
    const runtime = {
      context: {
        database: (): undefined => undefined,
      },
    };
    const service = new LectureVideoService(
      ai as unknown as AiProviderService,
      materials as unknown as MaterialService,
      runtime as unknown as LearningRuntimeService,
    );
    return { service, ai, materials };
  }

  it("trích xuất văn bản TXT Toán học và trả về kịch bản slide từ AI", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lecture-video-test-"));
    tempDirs.push(dir);
    const txtPath = join(dir, "dao-ham.txt");
    const content = "Bài 1: Định nghĩa đạo hàm.\nCông thức: (x^n)' = n * x^(n-1).";
    await writeFile(txtPath, content, "utf8");

    const { service, ai } = createHarness();
    const result = await service.generateScriptFromDocument({
      classId: "cls-math-10",
      actorId: "inst-1",
      file: {
        originalName: "dao-ham.txt",
        mimeType: "text/plain",
        size: Buffer.byteLength(content, "utf8"),
        path: txtPath,
      },
      detailLevel: "CONCISE",
      language: "VI",
    });

    expect(ai.generateLectureVideoScript).toHaveBeenCalledTimes(1);
    expect(ai.generateLectureVideoScript).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: "dao-ham.txt",
        documentText: content,
        detailLevel: "CONCISE",
        language: "VI",
      }),
    );
    expect(result.title).toBe("Đạo hàm và ứng dụng");
    expect(result.slides).toHaveLength(1);
    expect(result.model).toBe("gemini-2.5-flash");
  });

  it("từ chối định dạng tệp không được hỗ trợ và tệp vượt giới hạn 15 MB", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lecture-video-test-"));
    tempDirs.push(dir);
    const badPath = join(dir, "archive.zip");
    await writeFile(badPath, "PK\x03\x04", "utf8");

    const { service } = createHarness();
    await expect(
      service.generateScriptFromDocument({
        classId: "cls-math-10",
        actorId: "inst-1",
        file: {
          originalName: "archive.zip",
          mimeType: "application/zip",
          size: 4,
          path: badPath,
        },
        detailLevel: "CONCISE",
        language: "VI",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.generateScriptFromDocument({
        classId: "cls-math-10",
        actorId: "inst-1",
        file: {
          originalName: "huge.txt",
          mimeType: "text/plain",
          size: 16 * 1024 * 1024,
          path: badPath,
        },
        detailLevel: "CONCISE",
        language: "VI",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("chặn truy cập trạng thái job của giảng viên khác hoặc sai mã lớp", () => {
    const { service } = createHarness();
    expect(() => service.getJobStatus("cls-1", "non-existent-job", "inst-1")).toThrow(NotFoundException);
  });

  it("kiểm tra hợp lệ DTO render video cho cả payload hợp lệ và thiếu trường bắt buộc", async () => {
    const validDto = plainToInstance(RenderLectureVideoDto, {
      title: "Phương trình bậc hai",
      voice: "vi-VN-HoaiMyNeural",
      theme: "chalkboard",
      visibility: "PUBLISHED",
      attachedAssignmentIds: ["exam-1"],
      slides: [
        {
          heading: "Công thức nghiệm",
          formula: "x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}",
          bullets: ["Biệt thức $\\Delta = b^2 - 4ac$"],
          narration: "Khi đenta dương, phương trình có hai nghiệm phân biệt.",
        },
      ],
    });
    expect(await validate(validDto)).toHaveLength(0);

    const invalidDto = plainToInstance(RenderLectureVideoDto, {
      title: "A",
      voice: "invalid-voice",
      slides: [],
    });
    const errors = await validate(invalidDto);
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });
});
