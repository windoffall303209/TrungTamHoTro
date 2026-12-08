/** Các view model đào tạo mà trang web nhận từ API, tách khỏi cấu trúc lưu trữ nội bộ. */
type PublishStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface Course {
  id: string;
  code: string;
  name: string;
  description: string;
  grade?: number;
  subject?: string;
  outcomes: string[];
  status: PublishStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}
export interface CourseVersionSnapshot {
  id: string;
  courseId: string;
  version: number;
  name: string;
  description: string;
  grade?: number;
  subject?: string;
  outcomes: string[];
  publishedBy: string;
  publishedAt: string;
}

export interface LearningClass {
  id: string;
  courseId: string;
  courseVersion: number;
  code: string;
  name: string;
  term: string;
  grade?: number;
  subject?: string;
  startAt: string;
  endAt: string;
  capacity: number;
  timezone: string;
  allowLateEnrollment: boolean;
  allowPeerGradeViewing?: boolean;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  instructorIds: string[];
  learnerIds: string[];
  closeReason?: string;
  archivePolicy?: string;
  closedAt?: string;
  archivedAt?: string;
}
export interface ClassCapabilities {
  classId: string;
  relationship: "ADMIN" | "MANAGER" | "INSTRUCTOR" | "LEARNER" | "NONE";
  classStatus: LearningClass["status"];
  actions: Record<"view" | "manageRoster" | "manageContent" | "submitWork" | "grade" | "postForum" | "joinLive" | "chat", { allowed: boolean; reason?: string }>;
}
export interface ClassClosureReadiness {
  eligible: boolean;
  blockers: string[];
  openExams: number;
  inProgressAttempts: number;
  pendingGrades: number;
  openAssignments: number;
  pendingAssignmentGrades: number;
  openRegrades: number;
  activeSessions: number;
}
export type InstructorRole = "PRIMARY" | "CO_INSTRUCTOR";
interface ClassInstructorAssignment {
  instructorId: string;
  role: InstructorRole;
  assignedAt: string;
}
export interface ClassRoster {
  classId: string;
  instructors: Array<
    ClassInstructorAssignment & { displayName?: string; email?: string | null }
  >;
  enrollments: Array<{
    learnerId: string;
    displayName?: string;
    email?: string | null;
    status: "ACTIVE" | "CANCELLED";
    source: string;
    joinedAt: string;
    removalReason?: string;
    removedAt?: string;
  }>;
}
export interface EnrollmentImportResult {
  userId: string;
  status: "ENROLLED" | "SKIPPED" | "FAILED";
  message: string;
}
export interface DirectoryUser {
  id: string;
  displayName: string;
  email: string | null;
  roleCode: "INSTRUCTOR" | "LEARNER";
}
interface RubricCriterion {
  id: string;
  title: string;
  description: string;
  maxPoints: number;
}
interface AssignmentAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  canPreview: boolean;
}
export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  content: string;
  attachments: AssignmentAttachment[];
  status: "SUBMITTED" | "GRADED";
  revision: number;
  submittedAt: string;
  score?: number;
  rubricScores: Array<{ criterionId: string; score: number }>;
  feedback?: string;
  gradedAt?: string;
}
export interface Assignment {
  hidden?: boolean;
  id: string;
  classId: string;
  classCode: string;
  title: string;
  description: string;
  instructions: string;
  sourceMaterial?: { id: string; name: string; mimeType: string; sizeBytes: number };
  dueAt: string;
  maxScore: number;
  rubric: RubricCriterion[];
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  version: number;
  closedAt?: string;
  closeReason?: string;
  createdById: string;
  submission?: AssignmentSubmission;
  createdAt: string;
}
export interface AcademicCalendarEvent {
  id: string;
  classId: string;
  classCode: string;
  type: "CLASS" | "LIVE_SESSION" | "EXAM" | "ASSIGNMENT";
  title: string;
  startAt: string;
  endAt?: string;
  href: string;
}
export interface ClassAnnouncement {
  id: string;
  classId: string;
  classCode: string;
  title: string;
  body: string;
  authorName: string;
  publishedAt: string;
}
export interface GradebookAssessmentColumn {
  id: string;
  kind: "EXAM" | "ASSIGNMENT";
  title: string;
  maxScore: number;
  dueAt?: string;
}
export interface GradebookAssessmentCell {
  assessmentId: string;
  kind: "EXAM" | "ASSIGNMENT";
  score: number | null;
  maxScore: number;
  status: "GRADED" | "AWAITING_GRADE" | "IN_PROGRESS" | "NOT_SUBMITTED";
  attemptCount?: number;
}
export interface AttachmentDocumentPreview {
  kind: "html" | "text" | "unsupported";
  fileName: string;
  mimeType: string;
  html?: string;
  text?: string;
  warnings: string[];
}
export interface GradebookRow {
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  examEarned: number;
  examPossible: number;
  assignmentEarned: number;
  assignmentPossible: number;
  totalPercent: number;
  averageScore?: number | null;
  awaitingGrade: number;
  notSubmitted: number;
  assessments?: GradebookAssessmentColumn[];
  cells?: GradebookAssessmentCell[];
}
export interface GradingQueueGroup {
  id: string;
  type: "ASSIGNMENT" | "EXAM";
  classId: string;
  classCode: string;
  grade?: number | null;
  subject?: string | null;
  title: string;
  maxScore: number;
  submittedCount: number;
  pendingCount: number;
  items: Array<{
    id: string;
    learnerId: string;
    learnerName: string;
    learnerEmail: string;
    status: "SUBMITTED" | "GRADED";
    submittedAt: string;
    revision?: number;
  }>;
}

export interface Material {
  id: string;
  classId: string;
  courseId?: string;
  ownerId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  tags: string[];
  version: number;
  visibility: "DRAFT" | "PUBLISHED" | "HIDDEN";
  scope: "CLASS";
  quarantinedAt?: string;
  quarantineReason?: string;
  createdAt: string;
}

export interface Question {
  id: string;
  courseId: string;
  type:
    | "SINGLE_CHOICE"
    | "MULTIPLE_CHOICE"
    | "TRUE_FALSE"
    | "SHORT_ANSWER"
    | "ESSAY";
  content: string;
  options: string[];
  correctAnswers: string[];
  difficulty: 1 | 2 | 3;
  tags: string[];
  status: "DRAFT" | "PENDING_REVIEW" | "PUBLISHED";
  version: number;
  familyId?: string;
  supersedesId?: string;
  imageUrl?: string;
  imageName?: string;
  imageMimeType?: string;
  imageSizeBytes?: number;
  /** Chỉ có ở bản xem đề của giảng viên: lỗi cần sửa trước khi gửi duyệt. */
  issues?: string[];
}
export interface QuestionImportResult {
  row: number;
  status: "IMPORTED" | "FAILED";
  questionId?: string;
  message: string;
}

export interface ExamApprovalRecord {
  id: string;
  examId: string;
  reviewerId: string;
  examVersion: number;
  decision: "APPROVE" | "RETURN";
  reviewNote?: string;
  createdAt: string;
}

export interface Exam {
  hidden?: boolean;
  id: string;
  classId: string;
  title: string;
  questionIds: string[];
  durationMinutes: number;
  totalScore: number;
  openAt: string;
  closeAt: string;
  attemptLimit: number;
  status: "DRAFT" | "PENDING_REVIEW" | "PUBLISHED" | "CLOSED";
  version: number;
  shuffleQuestions?: boolean;
  randomSeed?: string;
  questionScores?: Record<string, number>;
  aiContext?: {
    mode: "COURSE_MATERIALS" | "WEB_SEARCH";
    materialIds: string[];
    sources: Array<{ title: string; url: string }>;
    providerId?: string;
    provider?: string;
    model?: string;
    warnings?: string[];
  };
}

export interface LearnerExamSummary extends Exam {
  questionCount: number;
  availabilityStatus:
    | "UPCOMING"
    | "AVAILABLE"
    | "IN_PROGRESS"
    | "ATTEMPT_LIMIT_REACHED"
    | "CLOSED";
  remainingAttempts: number;
  serverTime: string;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  learnerId: string;
  attemptNo?: number;
  answers: Record<string, string[]>;
  status: "IN_PROGRESS" | "SUBMITTED" | "GRADED";
  startedAt: string;
  submittedAt?: string;
  score?: number;
  feedback?: string;
  gradePublishedAt?: string;
  serverTime?: string;
  lastSavedAt?: string;
  submissionReceipt?: string;
}
export interface AiProviderSummary {
  id: string;
  provider: string;
  name: string;
  model: string;
  isDefault: boolean;
  healthStatus: string;
}
export interface AiGeneratedExamResult {
  exam: Exam;
  generatedQuestionCount: number;
  providerId: string;
  provider: string;
  model: string;
  context: {
    mode: "COURSE_MATERIALS" | "WEB_SEARCH";
    materialIds: string[];
    materialNames: string[];
    sources: Array<{ title: string; url: string }>;
  };
  warnings: string[];
}
export interface ExamAttemptReview {
  attempt: ExamAttempt;
  exam: { id: string; classId: string; title: string; totalScore: number };
  learner: { id: string; name?: string; email?: string };
  questions: Array<{
    questionId: string;
    type: Question["type"];
    content: string;
    imageUrl?: string;
    submittedAnswers: string[];
    awardedScore: number;
    maxScore: number;
    requiresManualGrade: boolean;
  }>;
}

export interface GradeHistoryRecord {
  id: string;
  attemptId: string;
  graderId: string;
  previousScore?: number;
  nextScore: number;
  reason: string;
  createdAt: string;
}
export interface RegradeRequest {
  id: string;
  attemptId: string;
  learnerId: string;
  reason: string;
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "REJECTED";
  resolution?: string;
  assignedToId?: string;
  resolvedById?: string;
  resolvedAt?: string;
  createdAt: string;
}
export interface LearnerResult {
  attempt: ExamAttempt;
  exam: { id: string; title: string; totalScore: number; closeAt: string };
  answerBreakdown: Array<{
    questionId: string;
    content: string;
    submittedAnswers: string[];
    /** Máy chủ ẩn điểm từng câu khi đề còn mở. */
    awardedScore?: number;
    maxScore: number;
  }>;
  /** Thời điểm điểm từng câu được công bố (khi đề đóng); chỉ có khi đang ẩn. */
  breakdownVisibleAt?: string;
  regradeRequest?: RegradeRequest;
}
export interface ExamAnalytics {
  generatedAt: string;
  filters: { classId?: string; examId?: string; from?: string; to?: string };
  metricDefinitions: Record<string, string>;
  exams: Array<{
    examId: string;
    classId: string;
    title: string;
    sampleSize: number;
    smallSampleWarning: boolean;
    averagePercentage: number;
    passRate: number;
    questionStatsAvailable: boolean;
    questionStats: Array<{
      questionId: string;
      difficulty: number;
      responseCount: number;
      correctRate: number;
    }>;
  }>;
}

export interface ForumTopic {
  id: string;
  classId: string;
  title: string;
  body: string;
  authorId: string;
  tags: string[];
  isPinned: boolean;
  isLocked: boolean;
  status: "VISIBLE" | "HIDDEN";
  createdAt: string;
  editedAt?: string;
  authorName?: string;
  authorIsInstructor?: boolean;
  replyCount?: number;
  lastActivityAt?: string;
}
export interface ForumPost {
  id: string;
  topicId: string;
  authorId: string;
  body: string;
  parentId?: string;
  status: "VISIBLE" | "HIDDEN";
  attachmentIds: string[];
  mentionedUserIds: string[];
  createdAt: string;
  editedAt?: string;
  deletedAt?: string;
  editCount?: number;
  authorName?: string;
  authorIsInstructor?: boolean;
  mentionedUsers?: Array<{ id: string; displayName: string }>;
  attachments?: Array<{ id: string; name: string }>;
  hiddenBody?: string;
}
export interface ForumMember {
  id: string;
  displayName: string;
  isInstructor: boolean;
}
export interface LearningNotification {
  id: string;
  recipientId: string;
  type: string;
  title: string;
  entityType: string;
  entityId: string;
  readAt?: string;
  createdAt: string;
}
<<<<<<< HEAD
export interface ModerationActionRecord {
  id: string;
  reportId: string;
  actorId: string;
  action:
    | "CLAIM"
    | "HIDE_CONTENT"
    | "KEEP_CONTENT"
    | "ESCALATE_ADMIN"
    | "APPEAL";
  reason: string;
  previousStatus: ContentReport["status"];
  nextStatus: ContentReport["status"];
  createdAt: string;
}
export interface ContentReport {
  id: string;
  targetType: "TOPIC" | "POST";
  targetId: string;
  reporterId: string;
  reason: string;
  details: string;
  status: "OPEN" | "IN_REVIEW" | "ESCALATED" | "RESOLVED" | "REJECTED";
  resolution?: string;
  assignedToId?: string;
  escalationLevel: number;
  resolvedAt?: string;
  appealReason?: string;
  appealedAt?: string;
  createdAt: string;
  updatedAt: string;
  actions: ModerationActionRecord[];
  viewerRole?: "REPORTER" | "AUTHOR";
  topicId?: string;
  targetTitle?: string;
}
export interface ModerationContext {
  report: ContentReport;
  classId: string;
  className?: string;
  topicTitle: string;
  targetAuthorId: string;
  targetAuthorName?: string;
  targetBody: string;
  surroundingPosts: Array<
    Pick<ForumPost, "id" | "authorId" | "body" | "createdAt">
  >;
}
export interface RiskThresholds {
  attendanceBelow: number;
=======
interface RiskThresholds {
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  scoreBelow: number;
  completionBelow: number;
}
export interface ProgressIntervention {
  id: string;
  classId: string;
  learnerId: string;
  ownerId: string;
  createdById: string;
  title: string;
  notes?: string;
  dueAt: string;
  status: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  outcome?: string;
  cancellationReason?: string;
  acceptedAt?: string;
  completedAt?: string;
  history: Array<{
    fromOwnerId: string;
    toOwnerId: string;
    reason: string;
    actorId: string;
    createdAt: string;
  }>;
  createdAt: string;
}
interface LearnerProgress {
  learnerId: string;
  materialCompletionRate: number;
  assessmentCompletionRate: number;
  averageScore: number;
  lastActivityAt?: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  riskReasons: string[];
  interventions: ProgressIntervention[];
}
export interface ClassProgressReport {
  classId: string;
  classCode: string;
  from: string;
  to: string;
  thresholds: RiskThresholds;
  learners: LearnerProgress[];
  generatedAt: string;
}
export interface OperationalReport {
  courses: number;
  classes: number;
  activeClasses: number;
  learners: number;
  materials: number;
  publishedMaterials: number;
  questions: number;
  exams: number;
  liveSessions: number;
  openReports: number;
  openTickets: number;
  generatedAt: string;
  definitionVersion: string;
  timezone: string;
  metricDefinitions: Record<string, string>;
}
export interface LiveSession {
  id: string;
  classId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  provider: "GOOGLE_MEET" | "ZOOM" | "JITSI";
  status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
  hostUrl: string;
  attendeeUrl: string;
  recordingUrl?: string;
  timezone: string;
  changeReason?: string;
  cancellationReason?: string;
  requestedProvider?: "GOOGLE_MEET" | "ZOOM" | "JITSI";
  fallbackUsed?: boolean;
  provisioningAttempts?: number;
  recordingStatus?: "NONE" | "PROCESSING" | "READY" | "FAILED" | "EXPIRED";
  recordingReadyAt?: string;
  recordingExpiresAt?: string;
  recordingError?: string;
}
interface SupportAttachment {
  id: string;
  ticketId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  createdAt: string;
}
export interface Ticket {
  id: string;
  reporterId: string;
  category: string;
  severity: "P0" | "P1" | "P2" | "P3";
  description: string;
  contextId?: string;
  duplicateOfId?: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  assigneeId?: string;
  resolution?: string;
  dueAt: string;
  createdAt: string;
  updatedAt: string;
  attachments: SupportAttachment[];
}
export interface TicketComment {
  id: string;
  ticketId: string;
  authorId: string;
  body: string;
  createdAt: string;
}
export interface ChatDirectoryEntry {
  id: string;
  displayName: string;
  avatarUrl?: string;
  roleCode: "SYSTEM_ADMIN" | "CENTER_MANAGER" | "INSTRUCTOR" | "LEARNER";
  sharedClasses: Array<{ id: string; code: string; name: string }>;
}
export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string;
  clientMessageId: string;
  /** Rỗng khi tin đã bị thu hồi. */
  content: string;
  replyTo?: { id: string; senderName: string; content: string; recalled?: boolean };
  attachments: Array<{
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    canPreview: boolean;
  }>;
  mentionedUserIds: string[];
  context?: {
    type: "ASSIGNMENT" | "EXAM" | "MATERIAL";
    id: string;
    title: string;
    href: string;
  };
  reactions?: Array<{ emoji: string; count: number; mine: boolean }>;
  editedAt?: string;
  recalled?: "SENDER" | "MODERATOR";
  // Chỉ người gửi thấy với tin bị quản lý thu hồi.
  appeal?: "AVAILABLE" | "PENDING" | "DONE";
  createdAt: string;
}
export interface ChatReport {
  id: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED" | "APPEALED" | "RESTORED";
  reason: string;
  reporterName: string;
  createdAt: string;
  resolution?: string;
  resolvedAt?: string;
  appeal?: { reason: string; appealedAt: string; resolution?: string; resolvedAt?: string };
  conversationType: "DIRECT" | "CLASS";
  conversationTitle: string;
  message: {
    id: string;
    senderName: string;
    content: string;
    attachmentNames: string[];
    createdAt: string;
    recalled: boolean;
  };
}
export interface ChatConversation {
  id: string;
  type: "DIRECT" | "CLASS";
  classId?: string;
  title: string;
  members: Array<{
    userId: string;
    displayName: string;
    avatarUrl?: string;
    roleCode: string;
    status: "ACTIVE" | "REMOVED";
  }>;
  lastMessage?: ChatMessage;
  unreadCount: number;
  readOnly: boolean;
  mutedUntil?: string;
  peerLastReadAt?: string;
  blockedByMe?: boolean;
  updatedAt: string;
}
export interface ChatMessagePage {
  items: ChatMessage[];
  nextCursor?: string;
}

export const K12_GRADES = [
  { value: "1", label: "Khối 1 (Tiểu học)" },
  { value: "2", label: "Khối 2 (Tiểu học)" },
  { value: "3", label: "Khối 3 (Tiểu học)" },
  { value: "4", label: "Khối 4 (Tiểu học)" },
  { value: "5", label: "Khối 5 (Tiểu học)" },
  { value: "6", label: "Khối 6 (THCS)" },
  { value: "7", label: "Khối 7 (THCS)" },
  { value: "8", label: "Khối 8 (THCS)" },
  { value: "9", label: "Khối 9 (THCS)" },
  { value: "10", label: "Khối 10 (THPT)" },
  { value: "11", label: "Khối 11 (THPT)" },
  { value: "12", label: "Khối 12 (THPT)" },
];

export const K12_SUBJECTS = [
  "Toán",
  "Ngữ văn",
  "Tiếng Anh",
  "Vật lí",
  "Hóa học",
  "Sinh học",
  "Lịch sử",
  "Địa lí",
  "Tin học",
  "Công nghệ",
  "GDCD",
  "Khoa học tự nhiên",
  "Lịch sử và Địa lí",
];
