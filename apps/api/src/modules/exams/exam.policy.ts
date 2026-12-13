import { ForbiddenException } from "@nestjs/common";
import type { AuthenticatedSession } from "../auth/auth.service.js";

/** Chặn mọi thao tác tạo, sửa, xuất bản và AI trên câu hỏi/đề thi đối với vai trò chỉ xem. */
export function assertInstructorMutation(session: AuthenticatedSession): void {
  if (session.roleCode !== "INSTRUCTOR") throw new ForbiddenException("Chỉ giảng viên được thao tác câu hỏi và đề thi.");
}
