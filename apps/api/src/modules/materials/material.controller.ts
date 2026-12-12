import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Optional,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { rethrowWithRangeHeaders, sendRangedStreamableFile } from "../../infrastructure/storage/http-range-stream.js";
import { ApiTags } from "@nestjs/swagger";
import { parseOptionalQueryString } from "../../shared/pagination/pagination.js";
import { MaterialUploadInterceptor } from "../../core/interceptors/material-upload.interceptor.js";
import { readFileHead } from "../../infrastructure/storage/file-streams.js";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { fileContentDisposition, normalizeMultipartFileName } from "../../infrastructure/storage/file-transfer.js";
import { AskMaterialAiTutorDto } from "../ai/tutors/tutor.dto.js";
import { CreateMaterialDto, UpdateMaterialDto, UploadMaterialDto } from "./material.dto.js";
import type {
  MaterialAccessAction,
  MaterialSearchResult,
  MaterialSummaryBucket,
  UploadedMaterialFile,
} from "../../core/learning/learning.shared.js";
import type { AttachmentDocumentPreview } from "../assignments/assignment.shared.js";
import type { LearningMaterial, MaterialAiTutorAskResult, MaterialAiTutorState } from "../../shared/types/learning.types.js";
import { AiMaterialTutorService } from "../ai/tutors/ai-material-tutor.service.js";
import { isInlineSafeMime, USER_FILE_CSP } from "../../shared/validation/file-signature.js";
import { MaterialService } from "./material.service.js";
import { assertInstructorMutation } from "../exams/exam.policy.js";

@ApiTags("Material")
@Controller()
/** Học liệu và trợ giảng tài liệu. */
export class MaterialController {
  constructor(
    private readonly materials: MaterialService,
    @Optional() private readonly materialTutor?: AiMaterialTutorService,
  ) {}

  @Get("materials") @RequirePermissions("material:view")
  /** Liệt kê học liệu theo vai trò, người dùng và từ khóa. */
  listMaterials(@CurrentSession() session: AuthenticatedSession, @Query("query") query?: string, @Query("page") page?: string): Promise<LearningMaterial[]> { return this.materials.listMaterials(session.roleCode, query, session.user.id, Number(page)); }

  @Get("instructor/material-upload-policy") @RequirePermissions("material:manage")
  @Header("Cache-Control", "no-store")
  /** Trả về chính sách tệp đã áp dụng khi máy chủ nhận học liệu. */
  getMaterialUploadPolicy(): Promise<{ maxFileSizeMb: number; allowedMimeTypes: string[] }> { return this.materials.getMaterialUploadPolicy(); }

  @Get(["learner/materials/summary", "materials/summary"]) @RequirePermissions("material:view")
  /** Tổng hợp nhanh số lượng học liệu theo lớp, thư mục và loại nội dung để hiển thị cây điều hướng. */
  getMaterialSummary(
    @CurrentSession() session: AuthenticatedSession,
    @Query("classId") rawClassId?: string,
  ): Promise<MaterialSummaryBucket[]> {
    const classId = parseOptionalQueryString(rawClassId, "classId", 255);
    return this.materials.getMaterialSummary(session.user.id, session.roleCode, classId);
  }

  @Get(["learner/materials/search", "materials/search"]) @RequirePermissions("material:view")
  /** Tìm học liệu học viên được truy cập với bộ lọc và phân trang đã chuẩn hóa trong service. */
  searchMaterials(
    @CurrentSession() session: AuthenticatedSession,
    @Query("query") query?: string,
    @Query("classId") classId?: string,
    @Query("courseId") courseId?: string,
    @Query("scope") scope?: string,
    @Query("visibility") visibility?: string,
    @Query("aiOnly") aiOnly?: string,
    @Query("folder") folder?: string,
    @Query("folderExact") folderExact?: string,
    @Query("kind") rawKind?: string,
    @Query("mimeType") mimeType?: string,
    @Query("tag") tag?: string,
    @Query("page") rawPage?: string,
    @Query("pageSize") rawPageSize?: string,
  ): Promise<MaterialSearchResult> {
    const normalizedKind = parseOptionalQueryString(rawKind, "kind", 32)?.toLowerCase();
    if (normalizedKind && normalizedKind !== "materials" && normalizedKind !== "lectures") {
      throw new BadRequestException("Tham số kind không hợp lệ.");
    }
    return this.materials.searchAccessibleMaterials(
      {
        query,
        classId,
        courseId,
        scope,
        visibility,
        aiOnly: aiOnly === "true",
        folder,
        folderExact: folderExact === "true",
        kind: normalizedKind as "materials" | "lectures" | undefined,
        mimeType,
        tag,
        page: Number(rawPage),
        pageSize: Number(rawPageSize),
      },
      session.user.id,
      session.roleCode,
    );
  }

  @Post("instructor/classes/:classId/materials") @RequirePermissions("material:manage")
  /** Tạo bài giảng dạng liên kết (không kèm tệp) cho lớp giảng viên; dung lượng do máy chủ tính theo URL. */
  createMaterial(@Param("classId") classId: string, @Body() input: CreateMaterialDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningMaterial> {
    assertInstructorMutation(session);
    return this.materials.createMaterial(classId, { ...input, folder: "Chung" }, undefined, session.user.id, session.roleCode);
  }

  @Post("instructor/classes/:classId/material-uploads") @RequirePermissions("material:manage")
  @UseInterceptors(MaterialUploadInterceptor)
  /** Chuẩn hóa tên/tags của tệp multipart rồi giao service quét virus và lưu object. */
  async uploadMaterial(
    @Param("classId") classId: string,
    @Body() input: UploadMaterialDto,
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFile() file?: { originalname: string; mimetype: string; size: number; path: string },
  ): Promise<LearningMaterial> {
    assertInstructorMutation(session);
    if (!file) throw new BadRequestException("Cần chọn một tệp học liệu.");
    const originalName = normalizeMultipartFileName(file.originalname);
    const upload: UploadedMaterialFile = { originalName, mimeType: file.mimetype, size: file.size, path: file.path, buffer: await readFileHead(file.path) };
    return this.materials.createMaterial(classId, {
      name: originalName,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      folder: "Chung",
      tags: input.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      scope: input.scope,
      visibility: input.visibility,
    }, upload, session.user.id, session.roleCode);
  }

  @Put("instructor/materials/:materialId/file") @RequirePermissions("material:manage")
  @UseInterceptors(MaterialUploadInterceptor)
  /** Tải tệp mới thay thế trực tiếp cho học liệu hiện tại và xóa ngay tệp cũ. */
  async replaceMaterialFile(
    @Param("materialId") materialId: string,
    @Body() input: UploadMaterialDto,
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFile() file?: { originalname: string; mimetype: string; size: number; path: string },
  ): Promise<LearningMaterial> {
    assertInstructorMutation(session);
    if (!file) throw new BadRequestException("Cần chọn tệp thay thế.");
    return this.materials.replaceMaterialFile(materialId, { folder: "Chung", tags: input.tags.split(",").map((tag) => tag.trim()).filter(Boolean) }, { originalName: normalizeMultipartFileName(file.originalname), mimeType: file.mimetype, size: file.size, path: file.path, buffer: await readFileHead(file.path) }, session.user.id);
  }

  @Patch("instructor/materials/:materialId") @RequirePermissions("material:manage")
  /** Cập nhật metadata/khả năng hiển thị của học liệu. */
  updateMaterial(@Param("materialId") materialId: string, @Body() input: UpdateMaterialDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningMaterial> {
    assertInstructorMutation(session);
    return this.materials.updateMaterial(materialId, input, session.user.id, session.roleCode);
  }

  @Delete("instructor/materials/:materialId") @RequirePermissions("material:manage") @HttpCode(204)
  /** Xóa hẳn học liệu cùng tệp lưu trữ theo phân công giảng dạy của lớp. */
  deleteMaterial(@Param("materialId") materialId: string, @CurrentSession() session: AuthenticatedSession): Promise<void> {
    assertInstructorMutation(session);
    return this.materials.deleteMaterial(materialId, session.user.id, session.roleCode);
  }

  @Get("materials/:materialId/access") @RequirePermissions("material:view")
  /** Phát URL ký ngắn hạn cho phiên bản học liệu hiện tại. */
  getMaterialAccess(
    @Param("materialId") materialId: string,
    @CurrentSession() session: AuthenticatedSession,
    @Query("action") rawAction = "DOWNLOAD",
  ): Promise<{ url: string; expiresAt: string }> {
    const action = rawAction === "PREVIEW" ? "PREVIEW" : "DOWNLOAD";
    return this.materials.createMaterialAccess(materialId, session.roleCode, action, session.user.id);
  }

  @Get("materials/:materialId/download") @RequirePermissions("material:view")
  /** Xác minh quyền/chữ ký rồi stream học liệu hiện tại, hỗ trợ HTTP Range (206/416) và hủy luồng khi ngắt kết nối. */
  @Header("Content-Security-Policy", USER_FILE_CSP)
  async downloadMaterial(
    @Param("materialId") materialId: string,
    @Query("expires") expires: string,
    @Query("signature") signature: string,
    @Query("action") rawAction: string,
    @Headers("range") rangeHeader: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<StreamableFile> {
    const action: MaterialAccessAction = rawAction === "PREVIEW" ? "PREVIEW" : "DOWNLOAD";
    try {
      const download = await this.materials.readMaterialDownloadStream(
        materialId,
        Number(expires),
        signature ?? "",
        session.roleCode,
        action,
        session.user.id,
        rangeHeader,
      );
      return sendRangedStreamableFile(req, res, {
        stream: download.stream,
        totalSize: download.totalSize,
        range: download.range,
        fileName: download.fileName,
        mimeType: download.mimeType,
        disposition: fileContentDisposition(action === "PREVIEW" && isInlineSafeMime(download.mimeType) ? "inline" : "attachment", download.fileName),
      });
    } catch (error) {
      rethrowWithRangeHeaders(res, error);
    }
  }

  @Get("materials/:materialId/preview-content") @RequirePermissions("material:view")
  /** Trích xuất nội dung xem trước an toàn (DOCX/DOC/TXT) cho tệp đề hoặc học liệu. */
  previewMaterialContent(
    @Param("materialId") materialId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AttachmentDocumentPreview> {
    return this.materials.readMaterialPreviewContent(materialId, session.roleCode, session.user.id);
  }

  @Get("materials/:materialId/ai-tutor") @RequirePermissions("material:view")
  @Header("Cache-Control", "no-store")
  /** Nạp trạng thái hỗ trợ AI, bộ câu hỏi mẫu gốc và lịch sử hỏi đáp trên tài liệu đang mở. */
  getMaterialAiTutorState(
    @Param("materialId") materialId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<MaterialAiTutorState> {
    if (!this.materialTutor) throw new BadRequestException("Dịch vụ hỏi đáp AI tài liệu chưa được khởi tạo.");
    return this.materialTutor.getMaterialTutorState(materialId, session.user.id, session.roleCode);
  }

  @Post("materials/:materialId/ai-tutor") @RequirePermissions("material:view")
  @Header("Cache-Control", "no-store")
  /** Gửi câu hỏi mẫu (gốc hoặc nối tiếp có cache CSDL) hoặc câu hỏi tự nhập để hỏi đáp kèm trích dẫn trang trên tài liệu. */
  askMaterialAiTutor(
    @Param("materialId") materialId: string,
    @Body() input: AskMaterialAiTutorDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<MaterialAiTutorAskResult> {
    if (!this.materialTutor) throw new BadRequestException("Dịch vụ hỏi đáp AI tài liệu chưa được khởi tạo.");
    return this.materialTutor.askMaterialTutor(materialId, session.user.id, session.roleCode, input);
  }
}
