import { Injectable, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "node:crypto";
import type { Environment } from "../config/environment.js";
import { PrismaService } from "../database/prisma.service.js";
import { AntivirusService } from "../../infrastructure/antivirus/antivirus.service.js";
import { ObjectStorageService } from "../../infrastructure/storage/object-storage.service.js";
import { SystemService } from "../../modules/system/system.service.js";
import type { LearningServiceContext } from "./learning.context.js";
import {
  createDefaultLearningMemoryState,
  createEmptyLearningMemoryState,
  type LearningMemoryState,
} from "./learning-memory-store.js";
import * as access_ops from "./learning-access.js";
import * as analytics_ops from "../../modules/reports/analytics.js";
import * as attempts_ops from "../../modules/exams/attempts/attempt.operations.js";
import * as class_enrollments_ops from "../../modules/classes/class-enrollment.js";
import * as class_lifecycle_ops from "../../modules/classes/class-lifecycle.js";
import * as class_rules_ops from "../../modules/classes/class.policy.js";
import * as content_rules_ops from "../../modules/materials/material.policy.js";
import * as forum_mapping_ops from "../../modules/forum/forum.mapper.js";
import * as file_rules_ops from "../../modules/materials/material-file.policy.js";
import * as forum_rules_ops from "../../modules/forum/forum.policy.js";
import * as grading_ops from "../../modules/grading/exam-grading.js";
import * as lookups_ops from "./learning-lookups.js";
import * as mapping_ops from "./learning-mapping.js";
import * as material_downloads_ops from "../../modules/materials/material-download.js";
import * as materials_ops from "../../modules/materials/material.operations.js";
import * as notification_ops from "../../modules/notifications/notification.operations.js";
import * as providers_ops from "./learning-providers.js";
import * as question_rules_ops from "../../modules/questions/question.policy.js";
import * as questions_ops from "../../modules/questions/question.operations.js";
import * as recordings_ops from "../../modules/live-sessions/recording.js";
import * as report_rules_ops from "../../modules/reports/report.policy.js";
import * as result_mapping_ops from "../../modules/grading/result.mapper.js";
import * as session_mapping_ops from "../../modules/live-sessions/live-session.mapper.js";
import * as storage_ops from "../../modules/materials/material-storage.js";

@Injectable()
/** Cung cấp ngữ cảnh hạ tầng dùng chung (Prisma, storage, antivirus, system) và ranh giới bộ nhớ kiểm thử cho các domain service đào tạo. */
export class LearningRuntimeService {
  private readonly receiptSecret: string;
  readonly memoryState: LearningMemoryState;
  readonly context: LearningServiceContext;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly config?: ConfigService<Environment, true>,
    @Optional() private readonly objectStorage?: ObjectStorageService,
    @Optional() private readonly antivirus?: AntivirusService,
    @Optional() private readonly system?: SystemService,
    @Optional() customMemoryState?: LearningMemoryState,
  ) {
    const configuredSecret = config?.get("AUTH_ENCRYPTION_SECRET", { infer: true })?.trim();
    const nodeEnv = config?.get("NODE_ENV", { infer: true }) ?? process.env.NODE_ENV;
    if (nodeEnv === "production" && !configuredSecret) {
      throw new Error(
        "Cần cấu hình AUTH_ENCRYPTION_SECRET ở môi trường production để ký biên nhận nộp bài.",
      );
    }
    this.receiptSecret = configuredSecret || randomBytes(32).toString("hex");
    // Chỉ nạp fixture mẫu khi chạy kiểm thử không có kết nối DB thật; môi trường DB thật cấp phát trạng thái rỗng.
    const dbActive = Boolean(prisma?.isStartupConnectionEnabled?.());
    this.memoryState =
      customMemoryState ??
      (dbActive ? createEmptyLearningMemoryState() : createDefaultLearningMemoryState());
    this.context = this.buildContext();
  }

  /** Dựng đối tượng LearningServiceContext nối trực tiếp tới các operation và hạ tầng dùng chung. */
  private buildContext(): LearningServiceContext {
    const state = this.memoryState;
    const { prisma, config, objectStorage, antivirus, system, receiptSecret } = this;
    const ctx: LearningServiceContext = {
      get courses() {
        return state.courses;
      },
      get courseVersions() {
        return state.courseVersions;
      },
      get classes() {
        return state.classes;
      },
      get materials() {
        return state.materials;
      },
      get questions() {
        return state.questions;
      },
      get questionImages() {
        return state.questionImages;
      },
      get exams() {
        return state.exams;
      },
      get attempts() {
        return state.attempts;
      },
      get regradeRequests() {
        return state.regradeRequests;
      },
      get topics() {
        return state.topics;
      },
      get posts() {
        return state.posts;
      },
      get notifications() {
        return state.notifications;
      },
      get sessions() {
        return state.sessions;
      },
      get tickets() {
        return state.tickets;
      },
      get ticketComments() {
        return state.ticketComments;
      },
      get supportAttachmentFiles() {
        return state.supportAttachmentFiles;
      },
      get materialFiles() {
        return state.materialFiles;
      },
      get instructorRoles() {
        return state.instructorRoles;
      },
      get prisma() {
        return prisma;
      },
      get config() {
        return config;
      },
      get objectStorage() {
        return objectStorage;
      },
      get antivirus() {
        return antivirus;
      },
      get system() {
        return system;
      },
      enrollLearner: (classId, learnerId, actorId) =>
        class_enrollments_ops.enrollLearner(ctx, classId, learnerId, actorId),
      getClassClosureReadiness: (classId) =>
        class_lifecycle_ops.getClassClosureReadiness(ctx, classId),
      databaseClassClosureReadiness: (database, classId) =>
        class_lifecycle_ops.databaseClassClosureReadiness(ctx, database, classId),
      getMaterialSummary: (actorId, role, classId) =>
        materials_ops.getMaterialSummary(ctx, actorId, role, classId),
      searchAccessibleMaterials: (input, learnerId, role) =>
        materials_ops.searchAccessibleMaterials(ctx, input, learnerId, role),
      resolveMaterialDownload: (materialId, expires, signature, role, action, actorId) =>
        material_downloads_ops.resolveMaterialDownload(
          ctx,
          materialId,
          expires,
          signature,
          role,
          action,
          actorId,
        ),
      createQuestion: (input, authorId) => questions_ops.createQuestion(ctx, input, authorId),
      submitAttempt: (attemptId, learnerId, trigger) =>
        attempts_ops.submitAttempt(ctx, attemptId, learnerId, trigger),
      listLearnerResults: (learnerId) => attempts_ops.listLearnerResults(ctx, learnerId),
      gradeAttempt: (attemptId, score, feedback, correctionReason, graderId, questionScores) =>
        grading_ops.gradeAttempt(
          ctx,
          attemptId,
          score,
          feedback,
          correctionReason,
          graderId,
          questionScores,
        ),
      listNotifications: (recipientId) => notification_ops.listNotifications(ctx, recipientId),
      markNotificationRead: (notificationId, recipientId) =>
        notification_ops.markNotificationRead(ctx, notificationId, recipientId),
      isRecordingAvailable: (session) => recordings_ops.isRecordingAvailable(session),
      database: () => mapping_ops.database(ctx),
      mapCourse: (row) => mapping_ops.mapCourse(ctx, row),
      mapClass: (row) => mapping_ops.mapClass(row),
      mapMaterial: (row) => mapping_ops.mapMaterial(ctx, row),
      mapQuestion: (row) => mapping_ops.mapQuestion(ctx, row),
      getExamAnalytics: (input, actorId) => analytics_ops.getExamAnalytics(ctx, input, actorId),
      cloneQuestion: (item) => question_rules_ops.cloneQuestion(item),
      latestQuestionVersions: (items) => question_rules_ops.latestQuestionVersions(items),
      sameGeneratedQuestion: (existing, generated) =>
        question_rules_ops.sameGeneratedQuestion(existing, generated),
      questionContentHash: (content) => question_rules_ops.questionContentHash(content),
      validateQuestionInput: (input) => question_rules_ops.validateQuestionInput(input),
      validateSubmittedAnswers: (question, answers) =>
        question_rules_ops.validateSubmittedAnswers(question, answers),
      isQuestionAnswerCorrect: (question, submitted) =>
        question_rules_ops.isQuestionAnswerCorrect(question, submitted),
      mapExam: (row) => result_mapping_ops.mapExam(row),
      mapAttempt: (row) => result_mapping_ops.mapAttempt(ctx, row),
      submissionReceipt: (attempt, submittedAt) =>
        result_mapping_ops.submissionReceipt(
          attempt,
          submittedAt,
          receiptSecret,
        ),
      mapRegradeRequest: (row) => result_mapping_ops.mapRegradeRequest(row),
      mapTopic: (row) => forum_mapping_ops.mapTopic(ctx, row),
      mapPost: (row) => forum_mapping_ops.mapPost(row),
      reportingPeriod: (fromInput, toInput) => report_rules_ops.reportingPeriod(fromInput, toInput),
      validateTimezone: (timezone) => report_rules_ops.validateTimezone(timezone),
      percentage: (numerator, denominator) => report_rules_ops.percentage(numerator, denominator),
      latestDate: (values) => report_rules_ops.latestDate(values),
      buildProviderUrls: (provider, token) => providers_ops.buildProviderUrls(provider, token),
      seededOrder: (values, seed) => providers_ops.seededOrder(values, seed),
      resolveExamScoreAllocations: (questionIds, totalScore, allocations) =>
        providers_ops.resolveExamScoreAllocations(questionIds, totalScore, allocations),
      examQuestionScore: (exam, questionId) => providers_ops.examQuestionScore(exam, questionId),
      provisionProviderMeeting: (requested) => providers_ops.provisionProviderMeeting(ctx, requested),
      userIdsForRole: (database, roleCode) => providers_ops.userIdsForRole(database, roleCode),
      notifyClassMembers: (
        database,
        classId,
        type,
        title,
        entityId,
        templateEventCode,
        templateVariables,
      ) =>
        providers_ops.notifyClassMembers(
          ctx,
          database,
          classId,
          type,
          title,
          entityId,
          templateEventCode,
          templateVariables,
        ),
      mapSession: (row) => session_mapping_ops.mapSession(ctx, row),
      mapTicket: (row) => session_mapping_ops.mapTicket(row),
      isLiveProvider: (value) => providers_ops.isLiveProvider(value),
      buildClassClosureReadiness: (status, endAt, counts) =>
        class_rules_ops.buildClassClosureReadiness(status, endAt, counts),
      getDatabaseClass: (database, classId) => class_rules_ops.getDatabaseClass(ctx, database, classId),
      getDatabaseExam: (database, examId) => class_rules_ops.getDatabaseExam(ctx, database, examId),
      getDatabaseAttempt: (database, attemptId) =>
        class_rules_ops.getDatabaseAttempt(ctx, database, attemptId),
      requireUserRole: (database, userId, roleCode, message) =>
        class_rules_ops.requireUserRole(database, userId, roleCode, message),
      getStoragePolicy: (database) => storage_ops.getStoragePolicy(database),
      storeUpload: (classId, materialId, upload, quarantined) =>
        storage_ops.storeUpload(ctx, classId, materialId, upload, quarantined),
      writeStoredFile: (objectKey, buffer) => storage_ops.writeStoredFile(ctx, objectKey, buffer),
      removeStoredFile: (objectKey) => storage_ops.removeStoredFile(ctx, objectKey),
      removeQuestionObjectIfUnreferenced: (objectKey) =>
        storage_ops.removeQuestionObjectIfUnreferenced(ctx, objectKey),
      resolveObjectPath: (objectKey) => storage_ops.resolveObjectPath(ctx, objectKey),
      signMaterialAccess: (materialId, expires, action) =>
        storage_ops.signMaterialAccess(ctx, materialId, expires, action),
      signRecordingAccess: (sessionId, expires, learnerId) =>
        storage_ops.signRecordingAccess(ctx, sessionId, expires, learnerId),
      verifyExpiringSignature: (expectedSignature, expires, signature, message) =>
        storage_ops.verifyExpiringSignature(expectedSignature, expires, signature, message),
      verifyMaterialAccess: (materialId, expires, signature, action) =>
        storage_ops.verifyMaterialAccess(ctx, materialId, expires, signature, action),
      userIdForRole: (role) => access_ops.userIdForRole(role),
      readStoredFile: (objectKey) => access_ops.readStoredFile(ctx, objectKey),
      isMaterialObjectKey: (objectKey) => access_ops.isMaterialObjectKey(objectKey),
      canManageSupport: (role) => access_ops.canManageSupport(role),
      canAccessMemoryMaterial: (material, role, actorId) =>
        access_ops.canAccessMemoryMaterial(ctx, material, role, actorId),
      examAvailability: (exam, attemptCount, active, timestamp) =>
        access_ops.examAvailability(exam, attemptCount, active, timestamp),
      attemptDeadline: (startedAt, durationMinutes, examCloseAt) =>
        access_ops.attemptDeadline(startedAt, durationMinutes, examCloseAt),
      isMemoryAnswerCorrect: (questionId, submitted) =>
        access_ops.isMemoryAnswerCorrect(ctx, questionId, submitted),
      validateForumContent: (value, label) => content_rules_ops.validateForumContent(value, label),
      validateSupportText: (value, label) => content_rules_ops.validateSupportText(ctx, value, label),
      validateSupportUpload: (upload) => content_rules_ops.validateSupportUpload(ctx, upload),
      detectMaliciousUpload: (upload) => file_rules_ops.detectMaliciousUpload(upload),
      validateQuestionImage: (upload) => file_rules_ops.validateQuestionImage(ctx, upload),
      scanUpload: (upload) => file_rules_ops.scanUpload(ctx, upload),
      assertForumClassAccess: (classItem, role, actorId) =>
        forum_rules_ops.assertForumClassAccess(classItem, role, actorId),
      assertMemoryForumClassAccess: (classId, role, actorId) =>
        forum_rules_ops.assertMemoryForumClassAccess(ctx, classId, role, actorId),
      toStringArray: (value) => lookups_ops.toStringArray(value),
      findCourse: (courseId) => lookups_ops.findCourse(ctx, courseId),
      findClass: (classId) => lookups_ops.findClass(ctx, classId),
      findExam: (examId) => lookups_ops.findExam(ctx, examId),
      findAttempt: (attemptId) => lookups_ops.findAttempt(ctx, attemptId),
      findTopic: (topicId) => lookups_ops.findTopic(ctx, topicId),
      findPost: (postId) => lookups_ops.findPost(ctx, postId),
      findSession: (sessionId) => lookups_ops.findSession(ctx, sessionId),
    };
    return ctx;
  }
}

/** Tạo runtime kiểm thử cô lập theo ranh giới in-memory rõ ràng, tránh dùng chung trạng thái giữa các ca test. */
export function createLearningTestRuntime(
  overrides: {
    prisma?: PrismaService;
    config?: ConfigService<Environment, true>;
    objectStorage?: ObjectStorageService;
    antivirus?: AntivirusService;
    system?: SystemService;
    memoryState?: LearningMemoryState;
  } = {},
): LearningRuntimeService {
  return new LearningRuntimeService(
    overrides.prisma,
    overrides.config,
    overrides.objectStorage,
    overrides.antivirus,
    overrides.system,
    overrides.memoryState,
  );
}
