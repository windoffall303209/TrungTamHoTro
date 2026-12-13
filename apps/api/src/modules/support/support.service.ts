import { Injectable, Optional } from "@nestjs/common";
import type { Readable } from "node:stream";
import type { PaginatedResult } from "../../shared/pagination/pagination.js";
import type { ByteRange } from "../../infrastructure/storage/http-range-stream.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { MaterialDownload, UploadedMaterialFile } from "../../core/learning/learning.shared.js";
import type { SupportAttachment, SupportTicket, TicketComment } from "../../shared/types/learning.types.js";
import * as support_ops from "./support.operations.js";

/** Phiếu hỗ trợ, trao đổi và tệp bằng chứng. */
@Injectable()
export class SupportService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê tất cả phiếu cho nhân sự hỗ trợ hoặc chỉ phiếu của người gửi. */
  async listTickets(role: string, actorId: string): Promise<SupportTicket[]> {
    return await support_ops.listTickets(this.runtime.context, role, actorId);
  }

  /** Phân trang danh sách phiếu hỗ trợ theo vai trò, trạng thái và từ khóa. */
  async listTicketsPage(
    role: string,
    actorId: string,
    filters: support_ops.SupportTicketPageFilters = {},
  ): Promise<PaginatedResult<SupportTicket>> {
    return await support_ops.listTicketsPage(this.runtime.context, role, actorId, filters);
  }

  /** Validate nội dung, chống phiếu trùng đang mở và tạo SLA theo mức độ nghiêm trọng. */
  async createTicket(
    input: Pick<SupportTicket, "category" | "severity" | "description" | "contextId"> & {
      clientRequestId?: string;
    },
    reporterId: string,
  ): Promise<SupportTicket> {
    return await support_ops.createTicket(this.runtime.context, input, reporterId);
  }

  /** Kiểm tra quyền phiếu, magic bytes/virus rồi lưu tệp bằng chứng và metadata. */
  async addSupportAttachment(
    ticketId: string,
    upload: UploadedMaterialFile,
    role: string,
    uploaderId: string,
  ): Promise<SupportAttachment> {
    return await support_ops.addSupportAttachment(
      this.runtime.context,
      ticketId,
      upload,
      role,
      uploaderId,
    );
  }

  /** Trả bytes bằng chứng cho đúng người gửi hoặc vai trò quản lý hỗ trợ. */
  async readSupportAttachment(
    ticketId: string,
    attachmentId: string,
    role: string,
    actorId: string,
  ): Promise<MaterialDownload> {
    return await support_ops.readSupportAttachment(
      this.runtime.context,
      ticketId,
      attachmentId,
      role,
      actorId,
    );
  }

  /** Mở luồng tải bằng chứng hỗ trợ có hỗ trợ HTTP Range và kiểm chứng checksum. */
  async readSupportAttachmentStream(
    ticketId: string,
    attachmentId: string,
    role: string,
    actorId: string,
    rangeHeader?: string,
  ): Promise<{
    stream: Readable;
    totalSize: number;
    range?: ByteRange;
    fileName: string;
    mimeType: string;
  }> {
    return await support_ops.readSupportAttachmentStream(
      this.runtime.context,
      ticketId,
      attachmentId,
      role,
      actorId,
      rangeHeader,
    );
  }

  /** Cập nhật người phụ trách/trạng thái/kết quả và ghi audit chuyển trạng thái. */
  async updateTicket(
    ticketId: string,
    input: Partial<Pick<SupportTicket, "status" | "assigneeId" | "resolution">> & {
      expectedUpdatedAt?: string;
    },
    actorId: string,
  ): Promise<SupportTicket> {
    return await support_ops.updateTicket(this.runtime.context, ticketId, input, actorId);
  }

  /** Cho đúng người gửi đóng phiếu chưa hoàn tất và ghi mốc đóng. */
  async closeTicketByReporter(ticketId: string, reporterId: string): Promise<SupportTicket> {
    return await support_ops.closeTicketByReporter(this.runtime.context, ticketId, reporterId);
  }

  /** Kiểm tra người gửi hoặc quyền hỗ trợ trước khi trả trao đổi của phiếu. */
  async listTicketComments(
    ticketId: string,
    role: string,
    actorId: string,
  ): Promise<TicketComment[]> {
    return await support_ops.listTicketComments(this.runtime.context, ticketId, role, actorId);
  }

  /** Thêm trao đổi hợp lệ vào phiếu truy cập được và cập nhật thời gian hoạt động. */
  async addTicketComment(
    ticketId: string,
    body: string,
    role: string,
    authorId: string,
  ): Promise<TicketComment> {
    return await support_ops.addTicketComment(
      this.runtime.context,
      ticketId,
      body,
      role,
      authorId,
    );
  }
}
