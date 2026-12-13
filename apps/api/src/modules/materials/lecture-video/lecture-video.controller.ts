import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentSession } from "../../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../../core/decorators/require-permissions.decorator.js";
import { MaterialUploadInterceptor } from "../../../core/interceptors/material-upload.interceptor.js";
import { normalizeMultipartFileName } from "../../../infrastructure/storage/file-transfer.js";
import type { AuthenticatedSession } from "../../auth/auth.service.js";
import { assertInstructorMutation } from "../../exams/exam.policy.js";
import { GenerateLectureVideoScriptDto, RenderLectureVideoDto } from "./lecture-video.dto.js";
import { LectureVideoService } from "./lecture-video.service.js";
import type { LectureVideoJobView, LectureVideoScriptResult } from "./lecture-video.types.js";

@ApiTags("Material")
@Controller("instructor/classes/:classId/lecture-videos")
/** API tạo kịch bản và kết xuất video bài giảng AI từ tài liệu tải lên. */
export class LectureVideoController {
  constructor(private readonly lectureVideos: LectureVideoService) {}

  @Post("script")
  @RequirePermissions("material:manage")
  @UseInterceptors(MaterialUploadInterceptor)
  /** Tải lên tài liệu mới hoặc chọn tài liệu có sẵn trong lớp để AI trích xuất và sinh kịch bản slide. */
  async generateScript(
    @Param("classId") classId: string,
    @Body() input: GenerateLectureVideoScriptDto,
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFile() file?: { originalname: string; mimetype: string; size: number; path: string },
  ): Promise<LectureVideoScriptResult> {
    assertInstructorMutation(session);
    const existingMaterialId = input.materialId?.trim();
    if (!file && !existingMaterialId) {
      throw new BadRequestException(
        "Cần tải lên một tệp tài liệu hoặc chọn tài liệu có sẵn trong lớp để tạo kịch bản video bài giảng.",
      );
    }
    if (existingMaterialId && !file) {
      return this.lectureVideos.generateScriptFromExistingMaterial({
        classId,
        actorId: session.user.id,
        roleCode: session.roleCode,
        materialId: existingMaterialId,
        detailLevel: input.detailLevel ?? "CONCISE",
        language: input.language ?? "VI",
      });
    }
    return this.lectureVideos.generateScriptFromDocument({
      classId,
      actorId: session.user.id,
      file: {
        originalName: normalizeMultipartFileName(file!.originalname),
        mimeType: file!.mimetype,
        size: file!.size,
        path: file!.path,
      },
      detailLevel: input.detailLevel ?? "CONCISE",
      language: input.language ?? "VI",
    });
  }

  @Post("render")
  @RequirePermissions("material:manage")
  /** Khởi chạy tác vụ render video MP4 chạy nền từ kịch bản đã duyệt và tự lưu vào bài giảng của lớp. */
  async startRender(
    @Param("classId") classId: string,
    @Body() input: RenderLectureVideoDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<LectureVideoJobView> {
    assertInstructorMutation(session);
    return this.lectureVideos.startRenderJob({
      classId,
      actorId: session.user.id,
      roleCode: session.roleCode,
      title: input.title.trim(),
      slides: input.slides.map((slide) => ({
        heading: slide.heading.trim(),
        formula: (slide.formula ?? "").trim(),
        bullets: (slide.bullets ?? []).map((item) => item.trim()).filter(Boolean),
        narration: slide.narration.trim(),
        ...(slide.visual && slide.visual.type !== "NONE" && (slide.visual.items?.length ?? 0) > 0
          ? {
              visual: {
                type: slide.visual.type,
                title: (slide.visual.title ?? "").trim(),
                items: (slide.visual.items ?? [])
                  .map((item) => ({ label: item.label.trim(), detail: (item.detail ?? "").trim() }))
                  .filter((item) => item.label.length > 0),
              },
            }
          : {}),
        ...(slide.htmlContent?.trim() ? { htmlContent: slide.htmlContent.trim() } : {}),
      })),
      voice: input.voice ?? "vi-VN-HoaiMyNeural",
      theme: input.theme ?? "dark",
      visibility: input.visibility ?? "PUBLISHED",
      attachedAssignmentIds: input.attachedAssignmentIds ?? [],
    });
  }

  @Get("jobs/:jobId")
  @RequirePermissions("material:manage")
  /** Kiểm tra tiến độ và kết quả của tác vụ render video bài giảng. */
  getRenderJobStatus(
    @Param("classId") classId: string,
    @Param("jobId") jobId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): LectureVideoJobView {
    assertInstructorMutation(session);
    return this.lectureVideos.getJobStatus(classId, jobId, session.user.id);
  }
}
