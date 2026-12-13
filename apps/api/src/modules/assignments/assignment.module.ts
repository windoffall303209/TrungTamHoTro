import { Module } from "@nestjs/common";
import { AssignmentController } from "./assignment.controller.js";
import { SubmissionController } from "./submissions/submission.controller.js";
import { AssignmentService } from "./assignment.service.js";

/** Quản lý bài tập và tệp bài nộp. */
@Module({
  controllers: [AssignmentController, SubmissionController],
  providers: [AssignmentService],
  exports: [AssignmentService],
})
export class AssignmentModule {}
