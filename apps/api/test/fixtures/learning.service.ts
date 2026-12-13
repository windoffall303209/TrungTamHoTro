import { LearningRuntimeService } from "../../src/core/learning/learning-runtime.service.js";
import { ClassService } from "../../src/modules/classes/class.service.js";
import { MaterialService } from "../../src/modules/materials/material.service.js";
import { QuestionService } from "../../src/modules/questions/question.service.js";
import { ExamService } from "../../src/modules/exams/exam.service.js";
import { GradingService } from "../../src/modules/grading/grading.service.js";
import { LiveSessionService } from "../../src/modules/live-sessions/live-session.service.js";
import { NotificationService } from "../../src/modules/notifications/notification.service.js";
import { Injectable, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../../src/core/config/environment.js";
import { PrismaService } from "../../src/core/database/prisma.service.js";
import { AntivirusService } from "../../src/infrastructure/antivirus/antivirus.service.js";
import { ObjectStorageService } from "../../src/infrastructure/storage/object-storage.service.js";
import { SystemService } from "../../src/modules/system/system.service.js";

/** Dùng chung một runtime cho các kiểm thử đi qua nhiều nghiệp vụ. */
@Injectable()
export class LearningService {
  // Lớp học, giảng viên, học viên và danh bạ
  readonly listClasses: ClassService["listClasses"];
  readonly listClassesPage: ClassService["listClassesPage"];
  readonly createClass: ClassService["createClass"];
  readonly assignInstructor: ClassService["assignInstructor"];
  readonly transferPrimaryInstructor: ClassService["transferPrimaryInstructor"];
  readonly removeInstructor: ClassService["removeInstructor"];
  readonly enrollLearner: ClassService["enrollLearner"];
  readonly importEnrollments: ClassService["importEnrollments"];
  readonly removeEnrollment: ClassService["removeEnrollment"];
  readonly getClassRoster: ClassService["getClassRoster"];
  readonly activateClass: ClassService["activateClass"];
  readonly getClassClosureReadiness: ClassService["getClassClosureReadiness"];
  readonly closeClass: ClassService["closeClass"];
  readonly reopenClass: ClassService["reopenClass"];
  readonly listInstructorClassLearners: ClassService["listInstructorClassLearners"];

  // Học liệu và tệp
  readonly listMaterials: MaterialService["listMaterials"];
  readonly getMaterialSummary: MaterialService["getMaterialSummary"];
  readonly searchAccessibleMaterials: MaterialService["searchAccessibleMaterials"];
  readonly createMaterial: MaterialService["createMaterial"];
  readonly createMaterialAccess: MaterialService["createMaterialAccess"];
  readonly readMaterialDownload: MaterialService["readMaterialDownload"];
  readonly updateMaterial: MaterialService["updateMaterial"];
  readonly deleteMaterial: MaterialService["deleteMaterial"];
  readonly replaceMaterialFile: MaterialService["replaceMaterialFile"];

  // Ngân hàng câu hỏi và ảnh đính kèm
  readonly listQuestions: QuestionService["listQuestions"];
  readonly listQuestionsPage: QuestionService["listQuestionsPage"];
  readonly getQuestionSummary: QuestionService["getQuestionSummary"];
  readonly createQuestion: QuestionService["createQuestion"];
  readonly updateQuestion: QuestionService["updateQuestion"];
  readonly uploadQuestionImage: QuestionService["uploadQuestionImage"];
  readonly removeQuestionImage: QuestionService["removeQuestionImage"];
  readonly readQuestionImage: QuestionService["readQuestionImage"];
  readonly importQuestions: QuestionService["importQuestions"];

  // Đề thi và lượt làm bài
  readonly listExams: ExamService["listExams"];
  readonly listExamPage: ExamService["listExamPage"];
  readonly listLearnerExamSummaries: ExamService["listLearnerExamSummaries"];
  readonly getExamQuestions: ExamService["getExamQuestions"];
  readonly getInstructorExamPreview: ExamService["getInstructorExamPreview"];
  readonly getReviewerExamPreview: ExamService["getReviewerExamPreview"];
  readonly createExam: ExamService["createExam"];
  readonly updateExam: ExamService["updateExam"];
  readonly editExamQuestion: ExamService["editExamQuestion"];
  readonly submitExamForReview: ExamService["submitExamForReview"];
  readonly startAttempt: ExamService["startAttempt"];
  readonly saveAnswer: ExamService["saveAnswer"];
  readonly submitAttemptWithAnswers: ExamService["submitAttemptWithAnswers"];
  readonly submitAttempt: ExamService["submitAttempt"];
  readonly reconcileExpiredAttempts: ExamService["reconcileExpiredAttempts"];
  readonly getAttempt: ExamService["getAttempt"];
  readonly listLearnerResults: ExamService["listLearnerResults"];
  readonly getLearnerResult: ExamService["getLearnerResult"];
  readonly getExamGenerationContext: ExamService["getExamGenerationContext"];
  readonly getGeneratedExamByRequest: ExamService["getGeneratedExamByRequest"];
  readonly createGeneratedExam: ExamService["createGeneratedExam"];

  // Chấm điểm và phúc khảo bài thi
  readonly requestRegrade: GradingService["requestRegrade"];
  readonly releaseRegrade: GradingService["releaseRegrade"];
  readonly claimRegrade: GradingService["claimRegrade"];
  readonly resolveRegrade: GradingService["resolveRegrade"];
  readonly listAttempts: GradingService["listAttempts"];
  readonly getAttemptReview: GradingService["getAttemptReview"];
  readonly gradeAttempt: GradingService["gradeAttempt"];

  // Buổi học trực tuyến và bản ghi
  readonly listSessions: LiveSessionService["listSessions"];
  readonly listSessionsPage: LiveSessionService["listSessionsPage"];
  readonly createSession: LiveSessionService["createSession"];
  readonly updateSession: LiveSessionService["updateSession"];
  readonly cancelSession: LiveSessionService["cancelSession"];
  readonly transitionSession: LiveSessionService["transitionSession"];
  readonly joinSession: LiveSessionService["joinSession"];
  readonly attachRecording: LiveSessionService["attachRecording"];
  readonly completeRecording: LiveSessionService["completeRecording"];
  readonly getSessionSummary: LiveSessionService["getSessionSummary"];
  readonly createRecordingAccess: LiveSessionService["createRecordingAccess"];
  readonly resolveRecordingAccess: LiveSessionService["resolveRecordingAccess"];

  // Thông báo của người dùng
  readonly listNotifications: NotificationService["listNotifications"];
  readonly markNotificationRead: NotificationService["markNotificationRead"];
  readonly listRoleNotifications: NotificationService["listRoleNotifications"];

  /** Dùng chung một runtime khi khởi tạo thủ công và giữ đúng this của từng service. */
  constructor(
    @Optional() prisma?: PrismaService,
    @Optional() config?: ConfigService<Environment, true>,
    @Optional() objectStorage?: ObjectStorageService,
    @Optional() antivirus?: AntivirusService,
    @Optional() system?: SystemService,
    @Optional() runtime?: LearningRuntimeService,
  ) {
    const sharedRuntime = runtime ?? new LearningRuntimeService(prisma, config, objectStorage, antivirus, system);

    const classes = new ClassService(sharedRuntime);
    this.listClasses = classes.listClasses.bind(classes);
    this.listClassesPage = classes.listClassesPage.bind(classes);
    this.createClass = classes.createClass.bind(classes);
    this.assignInstructor = classes.assignInstructor.bind(classes);
    this.transferPrimaryInstructor = classes.transferPrimaryInstructor.bind(classes);
    this.removeInstructor = classes.removeInstructor.bind(classes);
    this.enrollLearner = classes.enrollLearner.bind(classes);
    this.importEnrollments = classes.importEnrollments.bind(classes);
    this.removeEnrollment = classes.removeEnrollment.bind(classes);
    this.getClassRoster = classes.getClassRoster.bind(classes);
    this.activateClass = classes.activateClass.bind(classes);
    this.getClassClosureReadiness = classes.getClassClosureReadiness.bind(classes);
    this.closeClass = classes.closeClass.bind(classes);
    this.reopenClass = classes.reopenClass.bind(classes);
    this.listInstructorClassLearners = classes.listInstructorClassLearners.bind(classes);

    const material = new MaterialService(sharedRuntime);
    this.listMaterials = material.listMaterials.bind(material);
    this.getMaterialSummary = material.getMaterialSummary.bind(material);
    this.searchAccessibleMaterials = material.searchAccessibleMaterials.bind(material);
    this.createMaterial = material.createMaterial.bind(material);
    this.createMaterialAccess = material.createMaterialAccess.bind(material);
    this.readMaterialDownload = material.readMaterialDownload.bind(material);
    this.updateMaterial = material.updateMaterial.bind(material);
    this.deleteMaterial = material.deleteMaterial.bind(material);
    this.replaceMaterialFile = material.replaceMaterialFile.bind(material);

    const question = new QuestionService(sharedRuntime);
    this.listQuestions = question.listQuestions.bind(question);
    this.listQuestionsPage = question.listQuestionsPage.bind(question);
    this.getQuestionSummary = question.getQuestionSummary.bind(question);
    this.createQuestion = question.createQuestion.bind(question);
    this.updateQuestion = question.updateQuestion.bind(question);
    this.uploadQuestionImage = question.uploadQuestionImage.bind(question);
    this.removeQuestionImage = question.removeQuestionImage.bind(question);
    this.readQuestionImage = question.readQuestionImage.bind(question);
    this.importQuestions = question.importQuestions.bind(question);

    const exam = new ExamService(sharedRuntime);
    this.listExams = exam.listExams.bind(exam);
    this.listExamPage = exam.listExamPage.bind(exam);
    this.listLearnerExamSummaries = exam.listLearnerExamSummaries.bind(exam);
    this.getExamQuestions = exam.getExamQuestions.bind(exam);
    this.getInstructorExamPreview = exam.getInstructorExamPreview.bind(exam);
    this.getReviewerExamPreview = exam.getReviewerExamPreview.bind(exam);
    this.createExam = exam.createExam.bind(exam);
    this.updateExam = exam.updateExam.bind(exam);
    this.editExamQuestion = exam.editExamQuestion.bind(exam);
    this.submitExamForReview = exam.submitExamForReview.bind(exam);
    this.startAttempt = exam.startAttempt.bind(exam);
    this.saveAnswer = exam.saveAnswer.bind(exam);
    this.submitAttemptWithAnswers = exam.submitAttemptWithAnswers.bind(exam);
    this.submitAttempt = exam.submitAttempt.bind(exam);
    this.reconcileExpiredAttempts = exam.reconcileExpiredAttempts.bind(exam);
    this.getAttempt = exam.getAttempt.bind(exam);
    this.listLearnerResults = exam.listLearnerResults.bind(exam);
    this.getLearnerResult = exam.getLearnerResult.bind(exam);
    this.getExamGenerationContext = exam.getExamGenerationContext.bind(exam);
    this.getGeneratedExamByRequest = exam.getGeneratedExamByRequest.bind(exam);
    this.createGeneratedExam = exam.createGeneratedExam.bind(exam);

    const grading = new GradingService(sharedRuntime);
    this.requestRegrade = grading.requestRegrade.bind(grading);
    this.releaseRegrade = grading.releaseRegrade.bind(grading);
    this.claimRegrade = grading.claimRegrade.bind(grading);
    this.resolveRegrade = grading.resolveRegrade.bind(grading);
    this.listAttempts = grading.listAttempts.bind(grading);
    this.getAttemptReview = grading.getAttemptReview.bind(grading);
    this.gradeAttempt = grading.gradeAttempt.bind(grading);

    const liveSession = new LiveSessionService(sharedRuntime);
    this.listSessions = liveSession.listSessions.bind(liveSession);
    this.listSessionsPage = liveSession.listSessionsPage.bind(liveSession);
    this.createSession = liveSession.createSession.bind(liveSession);
    this.updateSession = liveSession.updateSession.bind(liveSession);
    this.cancelSession = liveSession.cancelSession.bind(liveSession);
    this.transitionSession = liveSession.transitionSession.bind(liveSession);
    this.joinSession = liveSession.joinSession.bind(liveSession);
    this.attachRecording = liveSession.attachRecording.bind(liveSession);
    this.completeRecording = liveSession.completeRecording.bind(liveSession);
    this.getSessionSummary = liveSession.getSessionSummary.bind(liveSession);
    this.createRecordingAccess = liveSession.createRecordingAccess.bind(liveSession);
    this.resolveRecordingAccess = liveSession.resolveRecordingAccess.bind(liveSession);

    const notification = new NotificationService(sharedRuntime);
    this.listNotifications = notification.listNotifications.bind(notification);
    this.markNotificationRead = notification.markNotificationRead.bind(notification);
    this.listRoleNotifications = notification.listRoleNotifications.bind(notification);
  }
}
