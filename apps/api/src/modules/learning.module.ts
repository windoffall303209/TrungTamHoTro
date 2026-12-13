import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../core/learning/learning-runtime.module.js";
import { CourseModule } from "./courses/course.module.js";
import { ClassModule } from "./classes/class.module.js";
import { MaterialModule } from "./materials/material.module.js";
import { QuestionModule } from "./questions/question.module.js";
import { ExamModule } from "./exams/exam.module.js";
import { GradingModule } from "./grading/grading.module.js";
import { ForumModule } from "./forum/forum.module.js";
import { LiveSessionModule } from "./live-sessions/live-session.module.js";
import { NotificationModule } from "./notifications/notification.module.js";
import { SupportModule } from "./support/support.module.js";
import { ReportModule } from "./reports/report.module.js";
import { AiModule } from "./ai/ai.module.js";
import { SystemModule } from "./system/system.module.js";
import { AssignmentModule } from "./assignments/assignment.module.js";
import { ClassFeedModule } from "./class-feed/class-feed.module.js";
import { LearningService } from "./learning.service.js";

/** Ghép các module đào tạo và giữ điểm gọi chung cho mã sử dụng LearningService. */
@Module({
  imports: [
    LearningRuntimeModule,
    CourseModule,
    ClassModule,
    MaterialModule,
    QuestionModule,
    ExamModule,
    GradingModule,
    ForumModule,
    LiveSessionModule,
    NotificationModule,
    SupportModule,
    ReportModule,
    AiModule,
    SystemModule,
    AssignmentModule,
    ClassFeedModule,
  ],
  providers: [LearningService],
  exports: [
    LearningRuntimeModule,
    CourseModule,
    ClassModule,
    MaterialModule,
    QuestionModule,
    ExamModule,
    GradingModule,
    ForumModule,
    LiveSessionModule,
    NotificationModule,
    SupportModule,
    ReportModule,
    AiModule,
    LearningService,
  ],
})
export class LearningModule {}
