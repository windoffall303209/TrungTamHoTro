import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { readFileHead } from "../../../infrastructure/storage/file-streams.js";
import { fileContentDisposition, normalizeMultipartFileName } from "../../../infrastructure/storage/file-transfer.js";
import { rethrowWithRangeHeaders, sendRangedStreamableFile } from "../../../infrastructure/storage/http-range-stream.js";
import { SubmissionUploadInterceptor } from "../../../core/interceptors/submission-upload.interceptor.js";
import type { AuthenticatedSession } from "../../auth/auth.service.js";
import { CurrentSession } from "../../../core/decorators/current-session.decorator.js";
import { RequireAuthentication, RequirePermissions } from "../../../core/decorators/require-permissions.decorator.js";
import {
  AssignmentService,
  type AssignmentSubmissionView,
  type AttachmentDocumentPreview,
  type UploadedAssignmentFile,
} from "../assignment.service.js";
import { SubmissionRevisionQueryDto, SubmitAssignmentDto } from "./submission.dto.js";
import { USER_FILE_CSP } from "../../../shared/validation/file-signature.js";

/** Nhận bài, quản lý tệp đính kèm và danh sách bài nộp. */
@Controller()
export class SubmissionController {
  constructor(private readonly academic: AssignmentService) {}

  @Post("learner/assignments/:assignmentId/submissions")
  @RequirePermissions("exam:view")
  @UseInterceptors(SubmissionUploadInterceptor)
  /** Nộp nội dung và tệp bài tập qua thư mục tạm trên đĩa, chỉ đọc phần đầu để kiểm tra chữ ký tệp. */
  async submitAssignment(
    @Param("assignmentId") assignmentId: string,
    @Body() input: SubmitAssignmentDto,
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      mimetype: string;
      size: number;
      buffer?: Buffer;
      path?: string;
    }> = [],
  ): Promise<AssignmentSubmissionView> {
    return this.academic.submitAssignment(
      assignmentId,
      input.content,
      session,
      await this.uploads(files),
      input.expectedRevision,
      input.keepAttachmentIds,
    );
  }

  @Post("learner/assignment-submissions/:submissionId/attachments")
  @RequirePermissions("exam:view")
  @UseInterceptors(SubmissionUploadInterceptor)
  /** Bổ sung tệp vào bài nộp qua đĩa tạm (không đệm toàn tệp trong RAM). */
  async addAttachments(
    @Param("submissionId") submissionId: string,
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      mimetype: string;
      size: number;
      buffer?: Buffer;
      path?: string;
    }> = [],
  ): Promise<AssignmentSubmissionView> {
    return this.academic.addSubmissionAttachments(
      submissionId,
      await this.uploads(files),
      session,
    );
  }

  @Delete(
    "learner/assignment-submissions/:submissionId/attachments/:attachmentId",
  )
  @RequirePermissions("exam:view")
  /** Xóa một tệp đính kèm và để service dọn object lưu trữ. */
  removeAttachment(
    @Param("submissionId") submissionId: string,
    @Param("attachmentId") attachmentId: string,
    @Query() query: SubmissionRevisionQueryDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentSubmissionView> {
    return this.academic.removeSubmissionAttachment(
      submissionId,
      attachmentId,
      query.expectedRevision,
      session,
    );
  }

  @Get("assignment-submissions/:submissionId/attachments/:attachmentId")
  @RequireAuthentication()
  @Header("Content-Security-Policy", USER_FILE_CSP)
  /** Stream tệp bài nộp có hỗ trợ HTTP Range (206/416) và hủy luồng khi client ngắt kết nối. */
  async readAttachment(
    @Param("submissionId") submissionId: string,
    @Param("attachmentId") attachmentId: string,
    @Query("action") action: string,
    @Headers("range") rangeHeader: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<StreamableFile> {
    try {
      const file = await this.academic.readSubmissionAttachmentStream(
        submissionId,
        attachmentId,
        session,
        rangeHeader,
      );
      const preview =
        action === "preview" &&
        (file.mimeType === "application/pdf" ||
          file.mimeType.startsWith("image/"));
      return sendRangedStreamableFile(req, res, {
        stream: file.stream,
        totalSize: file.totalSize,
        range: file.range,
        fileName: file.fileName,
        mimeType: file.mimeType,
        disposition: fileContentDisposition(preview ? "inline" : "attachment", file.fileName),
      });
    } catch (error) {
      rethrowWithRangeHeaders(res, error);
    }
  }

  @Get("assignment-submissions/:submissionId/attachments/:attachmentId/preview-content")
  @RequireAuthentication()
  /** Trích xuất nội dung xem trước an toàn (HTML/text) cho tệp DOCX/DOC/TXT của bài nộp. */
  previewAttachmentContent(
    @Param("submissionId") submissionId: string,
    @Param("attachmentId") attachmentId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AttachmentDocumentPreview> {
    return this.academic.previewSubmissionAttachment(
      submissionId,
      attachmentId,
      session,
    );
  }

  @Get("instructor/assignments/:assignmentId/submissions")
  @RequirePermissions("class:view")
  /** Liệt kê bài nộp cho người có quyền giảng dạy bài tập. */
  submissions(
    @Param("assignmentId") assignmentId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentSubmissionView[]> {
    return this.academic.listSubmissions(assignmentId, session);
  }

  /** Chuẩn hóa tên multipart và chỉ nạp 8 KB đầu khi tệp đã ghi ra đĩa tạm, tránh đệm toàn tệp vào RAM. */
  private async uploads(
    files: Array<{
      originalname: string;
      mimetype: string;
      size: number;
      buffer?: Buffer;
      path?: string;
    }>,
  ): Promise<UploadedAssignmentFile[]> {
    const normalized: UploadedAssignmentFile[] = [];
    for (const file of files) {
      if (file.path) {
        normalized.push({
          originalName: normalizeMultipartFileName(file.originalname),
          mimeType: file.mimetype,
          size: file.size,
          path: file.path,
          buffer: await readFileHead(file.path),
        });
      } else if (file.buffer) {
        normalized.push({
          originalName: normalizeMultipartFileName(file.originalname),
          mimeType: file.mimetype,
          size: file.size,
          buffer: file.buffer,
        });
      } else {
        throw new BadRequestException("Không đọc được dữ liệu tệp tải lên.");
      }
    }
    return normalized;
  }
}
