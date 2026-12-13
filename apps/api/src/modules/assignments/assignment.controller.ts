import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequireAuthentication, RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { AssignmentService, type AssignmentView } from "./assignment.service.js";
import {
  AcademicQueryDto,
  CloseAssignmentDto,
  AssignmentVisibilityDto,
  WorkVersionDto,
  CreateAssignmentDto,
  ExtendAssignmentDto,
  UpdateAssignmentDto,
} from "./assignment.dto.js";

/** Quản lý bài tập, thời hạn và trạng thái hiển thị của bài tập hoặc đề thi. */
@Controller()
export class AssignmentController {
  constructor(private readonly academic: AssignmentService) {}

  @Get("academic/assignments")
  @RequireAuthentication()
  /** Liệt kê bài tập trong các lớp người dùng được phép truy cập. */
  assignments(
    @Query() query: AcademicQueryDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentView[]> {
    return this.academic.listAssignments(session, query.classId);
  }

  @Post("instructor/classes/:classId/assignments")
  @RequirePermissions("exam:manage")
  /** Tạo bản nháp bài tập sau khi service kiểm tra quyền giảng dạy lớp. */
  createAssignment(
    @Param("classId") classId: string,
    @Body() input: CreateAssignmentDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentView> {
    return this.academic.createAssignment(classId, input, session);
  }

  @Patch("instructor/assignments/:assignmentId")
  @RequirePermissions("exam:manage")
  /** Sửa bài tập nháp với expectedVersion. */
  updateAssignment(
    @Param("assignmentId") assignmentId: string,
    @Body() input: UpdateAssignmentDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentView> {
    return this.academic.updateAssignment(assignmentId, input, session);
  }

  /** Thay đổi trạng thái ẩn/hiện bài tập độc lập với hạn nộp và tiến độ nộp bài. */
  @Patch("instructor/assignments/:assignmentId/visibility")
  @RequirePermissions("exam:manage")
  changeVisibility(
    @Param("assignmentId") id: string,
    @Body() input: AssignmentVisibilityDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ hidden: boolean; version: number }> {
    return this.academic.changeVisibility(id, input.hidden, input.expectedVersion, session);
  }

  /** Bật/tắt hiển thị đề thi của lớp mà không làm thay đổi trạng thái phát hành. */
  @Patch("instructor/exams/:id/visibility")
  @RequirePermissions("exam:manage")
  examVisibility(
    @Param("id") id: string,
    @Body() input: AssignmentVisibilityDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ hidden: boolean; version: number }> {
    return this.academic.changeVisibility(id, input.hidden, input.expectedVersion, session, "EXAM");
  }

  /** Xóa đề thi đã chọn theo đúng phiên bản kỳ vọng của giảng viên. */
  @Delete("instructor/exams/:id") @HttpCode(204) @RequirePermissions("exam:manage")
  deleteExam(@Param("id") id: string, @Body() input: WorkVersionDto, @CurrentSession() session: AuthenticatedSession): Promise<void> {
    return this.academic.deleteClassWork("EXAM", id, input.expectedVersion, session);
  }

  /** Xóa bài tập tự luận đã chọn cùng các bài nộp liên quan. */
  @Delete("instructor/assignments/:id") @HttpCode(204) @RequirePermissions("exam:manage")
  deleteAssignment(@Param("id") id: string, @Body() input: WorkVersionDto, @CurrentSession() session: AuthenticatedSession): Promise<void> {
    return this.academic.deleteClassWork("ASSIGNMENT", id, input.expectedVersion, session);
  }

  @Patch("instructor/assignments/:assignmentId/extend")
  @RequirePermissions("exam:manage")
  /** Gia hạn bài đã công bố và phát thông báo thay đổi. */
  extendAssignment(
    @Param("assignmentId") assignmentId: string,
    @Body() input: ExtendAssignmentDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentView> {
    return this.academic.extendAssignment(
      assignmentId,
      input.dueAt,
      input.reason,
      input.expectedVersion,
      session,
    );
  }

  @Post("instructor/assignments/:assignmentId/close")
  @RequirePermissions("exam:manage")
  /** Đóng bài sớm với lý do bắt buộc. */
  closeAssignment(
    @Param("assignmentId") assignmentId: string,
    @Body() input: CloseAssignmentDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentView> {
    return this.academic.closeAssignment(
      assignmentId,
      input.reason,
      input.expectedVersion,
      session,
    );
  }

  @Post("instructor/assignments/:assignmentId/publish")
  @RequirePermissions("exam:manage")
  /** Công bố bài tập để học viên có thể xem và nộp bài. */
  publishAssignment(
    @Param("assignmentId") assignmentId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentView> {
    return this.academic.publishAssignment(assignmentId, session);
  }
}
