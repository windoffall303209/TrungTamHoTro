import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../core/learning/learning-runtime.module.js";
import { ClassModule } from "./classes/class.module.js";
import { MaterialModule } from "./materials/material.module.js";
import { QuestionModule } from "./questions/question.module.js";
import { ExamModule } from "./exams/exam.module.js";
import { GradingModule } from "./grading/grading.module.js";
import { LiveSessionModule } from "./live-sessions/live-session.module.js";
import { NotificationModule } from "./notifications/notification.module.js";
import { AiModule } from "./ai/ai.module.js";
import { SystemModule } from "./system/system.module.js";
import { AssignmentModule } from "./assignments/assignment.module.js";
import { ClassFeedModule } from "./class-feed/class-feed.module.js";

/** Đăng ký các module nghiệp vụ đang phục vụ lớp học. */
@Module({
  imports: [
    LearningRuntimeModule,
    ClassModule,
    MaterialModule,
    QuestionModule,
    ExamModule,
    GradingModule,
    LiveSessionModule,
    NotificationModule,
    AiModule,
    SystemModule,
    AssignmentModule,
    ClassFeedModule,
  ],
  exports: [
    LearningRuntimeModule,
    ClassModule,
    MaterialModule,
    QuestionModule,
    ExamModule,
    GradingModule,
    LiveSessionModule,
    NotificationModule,
    AiModule,
  ],
})
export class LearningModule {}
