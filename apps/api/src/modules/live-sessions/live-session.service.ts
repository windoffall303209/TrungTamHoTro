import { Injectable, Optional } from "@nestjs/common";
import type { PaginatedResult } from "../../shared/pagination/pagination.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { LiveSession } from "../../shared/types/learning.types.js";
import * as live_sessions_ops from "./live-session.operations.js";

/** Quản lý lịch và trạng thái buổi học trực tuyến. */
@Injectable()
export class LiveSessionService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê buổi trực tuyến theo quan hệ lớp và trạng thái truy cập của vai trò. */
  async listSessions(role: string, actorId: string): Promise<LiveSession[]> {
    return await live_sessions_ops.listSessions(this.runtime.context, role, actorId);
  }

  /** Phân trang buổi học trực tuyến theo lớp, trạng thái và khoảng thời gian trên DB. */
  async listSessionsPage(
    role: string,
    actorId: string,
    filters: live_sessions_ops.LiveSessionPageFilters = {},
  ): Promise<PaginatedResult<LiveSession>> {
    return await live_sessions_ops.listSessionsPage(this.runtime.context, role, actorId, filters);
  }

  /** Validate lịch/quyền lớp, lưu link Google Meet hoặc cấp phòng từ provider có fallback. */
  async createSession(
    classId: string,
    input: Pick<LiveSession, "title" | "startsAt" | "endsAt" | "provider"> & {
      meetingUrl?: string;
    },
    actorId: string,
    actorRole: string,
  ): Promise<LiveSession> {
    return await live_sessions_ops.createSession(
      this.runtime.context,
      classId,
      input,
      actorId,
      actorRole,
    );
  }

  /** Cập nhật lịch và liên kết phòng họp trước khi buổi học diễn ra và lưu lý do audit. */
  async updateSession(
    sessionId: string,
    input: Pick<LiveSession, "title" | "startsAt" | "endsAt" | "provider"> & {
      reason?: string;
      meetingUrl?: string;
    },
    actorId: string,
    actorRole: string,
  ): Promise<LiveSession> {
    return await live_sessions_ops.updateSession(
      this.runtime.context,
      sessionId,
      input,
      actorId,
      actorRole,
    );
  }

  /** Hủy buổi chưa hoàn tất, ghi lý do và gửi thông báo tới lớp. */
  async cancelSession(
    sessionId: string,
    reason: string | undefined,
    actorId: string,
    actorRole: string,
  ): Promise<LiveSession> {
    return await live_sessions_ops.cancelSession(
      this.runtime.context,
      sessionId,
      reason,
      actorId,
      actorRole,
    );
  }

  /** Kiểm soát chuyển trạng thái buổi học và cập nhật mốc vận hành liên quan. */
  async transitionSession(
    sessionId: string,
    status: LiveSession["status"],
    actorId: string,
  ): Promise<LiveSession> {
    return await live_sessions_ops.transitionSession(
      this.runtime.context,
      sessionId,
      status,
      actorId,
    );
  }

  /** Xác minh ghi danh/quyền lớp/cửa sổ tham dự và trả URL phòng họp hợp lệ. */
  async joinSession(
    sessionId: string,
    actorId: string,
    actorRole: string,
  ): Promise<{ attendeeUrl: string; joinedAt: string }> {
    return await live_sessions_ops.joinSession(
      this.runtime.context,
      sessionId,
      actorId,
      actorRole,
    );
  }
}
