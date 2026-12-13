import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { parseOptionalQueryString, parsePageQuery, type PaginatedResult } from "../../shared/pagination/pagination.js";
import { type AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { CancelSessionDto, CreateSessionDto, TransitionSessionDto, UpdateSessionDto } from "./live-session.dto.js";
import type { LiveSession } from "../../shared/types/learning.types.js";
import { LiveSessionService } from "./live-session.service.js";

@ApiTags("LiveSession")
@Controller()
/** Lịch học và tham gia buổi học. */
export class LiveSessionController {
  constructor(
    private readonly learning: LiveSessionService,
  ) {}

  @Get("sessions") @RequirePermissions("session:view")
  /** Liệt kê buổi học trực tuyến theo vai trò và quan hệ lớp. */
  listSessions(@CurrentSession() session: AuthenticatedSession): Promise<LiveSession[]> { return this.learning.listSessions(session.roleCode, session.user.id); }

  @Get("sessions/page") @RequirePermissions("session:view")
  /** Phân trang danh sách buổi học trực tuyến theo lớp, trạng thái và khoảng thời gian. */
  listSessionsPage(
    @Query() raw: Record<string, unknown>,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<PaginatedResult<LiveSession>> {
    const { page, pageSize } = parsePageQuery(raw, { pageSize: 10, maxPageSize: 100 });
    const rawStatus = parseOptionalQueryString(raw.status, "status", 64)?.toUpperCase();
    if (rawStatus && !["SCHEDULED", "LIVE", "COMPLETED", "CANCELLED"].includes(rawStatus)) {
      throw new BadRequestException("Tham số status không hợp lệ.");
    }
    return this.learning.listSessionsPage(session.roleCode, session.user.id, {
      classId: parseOptionalQueryString(raw.classId, "classId", 191),
      status: rawStatus as LiveSession["status"] | undefined,
      query: parseOptionalQueryString(raw.query, "query", 255),
      from: parseOptionalQueryString(raw.from, "from", 64),
      to: parseOptionalQueryString(raw.to, "to", 64),
      page,
      pageSize,
    });
  }

  @Post("instructor/classes/:classId/sessions") @RequirePermissions("session:manage")
  /** Lên lịch buổi học cho lớp giảng viên phụ trách. */
  createSession(@Param("classId") classId: string, @Body() input: CreateSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.createSession(classId, input, session.user.id, session.roleCode); }

  @Patch("instructor/sessions/:sessionId") @RequirePermissions("session:manage")
  /** Cập nhật lịch và liên kết phòng họp cho buổi học của lớp giảng viên phụ trách. */
  updateInstructorSession(@Param("sessionId") sessionId: string, @Body() input: UpdateSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.updateSession(sessionId, input, session.user.id, session.roleCode); }

  @Post("instructor/sessions/:sessionId/cancel") @RequirePermissions("session:manage")
  /** Hủy buổi học chưa diễn ra của lớp giảng viên phụ trách. */
  cancelInstructorSession(@Param("sessionId") sessionId: string, @Body() input: CancelSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.cancelSession(sessionId, input.reason, session.user.id, session.roleCode); }

  @Post("manager/classes/:classId/sessions") @RequirePermissions("class:manage")
  /** Lên lịch buổi học từ khu vực quản lý trung tâm. */
  createManagerSession(@Param("classId") classId: string, @Body() input: CreateSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.createSession(classId, input, session.user.id, session.roleCode); }

  @Patch("manager/sessions/:sessionId") @RequirePermissions("class:manage")
  /** Cập nhật lịch/phòng họp của buổi học từ khu vực quản lý. */
  updateManagerSession(@Param("sessionId") sessionId: string, @Body() input: UpdateSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.updateSession(sessionId, input, session.user.id, session.roleCode); }

  @Post("manager/sessions/:sessionId/cancel") @RequirePermissions("class:manage")
  /** Hủy buổi học với lý do được lưu cho vận hành/audit. */
  cancelManagerSession(@Param("sessionId") sessionId: string, @Body() input: CancelSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.cancelSession(sessionId, input.reason, session.user.id, session.roleCode); }

  @Patch("instructor/sessions/:sessionId/status") @RequirePermissions("session:manage")
  /** Chuyển trạng thái buổi học theo vòng đời LIVE/COMPLETED/CANCELLED. */
  transitionSession(@Param("sessionId") sessionId: string, @Body() input: TransitionSessionDto, @CurrentSession() session: AuthenticatedSession): Promise<LiveSession> { return this.learning.transitionSession(sessionId, input.status, session.user.id); }

  @Post("sessions/:sessionId/join") @RequirePermissions("session:view")
  /** Xác minh quyền tham dự theo vai trò (giảng viên, quản lý, học viên) và trả URL phòng họp. */
  joinRoleSession(@Param("sessionId") sessionId: string, @CurrentSession() session: AuthenticatedSession): Promise<object> { return this.learning.joinSession(sessionId, session.user.id, session.roleCode); }

  @Post("learner/sessions/:sessionId/join") @RequirePermissions("session:view")
  /** Kiểm tra quyền thành viên lớp và trạng thái buổi học để cấp liên kết vào phòng học trực tuyến cho học viên. */
  joinSession(@Param("sessionId") sessionId: string, @CurrentSession() session: AuthenticatedSession): Promise<object> { return this.learning.joinSession(sessionId, session.user.id, session.roleCode); }
}
