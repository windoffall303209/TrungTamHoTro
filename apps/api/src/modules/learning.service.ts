import { LearningRuntimeService } from "../core/learning/learning-runtime.service.js";
import { CourseService } from "./courses/course.service.js";
import { ClassService } from "./classes/class.service.js";
import { MaterialService } from "./materials/material.service.js";
import { QuestionService } from "./questions/question.service.js";
import { ExamService } from "./exams/exam.service.js";
import { GradingService } from "./grading/grading.service.js";
import { ReportService } from "./reports/report.service.js";
import { ForumService } from "./forum/forum.service.js";
import { LiveSessionService } from "./live-sessions/live-session.service.js";
import { NotificationService } from "./notifications/notification.service.js";
import { SupportService } from "./support/support.service.js";
import { Injectable, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../core/config/environment.js";
import { PrismaService } from "../core/database/prisma.service.js";
import { AntivirusService } from "../infrastructure/antivirus/antivirus.service.js";
import { ObjectStorageService } from "../infrastructure/storage/object-storage.service.js";
import { SystemService } from "./system/system.service.js";
export * from "../core/learning/learning.shared.js";
export type { ForumPostPageResult } from "./forum/forum.operations.js";

/** Giữ API gọi chung cho mã cũ. Mỗi nghiệp vụ lấy kiểu và cách xử lý từ service phụ trách. */
@Injectable()
export class LearningService {
  // Khóa học và phiên bản chương trình
  readonly listCourses: CourseService["listCourses"];
  readonly listCoursesPage: CourseService["listCoursesPage"];
  readonly createCourse: CourseService["createCourse"];
  readonly updateCourse: CourseService["updateCourse"];
  readonly listCourseVersions: CourseService["listCourseVersions"];
  readonly publishCourse: CourseService["publishCourse"];
  readonly archiveCourse: CourseService["archiveCourse"];

  // Lớp học, giảng viên, học viên và danh bạ
  readonly listClasses: ClassService["listClasses"];
  readonly getClassById: ClassService["getClassById"];
  readonly listClassesPage: ClassService["listClassesPage"];
  readonly getClassCapabilities: ClassService["getClassCapabilities"];
  readonly createClass: ClassService["createClass"];
  readonly updateClass: ClassService["updateClass"];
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
  readonly searchDirectory: ClassService["searchDirectory"];

  // Học liệu và tệp
  readonly listMaterials: MaterialService["listMaterials"];
  readonly getMaterialSummary: MaterialService["getMaterialSummary"];
  readonly searchAccessibleMaterials: MaterialService["searchAccessibleMaterials"];
  readonly createMaterial: MaterialService["createMaterial"];
  readonly createMaterialAccess: MaterialService["createMaterialAccess"];
  readonly readMaterialDownload: MaterialService["readMaterialDownload"];
  readonly readMaterialDownloadStream: MaterialService["readMaterialDownloadStream"];
  readonly readMaterialPreviewContent: MaterialService["readMaterialPreviewContent"];
  readonly updateMaterial: MaterialService["updateMaterial"];
  readonly deleteMaterial: MaterialService["deleteMaterial"];
  readonly replaceMaterialFile: MaterialService["replaceMaterialFile"];
  readonly getMaterialUploadPolicy: MaterialService["getMaterialUploadPolicy"];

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
  readonly listRegradeRequests: GradingService["listRegradeRequests"];
  readonly releaseRegrade: GradingService["releaseRegrade"];
  readonly claimRegrade: GradingService["claimRegrade"];
  readonly resolveRegrade: GradingService["resolveRegrade"];
  readonly listAttempts: GradingService["listAttempts"];
  readonly getAttemptReview: GradingService["getAttemptReview"];
  readonly gradeAttempt: GradingService["gradeAttempt"];

  // Thống kê và xuất báo cáo đề thi
  readonly getExamAnalytics: ReportService["getExamAnalytics"];
  readonly exportExamAnalytics: ReportService["exportExamAnalytics"];

  // Chủ đề và bài viết của diễn đàn
  readonly listTopics: ForumService["listTopics"];
  readonly listTopicsPage: ForumService["listTopicsPage"];
  readonly createTopic: ForumService["createTopic"];
  readonly moderateTopic: ForumService["moderateTopic"];
  readonly listPosts: ForumService["listPosts"];
  readonly listPostsPage: ForumService["listPostsPage"];
  readonly createPost: ForumService["createPost"];
  readonly updatePost: ForumService["updatePost"];
  readonly deletePost: ForumService["deletePost"];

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
  readonly markAllNotificationsRead: NotificationService["markAllNotificationsRead"];
  readonly markNotificationRead: NotificationService["markNotificationRead"];
  readonly listRoleNotifications: NotificationService["listRoleNotifications"];
  readonly markRoleNotificationRead: NotificationService["markRoleNotificationRead"];

  // Phiếu hỗ trợ, trao đổi và tệp bằng chứng
  readonly listTickets: SupportService["listTickets"];
  readonly listTicketsPage: SupportService["listTicketsPage"];
  readonly createTicket: SupportService["createTicket"];
  readonly addSupportAttachment: SupportService["addSupportAttachment"];
  readonly readSupportAttachment: SupportService["readSupportAttachment"];
  readonly readSupportAttachmentStream: SupportService["readSupportAttachmentStream"];
  readonly updateTicket: SupportService["updateTicket"];
  readonly closeTicketByReporter: SupportService["closeTicketByReporter"];
  readonly listTicketComments: SupportService["listTicketComments"];
  readonly addTicketComment: SupportService["addTicketComment"];

  /** Dùng chung một runtime khi khởi tạo thủ công và giữ đúng this của từng service. */
  constructor(
    @Optional() prisma?: PrismaService,
    @Optional() config?: ConfigService<Environment, true>,
    @Optional() objectStorage?: ObjectStorageService,
    @Optional() antivirus?: AntivirusService,
    @Optional() system?: SystemService,
    @Optional() runtime?: LearningRuntimeService,
    @Optional() courseService?: CourseService,
    @Optional() classService?: ClassService,
    @Optional() materialService?: MaterialService,
    @Optional() questionService?: QuestionService,
    @Optional() examService?: ExamService,
    @Optional() gradingService?: GradingService,
    @Optional() reportService?: ReportService,
    @Optional() forumService?: ForumService,
    @Optional() liveSessionService?: LiveSessionService,
    @Optional() notificationService?: NotificationService,
    @Optional() supportService?: SupportService,
  ) {
    const sharedRuntime = runtime ?? new LearningRuntimeService(prisma, config, objectStorage, antivirus, system);

    const course = courseService ?? new CourseService(sharedRuntime);
    this.listCourses = course.listCourses.bind(course);
    this.listCoursesPage = course.listCoursesPage.bind(course);
    this.createCourse = course.createCourse.bind(course);
    this.updateCourse = course.updateCourse.bind(course);
    this.listCourseVersions = course.listCourseVersions.bind(course);
    this.publishCourse = course.publishCourse.bind(course);
    this.archiveCourse = course.archiveCourse.bind(course);

    const classes = classService ?? new ClassService(sharedRuntime);
    this.listClasses = classes.listClasses.bind(classes);
    this.getClassById = classes.getClassById.bind(classes);
    this.listClassesPage = classes.listClassesPage.bind(classes);
    this.getClassCapabilities = classes.getClassCapabilities.bind(classes);
    this.createClass = classes.createClass.bind(classes);
    this.updateClass = classes.updateClass.bind(classes);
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
    this.searchDirectory = classes.searchDirectory.bind(classes);

    const material = materialService ?? new MaterialService(sharedRuntime);
    this.listMaterials = material.listMaterials.bind(material);
    this.getMaterialSummary = material.getMaterialSummary.bind(material);
    this.searchAccessibleMaterials = material.searchAccessibleMaterials.bind(material);
    this.createMaterial = material.createMaterial.bind(material);
    this.createMaterialAccess = material.createMaterialAccess.bind(material);
    this.readMaterialDownload = material.readMaterialDownload.bind(material);
    this.readMaterialDownloadStream = material.readMaterialDownloadStream.bind(material);
    this.readMaterialPreviewContent = material.readMaterialPreviewContent.bind(material);
    this.updateMaterial = material.updateMaterial.bind(material);
    this.deleteMaterial = material.deleteMaterial.bind(material);
    this.replaceMaterialFile = material.replaceMaterialFile.bind(material);
    this.getMaterialUploadPolicy = material.getMaterialUploadPolicy.bind(material);

    const question = questionService ?? new QuestionService(sharedRuntime);
    this.listQuestions = question.listQuestions.bind(question);
    this.listQuestionsPage = question.listQuestionsPage.bind(question);
    this.getQuestionSummary = question.getQuestionSummary.bind(question);
    this.createQuestion = question.createQuestion.bind(question);
    this.updateQuestion = question.updateQuestion.bind(question);
    this.uploadQuestionImage = question.uploadQuestionImage.bind(question);
    this.removeQuestionImage = question.removeQuestionImage.bind(question);
    this.readQuestionImage = question.readQuestionImage.bind(question);
    this.importQuestions = question.importQuestions.bind(question);

    const exam = examService ?? new ExamService(sharedRuntime);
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

    const grading = gradingService ?? new GradingService(sharedRuntime);
    this.requestRegrade = grading.requestRegrade.bind(grading);
    this.listRegradeRequests = grading.listRegradeRequests.bind(grading);
    this.releaseRegrade = grading.releaseRegrade.bind(grading);
    this.claimRegrade = grading.claimRegrade.bind(grading);
    this.resolveRegrade = grading.resolveRegrade.bind(grading);
    this.listAttempts = grading.listAttempts.bind(grading);
    this.getAttemptReview = grading.getAttemptReview.bind(grading);
    this.gradeAttempt = grading.gradeAttempt.bind(grading);

    const report = reportService ?? new ReportService(sharedRuntime);
    this.getExamAnalytics = report.getExamAnalytics.bind(report);
    this.exportExamAnalytics = report.exportExamAnalytics.bind(report);

    const forum = forumService ?? new ForumService(sharedRuntime);
    this.listTopics = forum.listTopics.bind(forum);
    this.listTopicsPage = forum.listTopicsPage.bind(forum);
    this.createTopic = forum.createTopic.bind(forum);
    this.moderateTopic = forum.moderateTopic.bind(forum);
    this.listPosts = forum.listPosts.bind(forum);
    this.listPostsPage = forum.listPostsPage.bind(forum);
    this.createPost = forum.createPost.bind(forum);
    this.updatePost = forum.updatePost.bind(forum);
    this.deletePost = forum.deletePost.bind(forum);

    const liveSession = liveSessionService ?? new LiveSessionService(sharedRuntime);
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

    const notification = notificationService ?? new NotificationService(sharedRuntime);
    this.listNotifications = notification.listNotifications.bind(notification);
    this.markAllNotificationsRead = notification.markAllNotificationsRead.bind(notification);
    this.markNotificationRead = notification.markNotificationRead.bind(notification);
    this.listRoleNotifications = notification.listRoleNotifications.bind(notification);
    this.markRoleNotificationRead = notification.markRoleNotificationRead.bind(notification);

    const support = supportService ?? new SupportService(sharedRuntime);
    this.listTickets = support.listTickets.bind(support);
    this.listTicketsPage = support.listTicketsPage.bind(support);
    this.createTicket = support.createTicket.bind(support);
    this.addSupportAttachment = support.addSupportAttachment.bind(support);
    this.readSupportAttachment = support.readSupportAttachment.bind(support);
    this.readSupportAttachmentStream = support.readSupportAttachmentStream.bind(support);
    this.updateTicket = support.updateTicket.bind(support);
    this.closeTicketByReporter = support.closeTicketByReporter.bind(support);
    this.listTicketComments = support.listTicketComments.bind(support);
    this.addTicketComment = support.addTicketComment.bind(support);
  }
}
