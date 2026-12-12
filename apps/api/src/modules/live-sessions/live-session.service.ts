import { Injectable, Optional } from "@nestjs/common";
import type { PaginatedResult } from "../../shared/pagination/pagination.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { LiveSession } from "../../shared/types/learning.types.js";
import * as live_sessions_ops from "./live-session.operations.js";
import * as recordings_ops from "./recording.js";

/** Buổi học trực tuyến và bản ghi. */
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

  /** Gắn nguồn bản ghi cho buổi đã hoàn tất và chuyển sang trạng thái xử lý. */
  async attachRecording(
    sessionId: string,
    recordingUrl: string,
    actorId: string,
  ): Promise<LiveSession> {
    return await recordings_ops.attachRecording(
      this.runtime.context,
      sessionId,
      recordingUrl,
      actorId,
    );
  }

  /** Chốt xử lý bản ghi, tính ngày hết hạn hoặc lưu lỗi và thông báo học viên khi sẵn sàng. */
  async completeRecording(
    sessionId: string,
    status: "READY" | "FAILED",
    retentionDays = 90,
    errorMessage: string | undefined,
    actorId: string,
  ): Promise<LiveSession> {
    return await recordings_ops.completeRecording(
      this.runtime.context,
      sessionId,
      status,
      retentionDays,
      errorMessage,
      actorId,
    );
  }

  /** Trả tóm tắt buổi học và khả năng xem bản ghi của học viên. */
  async getSessionSummary(sessionId: string, learnerId: string): Promise<object> {
    return await recordings_ops.getSessionSummary(this.runtime.context, sessionId, learnerId);
  }

  /** Phát URL nội bộ ký theo session, learner và hạn để bảo vệ bản ghi. */
  async createRecordingAccess(
    sessionId: string,
    learnerId: string,
  ): Promise<{ url: string; expiresAt: string }> {
    return await recordings_ops.createRecordingAccess(this.runtime.context, sessionId, learnerId);
  }

  /** Xác minh chữ ký/hạn/quyền học viên rồi mới trả URL provider thực. */
  async resolveRecordingAccess(
    sessionId: string,
    expires: number,
    signature: string,
    learnerId: string,
  ): Promise<{ recordingUrl: string }> {
    return await recordings_ops.resolveRecordingAccess(
      this.runtime.context,
      sessionId,
      expires,
      signature,
      learnerId,
    );
  }
}
