"use client";

import { parseLocalDateTimeInput } from "@/lib/date-time";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClassFeedView } from "@/features/class-feed/class-feed-view";
import { useI18n } from "@/providers/i18n-provider";
import { ClassSchedulePanel } from "@/features/class-detail/class-schedule-panel";
import {
  MaterialViewerPage,
  type MaterialViewerItem,
} from "@/features/materials/material-viewer-page";
import { ExamTakingModal, type ExamTakingData } from "@/roles/learner/class/exam-taking-modal";
import {
  ArrowLeft,
  Award,
  CalendarDays,
  FileQuestion,
  FolderOpen,
  ListChecks,
  MessageSquare,
  Settings,
  Share2,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import type {
  Assignment,
  AssignmentSubmission,
  Course,
  DirectoryUser,
  Exam,
  GradebookAssessmentColumn,
  GradebookResponse,
  GradebookRow,
  LearningClass,
  Material,
  Question,
} from "@/lib/learning-types";
import { AiExamBuilderModal, type AiAssignmentMode } from "./ai-exam-builder-modal";
import { SmartExamScanModal, type SmartScanTargetMode } from "./smart-exam-scan-modal";
import { useClassExamPage } from "@/lib/class-exams";
import { apiRequest, downloadApiFile } from "@/lib/api-client";
import { copyTextToClipboard } from "@/lib/clipboard";
import { isExamQuestionPreviewCurrent } from "@/lib/exam-question-selection";
import { isMaterialForClass, loadClassMaterials } from "@/lib/materials";
import { useApp } from "@/providers/app-provider";
import { useServerPagination, type PaginatedResponse } from "@/shared/hooks/use-server-pagination";
import {
  AssignmentBuilderModal,
  distributeEqualQuestionScores,
  type AssignmentBuilderModalProps,
} from "@/features/exams/assignment-builder-modal";
import {
  BANK_DIFFICULTY_LEVELS,
  buildLectureAttachmentTags,
  detectLectureLinkPlatform,
  filterClassQuestions,
  getClassQuestionStats,
  getLectureAttachedWorkIds,
  isLectureMaterial,
  stripLectureAttachmentTags,
  toClassQuestion,
  toLectureItem,
  toMaterialDisplayItem,
  type AttachableClassWork,
  type ClassQuestion,
  type LectureItem,
  type MaterialDisplayItem,
} from "./instructor-class-workspace.helpers";
import { InstructorGradebookTab } from "./tabs/instructor-gradebook-tab";
import { normalizeGradebookResponse } from "@/features/academic/class-gradebook-table";
import { InstructorLecturesTab } from "./tabs/instructor-lectures-tab";
import { InstructorMaterialsTab } from "./tabs/instructor-materials-tab";
import { InstructorMembersTab } from "./tabs/instructor-members-tab";
import { InstructorQuestionsTab } from "./tabs/instructor-questions-tab";
import { InstructorRolesTab } from "./tabs/instructor-roles-tab";
import { InstructorSettingsTab } from "./tabs/instructor-settings-tab";
import {
  InstructorAssignmentsTab,
  type AssignmentPreviewItem,
} from "./tabs/instructor-assignments-tab";
import { InstructorLectureDetailPage } from "./instructor-lecture-detail-page";
import { AddLectureModal, EditLectureModal } from "./modals/instructor-lecture-modals";
import {
  AddMaterialModal,
  AssignmentStatsModal,
  EditMaterialModal,
  MoveClassItemModal,
  NewFolderModal,
} from "./modals/instructor-resource-modals";
import {
  CreationHubModal,
  EditBankQuestionModal,
  ManualQuestionAuthoringModal,
  type EditingBankQuestionData,
} from "./modals/instructor-question-modals";
import { ManualExamFromBankModal } from "./modals/instructor-bank-exam-modal";
import {
  ClassAssignmentEditModal,
  ClassAssignmentPreviewModal,
  ClassAssignmentTrialModal,
  ClassExamEditModal,
  ClassExamPreviewModal,
} from "./class-work-modals";
import { detachOpener } from "@/lib/safe-content";
import { ClassAvatar } from "@/shared/ui/class-avatar";

export interface InstructorClassWorkspaceProps {
  item: LearningClass;
  course: Course | null;
  instructors?: Array<{
    instructorId: string;
    role?: string;
    displayName?: string;
    email?: string | null;
    avatarUrl?: string;
  }>;
  onBack?: () => void;
  onClassUpdated?: (updated: LearningClass) => void;
}

export type InstructorSubTab =
  | "feed"
  | "schedule"
  | "members"
  | "roles"
  | "assignments"
  | "gradebook"
  | "lectures"
  | "materials"
  | "questions"
  | "settings";

const invalidLectureLinkMessage = "Chỉ chấp nhận liên kết từ YouTube, Facebook hoặc Google Drive!";

type AssignmentPreview = AssignmentPreviewItem;

/** Đảm nhiệm InstructorClassWorkspace trong phạm vi module hiện tại. */
export function InstructorClassWorkspace({
  item,
  course,
  instructors = [],
  onBack,
  onClassUpdated,
}: InstructorClassWorkspaceProps) {
  const router = useRouter();
  const { session, notify } = useApp();
  const { t, locale } = useI18n();
  const canManageClassContent =
    session.roleCode === "INSTRUCTOR" &&
    item.status !== "CLOSED" &&
    item.instructorIds.includes(session.user.id);

  // Tab điều hướng dọc của giáo viên: mặc định là bảng tin ("feed"), lưu bền vững qua URL và sessionStorage
  const [activeTab, setActiveTab] = useState<InstructorSubTab>(() => {
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab") as InstructorSubTab | null;
      const validTabs: InstructorSubTab[] = [
        "feed",
        "schedule",
        "members",
        "assignments",
        "gradebook",
        "lectures",
        "materials",
        "questions",
        "settings",
      ];
      if (tabParam && validTabs.includes(tabParam)) return tabParam;

      const stored = sessionStorage.getItem(`class_tab_instructor_${item.id}`) as InstructorSubTab | null;
      if (stored && validTabs.includes(stored)) return stored;
    }
    return "feed";
  });

  /** Chuyển tab và đồng bộ vào URL query params cùng sessionStorage để khi F5 không bị mất trang */
  const handleSelectTab = useCallback(
    (tab: InstructorSubTab) => {
      setActiveTab(tab);
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(`class_tab_instructor_${item.id}`, tab);
          const url = new URL(window.location.href);
          url.searchParams.set("tab", tab);
          window.history.replaceState({}, "", url.toString());
        } catch (e) {
          console.error("Lỗi cập nhật query param tab:", e);
        }
      }
    },
    [item.id],
  );

  // Dữ liệu lớp học
  const [learners, setLearners] = useState<DirectoryUser[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [assignments, setAssignments] = useState<AssignmentPreview[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsSettledClassId, setAssignmentsSettledClassId] = useState<string | null>(null);
  const [gradebook, setGradebook] = useState<GradebookRow[]>([]);
  const [gradebookAssessments, setGradebookAssessments] = useState<GradebookAssessmentColumn[]>([]);
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState<Record<string, AssignmentSubmission[]>>({});

  // Bộ lọc và tìm kiếm chung
  const [searchQuery, setSearchQuery] = useState("");

  // Quản lý thư mục cho Bài tập, Bài giảng, Tài liệu
  const [selectedFolder, setSelectedFolder] = useState<string>("__ALL__");
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [customLectureFolders, setCustomLectureFolders] = useState<string[]>([]);
  const [customMaterialFolders, setCustomMaterialFolders] = useState<string[]>([]);
  const [newFolderInput, setNewFolderInput] = useState("");
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);

  // Chế độ xem bài tập: "list" (danh sách 3 cột) hoặc "detail" (chi tiết & bảng điểm; state tìm kiếm/lọc cô lập trong ClassWorkDetailView)
  const [assignmentViewMode, setAssignmentViewMode] = useState<"list" | "detail">("list");
  const [assignmentListDisplayMode, setAssignmentListDisplayMode] = useState<"list" | "grid">("list");
  const [assignmentSort, setAssignmentSort] = useState<"newest" | "oldest">("newest");

  // Bài giảng được nạp từ danh sách học liệu của API, cùng nguồn với học viên.
  const [lectures, setLectures] = useState<LectureItem[]>([]);
  const [selectedLectureForPage, setSelectedLectureForPage] = useState<LectureItem | null>(null);
  const [addLectureModalOpen, setAddLectureModalOpen] = useState(false);
  const [editLectureModalOpen, setEditLectureModalOpen] = useState(false);

  const selectedLectureHasAttachedWork = Boolean(
    selectedLectureForPage &&
      ((selectedLectureForPage.attachedWorkIds?.length ?? 0) > 0 ||
        selectedLectureForPage.attachedExamId ||
        selectedLectureForPage.attachedExamTitle),
  );
  const needsClassWorkData =
    activeTab === "assignments" ||
    addLectureModalOpen ||
    editLectureModalOpen ||
    selectedLectureHasAttachedWork;

  const examPage = useClassExamPage(
    item.id,
    session.roleCode,
    needsClassWorkData,
    activeTab === "assignments" ? searchQuery : "",
    assignmentSort,
    () => notify("Một số dữ liệu lớp học không tải được. Vui lòng thử lại.", "error"),
  );
  const visibleExams = examPage.rows.filter(exam => exam.classId === item.id);
  const setClassExams = examPage.setRows;
  const attachableWorks = useMemo<AttachableClassWork[]>(() => {
    const seen = new Set<string>();
    const combined: AttachableClassWork[] = [];
    for (const exam of visibleExams) {
      if (seen.has(exam.id)) continue;
      seen.add(exam.id);
      combined.push({ id: exam.id, title: exam.title, kind: "EXAM" });
    }
    for (const assignment of assignments) {
      if (seen.has(assignment.id)) continue;
      seen.add(assignment.id);
      combined.push({ id: assignment.id, title: assignment.title, kind: "ESSAY" });
    }
    return combined;
  }, [visibleExams, assignments]);
  const loadingAttachableWorks =
    examPage.loading ||
    assignmentsLoading ||
    (needsClassWorkData && assignmentsSettledClassId !== item.id);

  // Bài tập được chọn ở Cột 3
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentPreview | null>(null);
  const selectedClassExam = visibleExams.find(exam => exam.id === selectedExamId)
    ?? (!selectedAssignment ? visibleExams[0] : undefined);
  const selectedWork = selectedClassExam ?? selectedAssignment;
  const deadline = selectedClassExam ? selectedClassExam.closeAt : selectedAssignment?.dueAt;
  const [changingWork, setChangingWork] = useState(false);
  const essayQuestionCount = selectedAssignment?.totalQuestions
    ?? (selectedAssignment?.instructions
      ? selectedAssignment.instructions.match(/^Câu\s+\d+\s*:/gmu)?.length || undefined
      : undefined);
  const workDetails: Array<[string, string | number | undefined]> = [
    ["Loại", selectedClassExam ? "Trắc nghiệm" : "Tự luận"],
    ["Trạng thái", selectedWork?.hidden ? "Đã ẩn với học sinh" : "Đang hiển thị"],
    ["Hạn nộp", deadline ? new Date(deadline).toLocaleString(locale) : "—"],
    ["Điểm tối đa", selectedClassExam ? selectedClassExam.totalScore : selectedAssignment?.maxScore],
    ["Số câu hỏi", selectedClassExam ? selectedClassExam.questionIds.length : essayQuestionCount ?? "—"],
    ["Thời lượng", selectedClassExam ? selectedClassExam.durationMinutes + " phút" : "Theo hạn nộp"],
    ["Số lần làm bài", selectedClassExam ? selectedClassExam.attemptLimit : "Một bài nộp, có thể cập nhật"],
  ];

  const [previewExam, setPreviewExam] = useState<ExamTakingData | null>(null);
  const [previewExamContent, setPreviewExamContent] = useState<Exam | null>(null);
  const [previewAssignment, setPreviewAssignment] = useState<Assignment | null>(null);
  const [trialAssignment, setTrialAssignment] = useState<Assignment | null>(null);
  const [editingClassExam, setEditingClassExam] = useState<Exam | null>(null);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [selectedStudentAttempt, setSelectedStudentAttempt] = useState<AssignmentSubmission | null>(null);



  const [lectureRightSidebarTab, setLectureRightSidebarTab] = useState<"playlist" | "ai">("playlist");
  const [selectedLectureId, setSelectedLectureId] = useState<string>("");
  const [selectedLectureFolder, setSelectedLectureFolder] = useState<string>("__ALL__");

  // Modal tạo & chỉnh sửa Bài giảng 2 vùng (Two-Pane Creator)
  const [editingLecture, setEditingLecture] = useState<LectureItem | null>(null);
  const [lectureMethod, setLectureMethod] = useState<"LINK" | "FILE">("FILE");
  const [lectureInputUrl, setLectureInputUrl] = useState("");
  const [lectureUrlError, setLectureUrlError] = useState("");
  const [lectureDetectedPlatform, setLectureDetectedPlatform] = useState<
    "YOUTUBE" | "FACEBOOK" | "DRIVE" | "INVALID"
  >("INVALID");
  const [lectureFileObj, setLectureFileObj] = useState<File | null>(null);
  const [lectureSaving, setLectureSaving] = useState(false);
  const [lectureFormTitle, setLectureFormTitle] = useState("");
  const [lectureFormVisibility, setLectureFormVisibility] = useState<"PUBLISHED" | "HIDDEN">(
    "PUBLISHED",
  );
  const [lectureFormFolder, setLectureFormFolder] = useState("");
  const [lectureAttachedAssignments, setLectureAttachedAssignments] = useState<string[]>([]);

  // State chỉnh sửa bài giảng 2 vùng (y hệt tạo mới)
  const [editLectureMethod, setEditLectureMethod] = useState<"LINK" | "FILE">("LINK");
  const [editLectureInputUrl, setEditLectureInputUrl] = useState("");
  const [editLectureUrlError, setEditLectureUrlError] = useState("");
  const [editLectureDetectedPlatform, setEditLectureDetectedPlatform] = useState<
    "YOUTUBE" | "FACEBOOK" | "DRIVE" | "INVALID"
  >("INVALID");
  const [editLectureFileObj, setEditLectureFileObj] = useState<File | null>(null);
  const [editLectureFormTitle, setEditLectureFormTitle] = useState("");
  const [editLectureFormVisibility, setEditLectureFormVisibility] = useState<
    "PUBLISHED" | "HIDDEN"
  >("PUBLISHED");
  const [editLectureFormFolder, setEditLectureFormFolder] = useState("Bài giảng chung");
  const [editLectureAttachedAssignments, setEditLectureAttachedAssignments] = useState<string[]>([]);

  // Modal tạo Bài tập mới
  const [addAssignmentModalOpen, setAddAssignmentModalOpen] = useState(false);
  const [builderInitialMethod, setBuilderInitialMethod] = useState<"MANUAL" | "AI" | undefined>(undefined);

  // Modal Chỉnh sửa Bài tập tự luận
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);

  // Modal Hub điều phối 5 cách tạo Bài tập & Soạn câu hỏi
  const [creationHubOpen, setCreationHubOpen] = useState(false);
  const [creationTarget, setCreationTarget] = useState<"ASSIGNMENT" | "QUESTION">("ASSIGNMENT");
  const [assignmentHubType, setAssignmentHubType] = useState<"MULTIPLE_CHOICE" | "ESSAY" | null>(null);
  const [openedFromCreationHub, setOpenedFromCreationHub] = useState(false);

  // Cách 1: Soạn câu hỏi thủ công
  const [authoringModalOpen, setAuthoringModalOpen] = useState(false);
  const [authoringContent, setAuthoringContent] = useState("");
  const [authoringType, setAuthoringType] = useState<"SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "ESSAY">("SINGLE_CHOICE");
  const [authoringDifficulty, setAuthoringDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");
  const [authoringOptions, setAuthoringOptions] = useState<string[]>([
    "Phương án A",
    "Phương án B",
    "Phương án C",
    "Phương án D",
  ]);
  const [authoringCorrect, setAuthoringCorrect] = useState<number[]>([0]);
  const [authoringSaving, setAuthoringSaving] = useState(false);
  const [authoringPreview, setAuthoringPreview] = useState(false);

  // Cách 2: Quét đề bằng AI OCR
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanTargetMode, setScanTargetMode] = useState<SmartScanTargetMode>("BANK_ONLY");

  // Cách 3: Tạo đề thi / tự luận bằng AI (có duyệt & sửa câu hỏi)
  const [aiExamModalOpen, setAiExamModalOpen] = useState(false);
  const [aiBuilderMode, setAiBuilderMode] = useState<AiAssignmentMode>("MULTIPLE_CHOICE");

  // Cách 4: Tạo đề thi / bài tập từ ngân hàng câu hỏi (3 kiểu: 1. Thủ công, 2. Chọn mốc, 3. Ngẫu nhiên)
  const [manualExamModalOpen, setManualExamModalOpen] = useState(false);
  const [bankBuilderAssignmentType, setBankBuilderAssignmentType] = useState<"MULTIPLE_CHOICE" | "ESSAY">("MULTIPLE_CHOICE");
  const [examCreationMode, setExamCreationMode] = useState<"MANUAL" | "AI_CRITERIA" | "RANDOM">("MANUAL");
  const [manualExamTitle, setManualExamTitle] = useState("");
  const [manualExamDuration, setManualExamDuration] = useState(45);
  const [manualExamDueAt, setManualExamDueAt] = useState("");
  const [manualExamTargetScore, setManualExamTargetScore] = useState(10);
  const [manualExamQuestionScores, setManualExamQuestionScores] = useState<Record<string, number>>({});
  const [manualExamCustomScored, setManualExamCustomScored] = useState(false);
  const [manualExamTutorEnabled, setManualExamTutorEnabled] = useState(false);
  const [manualExamShowAnswers, setManualExamShowAnswers] = useState(false);
  const [examSaving, setExamSaving] = useState(false);
  const [manualExamSelectedQuestions, setManualExamSelectedQuestions] = useState<string[]>([]);
  const [manualExamSearch, setManualExamSearch] = useState("");
  const [manualExamDifficulties, setManualExamDifficulties] = useState<string[]>([]);
  const [manualDifficultyDropdownOpen, setManualDifficultyDropdownOpen] = useState(false);
  const manualDifficultyFilterRef = useRef<HTMLDivElement | null>(null);

  // Kiểu 2: Chọn mốc để AI chọn câu hỏi
  const [aiCriteriaQuestionCount, setAiCriteriaQuestionCount] = useState(10);
  const [aiCriteriaPreset, setAiCriteriaPreset] = useState<"STANDARD" | "BASIC" | "ADVANCED" | "CUSTOM">("STANDARD");
  const [aiRatioBasic, setAiRatioBasic] = useState(40);
  const [aiRatioMedium, setAiRatioMedium] = useState(30);
  const [aiRatioHard, setAiRatioHard] = useState(20);
  const [aiRatioVeryHard, setAiRatioVeryHard] = useState(10);
  const [aiCriteriaPreviewList, setAiCriteriaPreviewList] = useState<ClassQuestion[]>([]);

  // Kiểu 3: Ngẫu nhiên
  const [randomQuestionCount, setRandomQuestionCount] = useState(10);
  const [randomShuffle, setRandomShuffle] = useState(true);

  // Bộ lọc cho Tab 9: Ngân hàng câu hỏi
  const [questionBankTab, setQuestionBankTab] = useState<"ALL" | "MULTIPLE_CHOICE" | "ESSAY">("ALL");
  const [questionBankSearch, setQuestionBankSearch] = useState("");
  const [questionBankDifficulty, setQuestionBankDifficulty] = useState("ALL");

  // Chỉnh sửa câu hỏi trong ngân hàng
  const [editingQuestionModalOpen, setEditingQuestionModalOpen] = useState(false);
  const [editingQuestionSaving, setEditingQuestionSaving] = useState(false);
  const [editingQuestionPreview, setEditingQuestionPreview] = useState(false);
  const [editingQuestionData, setEditingQuestionData] = useState<EditingBankQuestionData | null>(null);

  // Ngân hàng chỉ lấy từ API để không giữ các bản ghi giả hoặc dữ liệu đã lỗi thời.
  const [classQuestions, setClassQuestions] = useState<ClassQuestion[]>([]);
  const [pagedClassQuestions, setPagedClassQuestions] = useState<ClassQuestion[]>([]);
  const [questionSummary, setQuestionSummary] = useState<{ total: number; multipleChoice: number; essay: number }>({
    total: 0,
    multipleChoice: 0,
    essay: 0,
  });
  const [questionBankLoading, setQuestionBankLoading] = useState(false);
  const [questionBankError, setQuestionBankError] = useState("");
  const questionPagination = useServerPagination(10);
  const {
    page: questionPage,
    displayPage: questionDisplayPage,
    pageSize: questionPageSize,
    totalItems: questionTotalItems,
    setPage: setQuestionPage,
    setPageSize: setQuestionPageSize,
    resetPage: resetQuestionPage,
    syncResponse: syncQuestionPage,
  } = questionPagination;
  const questionBankRequestRef = useRef(0);
  const questionBankControllerRef = useRef<AbortController | null>(null);
  const publishedPoolLoadedRef = useRef<string | null>(null);
  const publishedPoolRequestRef = useRef(0);

  // Chỉ dùng câu hỏi đã xuất bản khi lập đề; câu nháp vẫn hiển thị trong ngân hàng.
  const publishedClassQuestions = useMemo(
    () => classQuestions.filter((question) => question.status === "PUBLISHED"),
    [classQuestions],
  );
  const aiCriteriaPreviewIsCurrent = useMemo(
    () => isExamQuestionPreviewCurrent(aiCriteriaPreviewList, classQuestions),
    [aiCriteriaPreviewList, classQuestions],
  );
  const scopedPublishedBankQuestions = useMemo(
    () => filterClassQuestions(publishedClassQuestions, bankBuilderAssignmentType),
    [publishedClassQuestions, bankBuilderAssignmentType],
  );
  const manualExamVisibleQuestions = useMemo(
    () =>
      filterClassQuestions(
        publishedClassQuestions,
        bankBuilderAssignmentType,
        manualExamDifficulties,
        manualExamSearch,
      ),
    [publishedClassQuestions, bankBuilderAssignmentType, manualExamDifficulties, manualExamSearch],
  );
  const manualExamDifficultyCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const level of BANK_DIFFICULTY_LEVELS) counts[level] = 0;
    for (const q of scopedPublishedBankQuestions) {
      counts[q.difficulty] = (counts[q.difficulty] ?? 0) + 1;
    }
    return counts;
  }, [scopedPublishedBankQuestions]);

  // Tự động đóng dropdown lọc độ khó khi giảng viên bấm ra ngoài hoặc nhấn phím Escape.
  useEffect(() => {
    if (!manualDifficultyDropdownOpen) return;
    // Đóng menu lọc độ khó khi click chuột bên ngoài vùng tham chiếu.
    const handlePointerDown = (event: MouseEvent) => {
      if (
        manualDifficultyFilterRef.current &&
        !manualDifficultyFilterRef.current.contains(event.target as Node)
      ) {
        setManualDifficultyDropdownOpen(false);
      }
    };
    // Đóng menu lọc độ khó khi nhấn phím Escape.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setManualDifficultyDropdownOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [manualDifficultyDropdownOpen]);
  const manualExamAllVisibleSelected = manualExamVisibleQuestions.length > 0 &&
    manualExamVisibleQuestions.every((question) => manualExamSelectedQuestions.includes(question.id));
  const publishedQuestionStats = useMemo(() => getClassQuestionStats(publishedClassQuestions), [publishedClassQuestions]);

  // API là nguồn dữ liệu duy nhất để tránh hiện tài liệu đã xóa/di chuyển hoặc bản ghi giả.
  const [materialsList, setMaterialsList] = useState<MaterialDisplayItem[]>([]);
  const [materialsMetaById, setMaterialsMetaById] = useState<Record<string, { mimeType?: string; sizeBytes?: number }>>({});
  const materialMimeTypes = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(materialsMetaById).map(([id, meta]) => [id, meta.mimeType]),
      ),
    [materialsMetaById],
  );
  const rawMaterialsMapRef = useRef<Map<string, Material>>(new Map());

  const [selectedMaterialId, setSelectedMaterialId] = useState<string>("");
  const [selectedMaterialForPage, setSelectedMaterialForPage] = useState<MaterialDisplayItem | null>(null);
  const [materialPageFolder, setMaterialPageFolder] = useState<string>("__ALL__");
  // Thư mục tài liệu & biểu mẫu tải/chỉnh sửa tài liệu
  const [selectedMaterialFolder, setSelectedMaterialFolder] = useState<string>("__ALL__");
  const [addMaterialModalOpen, setAddMaterialModalOpen] = useState(false);
  const [editMaterialModalOpen, setEditMaterialModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<MaterialDisplayItem | null>(null);
  const [materialFormTitle, setMaterialFormTitle] = useState("");
  const [materialFormFolder, setMaterialFormFolder] = useState("");
  const [materialUploadFile, setMaterialUploadFile] = useState<File | null>(null);
  const [materialSaving, setMaterialSaving] = useState(false);
  const [materialFormVisibility, setMaterialFormVisibility] = useState<"PUBLISHED" | "HIDDEN">(
    "PUBLISHED",
  );
  const [editMaterialFileObj, setEditMaterialFileObj] = useState<File | null>(null);
  const [editMaterialFormTitle, setEditMaterialFormTitle] = useState("");
  const [editMaterialFormFolder, setEditMaterialFormFolder] = useState("");
  const [editMaterialFormVisibility, setEditMaterialFormVisibility] = useState<
    "PUBLISHED" | "HIDDEN"
  >("PUBLISHED");

  const foldersLoadedClassRef = useRef<string | null>(null);
  const allInstructorClassesLoadedRoleRef = useRef<string | null>(null);
  const needsFoldersTab = activeTab === "assignments" || activeTab === "lectures" || activeTab === "materials";

  // Đặt lại bộ nhớ đệm thư mục khi chuyển sang lớp khác để tránh giữ nhãn thư mục của lớp cũ.
  useEffect(() => {
    foldersLoadedClassRef.current = null;
    setCustomFolders([]);
    setCustomLectureFolders([]);
    setCustomMaterialFolders([]);
    setSelectedLectureFolder("__ALL__");
    setSelectedMaterialFolder("__ALL__");
    setSelectedFolder("__ALL__");
  }, [item.id]);

  // Chỉ tải thư mục lớp từ API khi người dùng thực sự mở tab Bài tập, Bài giảng hoặc Tài liệu.
  useEffect(() => {
    if (!needsFoldersTab) return;
    if (foldersLoadedClassRef.current === item.id) return;
    const controller = new AbortController();
    const path = `/instructor/classes/${encodeURIComponent(item.id)}/folders`;
    const options = { roleCode: session.roleCode, signal: controller.signal };
    type Folders = { materials: string[]; lectures: string[]; assignments: string[] };
    // Tải danh sách thư mục của lớp từ API và đồng bộ thư mục cũ từ localStorage nếu có.
    async function loadFolders() {
      let folders = await apiRequest<Folders>(path, options);
      const key = `wind_class_folders_${item.id}`;
      let legacy: unknown;
      try { legacy = JSON.parse(window.localStorage.getItem(key) ?? "null"); } catch { legacy = null; }
      if (legacy && typeof legacy === "object" && item.status !== "CLOSED") {
        const saved = legacy as Record<string, unknown>;
        // Lấy mảng tên thư mục theo từng loại nội dung từ dữ liệu lưu cục bộ.
        const entries = (kind: string): unknown[] => Array.isArray(saved[kind]) ? saved[kind] : [];
        for (const kind of ["assignments", "lectures", "materials"] as const) {
          for (const name of entries(kind)) {
            if (typeof name === "string" && name.trim() && !folders[kind].includes(name))
              folders = await apiRequest<Folders>(path, { ...options, method: "POST", body: JSON.stringify({ name, kind }) });
          }
        }
        try { window.localStorage.removeItem(key); } catch { /* Import is idempotent. */ }
      }
      if (!controller.signal.aborted) {
        foldersLoadedClassRef.current = item.id;
        setCustomFolders(folders.assignments);
        setCustomLectureFolders(folders.lectures);
        setCustomMaterialFolders(folders.materials);
        setLectureFormFolder((prev) =>
          folders.lectures.includes(prev) ? prev : (folders.lectures[0] ?? ""),
        );
        setMaterialFormFolder((prev) =>
          folders.materials.includes(prev) ? prev : (folders.materials[0] ?? ""),
        );
      }
    }
    void loadFolders().catch(() => {
      if (!controller.signal.aborted) notify("Không tải được thư mục của lớp.", "error");
    });
    return () => controller.abort();
  }, [needsFoldersTab, item.id, item.status, session.roleCode, notify]);

  // Modal di chuyển bài giảng / tài liệu sang lớp được phân công và thư mục hợp lệ
  const [moveItemModalOpen, setMoveItemModalOpen] = useState(false);
  const [itemForMove, setItemForMove] = useState<{ id: string; title: string; kind: "LECTURE" | "MATERIAL" } | null>(null);
  const [targetDestinationClassId, setTargetDestinationClassId] = useState<string>("");
  const [targetDestinationFolders, setTargetDestinationFolders] = useState<string[]>([]);
  const [targetDestinationFolder, setTargetDestinationFolder] = useState<string>("");
  const [loadingDestinationFolders, setLoadingDestinationFolders] = useState(false);
  const [allInstructorClasses, setAllInstructorClasses] = useState<LearningClass[]>([]);

  // Chỉ tải danh sách lớp giảng dạy khi người dùng mở hộp thoại di chuyển học liệu.
  useEffect(() => {
    if (!moveItemModalOpen) return;
    if (allInstructorClassesLoadedRoleRef.current === session.roleCode) return;
    const controller = new AbortController();
    apiRequest<LearningClass[]>("/instructor/classes", {
      roleCode: session.roleCode,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data)) {
          allInstructorClassesLoadedRoleRef.current = session.roleCode;
          setAllInstructorClasses(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) console.warn("Lỗi nạp danh sách lớp:", err);
      });
    return () => controller.abort();
  }, [moveItemModalOpen, session.roleCode]);

  const movableDestinationClasses = useMemo(
    () =>
      allInstructorClasses.filter(
        (cls) => cls.status !== "CLOSED" && cls.instructorIds.includes(session.user.id),
      ),
    [allInstructorClasses, session.user.id],
  );

  // Tự chọn lớp đích hợp lệ ngay khi danh sách lớp giảng dạy vừa tải xong lúc mở modal di chuyển.
  useEffect(() => {
    if (!moveItemModalOpen || targetDestinationClassId || movableDestinationClasses.length === 0) return;
    const preferred =
      movableDestinationClasses.find((cls) => cls.id !== item.id) ?? movableDestinationClasses[0];
    if (preferred) setTargetDestinationClassId(preferred.id);
  }, [moveItemModalOpen, targetDestinationClassId, movableDestinationClasses, item.id]);

  // Nạp danh sách thư mục hợp lệ từ class_folders của lớp đích khi mở hoặc đổi lớp
  useEffect(() => {
    if (!moveItemModalOpen || !itemForMove || !targetDestinationClassId) {
      setTargetDestinationFolders([]);
      setTargetDestinationFolder("");
      return;
    }
    const controller = new AbortController();
    setLoadingDestinationFolders(true);
    apiRequest<{ materials: string[]; lectures: string[]; assignments: string[] }>(
      `/classes/${encodeURIComponent(targetDestinationClassId)}/folders`,
      { roleCode: session.roleCode, signal: controller.signal },
    )
      .then((folders) => {
        if (controller.signal.aborted) return;
        const candidates = itemForMove.kind === "LECTURE" ? folders.lectures : folders.materials;
        setTargetDestinationFolders(candidates);
        setTargetDestinationFolder((prev) =>
          candidates.includes(prev) ? prev : (candidates[0] ?? ""),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTargetDestinationFolders([]);
          setTargetDestinationFolder("");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDestinationFolders(false);
      });
    return () => controller.abort();
  }, [moveItemModalOpen, itemForMove, targetDestinationClassId, session.roleCode]);

  /** Mở hộp thoại di chuyển đến lớp được phân công giảng dạy và thư mục hợp lệ. */
  const handleOpenMoveItem = (id: string, title: string, kind: "LECTURE" | "MATERIAL") => {
    const preferredClass =
      movableDestinationClasses.find((cls) => cls.id !== item.id) ?? movableDestinationClasses[0];
    setItemForMove({ id, title, kind });
    setTargetDestinationClassId(preferredClass?.id ?? "");
    setTargetDestinationFolder("");
    setMoveItemModalOpen(true);
  };

  /** Di chuyển học liệu sang lớp và thư mục thuộc class_folders. */
  const handleConfirmMoveItem = async () => {
    if (!itemForMove) return;
    if (!targetDestinationClassId || !targetDestinationFolder) {
      notify("Vui lòng chọn lớp và thư mục đích hợp lệ.", "error");
      return;
    }
    try {
      await apiRequest(`/instructor/materials/${itemForMove.id}`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({
          classId: targetDestinationClassId,
          scope: "CLASS",
          folder: targetDestinationFolder,
        }),
      });

      if (targetDestinationClassId !== item.id) {
        if (itemForMove.kind === "LECTURE") {
          setLectures((prev) => prev.filter((l) => l.id !== itemForMove.id));
        } else {
          setMaterialsList((prev) => prev.filter((m) => m.id !== itemForMove.id));
          setSelectedMaterialForPage((current) => (current?.id === itemForMove.id ? null : current));
        }
      } else {
        await loadClassData();
      }

      const targetCls = movableDestinationClasses.find((c) => c.id === targetDestinationClassId);
      const destName = targetCls?.name || "lớp mới";
      notify(`Đã di chuyển '${itemForMove.title}' sang ${destName} (${targetDestinationFolder}) thành công!`, "success");
    } catch (err) {
      console.warn("Lỗi di chuyển học liệu trong CSDL:", err);
      notify(err instanceof Error ? err.message : "Có lỗi khi di chuyển học liệu. Vui lòng thử lại!", "error");
    } finally {
      setMoveItemModalOpen(false);
      setItemForMove(null);
    }
  };

  const learnersLoadedClassRef = useRef<string | null>(null);
  const learnersRequestRef = useRef(0);
  const learnersControllerRef = useRef<AbortController | null>(null);
  const assignmentsLoadedClassRef = useRef<string | null>(null);
  const assignmentsRequestRef = useRef(0);
  const assignmentsControllerRef = useRef<AbortController | null>(null);
  const materialsLoadedClassRef = useRef<string | null>(null);
  const materialsRequestRef = useRef(0);
  const materialsControllerRef = useRef<AbortController | null>(null);
  const loadedSubmissionKeysRef = useRef<Set<string>>(new Set());
  const [submissionsRefreshToken, setSubmissionsRefreshToken] = useState(0);
  const gradebookLoadedClassRef = useRef<string | null>(null);
  const gradebookRequestRef = useRef(0);
  const gradebookControllerRef = useRef<AbortController | null>(null);

  /** Tải bảng điểm của lớp chỉ khi giảng viên mở tab Bảng điểm. */
  const loadClassGradebookTab = useCallback(async (force = false) => {
    if (!force && gradebookLoadedClassRef.current === item.id) return;
    const requestId = ++gradebookRequestRef.current;
    gradebookControllerRef.current?.abort();
    const controller = new AbortController();
    gradebookControllerRef.current = controller;
    try {
      const payload = await apiRequest<GradebookResponse | GradebookRow[]>(`/academic/classes/${item.id}/gradebook`, {
        roleCode: session.roleCode,
        signal: controller.signal,
      });
      if (requestId !== gradebookRequestRef.current || controller.signal.aborted) return;
      const normalized = normalizeGradebookResponse(payload);
      gradebookLoadedClassRef.current = item.id;
      setGradebookAssessments(normalized.assessments);
      setGradebook(normalized.rows);
    } catch (error) {
      if (!controller.signal.aborted) console.warn("Không tải được bảng điểm của lớp:", error);
      if (requestId === gradebookRequestRef.current && !controller.signal.aborted) {
        notify("Một số dữ liệu lớp học không tải được. Vui lòng thử lại.", "error");
      }
    }
  }, [item.id, session.roleCode, notify]);

  /** Tải danh sách học viên chỉ khi cần cho tab Thành viên, Bài tập hoặc Bảng điểm. */
  const loadLearnersSlice = useCallback(async (force = false) => {
    if (!force && learnersLoadedClassRef.current === item.id) return;
    const requestId = ++learnersRequestRef.current;
    learnersControllerRef.current?.abort();
    const controller = new AbortController();
    learnersControllerRef.current = controller;
    try {
      const rows = await apiRequest<DirectoryUser[]>(`/instructor/classes/${item.id}/learners`, {
        roleCode: session.roleCode,
        signal: controller.signal,
      });
      if (requestId !== learnersRequestRef.current || controller.signal.aborted) return;
      learnersLoadedClassRef.current = item.id;
      setLearners(rows);
    } catch (error) {
      if (!controller.signal.aborted) console.warn("Không tải được học viên của lớp:", error);
      if (requestId === learnersRequestRef.current && !controller.signal.aborted) {
        notify("Một số dữ liệu lớp học không tải được. Vui lòng thử lại.", "error");
      }
    }
  }, [item.id, session.roleCode, notify]);

  /** Tải danh sách bài tập tự luận kèm số bài đã nộp khi cần cho tab Bài tập hoặc đính kèm bài giảng. */
  const loadAssignmentsSlice = useCallback(async (force = false) => {
    if (!force && assignmentsLoadedClassRef.current === item.id) return;
    const requestId = ++assignmentsRequestRef.current;
    assignmentsControllerRef.current?.abort();
    const controller = new AbortController();
    assignmentsControllerRef.current = controller;
    setAssignmentsLoading(true);
    if (force) {
      loadedSubmissionKeysRef.current.clear();
      setSubmissionsRefreshToken((value) => value + 1);
    }
    try {
      const rows = await apiRequest<Assignment[]>(`/academic/assignments?classId=${item.id}`, {
        roleCode: session.roleCode,
        signal: controller.signal,
      });
      if (requestId !== assignmentsRequestRef.current || controller.signal.aborted) return;
      assignmentsLoadedClassRef.current = item.id;
      setAssignments(rows);
      setSelectedAssignment((current) => rows.find((assignment) => assignment.id === current?.id) ?? rows[0] ?? null);
    } catch (error) {
      if (!controller.signal.aborted) console.warn("Không tải được bài tập của lớp:", error);
      if (requestId === assignmentsRequestRef.current && !controller.signal.aborted) {
        notify("Một số dữ liệu lớp học không tải được. Vui lòng thử lại.", "error");
      }
    } finally {
      if (requestId === assignmentsRequestRef.current && !controller.signal.aborted) {
        setAssignmentsLoading(false);
        setAssignmentsSettledClassId(item.id);
      }
    }
  }, [item.id, session.roleCode, notify, setSelectedAssignment]);

  /** Tải danh sách bài giảng và tài liệu chỉ khi mở tab Bài giảng hoặc Tài liệu. */
  const loadMaterialsSlice = useCallback(async (force = false) => {
    if (!force && materialsLoadedClassRef.current === item.id) return;
    const requestId = ++materialsRequestRef.current;
    materialsControllerRef.current?.abort();
    const controller = new AbortController();
    materialsControllerRef.current = controller;
    try {
      const rows = await loadClassMaterials<Material>(item.id, {
        roleCode: session.roleCode,
        signal: controller.signal,
      });
      if (requestId !== materialsRequestRef.current || controller.signal.aborted) return;
      materialsLoadedClassRef.current = item.id;
      const classMaterials = rows.filter((m) => isMaterialForClass(m, item.id));
      rawMaterialsMapRef.current = new Map(classMaterials.map((m) => [m.id, m]));
      setMaterialsMetaById(
        Object.fromEntries(
          classMaterials.map((m) => [m.id, { mimeType: m.mimeType, sizeBytes: m.sizeBytes }]),
        ),
      );
      const mappedLectures = classMaterials.filter(isLectureMaterial)
        .map((material) => toLectureItem(material, session.user.name || "Giảng viên"));
      setLectures(mappedLectures);
      setSelectedLectureId((current) => mappedLectures.some((lecture) => lecture.id === current) ? current : (mappedLectures[0]?.id ?? ""));
      setSelectedLectureForPage((current) => mappedLectures.find((lecture) => lecture.id === current?.id) ?? null);
      const mappedMats = classMaterials
        .filter((material) => !isLectureMaterial(material))
        .map(toMaterialDisplayItem);
      setMaterialsList(mappedMats);
      setSelectedMaterialId((current) => mappedMats.some((m) => m.id === current) ? current : (mappedMats[0]?.id ?? ""));
      setSelectedMaterialForPage((current) => mappedMats.find((m) => m.id === current?.id) ?? null);
    } catch (error) {
      if (!controller.signal.aborted) console.warn("Không tải được tài liệu của lớp:", error);
      if (requestId === materialsRequestRef.current && !controller.signal.aborted) {
        notify("Một số dữ liệu lớp học không tải được. Vui lòng thử lại.", "error");
      }
    }
  }, [item.id, session.roleCode, session.user.name, notify, setSelectedLectureId, setSelectedLectureForPage, setSelectedMaterialId]);

  /** Làm mới các nhóm dữ liệu liên quan đến tab hiện tại sau khi giảng viên thêm/sửa/xóa nội dung. */
  const loadClassData = useCallback(async () => {
    gradebookLoadedClassRef.current = null;
    const tasks: Array<Promise<void>> = [];
    if (activeTab === "members" || activeTab === "gradebook" || learnersLoadedClassRef.current === item.id) {
      tasks.push(loadLearnersSlice(true));
    }
    if (activeTab === "assignments" || assignmentsLoadedClassRef.current === item.id) {
      tasks.push(loadAssignmentsSlice(true));
    }
    if (activeTab === "lectures" || activeTab === "materials" || materialsLoadedClassRef.current === item.id) {
      tasks.push(loadMaterialsSlice(true));
    }
    await Promise.all(tasks);
  }, [activeTab, item.id, loadLearnersSlice, loadAssignmentsSlice, loadMaterialsSlice]);

  // Xóa dữ liệu cũ khi chuyển sang lớp khác để tránh hiển thị nhầm giữa các lớp.
  useEffect(() => {
    learnersLoadedClassRef.current = null;
    assignmentsLoadedClassRef.current = null;
    materialsLoadedClassRef.current = null;
    gradebookLoadedClassRef.current = null;
    loadedSubmissionKeysRef.current.clear();
    setLearners([]);
    setAssignments([]);
    setAssignmentsSettledClassId(null);
    setSelectedAssignment(null);
    setSubmissionsByAssignment({});
    setLectures([]);
    setMaterialsList([]);
    setMaterialsMetaById({});
    setSelectedLectureForPage(null);
    setSelectedMaterialForPage(null);
    setGradebook([]);
    setGradebookAssessments([]);
  }, [item.id]);

  // Chỉ tải danh sách học viên cho các tab thực sự hiển thị sĩ số hoặc bảng điểm.
  useEffect(() => {
    if (activeTab !== "members" && activeTab !== "assignments" && activeTab !== "gradebook") return;
    void loadLearnersSlice();
    return () => {
      learnersRequestRef.current += 1;
      learnersControllerRef.current?.abort();
    };
  }, [activeTab, loadLearnersSlice]);

  // Tải danh sách bài tập khi mở tab Bài tập, modal đính kèm hoặc xem bài giảng có bài tập đính kèm.
  useEffect(() => {
    if (!needsClassWorkData) return;
    void loadAssignmentsSlice();
    return () => {
      assignmentsRequestRef.current += 1;
      assignmentsControllerRef.current?.abort();
    };
  }, [needsClassWorkData, loadAssignmentsSlice]);

  // Chỉ tải danh sách học liệu/bài giảng khi mở tab Bài giảng hoặc Tài liệu.
  useEffect(() => {
    if (activeTab !== "lectures" && activeTab !== "materials") return;
    void loadMaterialsSlice();
    return () => {
      materialsRequestRef.current += 1;
      materialsControllerRef.current?.abort();
    };
  }, [activeTab, loadMaterialsSlice]);

  useEffect(() => {
    if (activeTab !== "gradebook") return;
    void loadClassGradebookTab();
    return () => {
      gradebookRequestRef.current += 1;
      gradebookControllerRef.current?.abort();
    };
  }, [activeTab, loadClassGradebookTab]);

  /** Tải thống kê và một trang câu hỏi của ngân hàng lớp từ API phân trang trên DB. */
  const loadClassQuestionBank = useCallback(async () => {
    const requestId = ++questionBankRequestRef.current;
    questionBankControllerRef.current?.abort();
    const controller = new AbortController();
    questionBankControllerRef.current = controller;
    setQuestionBankLoading(true);
    setQuestionBankError("");
    try {
      const summaryUrl = item.courseId
        ? `/instructor/question-bank/questions/summary?courseId=${encodeURIComponent(item.courseId)}`
        : "/instructor/question-bank/questions/summary";
      const params = new URLSearchParams({
        page: String(questionPage),
        pageSize: String(questionPageSize),
      });
      if (item.courseId) params.set("courseId", item.courseId);
      if (questionBankTab === "MULTIPLE_CHOICE") params.set("typeGroup", "OBJECTIVE");
      else if (questionBankTab === "ESSAY") params.set("typeGroup", "ESSAY");
      if (questionBankDifficulty === "Cơ bản") params.set("difficulty", "1");
      else if (questionBankDifficulty === "Thông hiểu") params.set("difficulty", "2");
      else if (questionBankDifficulty === "Vận dụng" || questionBankDifficulty === "Vận dụng cao") {
        params.set("difficulty", "3");
      }
      const trimmedQuery = questionBankSearch.trim();
      if (trimmedQuery) params.set("query", trimmedQuery);

      const [summary, pageResult] = await Promise.all([
        apiRequest<{ total: number; multipleChoice: number; essay: number }>(summaryUrl, {
          roleCode: session.roleCode,
          signal: controller.signal,
        }),
        apiRequest<PaginatedResponse<Question & { solution?: string; createdAt?: string }>>(
          `/instructor/question-bank/questions/page?${params.toString()}`,
          {
            roleCode: session.roleCode,
            signal: controller.signal,
          },
        ),
      ]);
      if (requestId !== questionBankRequestRef.current || controller.signal.aborted) return;
      setQuestionSummary(summary);
      setPagedClassQuestions(pageResult.items.map(toClassQuestion));
      syncQuestionPage(pageResult);
    } catch (error) {
      if (!controller.signal.aborted && requestId === questionBankRequestRef.current) {
        const message = error instanceof Error ? error.message : "Không tải được ngân hàng câu hỏi.";
        setQuestionBankError(message);
        notify(message, "error");
      }
    } finally {
      if (!controller.signal.aborted && requestId === questionBankRequestRef.current) {
        setQuestionBankLoading(false);
      }
    }
  }, [
    item.courseId,
    questionPage,
    questionPageSize,
    questionBankTab,
    questionBankDifficulty,
    questionBankSearch,
    session.roleCode,
    syncQuestionPage,
    notify,
  ]);

  /** Chỉ tải tập câu hỏi đã xuất bản khi người dùng mở modal tạo hoặc chỉnh sửa đề thi. */
  const loadPublishedExamPool = useCallback(async (force = false) => {
    const cacheKey = item.courseId || "__ALL__";
    if (!force && publishedPoolLoadedRef.current === cacheKey) return;
    const requestId = ++publishedPoolRequestRef.current;
    try {
      const queryUrl = item.courseId
        ? `/instructor/question-bank/questions?courseId=${encodeURIComponent(item.courseId)}&status=PUBLISHED`
        : "/instructor/question-bank/questions?status=PUBLISHED";
      const summaryUrl = item.courseId
        ? `/instructor/question-bank/questions/summary?courseId=${encodeURIComponent(item.courseId)}`
        : "/instructor/question-bank/questions/summary";
      const [publishedRows, summary] = await Promise.all([
        apiRequest<Array<Question & { solution?: string; createdAt?: string }>>(queryUrl, {
          roleCode: session.roleCode,
        }),
        apiRequest<{ total: number; multipleChoice: number; essay: number }>(summaryUrl, {
          roleCode: session.roleCode,
        }),
      ]);
      if (requestId !== publishedPoolRequestRef.current) return;
      publishedPoolLoadedRef.current = cacheKey;
      setClassQuestions(publishedRows.map(toClassQuestion));
      setQuestionSummary(summary);
    } catch (error) {
      console.warn("Không tải được câu hỏi đã xuất bản cho biểu mẫu đề thi:", error);
    }
  }, [item.courseId, session.roleCode]);

  useEffect(() => {
    if (activeTab !== "questions") return;
    void loadClassQuestionBank();
    return () => {
      questionBankRequestRef.current += 1;
      questionBankControllerRef.current?.abort();
    };
  }, [activeTab, loadClassQuestionBank]);

  useEffect(() => {
    if (!manualExamModalOpen && !editingClassExam) return;
    void loadPublishedExamPool();
  }, [manualExamModalOpen, editingClassExam, loadPublishedExamPool]);

  /** Cập nhật từ khóa tìm kiếm ngân hàng câu hỏi sau debounce ở tab con và đưa về trang 1. */
  const handleQuestionSearchCommit = useCallback(
    (nextQuery: string) => {
      setQuestionBankSearch(nextQuery);
      resetQuestionPage();
    },
    [resetQuestionPage],
  );

  /** Làm mới trang câu hỏi và hủy bộ nhớ đệm câu hỏi xuất bản sau khi thay đổi dữ liệu. */
  const refreshQuestionData = async () => {
    publishedPoolLoadedRef.current = null;
    const tasks: Array<Promise<void>> = [];
    if (activeTab === "questions") tasks.push(loadClassQuestionBank());
    if (manualExamModalOpen || editingClassExam) tasks.push(loadPublishedExamPool(true));
    await Promise.all(tasks);
  };

  const selectedAssignmentId = selectedAssignment?.id ?? "";

  // Chỉ tải bài nộp cho đúng bài tập đang được chọn trong tab Bài tập (xóa N+1 tải toàn bộ bài tập).
  useEffect(() => {
    if (activeTab !== "assignments" || !selectedAssignmentId) return;
    const cacheKey = `${item.id}:${selectedAssignmentId}`;
    if (loadedSubmissionKeysRef.current.has(cacheKey)) return;
    let active = true;
    const controller = new AbortController();
    void apiRequest<AssignmentSubmission[]>(
      `/instructor/assignments/${encodeURIComponent(selectedAssignmentId)}/submissions`,
      { roleCode: session.roleCode, signal: controller.signal },
    )
      .then((rows) => {
        if (!active || controller.signal.aborted) return;
        loadedSubmissionKeysRef.current.add(cacheKey);
        setSubmissionsByAssignment((prev) => ({ ...prev, [selectedAssignmentId]: rows }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.warn(`Không tải được bài nộp của ${selectedAssignmentId}:`, error);
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeTab, item.id, selectedAssignmentId, session.roleCode, submissionsRefreshToken]);

  const selectedSubmissions = selectedAssignment
    ? submissionsByAssignment[selectedAssignment.id] ?? []
    : [];

  // Phân tích đường link bài giảng (YouTube, Facebook, Google Drive)
  const handleLinkChange = (value: string) => {
    setLectureInputUrl(value);
    const platform = detectLectureLinkPlatform(value);
    setLectureDetectedPlatform(platform);
    setLectureUrlError(value.trim() && platform === "INVALID" ? invalidLectureLinkMessage : "");
  };

  // Kiểm tra lựa chọn tệp; quá trình tải lên chỉ diễn ra khi lưu.
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validExtensions = [".pdf", ".docx", ".doc", ".pptx", ".ppt", ".jpg", ".png"];
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      notify("Định dạng tệp không được hỗ trợ. Hãy chọn PDF, Word, PowerPoint hoặc Ảnh.", "error");
      return;
    }

    setLectureFileObj(file);
  };

  // Lưu liên kết qua metadata hoặc tải tệp lên, rồi đồng bộ danh sách với máy chủ.
  const handleSaveLecture = async () => {
    if (lectureSaving) return;
    if (!lectureFormTitle.trim()) {
      notify("Vui lòng nhập tên bài giảng!", "error");
      return;
    }
    const lectureUrl = lectureInputUrl.trim();
    if (lectureMethod === "LINK" && detectLectureLinkPlatform(lectureUrl) === "INVALID") {
      notify(invalidLectureLinkMessage, "error");
      return;
    }
    if (lectureMethod === "FILE" && (!lectureFileObj || lectureFileObj.size === 0)) {
      notify("Vui lòng chọn tệp bài giảng hợp lệ.", "error");
      return;
    }
    const targetFolder = lectureFormFolder.trim();
    if (!targetFolder || !customLectureFolders.includes(targetFolder)) {
      notify("Vui lòng chọn hoặc tạo thư mục bài giảng hợp lệ trong lớp trước.", "error");
      return;
    }
    setLectureSaving(true);
    let uploadedId: string | null = null;
    try {
      const tags = [
        "LECTURE",
        ...buildLectureAttachmentTags(lectureAttachedAssignments),
      ];
      let created: Material;
      if (lectureMethod === "LINK") {
        created = await apiRequest<Material>(`/instructor/classes/${encodeURIComponent(item.id)}/materials`, {
          method: "POST", roleCode: session.roleCode,
          body: JSON.stringify({
            name: lectureFormTitle.trim(), mimeType: "text/uri-list",
            sizeBytes: new TextEncoder().encode(lectureUrl).length,
            folder: targetFolder,
            tags: [...tags, `lecture-url:${lectureUrl}`],
            scope: "CLASS",
            visibility: lectureFormVisibility,
          }),
        });
      } else {
        const form = new FormData();
        form.append("file", lectureFileObj!);
        form.append("folder", targetFolder);
        form.append("tags", tags.join(","));
        form.append("scope", "CLASS");
        form.append("visibility", lectureFormVisibility);
        created = await apiRequest<Material>(`/instructor/classes/${encodeURIComponent(item.id)}/material-uploads`, {
          method: "POST", roleCode: session.roleCode, body: form,
        });
      }
      if (!created?.id) throw new Error("Máy chủ không trả về ID bài giảng vừa lưu.");
      uploadedId = created.id;
      if (lectureFormTitle.trim() !== created.name || created.visibility !== lectureFormVisibility) {
        await apiRequest<Material>(`/instructor/materials/${encodeURIComponent(created.id)}`, {
          method: "PATCH", roleCode: session.roleCode,
          body: JSON.stringify({
            name: lectureFormTitle.trim(),
            visibility: lectureFormVisibility,
          }),
        });
      }
      await loadClassData();
      setSelectedLectureId(created.id);
      setSelectedLectureFolder(targetFolder);
      setAddLectureModalOpen(false);
      notify("Đã lưu bài giảng.", "success");

      // Reset form
      setLectureFormTitle("");
      setLectureFormVisibility("PUBLISHED");
      setLectureInputUrl("");
      setLectureFileObj(null);
      setLectureAttachedAssignments([]);
    } catch (err) {
      console.error("Lỗi khi lưu bài giảng:", err);
      if (uploadedId) await loadClassData();
      const detail = err instanceof Error ? err.message : "Không thể lưu bài giảng vào cơ sở dữ liệu";
      notify(uploadedId ? `Đã tạo bài giảng nhưng chưa hoàn tất cập nhật: ${detail}` : detail, "error");
    } finally {
      setLectureSaving(false);
    }
  };

  // Kiểm tra dữ liệu từ biểu mẫu và lưu bài thi hoặc bài tự luận qua API.
  // Select the confirmed exam immediately, including when a subsequent refresh fails.
  const selectCreatedExam = (exam: Exam) => {
    setClassExams(previous => [exam, ...previous.filter(row => row.id !== exam.id)]);
    setSelectedExamId(exam.id);
    examPage.refresh(exam.id);
    setSearchQuery("");
    setSelectedFolder("__ALL__");
    setAssignmentViewMode("list");
  };

  // Kiểm tra ràng buộc thời gian lớp và lưu bài tập hoặc đề thi mới tạo từ trình dựng đề.
  const handleSaveFromBuilder = async (data: Parameters<AssignmentBuilderModalProps["onSaveAssignment"]>[0]) => {
    const title = data.title.trim();
    if (title.length < 3) throw new Error("Tên bài cần ít nhất 3 ký tự.");
    if (item.status === "CLOSED") throw new Error("Lớp đã đóng, không thể tạo bài mới.");

    const now = Date.now();
    const classEnd = new Date(item.endAt).getTime();
    const openAt = data.settings.hasStartAt ? (parseLocalDateTimeInput(data.settings.startAt)?.getTime() ?? NaN) : now;
    const dueAt = data.settings.hasDueAt
      ? (parseLocalDateTimeInput(data.settings.dueAt)?.getTime() ?? NaN)
      : Math.min(now + 7 * 86400000, classEnd);
    if (![classEnd, openAt, dueAt].every(Number.isFinite) || classEnd <= now ||
      dueAt <= now || dueAt <= openAt || dueAt > classEnd) {
      throw new Error("Ngày bắt đầu và hạn nộp phải hợp lệ, nằm trong thời gian lớp và hạn nộp phải ở tương lai.");
    }

    if (data.type === "MULTIPLE_CHOICE") {
      if (!item.courseId) throw new Error("Lớp chưa liên kết khóa học để tạo đề trắc nghiệm.");
      if (data.questions.length === 0) throw new Error("Đề cần có ít nhất một câu hỏi.");
      const durationMinutes = data.settings.hasDuration ? data.settings.durationMinutes : 45;
      if (!Number.isInteger(durationMinutes) || durationMinutes < 1) {
        throw new Error("Thời lượng đề thi phải là số phút nguyên dương.");
      }
      if (!Number.isInteger(data.settings.maxAttempts) || data.settings.maxAttempts < 1 || data.settings.maxAttempts > 10) {
        throw new Error("Số lượt làm bài phải nằm trong khoảng từ 1 đến 10.");
      }

      const questions = data.questions.map((question, index) => {
        const resolvedType = question.questionType ?? "SINGLE_CHOICE";
        const validOptions = question.options
          .filter((option) => option.text.trim())
          .map((option) => {
            const key = option.key.trim().toUpperCase();
            const text = option.text.trim();
            return {
              key,
              text,
              value: resolvedType === "TRUE_FALSE" ? text : `${key}. ${text}`,
            };
          });
        const requestedKeys = (
          question.correctAnswers && question.correctAnswers.length > 0
            ? question.correctAnswers
            : [question.correctAnswer]
        )
          .map((entry) => entry.trim().toUpperCase())
          .filter(Boolean);
        const matchedAnswers = validOptions.filter((option) => requestedKeys.includes(option.key));
        if (question.type !== "Trắc nghiệm một đáp án" ||
          question.content.trim().length < 5 ||
          validOptions.length < 2 ||
          new Set(validOptions.map((option) => option.key)).size !== validOptions.length ||
          new Set(validOptions.map((option) => option.text.toLocaleLowerCase())).size !== validOptions.length ||
          matchedAnswers.length === 0) {
          throw new Error("Câu " + (index + 1) + ": cần nội dung hợp lệ, phương án khác nhau và đáp án đúng.");
        }
        if (!Number.isFinite(question.score) || question.score < 0.01 ||
          Math.abs(Math.round(question.score * 100) - question.score * 100) > 0.000001) {
          throw new Error("Câu " + (index + 1) + ": điểm phải từ 0,01 và có tối đa hai chữ số thập phân.");
        }
        return {
          courseId: item.courseId,
          content: question.content.trim(),
          type: resolvedType,
          options: validOptions.map((option) => option.value),
          correctAnswers: matchedAnswers.map((option) => option.value),
          difficulty: 2,
          tags: ["Trắc nghiệm", "Tạo đề trong lớp"],
        };
      });
      const totalScore = Math.round(data.questions.reduce((sum, question) => sum + question.score, 0) * 100) / 100;
      if (!Number.isFinite(totalScore) || totalScore < 0.25) {
        throw new Error("Tổng điểm đề thi phải ít nhất 0,25 điểm.");
      }

      const imported = await apiRequest<Array<{
        row: number;
        status: "IMPORTED" | "FAILED";
        questionId?: string;
        message: string;
      }>>("/instructor/question-bank/questions/import", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({ questions }),
      });
      const successful = imported.filter((result) => result.status === "IMPORTED" && result.questionId);
      if (successful.length !== questions.length || imported.length !== questions.length) {
        const failed = imported.filter((result) => result.status !== "IMPORTED" || !result.questionId)
          .map((result) => "Câu " + result.row + ": " + result.message).join("; ");
        throw new Error("Chỉ nhập được " + successful.length + "/" + questions.length + " câu. ID đã lưu: " + (successful.map((result) => result.questionId).join(", ") || "không có") + ". " + failed + " Kiểm tra ngân hàng trước khi thử lại để tránh nhập trùng.");
      }
      const questionIds = successful.map((result) => result.questionId!);

      const createdExam = await apiRequest<Exam>("/instructor/exams", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          classId: item.id,
          title,
          questionIds,
          durationMinutes,
          totalScore,
          openAt: new Date(openAt).toISOString(),
          closeAt: new Date(dueAt).toISOString(),
          attemptLimit: data.settings.maxAttempts,
          shuffleQuestions: data.settings.shuffleQuestions,
          aiTutorEnabled: Boolean(data.settings.aiTutorEnabled),
          showAnswersAfterSubmit: Boolean(data.settings.showAnswersAfterSubmit),
          scoreAllocations: questionIds.map((questionId, index) => ({
            questionId,
            score: data.questions[index]!.score,
          })),
        }),
      });
      const publishedExam = createdExam;
      selectCreatedExam(publishedExam);
      notify("Đã tạo và phát hành bài tập trắc nghiệm cho học viên.", "success");
    } else {
      const essayQuestions = data.essayQuestions.map((question) => question.trim()).filter(Boolean);
      if (!essayQuestions.length && !data.attachedFile) {
        throw new Error("Cần nhập ít nhất một câu hỏi tự luận hoặc đính kèm tệp đề.");
      }
      const description = data.description.trim() || "Bài tập tự luận: " + title;
      const instructions = [
        ...essayQuestions.map((question, index) => {
          const qScore = data.essayQuestionScores?.[index];
          const scoreLabel =
            typeof qScore === "number" && Number.isFinite(qScore) && essayQuestions.length > 1
              ? ` (${qScore} điểm)`
              : "";
          return `Câu ${index + 1}${scoreLabel}: ${question}`;
        }),
        ...(data.attachedFile ? ["Xem hoặc tải tệp đề đính kèm để làm bài."] : []),
        "Nhập nội dung bài làm hoặc tải lên tệp câu trả lời.",
      ].join("\n\n");
      if (instructions.length > 10000) {
        throw new Error("Nội dung câu hỏi vượt giới hạn 10.000 ký tự. Hãy rút gọn hoặc sử dụng tệp đề.");
      }

      let sourceMaterialId: string | undefined;
      if (data.attachedFile) {
        const form = new FormData();
        form.append("file", data.attachedFile);
        form.append("folder", "Bài tập tự luận");
        form.append("tags", "ESSAY,ASSIGNMENT");
        form.append("visibility", data.hidden ? "HIDDEN" : "PUBLISHED");
        form.append("scope", "CLASS");
        const uploaded = await apiRequest<Material>(`/instructor/classes/${encodeURIComponent(item.id)}/material-uploads`, {
          method: "POST",
          roleCode: session.roleCode,
          body: form,
        });
        if (!uploaded?.id) throw new Error("Máy chủ không trả về ID tệp đề đã tải lên.");
        sourceMaterialId = uploaded.id;
      }
      const mcPointsRaw = data.scoreBreakdown?.multipleChoicePoints ?? 0;
      const essayPointsRaw = data.scoreBreakdown?.essayPoints ?? 10;
      const mcPoints = Number.isFinite(mcPointsRaw) && mcPointsRaw > 0 ? Math.round(mcPointsRaw * 100) / 100 : 0;
      const essayPoints = Number.isFinite(essayPointsRaw) && essayPointsRaw > 0 ? Math.round(essayPointsRaw * 100) / 100 : 0;
      const rubricCriteria: Array<{ title: string; description: string; maxPoints: number }> = [];
      if (mcPoints > 0) {
        rubricCriteria.push({
          title: "Phần trắc nghiệm",
          description: "Điểm phần trắc nghiệm.",
          maxPoints: mcPoints,
        });
      }
      if (essayPoints > 0) {
        rubricCriteria.push({
          title: "Phần tự luận",
          description: "Điểm phần tự luận.",
          maxPoints: essayPoints,
        });
      }
      if (!rubricCriteria.length) {
        rubricCriteria.push({
          title: "Phần tự luận",
          description: "Điểm phần tự luận.",
          maxPoints: 10,
        });
      }
      const computedMaxScore =
        Math.round(rubricCriteria.reduce((sum, entry) => sum + entry.maxPoints, 0) * 100) / 100;

      let created: Assignment;
      try {
        created = await apiRequest<Assignment>(`/instructor/classes/${encodeURIComponent(item.id)}/assignments`, {
          method: "POST",
          roleCode: session.roleCode,
          body: JSON.stringify({
            title,
            description: description.length >= 10 ? description : "Bài tập tự luận: " + title,
            instructions,
            hidden: data.hidden,
            ...(sourceMaterialId ? { sourceMaterialId } : {}),
            dueAt: new Date(dueAt).toISOString(),
            maxScore: computedMaxScore,
            rubric: rubricCriteria,
          }),
        });
      } catch (error) {
        if (sourceMaterialId) {
          throw new Error(`Tệp đề đã tải lên thành công (ID: ${sourceMaterialId}) nhưng tạo bài tập thất bại: ${error instanceof Error ? error.message : String(error)}. Hãy kiểm tra kho tài liệu trước khi thử lại.`);
        }
        throw error;
      }
      if (created.status !== "PUBLISHED") {
        created = await apiRequest<Assignment>(`/instructor/assignments/${encodeURIComponent(created.id)}/publish`, {
          method: "POST",
          roleCode: session.roleCode,
        });
      }
      setSelectedExamId("");
      setSearchQuery("");
      setSelectedAssignment(created);
      notify(data.hidden ? "Đã tạo bài tập tự luận ở trạng thái ẩn." : "Đã tạo bài tập tự luận cho học viên.", "success");
    }

    await loadClassData();
    setAddAssignmentModalOpen(false);
  };
  // Thư mục bài giảng của lớp học (kết hợp từ dữ liệu thực tế và thư mục giảng viên vừa tạo)
  const lectureFolders = useMemo(
    () => [...customLectureFolders].sort((a, b) => a.localeCompare(b, "vi")),
    [customLectureFolders],
  );

  // Thư mục tài liệu của lớp học (kết hợp từ dữ liệu thực tế và thư mục giảng viên vừa tạo)
  const materialFolders = useMemo(
    () => [...customMaterialFolders].sort((a, b) => a.localeCompare(b, "vi")),
    [customMaterialFolders],
  );

  // Tạo thư mục mới đúng theo tab đang mở (Bài tập, Bài giảng hoặc Tài liệu)
  const handleCreateFolder = async () => {
    const folderName = newFolderInput.trim();
    const kind = activeTab === "lectures" || activeTab === "materials" ? activeTab : "assignments";
    if (!folderName) return;
    try {
      const folders = await apiRequest<{ assignments: string[]; lectures: string[]; materials: string[] }>(
        `/instructor/classes/${encodeURIComponent(item.id)}/folders`,
        { method: "POST", roleCode: session.roleCode, body: JSON.stringify({ kind, name: folderName }) }
      );
      setCustomFolders(folders.assignments);
      setCustomLectureFolders(folders.lectures);
      setCustomMaterialFolders(folders.materials);
    } catch {
      notify("Không tạo được thư mục trong lớp.", "error");
      return;
    }
    if (kind === "lectures") {
      setSelectedLectureFolder(folderName);
      setLectureFormFolder(folderName);
    } else if (kind === "materials") {
      setSelectedMaterialFolder(folderName);
      setMaterialFormFolder(folderName);
    } else {
      setSelectedFolder(folderName);
    }
    setNewFolderInput("");
    setShowNewFolderModal(false);
    notify("Đã tạo thư mục mới!", "success");
  };

  // Xóa học liệu bài giảng tại máy chủ rồi đồng bộ lại danh sách.
  const handleDeleteLecture = async (lectureId: string, lectureTitle: string) => {
    if (lectureSaving || !window.confirm(t(`Bạn có chắc muốn xóa bài giảng "${lectureTitle}" không?`))) return;
    setLectureSaving(true);
    try {
      await apiRequest(`/instructor/materials/${encodeURIComponent(lectureId)}`, {
        method: "DELETE", roleCode: session.roleCode,
      });
      await loadClassData();
      if (selectedLectureForPage?.id === lectureId) {
        setSelectedLectureForPage(null);
      }
      notify("Đã xóa bài giảng thành công!", "success");
    } catch (error) {
      console.error("Lỗi xóa bài giảng:", error);
      notify(error instanceof Error ? error.message : "Không thể xóa bài giảng.", "error");
    } finally {
      setLectureSaving(false);
    }
  };

  // Xử lý thay đổi liên kết bài giảng khi chỉnh sửa
  const handleEditLectureLinkChange = (value: string) => {
    setEditLectureInputUrl(value);
    const platform = detectLectureLinkPlatform(value);
    setEditLectureDetectedPlatform(platform);
    setEditLectureUrlError(value.trim() && platform === "INVALID" ? invalidLectureLinkMessage : "");
  };

  // Ghi nhận tệp thay thế; chỉ gửi lên máy chủ khi người dùng lưu.
  const handleEditLectureFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validExtensions = [".pdf", ".docx", ".doc", ".pptx", ".ppt", ".mp4", ".mov", ".jpg", ".png"];
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      notify("Định dạng tệp không được hỗ trợ. Hãy chọn PowerPoint, Video, PDF hoặc Word.", "error");
      return;
    }
    setEditLectureFileObj(file);
  };

  // Chuyển đổi trạng thái hiển thị hoặc ẩn của bài giảng/tài liệu đối với học viên.
  const handleToggleResourceVisibility = async (
    resourceId: string,
    currentVisibility: "PUBLISHED" | "HIDDEN",
    resourceLabel: string,
  ) => {
    const nextVisibility: "PUBLISHED" | "HIDDEN" =
      currentVisibility === "HIDDEN" ? "PUBLISHED" : "HIDDEN";
    try {
      await apiRequest<Material>(`/instructor/materials/${encodeURIComponent(resourceId)}`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ visibility: nextVisibility }),
      });
      await loadClassData();
      notify(
        nextVisibility === "HIDDEN"
          ? `Đã ẩn "${resourceLabel}" đối với học sinh.`
          : `Đã hiển thị "${resourceLabel}" cho học sinh.`,
        "success",
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không thể cập nhật trạng thái hiển thị.",
        "error",
      );
    }
  };

  // Mở modal sửa bài giảng với đầy đủ dữ liệu nguồn (Link hoặc File) và danh sách bài tập đính kèm.
  const handleOpenEditLecture = (lec: LectureItem) => {
    setEditingLecture({ ...lec });
    setEditLectureFormTitle(lec.title);
    setEditLectureFormVisibility(lec.visibility || "PUBLISHED");
    setEditLectureFormFolder(lec.folder);
    setEditLectureFileObj(null);
    const attachedIds = lec.tags?.length
      ? getLectureAttachedWorkIds(lec.tags)
      : lec.attachedWorkIds?.length
        ? lec.attachedWorkIds
        : lec.attachedExamId
          ? [lec.attachedExamId]
          : [];
    setEditLectureAttachedAssignments(attachedIds);

    if (lec.sourceType === "LINK") {
      setEditLectureMethod("LINK");
      const url = lec.sourceUrl || (lec.youtubeId ? `https://www.youtube.com/watch?v=${lec.youtubeId}` : "");
      setEditLectureInputUrl(url);
      setEditLectureDetectedPlatform(detectLectureLinkPlatform(url));
    } else {
      setEditLectureMethod("FILE");
      setEditLectureInputUrl("");
      setEditLectureDetectedPlatform("INVALID");
    }
    setEditLectureModalOpen(true);
  };

  // Ghi phiên bản tệp mới và metadata vào API, giữ trạng thái khi lưu thất bại.
  const handleSaveEditLecture = async () => {
    if (lectureSaving) return;
    if (!editingLecture || !editLectureFormTitle.trim()) {
      notify("Vui lòng nhập tên bài giảng!", "error");
      return;
    }
    const nextUrl = editLectureInputUrl.trim();
    if (editLectureMethod === "LINK" && detectLectureLinkPlatform(nextUrl) === "INVALID") {
      notify(invalidLectureLinkMessage, "error");
      return;
    }
    if (editLectureMethod === "FILE" && editingLecture.sourceType === "LINK" && !editLectureFileObj) {
      notify("Cần chọn tệp để thay thế nguồn liên kết hiện tại.", "error");
      return;
    }
    if (editLectureMethod === "LINK" && editingLecture.sourceType === "FILE") {
      notify("Để chuyển bài giảng từ tệp sang liên kết, hãy tạo bài giảng liên kết mới.", "error");
      return;
    }
    const targetFolder = editLectureFormFolder.trim() || "Bài giảng chung";
    const tags = stripLectureAttachmentTags(editingLecture.tags ?? []).filter((tag) =>
      !tag.startsWith("Mô tả: ") && !tag.startsWith("youtube:") && !tag.startsWith("lecture-url:"));
    if (!tags.some((tag) => /^(lecture|bài giảng)$/i.test(tag))) tags.push("LECTURE");
    if (editLectureMethod === "LINK") tags.push(`lecture-url:${nextUrl}`);
    tags.push(...buildLectureAttachmentTags(editLectureAttachedAssignments));
    setLectureSaving(true);
    let versionUploaded = false;
    try {
      const path = `/instructor/materials/${encodeURIComponent(editingLecture.id)}`;
      if (editLectureMethod === "FILE" && editLectureFileObj) {
        if (editLectureFileObj.size === 0) throw new Error("Tệp thay thế không có dữ liệu.");
        const form = new FormData();
        form.append("file", editLectureFileObj);
        form.append("folder", targetFolder);
        form.append("tags", tags.join(","));
        form.append("visibility", editLectureFormVisibility);
        await apiRequest<Material>(`${path}/file`, {
          method: "PUT", roleCode: session.roleCode, body: form,
        });
        versionUploaded = true;
      }
      await apiRequest<Material>(path, {
        method: "PATCH", roleCode: session.roleCode,
        body: JSON.stringify({
          name: editLectureFormTitle.trim(),
          folder: targetFolder,
          tags,
          visibility: editLectureFormVisibility,
        }),
      });
      await loadClassData();
      setEditLectureModalOpen(false);
      setEditingLecture(null);
      setEditLectureFileObj(null);
      notify("Đã cập nhật bài giảng thành công!", "success");
    } catch (error) {
      console.error("Lỗi cập nhật bài giảng:", error);
      if (versionUploaded) await loadClassData();
      const detail = error instanceof Error ? error.message : "Lỗi API";
      notify(versionUploaded ? `Đã tải phiên bản mới nhưng metadata chưa lưu xong: ${detail}` : detail, "error");
    } finally {
      setLectureSaving(false);
    }
  };

  // Xóa tài liệu thực tế trên máy chủ rồi đồng bộ lại danh sách.
  const handleDeleteMaterial = async (materialId: string, materialTitle: string) => {
    if (materialSaving || !window.confirm(t(`Bạn có chắc muốn xóa tài liệu "${materialTitle}" không?`))) return;
    setMaterialSaving(true);
    try {
      await apiRequest(`/instructor/materials/${encodeURIComponent(materialId)}`, {
        method: "DELETE", roleCode: session.roleCode,
      });
      setMaterialsList((prev) => prev.filter((m) => m.id !== materialId));
      setSelectedMaterialId((current) => current === materialId ? "" : current);
      setSelectedMaterialForPage((current) => (current?.id === materialId ? null : current));
      notify("Đã xóa tài liệu thành công!", "success");
    } catch (error) {
      console.error("Lỗi xóa tài liệu:", error);
      notify(error instanceof Error ? error.message : "Không thể xóa tài liệu.", "error");
    } finally {
      setMaterialSaving(false);
    }
  };

  // Lấy URL truy cập hợp lệ rồi tải tệp thật từ máy chủ.
  const handleDownloadMaterial = async (materialId: string) => {
    try {
      const access = await apiRequest<{ url: string }>(
        `/materials/${encodeURIComponent(materialId)}/access?action=DOWNLOAD`,
        { roleCode: session.roleCode },
      );
      await downloadApiFile(access.url, session.roleCode);
    } catch (error) {
      console.error("Không tải được tài liệu:", error);
      notify(error instanceof Error ? error.message : "Không tải được tài liệu.", "error");
    }
  };

  // Mở tệp đề tự luận trong tab mới qua URL truy cập có phân quyền.
  const handlePreviewMaterial = async (materialId: string) => {
    const previewWindow = detachOpener(window.open("", "_blank"));
    if (!previewWindow) {
      notify("Trình duyệt đã chặn cửa sổ xem đề.", "error");
      return;
    }
    try {
      const access = await apiRequest<{ url: string }>(
        `/materials/${encodeURIComponent(materialId)}/access?action=PREVIEW`,
        { roleCode: session.roleCode },
      );
      previewWindow.location.href = access.url;
    } catch (error) {
      previewWindow.close();
      notify(error instanceof Error ? error.message : "Không thể xem tệp đề.", "error");
    }
  };

  // Xử lý chọn tệp mới từ máy tính khi chỉnh sửa tài liệu
  const handleEditMaterialFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setEditMaterialFileObj(file);
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    notify(`Đã nhận diện tệp mới: ${file.name} (${sizeMb} MB)`, "info");
  };

  // Mở modal sửa tài liệu và nạp toàn bộ thông tin
  const handleOpenEditMaterial = (mat: MaterialDisplayItem) => {
    setEditingMaterial({ ...mat });
    setEditMaterialFormTitle(mat.title);
    setEditMaterialFormFolder(mat.folder);
    setEditMaterialFormVisibility(mat.visibility || "PUBLISHED");
    setEditMaterialFileObj(null);
    setEditMaterialModalOpen(true);
  };

  // Lưu chỉnh sửa tài liệu bao gồm tệp thay thế từ máy tính
  const handleSaveEditMaterial = async () => {
    if (materialSaving) return;
    if (!editingMaterial || !editMaterialFormTitle.trim()) {
      notify("Vui lòng nhập tên tài liệu!", "error");
      return;
    }
    const targetFolder = editMaterialFormFolder.trim();
    if (!targetFolder || !materialFolders.includes(targetFolder)) {
      notify("Vui lòng chọn thư mục tài liệu hợp lệ trong lớp.", "error");
      return;
    }
    setMaterialSaving(true);
    let versionUploaded = false;
    try {
      const path = `/instructor/materials/${encodeURIComponent(editingMaterial.id)}`;
      const existingTags = rawMaterialsMapRef.current.get(editingMaterial.id)?.tags ?? [];
      const tags = existingTags.filter((tag) => !tag.startsWith("Mô tả: "));
      if (editMaterialFileObj) {
        const form = new FormData();
        form.append("file", editMaterialFileObj);
        form.append("folder", targetFolder);
        form.append("tags", tags.join(","));
        form.append("visibility", editMaterialFormVisibility);
        await apiRequest<Material>(`${path}/file`, { method: "PUT", roleCode: session.roleCode, body: form });
        versionUploaded = true;
      }
      await apiRequest<Material>(path, {
        method: "PATCH", roleCode: session.roleCode,
        body: JSON.stringify({
          name: editMaterialFormTitle.trim(),
          folder: targetFolder,
          tags,
          visibility: editMaterialFormVisibility,
        }),
      });
      await loadClassData();
      setEditMaterialModalOpen(false);
      setEditingMaterial(null);
      setEditMaterialFileObj(null);
      notify("Đã cập nhật tài liệu thành công!", "success");
    } catch (error) {
      console.error("Lỗi cập nhật tài liệu:", error);
      if (versionUploaded) await loadClassData();
      const detail = error instanceof Error ? error.message : "Lỗi API";
      notify(versionUploaded ? `Tệp đã được thay thế nhưng chưa lưu được thông tin: ${detail}` : detail, "error");
    } finally {
      setMaterialSaving(false);
    }
  };

  // Mở hộp thoại xem đề ngay trong lớp học (không điều hướng sang trang Đề thi).
  const openWorkPreview = () => {
    if (selectedClassExam) {
      setPreviewExamContent(selectedClassExam);
      return;
    }
    if (selectedAssignment) {
      setPreviewAssignment(selectedAssignment);
    }
  };

  // Mở chế độ làm thử đề giống học sinh nhưng không lưu dữ liệu lịch sử làm bài.
  const openWorkTrial = () => {
    if (selectedClassExam) {
      setPreviewExam({
        id: selectedClassExam.id,
        title: selectedClassExam.title,
        durationMinutes: selectedClassExam.durationMinutes,
        totalQuestions: selectedClassExam.questionIds.length,
        totalScore: selectedClassExam.totalScore,
        closeAt: selectedClassExam.closeAt,
        questionScores: selectedClassExam.questionScores,
        aiTutorEnabled: selectedClassExam.aiTutorEnabled,
        showAnswersAfterSubmit: selectedClassExam.showAnswersAfterSubmit,
      });
      return;
    }
    if (selectedAssignment) {
      setTrialAssignment(selectedAssignment);
    }
  };

  // Mở hộp thoại chỉnh sửa trực tiếp cho đề trắc nghiệm hoặc bài tự luận trong lớp.
  const openWorkEdit = () => {
    if (selectedClassExam) {
      setEditingClassExam(selectedClassExam);
      return;
    }
    if (selectedAssignment) {
      setEditingAssignment(selectedAssignment);
    }
  };

  // Cập nhật ẩn/hiện hoặc xóa bài tập đang được chọn theo phiên bản hiển thị.
  const changeSelectedWork = async (action: "visibility" | "delete") => {
    const work = selectedWork;
    if (!work || changingWork) return;
    const isExam = Boolean(selectedClassExam);
    const path = "/instructor/" + (isExam ? "exams/" : "assignments/") + encodeURIComponent(work.id);
    if (action === "delete" && !window.confirm('Xóa “' + work.title + '” cùng các bài làm và điểm liên quan?')) return;
    setChangingWork(true);
    try {
      if (action === "delete") {
        await apiRequest(path, { method: "DELETE", roleCode: session.roleCode, body: JSON.stringify({ expectedVersion: work.version }) });
        if (isExam) {
          setClassExams(rows => rows.filter(row => row.id !== work.id));
          examPage.refresh();
          setSelectedExamId(current => current === work.id ? "" : current);
        } else {
          setAssignments(rows => rows.filter(row => row.id !== work.id));
          setSelectedAssignment(row => row?.id === work.id ? null : row);
        }
        setAssignmentViewMode("list");
        notify("Đã xóa bài tập.", "success");
      } else {
        const result = await apiRequest<{ hidden: boolean; version: number }>(path + "/visibility", {
          method: "PATCH", roleCode: session.roleCode, body: JSON.stringify({ hidden: !work.hidden, expectedVersion: work.version }),
        });
        if (isExam) setClassExams(rows => rows.map(row => row.id === work.id ? { ...row, ...result } : row));
        else {
          setAssignments(rows => rows.map(row => row.id === work.id ? { ...row, ...result } : row));
          setSelectedAssignment(row => row?.id === work.id ? { ...row, ...result } : row);
        }
        notify(result.hidden ? "Đã ẩn bài tập." : "Đã hiện bài tập.", "success");
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không cập nhật được bài tập.", "error");
    } finally {
      setChangingWork(false);
    }
  };

  // Mở Hub điều phối chọn phương thức tạo Bài tập hoặc bổ sung Ngân hàng câu hỏi.
  const handleOpenCreationHub = (target: "ASSIGNMENT" | "QUESTION") => {
    setCreationTarget(target);
    setAssignmentHubType(null);
    setOpenedFromCreationHub(false);
    setCreationHubOpen(true);
  };

  // Đóng modal phương thức hiện tại và quay lại màn hình chọn cách tạo khác trong Hub.
  const handleReturnToCreationHub = () => {
    setAddAssignmentModalOpen(false);
    setBuilderInitialMethod(undefined);
    setScanModalOpen(false);
    setAiExamModalOpen(false);
    setManualExamModalOpen(false);
    setAuthoringModalOpen(false);
    setAuthoringPreview(false);
    setCreationHubOpen(true);
  };

  /** Lưu câu hỏi vào ngân hàng thật và chuẩn bị để công bố trong luồng tạo đề. */
  const handleSaveManualQuestion = async () => {
    if (authoringSaving) return;
    if (!item.courseId) {
      notify("Lớp chưa gắn với khóa học nên không thể lưu câu hỏi.", "error");
      return;
    }
    if (authoringContent.trim().length < 5) {
      notify("Nội dung câu hỏi cần ít nhất 5 ký tự.", "error");
      return;
    }
    const options = authoringType === "ESSAY" ? [] : authoringOptions.map((option) => option.trim());
    const correctAnswers = authoringType === "ESSAY" ? [] : [
      ...new Set(authoringCorrect.map((index) => options[index]).filter((answer): answer is string => Boolean(answer))),
    ];
    if (authoringType !== "ESSAY" && (options.some((option) => !option) || options.length < 2 || correctAnswers.length === 0)) {
      notify("Câu trắc nghiệm phải có ít nhất 2 phương án và 1 đáp án đúng hợp lệ.", "error");
      return;
    }
    setAuthoringSaving(true);
    try {
      await apiRequest<Question>("/instructor/question-bank/questions", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          courseId: item.courseId,
          type: authoringType,
          content: authoringContent.trim(),
          options,
          correctAnswers,
          difficulty: authoringDifficulty === "EASY" ? 1 : authoringDifficulty === "MEDIUM" ? 2 : 3,
          tags: ["Soạn thủ công"],
        }),
      });
      await refreshQuestionData();
      setAuthoringModalOpen(false);
      setAuthoringPreview(false);
      setAuthoringContent("");
      notify("Đã lưu câu hỏi nháp vào ngân hàng. Cần duyệt và xuất bản trước khi tạo đề thi.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không lưu được câu hỏi.", "error");
    } finally {
      setAuthoringSaving(false);
    }
  };

  // Mở modal chỉnh sửa câu hỏi trong ngân hàng lớp
  const handleOpenEditQuestion = (q: ClassQuestion) => {
    setEditingQuestionPreview(false);
    setEditingQuestionData({
      id: q.id,
      content: q.content,
      type: q.type || "Trắc nghiệm một đáp án",
      difficulty: q.difficulty || "Thông hiểu",
      source: q.source || "Ngân hàng câu hỏi",
      options: q.options ? [...q.options] : ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
      correctAnswers: q.correctAnswers ? [...q.correctAnswers] : [0],
      solution: q.solution || "",
    });
    setEditingQuestionModalOpen(true);
  };

  // Lưu câu hỏi tại chỗ hoặc chờ API tạo version mới rồi mới xác nhận thành công.
  const handleSaveEditedQuestion = async () => {
    if (!editingQuestionData || editingQuestionSaving) return;
    if (!editingQuestionData.content.trim()) {
      notify("Vui lòng nhập nội dung câu hỏi!", "error");
      return;
    }

    try {
        setEditingQuestionSaving(true);
        const options = editingQuestionData.options.map((option) => option.trim()).filter(Boolean);
        const correctAnswers = editingQuestionData.type === "Tự luận" ? [] : [
          ...new Set(editingQuestionData.correctAnswers.map((idx) => editingQuestionData.options[idx]?.trim()).filter((answer): answer is string => Boolean(answer))),
        ];
        const questionType = editingQuestionData.type === "Tự luận" ? "ESSAY"
          : ["Nhiều đáp án", "Trắc nghiệm nhiều đáp án"].includes(editingQuestionData.type) ? "MULTIPLE_CHOICE"
          : editingQuestionData.type === "Đúng / Sai" ? "TRUE_FALSE"
          : editingQuestionData.type === "Điền khuyết" ? "SHORT_ANSWER" : "SINGLE_CHOICE";
        await apiRequest<{ id: string }>(`/instructor/question-bank/questions/${editingQuestionData.id}`, {
          method: "PATCH",
          roleCode: session.roleCode,
          body: JSON.stringify({
            courseId: item.courseId,
            content: editingQuestionData.content.trim(),
            type: questionType,
            options,
            correctAnswers,
            difficulty: editingQuestionData.difficulty === "Cơ bản" ? 1 : editingQuestionData.difficulty === "Thông hiểu" ? 2 : 3,
            tags: editingQuestionData.source.split(",").map((tag) => tag.trim()).filter(Boolean),
          }),
        });
        await refreshQuestionData();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể cập nhật câu hỏi.", "error");
      return;
    } finally {
      setEditingQuestionSaving(false);
    }

    setEditingQuestionModalOpen(false);
    setEditingQuestionPreview(false);
    setEditingQuestionData(null);
    notify("Đã cập nhật câu hỏi thành công!", "success");
  };

  /** Trộn danh sách độc lập bằng Fisher–Yates để mọi hoán vị có cơ hội như nhau. */
  const shuffleQuestionPool = (questions: ClassQuestion[]): ClassQuestion[] => {
    const result = [...questions];
    for (let index = result.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const current = result[index]!;
      result[index] = result[swapIndex]!;
      result[swapIndex] = current;
    }
    return result;
  };

  /** Chia đều thang điểm mục tiêu cho danh sách mã câu hỏi ngân hàng đang chọn. */
  const buildEqualBankScoreMap = (questionIds: string[], targetTotal: number): Record<string, number> => {
    const equal = distributeEqualQuestionScores(
      questionIds.length,
      targetTotal >= 0.25 ? targetTotal : 10,
    );
    return Object.fromEntries(questionIds.map((qid, idx) => [qid, equal[idx] ?? 1]));
  };

  /** Tạo đề trắc nghiệm hoặc bài tập tự luận đã phát hành từ câu hỏi ngân hàng đúng theo loại bài và mức điểm đã chọn. */
  const persistAndCacheExam = async (
    title: string,
    selectedQuestions: ClassQuestion[],
    shuffleQuestions = false,
    customScoresMap?: Record<string, number>,
  ): Promise<boolean> => {
    if (examSaving) return false;
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      notify("Tiêu đề bài tập cần ít nhất 3 ký tự.", "error");
      return false;
    }
    if (!selectedQuestions.length || selectedQuestions.some((question) => question.status !== "PUBLISHED")) {
      notify("Chỉ được đóng gói từ câu hỏi đã xuất bản trong ngân hàng.", "error");
      return false;
    }
    const openAt = new Date();
    const closeAt = manualExamDueAt ? parseLocalDateTimeInput(manualExamDueAt) : new Date(openAt.getTime() + 7 * 86400000);
    if (!closeAt || closeAt <= openAt) {
      notify("Hạn nộp phải hợp lệ và muộn hơn thời điểm hiện tại.", "error");
      return false;
    }

    const fallbackEqual = distributeEqualQuestionScores(
      selectedQuestions.length,
      manualExamTargetScore >= 0.25 ? manualExamTargetScore : 10,
    );
    const resolvedScores = selectedQuestions.map((question, idx) => {
      const candidate = customScoresMap?.[question.id];
      return typeof candidate === "number" && Number.isFinite(candidate) && candidate >= 0.01
        ? Math.round(candidate * 100) / 100
        : (fallbackEqual[idx] ?? 1);
    });
    const resolvedTotalScore =
      Math.round(resolvedScores.reduce((acc, sc) => acc + sc, 0) * 100) / 100;
    if (!Number.isFinite(resolvedTotalScore) || resolvedTotalScore < 0.25 || resolvedTotalScore > 1000) {
      notify("Tổng điểm bài tập cần nằm trong khoảng từ 0,25 đến 1000 điểm.", "error");
      return false;
    }

    if (bankBuilderAssignmentType === "ESSAY") {
      if (selectedQuestions.some((question) => question.type !== "Tự luận")) {
        notify("Bài tập tự luận chỉ nhận câu hỏi dạng Tự luận. Hãy bỏ chọn các câu trắc nghiệm.", "error");
        return false;
      }
      setExamSaving(true);
      try {
        const instructions = [
          ...selectedQuestions.map((question, idx) => {
            const scoreLabel =
              selectedQuestions.length > 1 ? ` (${resolvedScores[idx]} điểm)` : "";
            return `Câu ${idx + 1}${scoreLabel}: ${question.content.trim()}`;
          }),
          "Nhập nội dung bài làm hoặc tải lên tệp câu trả lời.",
        ].join("\n\n");
        let created = await apiRequest<Assignment>(
          `/instructor/classes/${encodeURIComponent(item.id)}/assignments`,
          {
            method: "POST",
            roleCode: session.roleCode,
            body: JSON.stringify({
              title: trimmedTitle,
              description: `Bài tập tự luận từ ngân hàng câu hỏi: ${trimmedTitle}`,
              instructions,
              hidden: false,
              dueAt: closeAt.toISOString(),
              maxScore: resolvedTotalScore,
              rubric: [
                {
                  title: "Phần tự luận",
                  description: "Điểm phần tự luận.",
                  maxPoints: resolvedTotalScore,
                },
              ],
            }),
          },
        );
        if (created.status !== "PUBLISHED") {
          created = await apiRequest<Assignment>(
            `/instructor/assignments/${encodeURIComponent(created.id)}/publish`,
            {
              method: "POST",
              roleCode: session.roleCode,
            },
          );
        }
        setSelectedExamId("");
        setSearchQuery("");
        setSelectedAssignment(created);
        await loadClassData();
        notify(
          `Đã tạo và phát hành bài tập tự luận '${created.title}' gồm ${selectedQuestions.length} câu (tổng ${resolvedTotalScore} điểm).`,
          "success",
        );
        return true;
      } catch (error) {
        notify(error instanceof Error ? error.message : "Không thể tạo bài tập tự luận.", "error");
        return false;
      } finally {
        setExamSaving(false);
      }
    }

    if (!Number.isInteger(manualExamDuration) || manualExamDuration < 1) {
      notify("Thời lượng đề thi phải là số phút nguyên dương.", "error");
      return false;
    }
    if (selectedQuestions.some((question) => question.type === "Tự luận")) {
      notify("Đề trắc nghiệm chỉ sử dụng câu hỏi trắc nghiệm. Hãy bỏ chọn câu tự luận.", "error");
      return false;
    }

    setExamSaving(true);
    try {
      const created = await apiRequest<Exam>("/instructor/exams", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          classId: item.id,
          title: trimmedTitle,
          questionIds: selectedQuestions.map((question) => question.id),
          durationMinutes: manualExamDuration,
          totalScore: resolvedTotalScore,
          openAt: openAt.toISOString(),
          closeAt: closeAt.toISOString(),
          attemptLimit: 1,
          shuffleQuestions,
          aiTutorEnabled: manualExamTutorEnabled,
          showAnswersAfterSubmit: manualExamShowAnswers,
          scoreAllocations: selectedQuestions.map((question, idx) => ({
            questionId: question.id,
            score: resolvedScores[idx]!,
          })),
        }),
      });
      if (!created?.id) throw new Error("Máy chủ không trả về đề thi vừa tạo.");
      const published = created;
      selectCreatedExam(published);
      await loadClassData();
      notify("Đã tạo và phát hành đề thi '" + published.title + "' gồm " + selectedQuestions.length + " câu (tổng " + resolvedTotalScore + " điểm).", "success");
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể tạo đề thi.", "error");
      return false;
    } finally {
      setExamSaving(false);
    }
  };

  /** Tạo đề từ tập câu hỏi được giáo viên chọn thủ công. */
  const handleCreateExamManual = async () => {
    if (manualExamSelectedQuestions.length === 0) {
      notify("Vui lòng chọn ít nhất một câu hỏi đã xuất bản.", "error");
      return;
    }
    const selected = publishedClassQuestions.filter((question) => manualExamSelectedQuestions.includes(question.id));
    if (selected.length !== manualExamSelectedQuestions.length) {
      notify("Một số câu hỏi không còn trong ngân hàng. Hãy chọn lại.", "error");
      return;
    }
    if (await persistAndCacheExam(manualExamTitle, selected, false, manualExamQuestionScores)) {
      setManualExamModalOpen(false);
      setManualExamTitle("");
      setManualExamSelectedQuestions([]);
      setManualExamQuestionScores({});
      setManualExamCustomScored(false);
    }
  };

  /** Chọn đúng số câu theo ma trận từ nhóm PUBLISHED cùng loại bài và kiểm tra đủ nguồn theo từng mức. */
  const handleTriggerAiCriteriaSelection = () => {
    const pool = scopedPublishedBankQuestions;
    const ratios = [aiRatioBasic, aiRatioMedium, aiRatioHard, aiRatioVeryHard];
    if (!Number.isInteger(aiCriteriaQuestionCount) || aiCriteriaQuestionCount < 1 ||
      ratios.some((ratio) => !Number.isFinite(ratio) || ratio < 0) ||
      ratios.reduce((sum, ratio) => sum + ratio, 0) !== 100) {
      notify("Số câu phải hợp lệ và tổng tỷ lệ độ khó phải bằng 100%.", "error");
      setAiCriteriaPreviewList([]);
      return;
    }
    if (pool.length < aiCriteriaQuestionCount) {
      notify("Không đủ câu hỏi đã xuất bản cho số lượng yêu cầu.", "error");
      setAiCriteriaPreviewList([]);
      return;
    }
    // API hiện hỗ trợ ba độ khó; mốc vận dụng cao được gộp vào vận dụng.
    const basic = Math.round(aiCriteriaQuestionCount * aiRatioBasic / 100);
    const medium = Math.round(aiCriteriaQuestionCount * (aiRatioBasic + aiRatioMedium) / 100) - basic;
    const hard = aiCriteriaQuestionCount - basic - medium;
    const groups = [
      { level: "Cơ bản", count: basic },
      { level: "Thông hiểu", count: medium },
      { level: "Vận dụng", count: hard },
    ];
    const picked: ClassQuestion[] = [];
    for (const group of groups) {
      const available = shuffleQuestionPool(pool.filter((q) =>
        group.level === "Vận dụng" ? ["Vận dụng", "Vận dụng cao"].includes(q.difficulty) : q.difficulty === group.level
      ));
      if (available.length < group.count) {
        notify("Thiếu câu hỏi mức " + group.level + ": cần " + group.count + ", hiện có " + available.length + ".", "error");
        setAiCriteriaPreviewList([]);
        return;
      }
      picked.push(...available.slice(0, group.count));
    }
    const shuffledPicked = shuffleQuestionPool(picked);
    setAiCriteriaPreviewList(shuffledPicked);
    setManualExamCustomScored(false);
    setManualExamQuestionScores(
      buildEqualBankScoreMap(
        shuffledPicked.map((q) => q.id),
        manualExamTargetScore,
      ),
    );
    notify("Đã chọn đủ " + picked.length + " câu theo ma trận độ khó. Hãy xem trước trước khi tạo đề.", "success");
  };

  /** Lưu đề thi từ bản xem trước đã được lựa chọn theo ma trận. */
  const handleCreateExamAiCriteria = async () => {
    if (!aiCriteriaPreviewList.length || aiCriteriaPreviewList.length !== aiCriteriaQuestionCount) {
      notify("Hãy chọn và kiểm tra bản xem trước theo ma trận trước khi tạo đề.", "error");
      return;
    }
    if (!aiCriteriaPreviewIsCurrent) {
      notify("Ngân hàng câu hỏi đã thay đổi so với bản xem trước. Hãy chọn lại.", "error");
      setAiCriteriaPreviewList([]);
      return;
    }
    if (await persistAndCacheExam(manualExamTitle, aiCriteriaPreviewList, false, manualExamQuestionScores)) {
      setManualExamModalOpen(false);
      setManualExamTitle("");
      setAiCriteriaPreviewList([]);
      setManualExamQuestionScores({});
      setManualExamCustomScored(false);
    }
  };

  /** Bốc đủ số câu từ câu hỏi đã xuất bản đúng loại đề đã chọn và tạo đề thi / bài tự luận thật. */
  const handleCreateExamRandom = async () => {
    const pool = scopedPublishedBankQuestions;
    if (!Number.isInteger(randomQuestionCount) || randomQuestionCount < 1 || pool.length < randomQuestionCount) {
      notify("Ngân hàng chưa có đủ câu hỏi đã xuất bản theo phạm vi yêu cầu.", "error");
      return;
    }
    const picked = shuffleQuestionPool(pool).slice(0, randomQuestionCount);
    if (await persistAndCacheExam(manualExamTitle, picked, randomShuffle)) {
      setManualExamModalOpen(false);
      setManualExamTitle("");
    }
  };


  // Lưu thêm tài liệu mới trực tiếp vào cơ sở dữ liệu PostgreSQL
  const handleSaveNewMaterial = async () => {
    if (materialSaving) return;
    if (!materialFormTitle.trim()) {
      notify("Vui lòng nhập tên tài liệu!", "error");
      return;
    }
    if (!materialUploadFile || materialUploadFile.size === 0) {
      notify("Vui lòng chọn tệp tài liệu hợp lệ!", "error");
      return;
    }
    const targetFolder = materialFormFolder.trim();
    if (!targetFolder || !materialFolders.includes(targetFolder)) {
      notify("Vui lòng chọn hoặc tạo thư mục tài liệu hợp lệ trong lớp trước.", "error");
      return;
    }
    setMaterialSaving(true);
    let uploadedId: string | null = null;
    try {
      const form = new FormData();
      form.append("file", materialUploadFile);
      form.append("folder", targetFolder);
      form.append("tags", "");
      form.append("scope", "CLASS");
      form.append("visibility", materialFormVisibility);
      const created = await apiRequest<Material>(`/instructor/classes/${encodeURIComponent(item.id)}/material-uploads`, {
        method: "POST", roleCode: session.roleCode, body: form,
      });
      if (!created?.id) throw new Error("Máy chủ không trả về ID tài liệu vừa tải lên.");
      uploadedId = created.id;
      if (materialFormTitle.trim() !== created.name || created.visibility !== materialFormVisibility) {
        await apiRequest<Material>(`/instructor/materials/${encodeURIComponent(created.id)}`, {
          method: "PATCH", roleCode: session.roleCode,
          body: JSON.stringify({
            name: materialFormTitle.trim(),
            visibility: materialFormVisibility,
          }),
        });
      }
      await loadClassData();
      setSelectedMaterialId(created.id);
      setSelectedMaterialFolder(targetFolder);
      setAddMaterialModalOpen(false);
      setMaterialFormTitle("");
      setMaterialFormVisibility("PUBLISHED");
      setMaterialUploadFile(null);
      notify("Đã tải lên và lưu tài liệu thành công!", "success");
    } catch (err) {
      console.error("Lỗi khi lưu tài liệu:", err);
      if (uploadedId) await loadClassData();
      const detail = err instanceof Error ? err.message : "Lỗi API";
      notify(uploadedId ? `Tệp đã tải lên nhưng bước cập nhật hoặc làm mới thất bại: ${detail}` : detail, "error");
    } finally {
      setMaterialSaving(false);
    }
  };

  // Dùng chung hộp thoại chỉnh sửa bài giảng ở cả màn hình danh sách lẫn trang chi tiết bài giảng.
  const editLectureModal = (
    <EditLectureModal
      open={editLectureModalOpen}
      editingLecture={editingLecture}
      editLectureMethod={editLectureMethod}
      editLectureInputUrl={editLectureInputUrl}
      editLectureUrlError={editLectureUrlError}
      editLectureDetectedPlatform={editLectureDetectedPlatform}
      editLectureFileObj={editLectureFileObj}
      editLectureFormTitle={editLectureFormTitle}
      editLectureFormFolder={editLectureFormFolder}
      editLectureFormVisibility={editLectureFormVisibility}
      lectureFolders={lectureFolders}
      attachableWorks={attachableWorks}
      loadingAttachableWorks={loadingAttachableWorks}
      editLectureAttachedAssignments={editLectureAttachedAssignments}
      onClose={() => {
        setEditLectureModalOpen(false);
        setEditingLecture(null);
      }}
      onSetEditLectureMethod={setEditLectureMethod}
      onEditLinkChange={handleEditLectureLinkChange}
      onEditFileSelect={handleEditLectureFileSelect}
      onSetEditLectureFormTitle={setEditLectureFormTitle}
      onSetEditLectureFormFolder={setEditLectureFormFolder}
      onSetEditLectureFormVisibility={setEditLectureFormVisibility}
      onSetEditLectureAttachedAssignments={setEditLectureAttachedAssignments}
      onSaveEditLecture={() => void handleSaveEditLecture()}
    />
  );

  // =========================================================================
  // TRANG CHI TIẾT XEM BÀI GIẢNG (THEO ẢNH 2 CHUẨN CỦA HỌC SINH VÀ GIẢNG VIÊN)
  // =========================================================================
  if (selectedLectureForPage) {
    return (
      <>
        <InstructorLectureDetailPage
          item={item}
          locale={locale}
          canManageClassContent={canManageClassContent}
          selectedLectureForPage={selectedLectureForPage}
          lectures={lectures}
          lectureFolders={lectureFolders}
          selectedLectureFolder={selectedLectureFolder}
          lectureRightSidebarTab={lectureRightSidebarTab}
          attachableWorks={attachableWorks}
          loadingAttachedWorks={loadingAttachableWorks}
          onBack={() => setSelectedLectureForPage(null)}
          onSelectTab={handleSelectTab}
          onNotify={notify}
          onChangeRightSidebarTab={setLectureRightSidebarTab}
          onSelectLectureFolder={setSelectedLectureFolder}
          onSelectLecture={setSelectedLectureForPage}
          onOpenEditLecture={handleOpenEditLecture}
          onDeleteLecture={(id, title) => void handleDeleteLecture(id, title)}
          onDownloadMaterial={(materialId) => void handleDownloadMaterial(materialId)}
          onOpenAttachedWork={(work) => {
            setSelectedLectureForPage(null);
            handleSelectTab("assignments");
            if (work.kind === "EXAM") {
              setSelectedAssignment(null);
              setSelectedExamId(work.id);
              setAssignmentViewMode("detail");
            } else {
              const matched = assignments.find((entry) => entry.id === work.id) ?? null;
              setSelectedExamId("");
              setSelectedAssignment(matched);
              setAssignmentViewMode("detail");
            }
          }}
        />
        {editLectureModal}
      </>
    );
  }

  /** Chuyển item tài liệu của lớp giảng viên sang dữ liệu cho trang xem chi tiết. */
  const toInstructorViewerItem = (mat: MaterialDisplayItem): MaterialViewerItem => {
    const meta = materialsMetaById[mat.id];
    return {
      id: mat.id,
      title: mat.title,
      fileType: mat.fileType,
      mimeType: meta?.mimeType,
      sizeBytes: meta?.sizeBytes,
      size: mat.size,
      uploadedAt: mat.uploadedAt,
      folder: mat.folder,
      visibility: mat.visibility,
    };
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5">
      {selectedMaterialForPage ? (
        <MaterialViewerPage
          material={toInstructorViewerItem(selectedMaterialForPage)}
          materials={materialsList.map(toInstructorViewerItem)}
          folders={materialFolders}
          selectedFolder={materialPageFolder}
          onSelectFolder={setMaterialPageFolder}
          onSelectMaterial={(next) => {
            const matched = materialsList.find((entry) => entry.id === next.id);
            if (matched) setSelectedMaterialForPage(matched);
          }}
          onBack={() => setSelectedMaterialForPage(null)}
          backLabel="Quay lại tài liệu"
          allFolderLabel="Tất cả tài liệu"
          showVisibilityStatus={true}
          onDownload={(target) => void handleDownloadMaterial(target.id)}
          classContext={{
            name: item.name || "Lớp học",
            code: item.code || "OPS-K01",
            shareUrl:
              typeof window !== "undefined"
                ? window.location.href
                : `https://windedu.vn/c/${item.code}`,
            onCopyShareLink: async () => {
              try {
                await copyTextToClipboard(window.location.href);
                notify("Đã sao chép link lớp học!", "success");
              } catch {
                notify("Không thể sao chép liên kết lớp học.", "error");
              }
            },
            onSelectTab: (tab) => {
              setSelectedMaterialForPage(null);
              handleSelectTab(tab);
            },
          }}
          managementActions={
            canManageClassContent
              ? {
                  onEdit: () => handleOpenEditMaterial(selectedMaterialForPage),
                  onToggleVisibility: () =>
                    void handleToggleResourceVisibility(
                      selectedMaterialForPage.id,
                      selectedMaterialForPage.visibility,
                      selectedMaterialForPage.title,
                    ),
                  onMove: () =>
                    handleOpenMoveItem(
                      selectedMaterialForPage.id,
                      selectedMaterialForPage.title,
                      "MATERIAL",
                    ),
                  onDelete: () =>
                    void handleDeleteMaterial(
                      selectedMaterialForPage.id,
                      selectedMaterialForPage.title,
                    ),
                }
              : undefined
          }
        />
      ) : (
      /* =========================================================================
          KHUNG BỐ CỤC 2 CỘT ĐỒNG BỘ HOÀN TOÀN VỚI HỌC SINH
          ========================================================================= */
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* =========================================================================
            CỘT 1: THANH HEADER DỌC CỦA LỚP HỌC (SIDEBAR CỦA GIÁO VIÊN - CHUẨN DESIGN HỌC SINH)
            ========================================================================= */}
        <aside className="w-full lg:w-56 shrink-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 shadow-xs">
            {/* Nút quay lại danh sách lớp */}
            <button
              type="button"
              onClick={onBack || (() => router.push("/courses"))}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 transition-colors mb-3 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Quay lại danh sách lớp</span>
            </button>

            {/* Thông tin lớp học */}
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
              <div className="flex items-center gap-2.5">
                <ClassAvatar
                  avatarUrl={item.avatarUrl}
                  name={item.name || item.code}
                  sizeClass="size-10"
                  iconSize={18}
                />
                <div className="min-w-0 flex-1">
                  <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-1" title={item.name || item.code}>
                    {item.name || item.code}
                  </h1>
                  <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                    Mã lớp: <strong className="text-blue-600 dark:text-blue-400">{item.code}</strong>
                  </p>
                </div>
              </div>

              {/* Chia sẻ lớp học */}
              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[9px] uppercase font-bold text-slate-400 block leading-tight mb-1">
                  Chia sẻ lớp học
                </span>
                <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-600 dark:text-slate-300 truncate flex-1 font-mono">
                    {typeof window !== "undefined" ? window.location.href : `https://windedu.vn/c/${item.code}`}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await copyTextToClipboard(window.location.href);
                        notify("Đã sao chép liên kết lớp học!");
                      } catch {
                        notify("Không thể sao chép liên kết lớp học.", "error");
                      }
                    }}
                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
                    title="Sao chép link"
                  >
                    <Share2 size={13} />
                  </button>
                </div>
              </div>
            </div>

            {/* Danh sách 9 chức năng chính của lớp học */}
            <nav className="space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 py-1">
                Danh mục
              </p>
              {[
                { id: "feed" as const, label: "Bảng tin", icon: MessageSquare },
                { id: "schedule" as const, label: "Lịch học", icon: CalendarDays },
                { id: "members" as const, label: "Thành viên", icon: Users },
                { id: "roles" as const, label: "Vai trò", icon: UserCheck },
                { id: "assignments" as const, label: "Bài tập", icon: ListChecks },
                { id: "gradebook" as const, label: "Bảng điểm", icon: Award },
                { id: "lectures" as const, label: "Bài giảng", icon: Video },
                { id: "materials" as const, label: "Tài liệu", icon: FolderOpen },
                { id: "questions" as const, label: "Ngân hàng câu hỏi", icon: FileQuestion },
              ].map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectTab(id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                      active
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <Icon size={15} className={active ? "text-blue-600 dark:text-blue-400" : "text-slate-400"} />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </nav>

            {/* MỤC CÀI ĐẶT LỚP HỌC (NẰM DƯỚI ĐÁY SIDEBAR, TÁCH BIỆT HẲN RA) */}
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleSelectTab("settings")}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                  activeTab === "settings"
                    ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                }`}
              >
                <Settings size={15} className={activeTab === "settings" ? "text-blue-600 dark:text-blue-400" : "text-slate-400"} />
                <span className="truncate">Cài đặt lớp học</span>
              </button>
            </div>
          </div>
        </aside>

        {/* =========================================================================
            NỘI DUNG CHÍNH (THAY ĐỔI THEO TAB ĐANG CHỌN)
            ========================================================================= */}
        <main className="flex-1 min-w-0 space-y-4">
        {/* TAB 1: BẢNG TIN LỚP HỌC (ĐỒNG BỘ GIAO DIỆN & TÍNH NĂNG VỚI HỌC SINH) */}
        {activeTab === "feed" && (
          <ClassFeedView
            classItem={item}
            courseName={course?.name}
            teacherName={session.user.name || "Wind Fall"}
          />
        )}

        {/* TAB 2: LỊCH HỌC */}
        {activeTab === "schedule" && (
          <ClassSchedulePanel
            classItem={item}
            roleCode={session.roleCode}
            canManage={canManageClassContent}
            canTransitionStatus={canManageClassContent}
            locale={locale}
            notify={notify}
            t={t}
          />
        )}

        {/* TAB 3: THÀNH VIÊN */}
        {activeTab === "members" && (
          <InstructorMembersTab
            instructorName={session.user.name}
            instructorEmail={session.user.email}
            learners={learners}
          />
        )}

        {/* TAB 4: VAI TRÒ (THÊM ĐỒNG GIÁO VIÊN ĐỂ CHẤM ĐIỂM) */}
        {activeTab === "roles" && (
          <InstructorRolesTab
            currentUserId={session.user.id}
            currentUserName={session.user.name}
            currentUserEmail={session.user.email}
            instructors={instructors}
          />
        )}

        {/* TAB 5: BÀI TẬP (HỖ TRỢ DANH SÁCH 3 CỘT VÀ XEM CHI TIẾT BẢNG ĐIỂM CHO CẢ TRẮC NGHIỆM & TỰ LUẬN) */}
        {activeTab === "assignments" && (
          <InstructorAssignmentsTab
            roleCode={session.roleCode}
            locale={locale}
            learners={learners}
            assignments={assignments}
            visibleExams={visibleExams}
            selectedWork={selectedWork}
            selectedClassExam={selectedClassExam}
            selectedAssignment={selectedAssignment}
            selectedSubmissions={selectedSubmissions}
            submissionsByAssignment={submissionsByAssignment}
            assignmentViewMode={assignmentViewMode}
            assignmentListDisplayMode={assignmentListDisplayMode}
            assignmentSort={assignmentSort}
            searchQuery={searchQuery}
            selectedFolder={selectedFolder}
            customFolders={customFolders}
            changingWork={changingWork}
            workDetails={workDetails}
            examPage={examPage}
            onSetAssignmentViewMode={setAssignmentViewMode}
            onSetAssignmentListDisplayMode={setAssignmentListDisplayMode}
            onSetAssignmentSort={setAssignmentSort}
            onSetSearchQuery={setSearchQuery}
            onSetSelectedFolder={setSelectedFolder}
            onOpenNewFolderModal={() => setShowNewFolderModal(true)}
            onOpenCreationHub={() => handleOpenCreationHub("ASSIGNMENT")}
            onSelectExam={(examId) => setSelectedExamId(examId)}
            onSelectAssignment={(work) => {
              setSelectedExamId("");
              setSelectedAssignment(work);
            }}
            onOpenWorkPreview={openWorkPreview}
            onOpenWorkTrial={openWorkTrial}
            onOpenWorkEdit={openWorkEdit}
            onToggleVisibility={() => void changeSelectedWork("visibility")}
            onDeleteWork={() => void changeSelectedWork("delete")}
            onPreviewMaterial={(materialId) => void handlePreviewMaterial(materialId)}
            onDownloadMaterial={(materialId) => void handleDownloadMaterial(materialId)}
          />
        )}

        {/* Bảng điểm theo dữ liệu thật từ API lớp học. */}
        {activeTab === "gradebook" && (
          <InstructorGradebookTab
            classId={item.id}
            roleCode={session.roleCode}
            className={item.name}
            gradebook={gradebook}
            assessments={gradebookAssessments}
            onRefreshGradebook={() => void loadClassGradebookTab(true)}
          />
        )}
        {/* TAB 7: BÀI GIẢNG */}
        {activeTab === "lectures" && (
          <InstructorLecturesTab
            lectures={lectures}
            lectureFolders={lectureFolders}
            selectedLectureFolder={selectedLectureFolder}
            selectedLectureId={selectedLectureId}
            canManageClassContent={canManageClassContent}
            onSelectFolder={setSelectedLectureFolder}
            onSelectLectureId={setSelectedLectureId}
            onOpenLecturePage={setSelectedLectureForPage}
            onOpenAddLecture={() => {
              const defaultFolder = customLectureFolders.includes(selectedLectureFolder)
                ? selectedLectureFolder
                : (customLectureFolders[0] ?? "");
              setLectureFormFolder(defaultFolder);
              setLectureFormVisibility("PUBLISHED");
              setLectureAttachedAssignments([]);
              setAddLectureModalOpen(true);
            }}
            onOpenNewFolder={() => setShowNewFolderModal(true)}
            onToggleVisibility={(id, visibility, title) => void handleToggleResourceVisibility(id, visibility, title)}
            onEditLecture={handleOpenEditLecture}
            onMoveLecture={(id, title) => handleOpenMoveItem(id, title, "LECTURE")}
            onDeleteLecture={(id, title) => void handleDeleteLecture(id, title)}
          />
        )}

        {/* TAB 8: TÀI LIỆU */}
        {activeTab === "materials" && (
          <InstructorMaterialsTab
            materials={materialsList}
            materialMimeTypes={materialMimeTypes}
            materialFolders={materialFolders}
            selectedMaterialFolder={selectedMaterialFolder}
            selectedMaterialId={selectedMaterialId}
            canManageClassContent={canManageClassContent}
            onSelectFolder={setSelectedMaterialFolder}
            onSelectMaterialId={setSelectedMaterialId}
            onOpenMaterialPage={(material) => {
              setMaterialPageFolder(selectedMaterialFolder);
              setSelectedMaterialForPage(material);
            }}
            onOpenAddMaterial={() => {
              const defaultFolder = customMaterialFolders.includes(selectedMaterialFolder)
                ? selectedMaterialFolder
                : (customMaterialFolders[0] ?? "");
              setMaterialFormFolder(defaultFolder);
              setMaterialFormVisibility("PUBLISHED");
              setAddMaterialModalOpen(true);
            }}
            onOpenNewFolder={() => setShowNewFolderModal(true)}
            onDownloadMaterial={(id) => void handleDownloadMaterial(id)}
            onToggleVisibility={(id, visibility, title) => void handleToggleResourceVisibility(id, visibility, title)}
            onEditMaterial={handleOpenEditMaterial}
            onMoveMaterial={(id, title) => handleOpenMoveItem(id, title, "MATERIAL")}
            onDeleteMaterial={(id, title) => void handleDeleteMaterial(id, title)}
          />
        )}

        {/* TAB 9: NGÂN HÀNG CÂU HỎI LỚP HỌC */}
        {activeTab === "questions" && (
          <InstructorQuestionsTab
            className={item.name}
            questionBankTab={questionBankTab}
            questionBankSearch={questionBankSearch}
            questionBankDifficulty={questionBankDifficulty}
            questionSummary={questionSummary}
            questionBankLoading={questionBankLoading}
            questionBankError={questionBankError}
            pagedClassQuestions={pagedClassQuestions}
            questionDisplayPage={questionDisplayPage}
            questionPageSize={questionPageSize}
            questionTotalItems={questionTotalItems}
            onChangeTab={(nextTab) => {
              setQuestionBankTab(nextTab);
              resetQuestionPage();
            }}
            onSearchCommit={handleQuestionSearchCommit}
            onChangeDifficulty={(nextDifficulty) => {
              setQuestionBankDifficulty(nextDifficulty);
              resetQuestionPage();
            }}
            onPageChange={setQuestionPage}
            onPageSizeChange={setQuestionPageSize}
            onRetry={() => void loadClassQuestionBank()}
            onOpenCreateExam={() => {
              const targetType = questionBankTab === "ESSAY" ? "ESSAY" : "MULTIPLE_CHOICE";
              setOpenedFromCreationHub(false);
              setBankBuilderAssignmentType(targetType);
              setManualExamTargetScore(10);
              setManualExamQuestionScores({});
              setManualExamCustomScored(false);
              setManualExamSelectedQuestions([]);
              setManualExamSearch("");
              setManualExamDifficulties([]);
              setManualDifficultyDropdownOpen(false);
              setAiCriteriaPreviewList([]);
              setExamCreationMode("MANUAL");
              setManualExamTitle(
                t(
                  targetType === "ESSAY"
                    ? `Bài tập tự luận lớp ${item.name} - ${new Date().toLocaleDateString(locale)}`
                    : `Đề kiểm tra lớp ${item.name} - ${new Date().toLocaleDateString(locale)}`,
                ),
              );
              setManualExamModalOpen(true);
            }}
            onOpenCreateQuestion={() => handleOpenCreationHub("QUESTION")}
            onEditQuestion={handleOpenEditQuestion}
          />
        )}

        {/* TAB 10: CÀI ĐẶT LỚP HỌC (TÁCH BIỆT) */}
        {activeTab === "settings" && (
          <InstructorSettingsTab
            item={item}
            course={course}
            roleCode={session.roleCode}
            onClassUpdated={onClassUpdated}
          />
        )}
      </main>
      </div>
      )}

      <AddLectureModal
        open={addLectureModalOpen}
        className={item.name}
        lectureMethod={lectureMethod}
        lectureInputUrl={lectureInputUrl}
        lectureUrlError={lectureUrlError}
        lectureDetectedPlatform={lectureDetectedPlatform}
        lectureFileObj={lectureFileObj}
        lectureFormTitle={lectureFormTitle}
        lectureFormVisibility={lectureFormVisibility}
        lectureFormFolder={lectureFormFolder}
        customLectureFolders={customLectureFolders}
        attachableWorks={attachableWorks}
        loadingAttachableWorks={loadingAttachableWorks}
        lectureAttachedAssignments={lectureAttachedAssignments}
        onClose={() => setAddLectureModalOpen(false)}
        onSetLectureMethod={setLectureMethod}
        onLinkChange={handleLinkChange}
        onFileSelect={handleFileSelect}
        onSetLectureFormTitle={setLectureFormTitle}
        onSetLectureFormVisibility={setLectureFormVisibility}
        onSetLectureFormFolder={setLectureFormFolder}
        onSetLectureAttachedAssignments={setLectureAttachedAssignments}
        onOpenCreateAssignmentNow={() => {
          setOpenedFromCreationHub(false);
          setAssignmentHubType(null);
          setBuilderInitialMethod(undefined);
          setAddLectureModalOpen(false);
          setAddAssignmentModalOpen(true);
        }}
        onSaveLecture={() => void handleSaveLecture()}
      />

      {addAssignmentModalOpen && (
        <AssignmentBuilderModal
          open
          onClose={() => {
            setAddAssignmentModalOpen(false);
            setBuilderInitialMethod(undefined);
            setOpenedFromCreationHub(false);
          }}
          onBackToHub={openedFromCreationHub ? handleReturnToCreationHub : undefined}
          targetClassName={item.name || item.code}
          targetClassEndAt={item.endAt}
          initialType={assignmentHubType ?? undefined}
          initialMethod={builderInitialMethod}
          onSaveAssignment={handleSaveFromBuilder}
        />
      )}

      <AssignmentStatsModal
        open={statsModalOpen}
        locale={locale}
        selectedAssignment={selectedAssignment}
        selectedSubmissions={selectedSubmissions}
        selectedStudentAttempt={selectedStudentAttempt}
        onSelectStudentAttempt={setSelectedStudentAttempt}
        onClose={() => setStatsModalOpen(false)}
      />

      <NewFolderModal
        open={showNewFolderModal}
        value={newFolderInput}
        onChange={setNewFolderInput}
        onClose={() => setShowNewFolderModal(false)}
        onCreate={() => void handleCreateFolder()}
      />

      {/* =========================================================================
          MODAL THÊM ĐỒNG GIÁO VIÊN
          ========================================================================= */}
      {/* Modal làm thử đề trắc nghiệm dành cho giáo viên (không lưu lịch sử) */}
      <ExamTakingModal
        open={Boolean(previewExam)}
        onClose={() => setPreviewExam(null)}
        exam={previewExam}
        isInstructorPreview={true}
      />

      <ClassExamPreviewModal
        exam={previewExamContent}
        classNameLabel={item.name || item.code}
        roleCode={session.roleCode}
        onClose={() => setPreviewExamContent(null)}
        onTryExam={(target) => {
          setPreviewExam({
            id: target.id,
            title: target.title,
            durationMinutes: target.durationMinutes,
            totalQuestions: target.questionIds.length,
            totalScore: target.totalScore,
            closeAt: target.closeAt,
            questionScores: target.questionScores,
            aiTutorEnabled: target.aiTutorEnabled,
            showAnswersAfterSubmit: target.showAnswersAfterSubmit,
          });
        }}
        onEditExam={(target) => setEditingClassExam(target)}
      />

      <ClassAssignmentPreviewModal
        assignment={previewAssignment}
        locale={locale}
        onClose={() => setPreviewAssignment(null)}
        onPreviewMaterial={(materialId) => void handlePreviewMaterial(materialId)}
        onDownloadMaterial={(materialId) => void handleDownloadMaterial(materialId)}
        onTryAssignment={(target) => setTrialAssignment(target)}
        onEditAssignment={(target) => setEditingAssignment(target)}
      />

      <ClassAssignmentTrialModal
        assignment={trialAssignment}
        locale={locale}
        onClose={() => setTrialAssignment(null)}
        onPreviewMaterial={(materialId) => void handlePreviewMaterial(materialId)}
        onDownloadMaterial={(materialId) => void handleDownloadMaterial(materialId)}
      />

      <ClassExamEditModal
        exam={editingClassExam}
        roleCode={session.roleCode}
        classCourseId={item.courseId}
        classEndAt={item.endAt}
        classQuestions={classQuestions}
        onClose={() => setEditingClassExam(null)}
        onSaved={async () => {
          examPage.refresh();
          await loadClassData();
        }}
      />

      <ClassAssignmentEditModal
        assignment={editingAssignment}
        classId={item.id}
        classEndAt={item.endAt}
        roleCode={session.roleCode}
        onClose={() => setEditingAssignment(null)}
        onSaved={loadClassData}
      />

      {editLectureModal}

      <AddMaterialModal
        open={addMaterialModalOpen}
        materialSaving={materialSaving}
        materialFormTitle={materialFormTitle}
        materialFormFolder={materialFormFolder}
        materialUploadFile={materialUploadFile}
        materialFormVisibility={materialFormVisibility}
        customMaterialFolders={customMaterialFolders}
        onClose={() => setAddMaterialModalOpen(false)}
        onSetMaterialFormTitle={setMaterialFormTitle}
        onSetMaterialFormFolder={setMaterialFormFolder}
        onSetMaterialUploadFile={setMaterialUploadFile}
        onSetMaterialFormVisibility={setMaterialFormVisibility}
        onSave={() => void handleSaveNewMaterial()}
      />

      <EditMaterialModal
        open={editMaterialModalOpen}
        editingMaterial={editingMaterial}
        materialSaving={materialSaving}
        editMaterialFileObj={editMaterialFileObj}
        editMaterialFormTitle={editMaterialFormTitle}
        editMaterialFormFolder={editMaterialFormFolder}
        editMaterialFormVisibility={editMaterialFormVisibility}
        materialFolders={materialFolders}
        onClose={() => {
          setEditMaterialModalOpen(false);
          setEditingMaterial(null);
        }}
        onFileSelect={handleEditMaterialFileSelect}
        onSetTitle={setEditMaterialFormTitle}
        onSetFolder={setEditMaterialFormFolder}
        onSetVisibility={setEditMaterialFormVisibility}
        onSave={() => void handleSaveEditMaterial()}
      />

      <CreationHubModal
        open={creationHubOpen}
        className={item.name}
        creationTarget={creationTarget}
        assignmentHubType={assignmentHubType}
        onClose={() => setCreationHubOpen(false)}
        onSetAssignmentHubType={setAssignmentHubType}
        onChooseManualQuestion={() => {
          setOpenedFromCreationHub(true);
          setCreationHubOpen(false);
          setAuthoringModalOpen(true);
        }}
        onChooseScanQuestion={() => {
          setOpenedFromCreationHub(true);
          setCreationHubOpen(false);
          setScanTargetMode("BANK_ONLY");
          setScanModalOpen(true);
        }}
        onChooseManualAssignment={() => {
          setOpenedFromCreationHub(true);
          setCreationHubOpen(false);
          setBuilderInitialMethod("MANUAL");
          setAddAssignmentModalOpen(true);
        }}
        onChooseScanAssignment={() => {
          if (!assignmentHubType) return;
          setOpenedFromCreationHub(true);
          setCreationHubOpen(false);
          setScanTargetMode(assignmentHubType);
          setScanModalOpen(true);
        }}
        onChooseAiAssignment={() => {
          if (!assignmentHubType) return;
          setOpenedFromCreationHub(true);
          setCreationHubOpen(false);
          setAiBuilderMode(assignmentHubType);
          setAiExamModalOpen(true);
        }}
        onChooseBankAssignment={() => {
          if (!assignmentHubType) return;
          setOpenedFromCreationHub(true);
          setBankBuilderAssignmentType(assignmentHubType);
          setManualExamTargetScore(10);
          setManualExamQuestionScores({});
          setManualExamCustomScored(false);
          setManualExamSelectedQuestions([]);
          setManualExamSearch("");
          setManualExamDifficulties([]);
          setManualDifficultyDropdownOpen(false);
          setAiCriteriaPreviewList([]);
          setExamCreationMode("MANUAL");
          setCreationHubOpen(false);
          setManualExamModalOpen(true);
        }}
        onChooseDocumentParseAssignment={() => {
          setOpenedFromCreationHub(true);
          setCreationHubOpen(false);
          setBuilderInitialMethod("AI");
          setAddAssignmentModalOpen(true);
        }}
      />

      <ManualQuestionAuthoringModal
        open={authoringModalOpen}
        openedFromCreationHub={openedFromCreationHub}
        authoringPreview={authoringPreview}
        authoringType={authoringType}
        authoringDifficulty={authoringDifficulty}
        authoringContent={authoringContent}
        authoringOptions={authoringOptions}
        authoringCorrect={authoringCorrect}
        authoringSaving={authoringSaving}
        onTogglePreview={() => setAuthoringPreview((prev) => !prev)}
        onSetType={setAuthoringType}
        onSetDifficulty={setAuthoringDifficulty}
        onSetContent={setAuthoringContent}
        onSetOptions={setAuthoringOptions}
        onSetCorrect={setAuthoringCorrect}
        onReturnToHub={handleReturnToCreationHub}
        onClose={() => {
          setAuthoringModalOpen(false);
          setAuthoringPreview(false);
          setOpenedFromCreationHub(false);
        }}
        onSave={() => void handleSaveManualQuestion()}
      />

      <SmartExamScanModal
        open={scanModalOpen}
        courseId={item.courseId}
        roleCode={session.roleCode}
        targetMode={scanTargetMode}
        targetClassEndAt={item.endAt}
        onClose={() => {
          setScanModalOpen(false);
          setOpenedFromCreationHub(false);
        }}
        onBackToHub={openedFromCreationHub ? handleReturnToCreationHub : undefined}
        onImported={refreshQuestionData}
        onSaveAssignment={handleSaveFromBuilder}
      />

      <AiExamBuilderModal
        open={aiExamModalOpen}
        initialMode={aiBuilderMode}
        classId={item.id}
        defaultSubject={item.subject || course?.subject || course?.name || undefined}
        targetClassEndAt={item.endAt}
        roleCode={session.roleCode}
        onClose={() => {
          setAiExamModalOpen(false);
          setOpenedFromCreationHub(false);
        }}
        onBackToHub={openedFromCreationHub ? handleReturnToCreationHub : undefined}
        onSaveAssignment={handleSaveFromBuilder}
      />

      <EditBankQuestionModal
        open={editingQuestionModalOpen}
        editingQuestionData={editingQuestionData}
        editingQuestionPreview={editingQuestionPreview}
        editingQuestionSaving={editingQuestionSaving}
        onTogglePreview={() => setEditingQuestionPreview((prev) => !prev)}
        onSetData={setEditingQuestionData}
        onClose={() => {
          setEditingQuestionModalOpen(false);
          setEditingQuestionPreview(false);
          setEditingQuestionData(null);
        }}
        onSave={() => void handleSaveEditedQuestion()}
      />

      <ManualExamFromBankModal
        open={manualExamModalOpen}
        openedFromCreationHub={openedFromCreationHub}
        examSaving={examSaving}
        bankBuilderAssignmentType={bankBuilderAssignmentType}
        examCreationMode={examCreationMode}
        manualExamTitle={manualExamTitle}
        manualExamDuration={manualExamDuration}
        manualExamDueAt={manualExamDueAt}
        manualExamTargetScore={manualExamTargetScore}
        manualExamQuestionScores={manualExamQuestionScores}
        manualExamCustomScored={manualExamCustomScored}
        manualExamTutorEnabled={manualExamTutorEnabled}
        manualExamShowAnswers={manualExamShowAnswers}
        manualExamSelectedQuestions={manualExamSelectedQuestions}
        manualExamSearch={manualExamSearch}
        manualExamDifficulties={manualExamDifficulties}
        manualDifficultyDropdownOpen={manualDifficultyDropdownOpen}
        manualDifficultyFilterRef={manualDifficultyFilterRef}
        manualExamDifficultyCounts={manualExamDifficultyCounts}
        manualExamVisibleQuestions={manualExamVisibleQuestions}
        manualExamAllVisibleSelected={manualExamAllVisibleSelected}
        scopedPublishedBankQuestions={scopedPublishedBankQuestions}
        publishedQuestionStats={publishedQuestionStats}
        aiCriteriaQuestionCount={aiCriteriaQuestionCount}
        aiCriteriaPreset={aiCriteriaPreset}
        aiRatioBasic={aiRatioBasic}
        aiRatioMedium={aiRatioMedium}
        aiRatioHard={aiRatioHard}
        aiRatioVeryHard={aiRatioVeryHard}
        aiCriteriaPreviewList={aiCriteriaPreviewList}
        aiCriteriaPreviewIsCurrent={aiCriteriaPreviewIsCurrent}
        randomQuestionCount={randomQuestionCount}
        randomShuffle={randomShuffle}
        buildEqualBankScoreMap={buildEqualBankScoreMap}
        onClose={() => {
          setManualExamModalOpen(false);
          setOpenedFromCreationHub(false);
        }}
        onReturnToHub={handleReturnToCreationHub}
        onSetExamCreationMode={setExamCreationMode}
        onSetTitle={setManualExamTitle}
        onSetDuration={setManualExamDuration}
        onSetDueAt={setManualExamDueAt}
        onSetTargetScore={setManualExamTargetScore}
        onSetQuestionScores={setManualExamQuestionScores}
        onSetCustomScored={setManualExamCustomScored}
        onSetTutorEnabled={setManualExamTutorEnabled}
        onSetShowAnswers={setManualExamShowAnswers}
        onSetSelectedQuestions={setManualExamSelectedQuestions}
        onSetSearch={setManualExamSearch}
        onSetDifficulties={setManualExamDifficulties}
        onSetDifficultyDropdownOpen={setManualDifficultyDropdownOpen}
        onSetAiCriteriaQuestionCount={setAiCriteriaQuestionCount}
        onSetAiCriteriaPreset={setAiCriteriaPreset}
        onSetAiRatioBasic={setAiRatioBasic}
        onSetAiRatioMedium={setAiRatioMedium}
        onSetAiRatioHard={setAiRatioHard}
        onSetAiRatioVeryHard={setAiRatioVeryHard}
        onClearAiCriteriaPreview={() => setAiCriteriaPreviewList([])}
        onTriggerAiCriteriaSelection={handleTriggerAiCriteriaSelection}
        onSetRandomQuestionCount={setRandomQuestionCount}
        onSetRandomShuffle={setRandomShuffle}
        onCreateManual={() => void handleCreateExamManual()}
        onCreateAiCriteria={() => void handleCreateExamAiCriteria()}
        onCreateRandom={() => void handleCreateExamRandom()}
      />

      <MoveClassItemModal
        open={moveItemModalOpen}
        itemForMove={itemForMove}
        targetDestinationClassId={targetDestinationClassId}
        targetDestinationFolder={targetDestinationFolder}
        loadingDestinationFolders={loadingDestinationFolders}
        targetDestinationFolders={targetDestinationFolders}
        movableDestinationClasses={movableDestinationClasses}
        onSetDestinationClassId={setTargetDestinationClassId}
        onSetDestinationFolder={setTargetDestinationFolder}
        onClose={() => setMoveItemModalOpen(false)}
        onConfirm={() => void handleConfirmMoveItem()}
      />
    </div>
  );
}

