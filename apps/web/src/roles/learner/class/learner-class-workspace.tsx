"use client";

import { InlineFilePreview } from "@/features/academic/inline-file-preview";
import { SubmissionFile } from "@/features/academic/submission-file";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClassFeedView } from "@/features/class-feed/class-feed-view";
import { ClassAvatar } from "@/shared/ui/class-avatar";
import { canLearnerJoinSession } from "@/features/class-detail/live-session-utils";
import { LectureSidebarNavigation } from "@/features/class-detail/lecture-sidebar-navigation";
import { ClassFolderEntry } from "@/features/class-detail/class-folder-entry";
import { ClassMaterialRow } from "@/features/class-detail/class-material-row";
import { LectureRightSidebar } from "@/features/materials/lecture-right-sidebar";
import { isMaterialAiQaSupported } from "@/features/materials/material-ai-tutor-panel";
import {
  MaterialViewerPage,
  resolveMaterialMimeType,
  type MaterialViewerItem,
} from "@/features/materials/material-viewer-page";
import {
  ResourceSourceIcon,
  detectResourceIconKind,
  getResourceKindLabel,
  getResourceShortBadge,
  resolveShortMaterialFormat,
} from "@/shared/ui/resource-source-icon";
import {
  ArrowLeft,
  Calendar,
  CalendarDays,
  FileText,
  Video,
  Folder,
  MessageSquare,
  Users,
  Search,
  Play,
  Download,
  Eye,
  MessageCircle,
  X,
  Share2,
  ChevronDown,
  ArrowRight,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Lock,
  AlertCircle,
  Info,
  ClipboardList,
} from "lucide-react";
import type {
  LearningClass,
  Course,
  LearnerExamSummary,
  Assignment,
  Material,
  LearnerResult,
  LiveSession,
  GradebookAssessmentColumn,
  GradebookResponse,
  GradebookRow,
} from "@/lib/learning-types";
import { apiRequest, downloadApiFile, previewApiFile } from "@/lib/api-client";
import { copyTextToClipboard } from "@/lib/clipboard";
import { isMaterialForClass, loadClassMaterials } from "@/lib/materials";
import {
  detectLectureLinkPlatform,
  getLectureEmbedUrl,
  getLectureSourceUrl,
  getLectureYoutubeId,
} from "@/lib/lecture-links";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { RichText } from "@/shared/ui/ui";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { ClassGradebookTable, normalizeGradebookResponse } from "@/features/academic/class-gradebook-table";
import { ExamTakingModal, type ExamTakingData } from "./exam-taking-modal";
import { filterLearnerAssignments, filterLearnerFiles, getLearnerFolderNames } from "./learner-class-workspace.helpers";
import { detachOpener, safeExternalUrl } from "@/lib/safe-content";

interface LearnerClassWorkspaceProps {
  item: LearningClass;
  course: Course | null;
  teacherName?: string;
  instructors?: Array<{
    instructorId: string;
    role?: string;
    displayName?: string;
    email?: string | null;
    avatarUrl?: string;
  }>;
  onBack?: () => void;
}

type SubTab = "feed" | "schedule" | "members" | "assignments" | "lectures" | "materials" | "gradebook";

export interface AttemptRecord {
  id: string;
  attemptNo: number;
  score?: number;
  maxScore: number;
  submittedAt?: string;
  feedback?: string;
  answers?: Array<{
    questionId: string;
    questionTitle?: string;
    submittedAnswers?: string[];
    correctAnswers?: string[];
    awardedScore?: number;
    maxScore?: number;
  }>;
}

interface AssignmentItem {
  id: string;
  title: string;
  type: "EXAM" | "ESSAY";
  durationMinutes?: number;
  dueAt?: string;
  status: "PENDING" | "SUBMITTED" | "GRADED";
  score?: number;
  maxScore?: number;
  totalQuestions?: number;
  remainingAttempts?: number | null;
  attemptLimit?: number;
  completedAttempts?: number;
  folder?: string;
  subtypeText?: string;
  scoringMethod?: string;
  createdAt?: string;
  aiTutorEnabled?: boolean;
  showAnswersAfterSubmit?: boolean;
  latestAttempt?: AttemptRecord;
}

interface LectureItem {
  id: string;
  title: string;
  fileType: "mp4" | "mp3" | "pptx" | "pdf" | "other";
  mimeType?: string;
  sizeBytes?: number;
  platform?: "YOUTUBE" | "FACEBOOK" | "DRIVE" | "DIRECT" | "INVALID";
  duration?: string;
  teacher: string;
  uploadedAt: string;
  folder?: string;
  progressPercent?: number;
  viewsCount?: number;
  sourceUrl?: string;
  youtubeId?: string;
  attachedExamId?: string;
  attachedExamTitle?: string;
}

interface MaterialItem {
  id: string;
  title: string;
  fileType: string;
  mimeType?: string;
  sizeBytes?: number;
  size?: string;
  uploadedAt: string;
  folder?: string;
  pageCount?: number;
  downloadsCount?: number;
}

/** Xác định màu sắc thái điểm số theo quy định:
 * - < 5.0đ: Màu đỏ dạng báo động
 * - >= 8.5đ: Màu xanh lục thành tích
 * - 5.0 - 8.4đ: Màu xanh lam nhạt
 * - Chưa có điểm: Trung tính
 */
function getScoreTheme(score?: number | null) {
  if (score === undefined || score === null) {
    return {
      badgeBg: "bg-slate-700 text-slate-200 border border-slate-600",
      barColor: "bg-slate-400",
      textColor: "text-slate-500 dark:text-slate-400",
      label: "Chưa làm bài",
      isGraded: false,
    };
  }
  if (score < 5.0) {
    return {
      badgeBg: "bg-rose-600 text-white shadow-rose-950/30 shadow-md ring-1 ring-rose-500",
      barColor: "bg-rose-600",
      textColor: "text-rose-600 dark:text-rose-400 font-bold",
      label: `${score.toFixed(1)} điểm`,
      isGraded: true,
    };
  }
  if (score >= 8.5) {
    return {
      badgeBg: "bg-emerald-600 text-white shadow-emerald-950/30 shadow-md ring-1 ring-emerald-500",
      barColor: "bg-emerald-500",
      textColor: "text-emerald-600 dark:text-emerald-400 font-bold",
      label: `${score.toFixed(1)} điểm`,
      isGraded: true,
    };
  }
  return {
    badgeBg: "bg-sky-500 text-white shadow-sky-950/30 shadow-md ring-1 ring-sky-400",
    barColor: "bg-sky-500",
    textColor: "text-sky-600 dark:text-sky-400 font-bold",
    label: `${score.toFixed(1)} điểm`,
    isGraded: true,
  };
}

/** Component Không gian Chi tiết Lớp học dành cho Học sinh theo phong cách SHub Classroom */
export function LearnerClassWorkspace({
  item,
  course,
  teacherName = "Wind Fall",
  instructors,
  onBack,
}: LearnerClassWorkspaceProps) {
  const router = useRouter();
  const { session, notify } = useApp();
  const { locale } = useI18n();

  // Tab điều hướng dọc của học sinh: mặc định là bảng tin ("feed"), lưu bền vững qua URL và sessionStorage
  const [activeTab, setActiveTab] = useState<SubTab>(() => {
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab") as SubTab | null;
      const validTabs: SubTab[] = [
        "feed",
        "schedule",
        "members",
        "assignments",
        "lectures",
        "materials",
        ...(item.allowPeerGradeViewing ? ["gradebook" as const] : []),
      ];
      if (tabParam && validTabs.includes(tabParam)) return tabParam;

      const stored = sessionStorage.getItem(`class_tab_learner_${item.id}`) as SubTab | null;
      if (stored && validTabs.includes(stored)) return stored;
    }
    return "feed";
  });

  /** Chuyển tab và đồng bộ vào URL query params cùng sessionStorage để khi F5 không bị mất trang */
  const handleSelectTab = useCallback(
    (tab: SubTab) => {
      setActiveTab(tab);
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(`class_tab_learner_${item.id}`, tab);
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

  // Dữ liệu thật nạp từ cơ sở dữ liệu backend
  const [classExams, setClassExams] = useState<LearnerExamSummary[]>([]);
  const [classAssignments, setClassAssignments] = useState<Assignment[]>([]);
  const [classMaterials, setClassMaterials] = useState<Material[]>([]);
  const [learnerResults, setLearnerResults] = useState<LearnerResult[]>([]);
  const [classSessions, setClassSessions] = useState<LiveSession[]>([]);
  const [gradebook, setGradebook] = useState<GradebookRow[]>([]);
  const [gradebookAssessments, setGradebookAssessments] = useState<GradebookAssessmentColumn[]>([]);
  const [gradebookError, setGradebookError] = useState("");
  const [gradebookLoading, setGradebookLoading] = useState(false);
  const [gradebookSearch, setGradebookSearch] = useState("");
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);
  const [assignmentsLoadedForClass, setAssignmentsLoadedForClass] = useState<string | null>(null);
  const assignmentsLoadedClassRef = useRef<string | null>(null);
  const assignmentsRequestRef = useRef(0);
  const assignmentsControllerRef = useRef<AbortController | null>(null);
  const materialsLoadedClassRef = useRef<string | null>(null);
  const materialsRequestRef = useRef(0);
  const materialsControllerRef = useRef<AbortController | null>(null);
  const sessionsLoadedClassRef = useRef<string | null>(null);
  const sessionsRequestRef = useRef(0);
  const sessionsControllerRef = useRef<AbortController | null>(null);

  // Loads the read-only class gradebook only when the manager allows peer visibility.
  useEffect(() => {
    if (!item.allowPeerGradeViewing || activeTab !== "gradebook") return;
    let active = true;
    const controller = new AbortController();
    setGradebookLoading(true);
    setGradebookError("");
    void apiRequest<GradebookResponse | GradebookRow[]>(`/academic/classes/${encodeURIComponent(item.id)}/gradebook`, { signal: controller.signal })
      .then((payload) => {
        if (active) {
          const normalized = normalizeGradebookResponse(payload);
          setGradebookAssessments(normalized.assessments);
          setGradebook(normalized.rows);
          setGradebookError("");
        }
      })
      .catch((error: unknown) => {
        if (active) setGradebookError(error instanceof Error ? error.message : "Không tải được bảng điểm.");
      })
      .finally(() => { if (active) setGradebookLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [activeTab, item.id, item.allowPeerGradeViewing]);

  // Resets a stale gradebook selection when the manager disables visibility.
  useEffect(() => {
    if (!item.allowPeerGradeViewing && activeTab === "gradebook") handleSelectTab("feed");
  }, [activeTab, handleSelectTab, item.allowPeerGradeViewing]);

  useEffect(() => {
    // Chuyển nhanh sang tab Lịch học khi người dùng mở thông báo buổi học ngay trong lớp đang xem.
    const handleExternalTabSelect = (event: Event) => {
      const detail = (event as CustomEvent<{ classId?: string; tab?: string }>).detail;
      if (detail?.classId === item.id && detail.tab === "schedule") {
        handleSelectTab("schedule");
      }
    };
    window.addEventListener("select-class-tab", handleExternalTabSelect);
    return () => window.removeEventListener("select-class-tab", handleExternalTabSelect);
  }, [handleSelectTab, item.id]);

  // State trang xem chi tiết bài giảng và tài liệu độc lập (khai báo trước useEffect reset theo item.id)
  const [selectedLectureForPage, setSelectedLectureForPage] = useState<LectureItem | null>(null);
  const [lectureRightSidebarTab, setLectureRightSidebarTab] = useState<"playlist" | "ai">("playlist");
  const [lecturePageFolder, setLecturePageFolder] = useState<string>("__ALL__");
  const [selectedMaterialForPage, setSelectedMaterialForPage] = useState<MaterialItem | null>(null);
  const [materialPageFolder, setMaterialPageFolder] = useState<string>("__ALL__");

  // Xóa dữ liệu theo lớp khi chuyển sang lớp khác để tránh hiển thị dữ liệu cũ giữa hai lớp.
  useEffect(() => {
    assignmentsLoadedClassRef.current = null;
    setAssignmentsLoadedForClass(null);
    materialsLoadedClassRef.current = null;
    sessionsLoadedClassRef.current = null;
    setClassExams([]);
    setClassAssignments([]);
    setClassMaterials([]);
    setLearnerResults([]);
    setClassSessions([]);
    setSelectedLectureForPage(null);
    setLectureRightSidebarTab("playlist");
    setSelectedMaterialForPage(null);
    setDataLoadError(null);
  }, [item.id]);

  /** Tải bài thi, bài tập và kết quả của học viên chỉ khi mở tab Bài tập. */
  const loadAssignmentsTab = useCallback(async (force = false) => {
    if (!force && assignmentsLoadedClassRef.current === item.id) return;
    const requestId = ++assignmentsRequestRef.current;
    assignmentsControllerRef.current?.abort();
    const controller = new AbortController();
    assignmentsControllerRef.current = controller;
    const classId = encodeURIComponent(item.id);
    const responses = await Promise.allSettled([
      apiRequest<LearnerExamSummary[]>(`/learner/classes/${classId}/exams`, { signal: controller.signal }),
      apiRequest<Assignment[]>(`/academic/assignments?classId=${classId}`, { signal: controller.signal }),
      apiRequest<LearnerResult[]>("/learner/results", { signal: controller.signal }),
    ] as const);
    if (requestId !== assignmentsRequestRef.current || controller.signal.aborted) return;
    const [exams, assignments, results] = responses;
    if (exams.status === "fulfilled" && Array.isArray(exams.value)) setClassExams(exams.value);
    if (assignments.status === "fulfilled" && Array.isArray(assignments.value)) setClassAssignments(assignments.value);
    if (results.status === "fulfilled" && Array.isArray(results.value)) setLearnerResults(results.value);
    const failedCount = responses.filter((response) => response.status === "rejected" || !Array.isArray(response.value)).length;
    if (failedCount === 0) {
      assignmentsLoadedClassRef.current = item.id;
      setAssignmentsLoadedForClass(item.id);
    }
    setDataLoadError(failedCount ? `Không tải được ${failedCount} nguồn dữ liệu lớp học. Vui lòng thử tải lại.` : null);
  }, [item.id]);

  /** Tải danh sách học liệu và bài giảng chỉ khi mở tab Bài giảng hoặc Tài liệu. */
  const loadMaterialsTab = useCallback(async (force = false) => {
    if (!force && materialsLoadedClassRef.current === item.id) return;
    const requestId = ++materialsRequestRef.current;
    materialsControllerRef.current?.abort();
    const controller = new AbortController();
    materialsControllerRef.current = controller;
    const classId = encodeURIComponent(item.id);
    try {
      const materials = await loadClassMaterials<Material>(classId, { signal: controller.signal });
      if (requestId !== materialsRequestRef.current || controller.signal.aborted) return;
      if (Array.isArray(materials)) {
        materialsLoadedClassRef.current = item.id;
        setClassMaterials(materials.filter((material) => isMaterialForClass(material, item.id)));
        setDataLoadError(null);
      } else {
        setDataLoadError("Không tải được 1 nguồn dữ liệu lớp học. Vui lòng thử tải lại.");
      }
    } catch {
      if (requestId === materialsRequestRef.current && !controller.signal.aborted) {
        setDataLoadError("Không tải được 1 nguồn dữ liệu lớp học. Vui lòng thử tải lại.");
      }
    }
  }, [item.id]);

  /** Tải lịch buổi học trực tuyến của lớp chỉ khi mở tab Lịch học. */
  const loadScheduleTab = useCallback(async (force = false) => {
    if (!force && sessionsLoadedClassRef.current === item.id) return;
    const requestId = ++sessionsRequestRef.current;
    sessionsControllerRef.current?.abort();
    const controller = new AbortController();
    sessionsControllerRef.current = controller;
    try {
      const sessions = await apiRequest<LiveSession[]>("/sessions", { signal: controller.signal });
      if (requestId !== sessionsRequestRef.current || controller.signal.aborted) return;
      if (Array.isArray(sessions)) {
        sessionsLoadedClassRef.current = item.id;
        setClassSessions(sessions.filter((entry) => entry.classId === item.id));
        setDataLoadError(null);
      } else {
        setDataLoadError("Không tải được 1 nguồn dữ liệu lớp học. Vui lòng thử tải lại.");
      }
    } catch {
      if (requestId === sessionsRequestRef.current && !controller.signal.aborted) {
        setDataLoadError("Không tải được 1 nguồn dữ liệu lớp học. Vui lòng thử tải lại.");
      }
    }
  }, [item.id]);

  /** Tải lại nguồn dữ liệu của tab đang mở sau khi nộp bài hoặc bấm Tải lại. */
  const loadClassData = useCallback(async () => {
    if (activeTab === "assignments") await loadAssignmentsTab(true);
    else if (activeTab === "lectures" || activeTab === "materials") await loadMaterialsTab(true);
    else if (activeTab === "schedule") await loadScheduleTab(true);
  }, [activeTab, loadAssignmentsTab, loadMaterialsTab, loadScheduleTab]);

  useEffect(() => {
    if (activeTab !== "assignments") return;
    void loadAssignmentsTab();
    return () => { assignmentsRequestRef.current += 1; assignmentsControllerRef.current?.abort(); };
  }, [activeTab, loadAssignmentsTab]);

  useEffect(() => {
    if (activeTab !== "lectures" && activeTab !== "materials") return;
    void loadMaterialsTab();
    return () => { materialsRequestRef.current += 1; materialsControllerRef.current?.abort(); };
  }, [activeTab, loadMaterialsTab]);

  useEffect(() => {
    if (activeTab !== "schedule") return;
    void loadScheduleTab();
    return () => { sessionsRequestRef.current += 1; sessionsControllerRef.current?.abort(); };
  }, [activeTab, loadScheduleTab]);

  // Danh sách giảng viên lớp học (hiển thị 1 hoặc 2 giáo viên kèm avatar thật)
  const displayInstructors = useMemo(() => {
    if (instructors && instructors.length > 0) {
      return instructors.map((inst, index) => ({
        id: inst.instructorId,
        name: inst.displayName || (index === 0 ? teacherName : `Giảng viên ${index + 1}`),
        role: inst.role === "PRIMARY" ? "Giáo viên chính" : "Giảng viên",
        avatarUrl: inst.avatarUrl,
        email: inst.email,
      }));
    }
    return item.instructorIds.map((id, index) => ({
      id,
      name: index === 0 ? teacherName : `Giảng viên ${index + 1}`,
      role: index === 0 ? "Giáo viên chính" : "Giảng viên",
      avatarUrl: undefined,
      email: undefined,
    }));
  }, [instructors, item.instructorIds, teacherName]);

  // State cho Lịch học: Dạng Tuần (Lưới) hoặc Dạng Tháng (Danh sách)
  const [scheduleView, setScheduleView] = useState<"week" | "month">("week");

  // State cho Bài tập & Kiểm tra
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [assignmentSort, setAssignmentSort] = useState<"alpha" | "newest" | "due">("newest");
  const [selectedAssignmentFolder, setSelectedAssignmentFolder] = useState<string>("__ALL__");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [assignmentFolderExpanded, setAssignmentFolderExpanded] = useState<Record<string, boolean>>({});
  const [isAssignmentDetailExpanded, setIsAssignmentDetailExpanded] = useState<boolean>(true);
  const [activeExamForTaking, setActiveExamForTaking] = useState<ExamTakingData | null>(null);
  const [activeEssayAssignment, setActiveEssayAssignment] = useState<Assignment | null>(null);
  const [essayContent, setEssayContent] = useState("");
  const [essayFiles, setEssayFiles] = useState<File[]>([]);
  const [removedEssayAttachmentIds, setRemovedEssayAttachmentIds] = useState<string[]>([]);
  const [essayError, setEssayError] = useState<string | null>(null);
  const [essaySubmitting, setEssaySubmitting] = useState(false);
  const [confirmEssaySubmitOpen, setConfirmEssaySubmitOpen] = useState(false);

  // State quản lý xem lại bài làm & lịch sử nhiều lần nộp bài
  const [selectedAttemptForReview, setSelectedAttemptForReview] = useState<{
    examTitle: string;
    showAnswersAfterSubmit?: boolean;
    attempt: AttemptRecord;
  } | null>(null);

  // Chỉ nạp danh sách đề thi/bài tập khi bài giảng đang mở thực sự có đính kèm bài tập/đề thi.
  useEffect(() => {
    if (!selectedLectureForPage?.attachedExamId && !selectedLectureForPage?.attachedExamTitle) return;
    void loadAssignmentsTab();
  }, [selectedLectureForPage?.attachedExamId, selectedLectureForPage?.attachedExamTitle, loadAssignmentsTab]);

  // State thông báo toast hiện đại (thay thế hoàn toàn alert popup của trình duyệt)
  const [toast, setToast] = useState<{
    id: string;
    message: string;
    type?: "info" | "warning" | "success";
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  /** Kích hoạt hiển thị thông báo toast mềm mại góc màn hình */
  const showToast = useCallback(
    (
      message: string,
      options?: {
        type?: "info" | "warning" | "success";
        actionLabel?: string;
        onAction?: () => void;
      },
    ) => {
      setToast({
        id: `toast-${Date.now()}`,
        message,
        type: options?.type || "info",
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      });
    },
    [],
  );

  // Mở tab ngay từ thao tác người dùng, sau đó xác nhận quyền tham gia trên máy chủ.
  const joinClassSession = async (liveSession: LiveSession) => {
    const meetingWindow = detachOpener(window.open("", "_blank"));
    if (!meetingWindow) {
      showToast("Trình duyệt đã chặn cửa sổ phòng học.", { type: "warning" });
      return;
    }
    meetingWindow.opener = null;
    try {
      const result = await apiRequest<{ attendeeUrl: string }>(`/learner/sessions/${encodeURIComponent(liveSession.id)}/join`, {
        method: "POST",
        roleCode: session.roleCode,
      });
      const meetingUrl = safeExternalUrl(result.attendeeUrl);
      if (!meetingUrl) throw new Error("Liên kết phòng học không hợp lệ.");
      meetingWindow.location.replace(meetingUrl);
    } catch (error) {
      meetingWindow.close();
      showToast(error instanceof Error ? error.message : "Không thể tham gia phòng học.", { type: "warning" });
    }
  };

  // Lấy URL ký ngắn hạn và tải về tệp mà máy chủ cho phép truy cập.
  const downloadClassMaterial = async (materialId: string) => {
    try {
      const access = await apiRequest<{ url: string }>(`/materials/${encodeURIComponent(materialId)}/access?action=DOWNLOAD`, { roleCode: session.roleCode });
      await downloadApiFile(access.url, session.roleCode);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Không thể tải tài liệu.", { type: "warning" });
    }
  };

  // Mở trước cửa sổ xem tài liệu để tránh trình duyệt chặn sau yêu cầu bất đồng bộ.
  const previewClassMaterial = (materialId: string, title: string) => {
    const previewWindow = detachOpener(window.open("", "_blank"));
    if (!previewWindow) {
      showToast("Trình duyệt đã chặn cửa sổ xem trước.", { type: "warning" });
      return;
    }
    void (async () => {
      try {
        const access = await apiRequest<{ url: string }>(`/materials/${encodeURIComponent(materialId)}/access?action=PREVIEW`, { roleCode: session.roleCode });
        await previewApiFile(access.url, session.roleCode, title, previewWindow);
      } catch (error) {
        previewWindow.close();
        showToast(error instanceof Error ? error.message : "Không thể xem trước tài liệu.", { type: "warning" });
      }
    })();
  };

  /** Đóng hộp thoại bài tự luận và xóa danh sách tệp tạm chưa lưu. */
  const closeEssayAssignment = () => {
    setConfirmEssaySubmitOpen(false);
    setActiveEssayAssignment(null);
    setEssayFiles([]);
    setRemovedEssayAttachmentIds([]);
    setEssayError(null);
  };

  /** Mở đúng luồng làm bài thi hoặc nộp bài tự luận theo loại bài tập. */
  const openAssignment = (assignment: AssignmentItem) => {
    if (assignment.type === "ESSAY") {
      const source = classAssignments.find((item) => item.id === assignment.id);
      if (!source) {
        showToast("Không tìm thấy bài tập trong dữ liệu lớp. Hãy tải lại trang.", { type: "warning" });
        return;
      }
      setConfirmEssaySubmitOpen(false);
      setActiveEssayAssignment(source);
      setEssayContent(source.submission?.content ?? "");
      setEssayFiles([]);
      setRemovedEssayAttachmentIds([]);
      setEssayError(null);
      return;
    }
    setActiveExamForTaking({
      id: assignment.id,
      title: assignment.title,
      durationMinutes: assignment.durationMinutes ?? 0,
      totalQuestions: assignment.totalQuestions,
      remainingAttempts: assignment.remainingAttempts,
      totalScore: assignment.maxScore,
      closeAt: assignment.dueAt,
      aiTutorEnabled: assignment.aiTutorEnabled,
      showAnswersAfterSubmit: assignment.showAnswersAfterSubmit,
    });
  };

  /** Kiểm tra tệp đính kèm trước khi thêm vào bài nộp tự luận. */
  const chooseEssayFiles = (files: FileList | null) => {
    if (!files || !activeEssayAssignment) return;
    const next = [...essayFiles, ...Array.from(files)];
    const keptCount = (activeEssayAssignment.submission?.attachments ?? []).filter(
      (file) => !removedEssayAttachmentIds.includes(file.id),
    ).length;
    if (next.length + keptCount > 5) {
      setEssayError("Mỗi bài nộp được đính kèm tối đa 5 tệp.");
      return;
    }
    const invalid = next.find((file) => file.size <= 0 || file.size > 20 * 1024 * 1024 || !/\.(jpe?g|png|webp|pdf|docx?|txt)$/i.test(file.name));
    if (invalid) {
      setEssayError(`Tệp ${invalid.name} phải đúng định dạng cho phép và không vượt quá 20 MB.`);
      return;
    }
    setEssayFiles(next);
    setEssayError(null);
  };

  /** Kiểm tra bài tự luận hợp lệ rồi mở hộp thoại xác nhận tránh bấm nhầm khi nộp bài. */
  const submitEssayAssignment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeEssayAssignment || essaySubmitting) return;
    const keptAttachmentIds = (activeEssayAssignment.submission?.attachments ?? [])
      .filter((file) => !removedEssayAttachmentIds.includes(file.id))
      .map((file) => file.id);
    if (!essayContent.trim() && essayFiles.length === 0 && keptAttachmentIds.length === 0) {
      setEssayError("Cần nhập nội dung hoặc đính kèm ít nhất một tệp.");
      return;
    }
    setEssayError(null);
    setConfirmEssaySubmitOpen(true);
  };

  /** Nộp nội dung và tệp lên API bài tập cùng revision sau khi học viên đã xác nhận. */
  const executeSubmitEssayAssignment = async () => {
    if (!activeEssayAssignment || essaySubmitting) return;
    const keptAttachmentIds = (activeEssayAssignment.submission?.attachments ?? [])
      .filter((file) => !removedEssayAttachmentIds.includes(file.id))
      .map((file) => file.id);
    if (!essayContent.trim() && essayFiles.length === 0 && keptAttachmentIds.length === 0) {
      setConfirmEssaySubmitOpen(false);
      setEssayError("Cần nhập nội dung hoặc đính kèm ít nhất một tệp.");
      return;
    }
    const body = new FormData();
    body.set("content", essayContent.trim());
    body.set("expectedRevision", String(activeEssayAssignment.submission?.revision ?? 0));
    if (activeEssayAssignment.submission) {
      body.set("keepAttachmentIds", JSON.stringify(keptAttachmentIds));
    }
    essayFiles.forEach((file) => body.append("files", file));
    setEssaySubmitting(true);
    setEssayError(null);
    try {
      await apiRequest(`/learner/assignments/${encodeURIComponent(activeEssayAssignment.id)}/submissions`, {
        method: "POST",
        body,
      });
      setConfirmEssaySubmitOpen(false);
      setActiveEssayAssignment(null);
      setEssayFiles([]);
      setRemovedEssayAttachmentIds([]);
      showToast("Đã lưu bài nộp tự luận.", { type: "success" });
      await loadClassData();
    } catch (error) {
      setConfirmEssaySubmitOpen(false);
      setEssayError(error instanceof Error ? error.message : "Không nộp được bài tập. Hãy thử lại.");
    } finally {
      setEssaySubmitting(false);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Danh sách bài tập & đề thi: 100% LẤY DỮ LIỆU THẬT TỪ DATABASE CỦA LỚP
  const assignmentsList: AssignmentItem[] = useMemo(() => {
    const dbExams: AssignmentItem[] = classExams.map((exam) => {
      const r = learnerResults.find(
        (r) => r.attempt && r.attempt.examId === exam.id,
      );
      const latestAttempt: AttemptRecord | undefined = r ? {
        id: r.attempt.id,
        attemptNo: r.attempt.attemptNo ?? 1,
        score: r.attempt.score == null ? undefined : Number(r.attempt.score),
        maxScore: Number(exam.totalScore),
        submittedAt: r.attempt.submittedAt
          ? new Date(r.attempt.submittedAt).toLocaleDateString(locale, {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : undefined,
        feedback: r.attempt.feedback,
        answers: (r.answerBreakdown || []).map((ans) => ({
          questionId: ans.questionId,
          questionTitle: ans.content,
          submittedAnswers: ans.submittedAnswers,
          correctAnswers: ans.correctAnswers,
          awardedScore: ans.awardedScore,
          maxScore: ans.maxScore,
        })),
      } : undefined;
      const latestStatus = r?.attempt.status;

      return {
        id: exam.id,
        title: exam.title,
        type: "EXAM",
        durationMinutes: exam.durationMinutes,
        dueAt: exam.closeAt,
        status: latestStatus === "GRADED" ? "GRADED" : latestStatus === "SUBMITTED" ? "SUBMITTED" : "PENDING",
        score: latestAttempt?.score,
        maxScore: Number(exam.totalScore),
        totalQuestions: exam.questionCount ?? exam.questionIds?.length,
        remainingAttempts: exam.remainingAttempts,
        attemptLimit: exam.attemptLimit,
        completedAttempts: Math.max(0, exam.attemptLimit - exam.remainingAttempts - (exam.availabilityStatus === "IN_PROGRESS" ? 1 : 0)),
        aiTutorEnabled: Boolean(exam.aiTutorEnabled),
        showAnswersAfterSubmit: Boolean(exam.showAnswersAfterSubmit),
        latestAttempt,
        subtypeText: "Trắc nghiệm",
        scoringMethod: exam.attemptLimit && exam.attemptLimit > 1 ? "Điểm lần chấm mới nhất" : "Lần đầu tiên",
      };
    });

    const dbAssigns: AssignmentItem[] = classAssignments.map((assign) => ({
      id: assign.id,
      title: assign.title,
      type: "ESSAY",
      dueAt: assign.dueAt,
      status:
        assign.submission?.status === "GRADED"
          ? "GRADED"
          : assign.submission
            ? "SUBMITTED"
            : "PENDING",
      score: assign.submission?.score !== null && assign.submission?.score !== undefined ? Number(assign.submission.score) : undefined,
      maxScore: Number(assign.maxScore),
      totalQuestions: 1,
      remainingAttempts: null,
      attemptLimit: 1,
      completedAttempts: assign.submission ? 1 : 0,
      subtypeText: "Bài tập tự luận",
      scoringMethod: "Điểm đánh giá",
      createdAt: assign.createdAt ? new Date(assign.createdAt).toLocaleDateString(locale) : undefined,
    }));

    return [...dbExams, ...dbAssigns];
  }, [classExams, classAssignments, learnerResults, locale]);

  // State cho Bài giảng
  const [lectureSearch, setLectureSearch] = useState("");
  const [lectureSort, setLectureSort] = useState<"alpha" | "newest" | "type">("newest");
  const [selectedLectureFolder, setSelectedLectureFolder] = useState<string>("__ALL__");
  const [selectedLectureId, setSelectedLectureId] = useState<string | null>(null);
  const [lectureFolderExpanded, setLectureFolderExpanded] = useState<Record<string, boolean>>({});

  // Danh sách bài giảng: 100% NẠP TỪ CSDL POSTGRESQL (TABLE MATERIAL CỦA LỚP)
  const lecturesList: LectureItem[] = useMemo(() => {
    const dbLectures: LectureItem[] = classMaterials
      .filter((mat) => {
        if (mat.visibility === "HIDDEN") return false;
        const mime = mat.mimeType || "";
        const tags = Array.isArray(mat.tags) ? mat.tags : [];
        return (
          tags.some((t) =>
            t.toLowerCase().includes("lecture") ||
            t.toLowerCase().includes("video") ||
            t.toLowerCase().includes("bài giảng"),
          ) ||
          mime.startsWith("video/") || mime.startsWith("audio/")
        );
      })
      .map((mat) => {
        const tags = Array.isArray(mat.tags) ? mat.tags : [];
        const sourceUrl = getLectureSourceUrl(tags);
        const examIdTag = tags.find((t) => t.startsWith("attachedExamId:"));
        const examTitleTag = tags.find((t) => t.startsWith("attachedExamTitle:"));

        const mime = mat.mimeType.toLowerCase();
        const fileType: LectureItem["fileType"] = mime.includes("pdf") ? "pdf"
          : mime.includes("presentation") || mime.includes("powerpoint") ? "pptx"
            : mime.startsWith("audio/") ? "mp3" : mime.startsWith("video/") ? "mp4" : "other";

        return {
          id: mat.id,
          title: mat.name,
          fileType,
          mimeType: mat.mimeType,
          sizeBytes: mat.sizeBytes,
          platform: sourceUrl ? detectLectureLinkPlatform(sourceUrl) : "DIRECT",
          teacher: teacherName,
          uploadedAt: mat.createdAt,
          folder: mat.folder || undefined,
          sourceUrl,
          youtubeId: getLectureYoutubeId(sourceUrl) ?? undefined,
          attachedExamId: examIdTag ? examIdTag.replace("attachedExamId:", "") : undefined,
          attachedExamTitle: examTitleTag ? examTitleTag.replace("attachedExamTitle:", "") : undefined,
        };
      });

    return dbLectures;
  }, [classMaterials, teacherName]);

  // State cho Tài liệu
  const [materialSearch, setMaterialSearch] = useState("");
  const [materialSort, setMaterialSort] = useState<"alpha" | "newest" | "type">("alpha");
  const [selectedMaterialFolder, setSelectedMaterialFolder] = useState<string>("__ALL__");
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [materialFolderExpanded, setMaterialFolderExpanded] = useState<Record<string, boolean>>({});
  const [isMaterialDetailExpanded, setIsMaterialDetailExpanded] = useState<boolean>(true);

  // Danh sách tài liệu: 100% NẠP TỪ CSDL POSTGRESQL (TABLE MATERIAL CỦA LỚP)
  const materialsList: MaterialItem[] = useMemo(() => {
    const dbMats: MaterialItem[] = classMaterials.filter((mat) => {
      if (mat.visibility === "HIDDEN") return false;
      const mime = mat.mimeType || "";
      const tags = Array.isArray(mat.tags) ? mat.tags : [];
      return !tags.some((tag) => /lecture|video|bài giảng/i.test(tag)) && !mime.startsWith("video/") && !mime.startsWith("audio/");
    }).map((mat) => {
      const fileType = resolveShortMaterialFormat(mat.name, mat.mimeType);
      const sizeMb = mat.sizeBytes / (1024 * 1024);
      return {
        id: mat.id,
        title: mat.name,
        fileType,
        mimeType: mat.mimeType,
        sizeBytes: mat.sizeBytes,
        size: sizeMb >= 1 ? `${sizeMb.toFixed(1)} MB` : `${Math.round(sizeMb * 1024)} KB`,
        uploadedAt: mat.createdAt,
        folder: mat.folder || undefined,
      };
    });

    return dbMats;
  }, [classMaterials]);

  // Danh sách thành viên lớp học
  const membersList = useMemo(
    () => [
      ...displayInstructors.map((instructor) => ({
        id: instructor.id,
        name: instructor.name,
        role: "Giáo viên",
        email: instructor.email,
        isTeacher: true,
      })),
      ...item.learnerIds.map((id) => ({
        id,
        name: id === session.user.id ? session.user.name : `Học viên ${id}`,
        role: "Học sinh",
        email: id === session.user.id ? session.user.email : undefined,
        isTeacher: false,
      })),
    ],
    [displayInstructors, item.learnerIds, session.user.id, session.user.name, session.user.email],
  );

  /** Kích hoạt mở Chat Mini Size trực tiếp với một thành viên */
  const handleOpenChatWithMember = (member: { id: string; name: string; role: string }) => {
    window.dispatchEvent(
      new CustomEvent("open-mini-chat", {
        detail: {
          id: member.id,
          name: member.name,
          role: member.role === "Giáo viên" ? "INSTRUCTOR" : "LEARNER",
        },
      }),
    );
  };

  // Danh sách các thư mục bài tập động
  const assignmentFolders = useMemo(() => {
    return getLearnerFolderNames(assignmentsList);
  }, [assignmentsList]);

  // Lọc và sắp xếp Bài tập theo Thư mục, Tìm kiếm và Sắp xếp
  const filteredAssignments = useMemo(() => {
    return filterLearnerAssignments(assignmentsList, selectedAssignmentFolder, assignmentSearch, assignmentSort);
  }, [assignmentsList, selectedAssignmentFolder, assignmentSearch, assignmentSort]);

  // Bài tập đang được chọn để hiển thị chi tiết ở Cột 3
  const activeAssignment = useMemo(() => {
    if (filteredAssignments.length === 0) return null;
    return filteredAssignments.find((a) => a.id === selectedAssignmentId) || filteredAssignments[0];
  }, [filteredAssignments, selectedAssignmentId]);

  // Danh sách các thư mục bài giảng động
  const lectureFolders = useMemo(() => {
    return getLearnerFolderNames(lecturesList);
  }, [lecturesList]);

  // Lọc và sắp xếp Bài giảng theo Thư mục, Tìm kiếm và Sắp xếp
  const filteredLectures = useMemo(() => {
    return filterLearnerFiles(lecturesList, selectedLectureFolder, lectureSearch, lectureSort);
  }, [lecturesList, selectedLectureFolder, lectureSearch, lectureSort]);

  // Bài giảng đang được chọn ở Cột 3
  const activeLectureItem = useMemo(() => {
    if (filteredLectures.length === 0) return null;
    return filteredLectures.find((l) => l.id === selectedLectureId) || filteredLectures[0];
  }, [filteredLectures, selectedLectureId]);

  // Danh sách các thư mục tài liệu động
  const materialFolders = useMemo(() => {
    return getLearnerFolderNames(materialsList);
  }, [materialsList]);

  // Lọc và sắp xếp Tài liệu theo Thư mục, Tìm kiếm và Sắp xếp
  const filteredMaterials = useMemo(() => {
    return filterLearnerFiles(materialsList, selectedMaterialFolder, materialSearch, materialSort);
  }, [materialsList, selectedMaterialFolder, materialSearch, materialSort]);

  // Tài liệu đang được chọn ở Cột 3
  const activeMaterialItem = useMemo(() => {
    if (filteredMaterials.length === 0) return null;
    return filteredMaterials.find((m) => m.id === selectedMaterialId) || filteredMaterials[0];
  }, [filteredMaterials, selectedMaterialId]);

  // Dùng cùng hộp làm bài cho trang chi tiết bài giảng và trang lớp học.
  const examTakingModal = activeExamForTaking && (
    <ExamTakingModal
      open={Boolean(activeExamForTaking)}
      onClose={() => {
        setActiveExamForTaking(null);
        void loadClassData();
      }}
      exam={activeExamForTaking}
      onSubmitted={() => {
        void loadClassData();
      }}
    />
  );

  // Dùng cùng thông báo nội bộ ở cả hai chế độ xem của lớp học.
  const toastNotification = toast && (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-5 duration-200"
    >
      <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 text-white shadow-2xl border border-slate-700/80 backdrop-blur-md max-w-md">
        <div
          className={`size-8 rounded-xl flex items-center justify-center shrink-0 ${
            toast.type === "warning"
              ? "bg-amber-500/20 text-amber-400"
              : toast.type === "success"
              ? "bg-emerald-500/20 text-emerald-400"
              : "bg-blue-500/20 text-blue-400"
          }`}
        >
          {toast.type === "warning" ? <AlertCircle size={18} /> : <Info size={18} />}
        </div>
        <p className="text-xs font-semibold text-slate-100 leading-snug flex-1">
          {toast.message}
        </p>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => {
              toast.onAction?.();
              setToast(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            {toast.actionLabel}
          </button>
        )}
        <button
          type="button"
          onClick={() => setToast(null)}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          aria-label="Đóng thông báo"
        >
          <X size={15} />
        </button>
      </div>
    </aside>
  );

  // TRANG CHI TIẾT XEM BÀI GIẢNG (THEO MÔ TẢ VÀ ẢNH MINH HỌA CỦA NGƯỜI DÙNG)
  if (selectedLectureForPage) {
    const lecturePlaylist = lecturesList.filter(
      (l) => lecturePageFolder === "__ALL__" || l.folder === lecturePageFolder,
    );
    const lectureAttachedAssignments = assignmentsList.filter((assignment) =>
      (selectedLectureForPage.attachedExamId && assignment.id === selectedLectureForPage.attachedExamId) ||
      (selectedLectureForPage.attachedExamTitle && assignment.title === selectedLectureForPage.attachedExamTitle),
    );
    const resolvedLectureMime = resolveMaterialMimeType(
      selectedLectureForPage.fileType,
      selectedLectureForPage.mimeType ?? (selectedLectureForPage.sourceUrl ? "text/uri-list" : undefined),
      selectedLectureForPage.title,
    );
    const canAskAiOnLecture = isMaterialAiQaSupported(
      resolvedLectureMime,
      selectedLectureForPage.title,
      {
        sourceUrl: selectedLectureForPage.sourceUrl,
        youtubeId: selectedLectureForPage.youtubeId,
      },
    );
    const lectureBadge = getResourceShortBadge(
      detectResourceIconKind({
        platform: selectedLectureForPage.platform,
        sourceUrl: selectedLectureForPage.sourceUrl,
        youtubeId: selectedLectureForPage.youtubeId,
        fileName: selectedLectureForPage.title,
        mimeType: selectedLectureForPage.mimeType,
        fileType: selectedLectureForPage.fileType,
      }),
      selectedLectureForPage.title,
      selectedLectureForPage.fileType,
    );
    const parsedLectureDate = new Date(selectedLectureForPage.uploadedAt);
    const formattedLectureDate = Number.isNaN(parsedLectureDate.getTime())
      ? selectedLectureForPage.uploadedAt
      : parsedLectureDate.toLocaleDateString(locale);

    return (
      <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
        {/* KHUNG BỐ CỤC 3 CỘT: CỘT TRÁI HEADER DỌC, Ở GIỮA BÀI GIẢNG & BÀI TẬP ĐÍNH KÈM, CỘT PHẢI THƯ MỤC & PLAYLIST */}
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          {/* CỘT 1: HEADER DỌC LỚP HỌC (THEO ẢNH MINH HỌA) */}
          <aside className="w-full lg:w-56 shrink-0 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-4">
              <div>
                <button
                  type="button"
                  onClick={() => setSelectedLectureForPage(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 transition-colors mb-3 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Quay lại bài giảng</span>
                </button>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {item.name || item.code}
                </h2>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Mã lớp: <strong className="text-blue-600 dark:text-blue-400">{item.code}</strong>
                </p>
              </div>

              {/* Chia sẻ lớp học */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Chia sẻ lớp học
                </span>
                <div className="flex items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate flex-1 font-mono">
                    {typeof window !== "undefined" ? `${window.location.origin}/classes/${item.id}` : `/classes/${item.id}`}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await copyTextToClipboard(window.location.href);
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

              {/* Mô tả cho lớp học */}
              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>Mô tả cho lớp học</span>
                <span className="text-blue-600 font-bold cursor-pointer hover:underline">+ Thêm</span>
              </div>

              {/* Danh mục các chức năng con */}
              <LectureSidebarNavigation onSelectTab={(tab) => {
                setSelectedLectureForPage(null);
                handleSelectTab(tab);
              }} />
            </div>
          </aside>

          {/* CỘT 2: Ở GIỮA - BÀI GIẢNG, MÔ TẢ, BÀI TẬP & TÀI LIỆU ĐÍNH KÈM */}
          <main className="flex-1 min-w-0 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
              {/* Header: Nút quay lại + Tên bài giảng (truncate ...) + Nút Hỏi đáp AI dạng icon-only */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setSelectedLectureForPage(null)}
                    title={selectedLectureForPage.title}
                    className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 hover:text-blue-600 transition-colors cursor-pointer min-w-0 max-w-full"
                  >
                    <ArrowLeft size={18} className="shrink-0 text-slate-500" />
                    <span className="min-w-0 truncate">{selectedLectureForPage.title}</span>
                  </button>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${lectureBadge.badgeClass}`}
                  >
                    {lectureBadge.label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canAskAiOnLecture && (
                    <button
                      type="button"
                      aria-label="Hỏi đáp AI"
                      aria-pressed={lectureRightSidebarTab === "ai"}
                      title={lectureRightSidebarTab === "ai" ? "Đang mở Hỏi đáp AI" : "Hỏi đáp AI"}
                      onClick={() =>
                        setLectureRightSidebarTab((prev) => (prev === "ai" ? "playlist" : "ai"))
                      }
                      className={`inline-flex size-9 items-center justify-center rounded-xl shadow-xs transition-colors cursor-pointer ${
                        lectureRightSidebarTab === "ai"
                          ? "bg-indigo-600 text-white hover:bg-indigo-700"
                          : "border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70"
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="size-4 shrink-0"
                      >
                        <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {/* Khung phát bài giảng (Player 16:9 YouTube/Video hoặc Trình xem slide/phiếu bài tập) */}
              {selectedLectureForPage.sourceUrl && getLectureEmbedUrl(selectedLectureForPage.sourceUrl) ? (
                <div>
                  <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-lg border border-slate-200 dark:border-slate-800">
                    <iframe
                      src={getLectureEmbedUrl(selectedLectureForPage.sourceUrl) ?? undefined}
                      className="h-full w-full border-0"
                      title={selectedLectureForPage.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Nếu không xem được trong trang, <a href={selectedLectureForPage.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 underline underline-offset-2 hover:text-blue-700">bấm vào đây để mở trang bài giảng</a>.</p>
                </div>
              ) : selectedLectureForPage.sourceUrl ? (
                <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-950">
                  <FileText size={38} className="text-blue-500" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedLectureForPage.title}</p>
                  <p className="text-xs text-slate-500">Nếu không xem được trong trang, hãy mở bài giảng từ liên kết bên dưới.</p>
                  <a href={selectedLectureForPage.sourceUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700">Mở bài giảng từ liên kết</a>
                </div>
              ) : (
                <div className="space-y-2">
                  <InlineFilePreview key={selectedLectureForPage.id} materialId={selectedLectureForPage.id} title={selectedLectureForPage.title} />
                  <button type="button" className="text-sm font-semibold underline" onClick={() => void downloadClassMaterial(selectedLectureForPage.id)}>Tải xuống</button>
                </div>
              )}

              {/* Thông tin tóm tắt ngày đăng & Bài tập đính kèm */}
              {formattedLectureDate && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Ngày đăng:{" "}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formattedLectureDate}
                    </strong>
                  </span>
                </div>
              )}

              {/* Phần Bài tập & Tài liệu đính kèm (chuẩn Ảnh 2 của người dùng) */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Bài tập & tài liệu đính kèm
                </span>

                {lectureAttachedAssignments.map((assignment) => (
                  <button key={assignment.id} type="button" onClick={() => openAssignment(assignment)} className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 transition-colors text-left">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{assignment.title}</span>
                    <ArrowRight size={16} className="text-blue-600" />
                  </button>
                ))}
                {lectureAttachedAssignments.length === 0 && (
                  (selectedLectureForPage.attachedExamId || selectedLectureForPage.attachedExamTitle) && assignmentsLoadedForClass !== item.id
                    ? <p className="text-xs text-slate-500">Đang tải...</p>
                    : <p className="text-xs text-slate-500">Chưa có bài tập đính kèm.</p>
                )}
              </div>
            </div>
          </main>

          {/* CỘT 3: CỘT PHẢI - CHUYỂN ĐỔI DANH SÁCH BÀI GIẢNG & HỎI ĐÁP AI ĐA LƯỢT */}
          <LectureRightSidebar
            activeTab={lectureRightSidebarTab}
            onChangeTab={setLectureRightSidebarTab}
            activeLecture={selectedLectureForPage}
            playlist={lecturePlaylist}
            folders={lectureFolders}
            selectedFolder={lecturePageFolder}
            onSelectFolder={setLecturePageFolder}
            onSelectLecture={setSelectedLectureForPage}
          />
        </div>

        {/* MODAL LÀM BÀI KIỂM TRA TRONG TRANG BÀI GIẢNG */}
        {examTakingModal}

        {/* THÔNG BÁO TOAST NỘI BỘ THAY THẾ TOÀN BỘ POPUP NATIVE */}
        {toastNotification}
      </div>
    );
  }

  // TRANG CHI TIẾT XEM TÀI LIỆU (3 CỘT ĐỒNG BỘ TRANG BÀI GIẢNG)
  if (selectedMaterialForPage) {
    /** Chuyển item tài liệu của lớp học viên sang dữ liệu hiển thị cho trình xem. */
    const toLearnerViewerItem = (mat: MaterialItem): MaterialViewerItem => ({
      id: mat.id,
      title: mat.title,
      fileType: mat.fileType,
      mimeType: mat.mimeType,
      sizeBytes: mat.sizeBytes,
      size: mat.size,
      uploadedAt: new Date(mat.uploadedAt).toLocaleDateString(locale),
      folder: mat.folder || "Tài liệu chung",
      authorName: teacherName,
      downloadsCount: mat.downloadsCount,
    });
    const viewerMaterials = materialsList.map(toLearnerViewerItem);
    const activeViewerMaterial =
      viewerMaterials.find((entry) => entry.id === selectedMaterialForPage.id) ??
      toLearnerViewerItem(selectedMaterialForPage);

    return (
      <>
        <MaterialViewerPage
          material={activeViewerMaterial}
          materials={viewerMaterials}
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
          onDownload={(target) => void downloadClassMaterial(target.id)}
          classContext={{
            name: item.name || item.code,
            code: item.code,
            shareUrl:
              typeof window !== "undefined"
                ? `${window.location.origin}/classes/${item.id}`
                : `/classes/${item.id}`,
            onCopyShareLink: async () => {
              try {
                await copyTextToClipboard(window.location.href);
              } catch {
                notify("Không thể sao chép liên kết lớp học.", "error");
              }
            },
            onSelectTab: (tab) => {
              setSelectedMaterialForPage(null);
              handleSelectTab(tab);
            },
          }}
        />
        {toastNotification}
      </>
    );
  }

  return (
    <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
      {/* KHUNG BỐ CỤC LỚP HỌC 2 CỘT PHONG CÁCH SHUB (GIẢM 35% CHIỀU NGANG THANH DỌC) */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* CỘT DỌC BÊN TRÁI: SIDEBAR LỚP HỌC (ĐÃ GIẢM CHIỀU NGANG 35% XUỐNG W-52) */}
        <aside className="w-full lg:w-52 shrink-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 shadow-xs">
            {/* Nút quay lại danh sách lớp */}
            <button
              type="button"
              onClick={onBack || (() => router.push("/courses"))}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 transition-colors mb-3"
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

              {/* Danh sách giáo viên phụ trách (hỗ trợ hiển thị 2 giáo viên kèm avatar thật) */}
              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/60 space-y-2">
                <span className="text-[9px] uppercase font-bold text-slate-400 block leading-tight">
                  {displayInstructors.length > 1 ? "Giảng viên phụ trách (2)" : "Giáo viên phụ trách"}
                </span>
                {displayInstructors.map((teacher) => (
                  <div key={teacher.id} className="flex items-center gap-2">
                    <UserAvatar
                      avatarUrl={teacher.avatarUrl}
                      name={teacher.name}
                      className="size-7 rounded-full text-[10px]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate" title={teacher.name}>
                        {teacher.name}
                      </p>
                      <span className="text-[10px] text-slate-400 font-medium block leading-tight">
                        {teacher.role}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Danh mục 6 chức năng con */}
            <nav className="space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 py-1">
                Danh mục
              </p>
              {[
                { id: "feed" as const, label: "Bảng tin", icon: MessageSquare },
                { id: "schedule" as const, label: "Lịch học", icon: CalendarDays },
                { id: "members" as const, label: "Thành viên", icon: Users },
                { id: "assignments" as const, label: "Bài tập", icon: FileText },
                { id: "lectures" as const, label: "Bài giảng", icon: Video },
                { id: "materials" as const, label: "Tài liệu", icon: Folder },
                ...(item.allowPeerGradeViewing ? [{ id: "gradebook" as const, label: "Bảng điểm", icon: ClipboardList }] : []),
              ].map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectTab(id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all text-left ${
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
          </div>
        </aside>

        {/* CỘT NỘI DUNG CHÍNH BÊN PHẢI (THEO TỪNG TAB CON) */}
        <main className="flex-1 min-w-0 space-y-5">
          {dataLoadError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <span>{dataLoadError}</span>
              <button type="button" onClick={() => void loadClassData()} className="rounded-lg border border-current px-3 py-1 font-semibold hover:opacity-80">Tải lại</button>
            </div>
          )}
          {activeTab === "gradebook" && item.allowPeerGradeViewing && (
            <section className="space-y-4" aria-label="Bảng điểm lớp học">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">Bảng điểm tổng hợp ({item.name})</h2>
                  <p className="text-xs text-slate-500">Điểm thi, điểm bài tập và trạng thái chấm bài của lớp. Chế độ chỉ xem.</p>
                </div>
                <div className="relative">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input aria-label="Tìm học sinh" type="search" placeholder="Tìm theo tên hoặc email..." value={gradebookSearch} onChange={(event) => setGradebookSearch(event.target.value)} className="w-64 max-w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900" />
                </div>
              </div>
              {gradebookError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{gradebookError}</p>}
              <ClassGradebookTable
                rows={gradebook.filter((row) =>
                  `${row.learnerName} ${row.learnerEmail}`.toLocaleLowerCase().includes(gradebookSearch.toLocaleLowerCase()),
                )}
                assessments={gradebookAssessments}
                loading={gradebookLoading}
                emptyMessage={gradebookSearch ? "Không tìm thấy học sinh phù hợp." : "Chưa có dữ liệu bảng điểm."}
              />
            </section>
          )}
          {/* ================= TAB 1: BẢNG TIN LỚP HỌC (FACEBOOK STYLE VỚI BÌNH LUẬN ĐA TẦNG) ================= */}
          {activeTab === "feed" && (
            <ClassFeedView
              classItem={item}
              courseName={course?.name}
              teacherName={teacherName}
            />
          )}

          {/* ================= TAB 2: LỊCH HỌC LỚP NÀY (DẠNG TUẦN & DẠNG THÁNG) ================= */}
          {activeTab === "schedule" && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Lịch học của {item.name || item.code}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Theo dõi các ca học và thời khóa biểu của lớp học.
                  </p>
                </div>

                {/* Nút chuyển đổi: Dạng tuần (Lưới) & Dạng tháng (Danh sách) */}
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setScheduleView("week")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      scheduleView === "week"
                        ? "bg-white dark:bg-slate-900 text-blue-600 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    <LayoutGrid size={14} />
                    <span>Dạng tuần (Lưới)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleView("month")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      scheduleView === "month"
                        ? "bg-white dark:bg-slate-900 text-blue-600 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    <List size={14} />
                    <span>Dạng tháng (Danh sách)</span>
                  </button>
                </div>
              </div>

              {classSessions.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Lớp chưa có buổi học trực tuyến nào.</p>
              ) : scheduleView === "week" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2">
                  {Array.from({ length: 7 }, (_, index) => {
                    const day = new Date();
                    day.setHours(0, 0, 0, 0);
                    day.setDate(day.getDate() - ((day.getDay() + 6) % 7) + index);
                    const daySessions = classSessions.filter((entry) => new Date(entry.startsAt).toDateString() === day.toDateString());
                    return (
                      <div key={day.toISOString()} className="p-3 rounded-xl border bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 min-h-36">
                        <div className="flex justify-between border-b border-slate-200 dark:border-slate-700 pb-2 mb-2">
                          <span className="text-xs font-bold">{day.toLocaleDateString(locale, { weekday: "long" })}</span>
                          <span className="text-[10px] text-slate-500">{day.toLocaleDateString(locale, { day: "2-digit", month: "2-digit" })}</span>
                        </div>
                        {daySessions.length === 0 ? <p className="text-[11px] text-slate-400 italic text-center pt-4">Không có lịch</p> : (
                          <div className="space-y-3">
                            {daySessions.map((entry) => {
                              const statusText =
                                entry.status === "CANCELLED"
                                  ? "Đã hủy"
                                  : entry.status === "COMPLETED"
                                    ? "Đã kết thúc"
                                    : entry.status === "LIVE"
                                      ? "Đang diễn ra"
                                      : new Date(entry.startsAt) < new Date()
                                        ? "Đã kết thúc"
                                        : "Sắp diễn ra";
                              return (
                                <div key={entry.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 shadow-2xs">
                                  <span
                                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      entry.status === "LIVE"
                                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                                        : entry.status === "COMPLETED"
                                          ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                          : entry.status === "CANCELLED"
                                            ? "bg-slate-200 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400"
                                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    }`}
                                  >
                                    {statusText}
                                  </span>
                                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{entry.title}</p>
                                  <p className="text-[10px] text-slate-500">
                                    {new Date(entry.startsAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })} – {new Date(entry.endsAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                                  </p>
                                  {canLearnerJoinSession(entry) ? (
                                    <button type="button" onClick={() => void joinClassSession(entry)} className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 px-2 py-1.5 text-[11px] font-bold text-white cursor-pointer">Vào phòng</button>
                                  ) : entry.status === "SCHEDULED" ? (
                                    <button type="button" disabled className="w-full rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed">Chưa tới giờ</button>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3 pt-2">
                  {[...classSessions].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()).map((entry) => {
                    const statusText =
                      entry.status === "CANCELLED"
                        ? "Đã hủy"
                        : entry.status === "COMPLETED"
                          ? "Đã kết thúc"
                          : entry.status === "LIVE"
                            ? "Đang diễn ra"
                            : new Date(entry.startsAt) < new Date()
                              ? "Đã kết thúc"
                              : "Sắp diễn ra";
                    return (
                      <div key={entry.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                entry.status === "LIVE"
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                                  : entry.status === "COMPLETED"
                                    ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                    : entry.status === "CANCELLED"
                                      ? "bg-slate-200 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400"
                                      : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                              }`}
                            >
                              {statusText}
                            </span>
                            <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">{entry.title}</strong>
                          </div>
                          <p className="text-xs text-slate-500">
                            {new Date(entry.startsAt).toLocaleString(locale)} – {new Date(entry.endsAt).toLocaleString(locale)}
                          </p>
                        </div>
                        {canLearnerJoinSession(entry) ? (
                          <button type="button" onClick={() => void joinClassSession(entry)} className="rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">Vào phòng</button>
                        ) : entry.status === "SCHEDULED" ? (
                          <button type="button" disabled className="rounded-xl bg-slate-200 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed">Chưa tới giờ</button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 3: THÀNH VIÊN (KÈM NÚT CHAT CẠNH TỪNG NGƯỜI) ================= */}
          {activeTab === "members" && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Thành viên lớp ({membersList.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Danh sách giáo viên phụ trách và học sinh trong lớp. Nhấn nút Nhắn tin để trò chuyện trực tiếp.
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {membersList.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`size-10 rounded-full grid place-items-center text-xs font-bold text-white shrink-0 ${
                        member.isTeacher
                          ? "bg-gradient-to-tr from-purple-600 to-indigo-600"
                          : "bg-gradient-to-tr from-blue-600 to-cyan-500"
                      }`}>
                        {member.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {member.name}
                          </strong>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            member.isTeacher
                              ? "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}>
                            {member.role}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 truncate">{member.email}</p>
                      </div>
                    </div>

                    {/* NÚT CHAT CẠNH TỪNG NGƯỜI ĐỂ MỞ MINI CHAT */}
                    <button
                      type="button"
                      onClick={() => handleOpenChatWithMember(member)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer shrink-0"
                      title={`Nhắn tin với ${member.name}`}
                    >
                      <MessageCircle size={14} />
                      <span className="hidden sm:inline">Nhắn tin</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= TAB 4: BÀI TẬP & ĐỀ KIỂM TRA (3 CỘT MASTER-DETAIL THEO THƯ MỤC) ================= */}
          {activeTab === "assignments" && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
              {/* Header tiêu đề danh mục */}
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Bài tập
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Danh sách bài tập và đề kiểm tra phân bổ theo cấu trúc thư mục môn học.
                  </p>
                </div>
              </div>

              {/* Khung 3 cột Master-Detail */}
              <div className="flex flex-col lg:flex-row min-h-[580px]">
                {/* CỘT 1: CÂY THƯ MỤC (~220px) */}
                <div className="w-full lg:w-56 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
                    <span>Thư mục</span>
                    <SlidersHorizontal size={14} className="text-slate-400" />
                  </div>

                  <div className="space-y-1">
                    {/* Thư mục gốc: Tất cả bài tập */}
                    <button
                      type="button"
                      onClick={() => setSelectedAssignmentFolder("__ALL__")}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                        selectedAssignmentFolder === "__ALL__"
                          ? "text-blue-600 dark:text-blue-400 font-bold bg-blue-50/80 dark:bg-blue-950/50"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Folder
                        size={16}
                        className={
                          selectedAssignmentFolder === "__ALL__"
                            ? "text-blue-600 fill-blue-500/20"
                            : "text-slate-400"
                        }
                      />
                      <span className="truncate">Tất cả bài tập</span>
                    </button>

                    {/* Các thư mục môn học / chương con */}
                    {assignmentFolders.map((folderName) => (
                      <ClassFolderEntry
                        key={folderName}
                        name={folderName}
                        expanded={assignmentFolderExpanded[folderName] ?? true}
                        selected={selectedAssignmentFolder === folderName}
                        onSelect={() => setSelectedAssignmentFolder(folderName)}
                        onToggle={() => setAssignmentFolderExpanded((prev) => ({ ...prev, [folderName]: !(assignmentFolderExpanded[folderName] ?? true) }))}
                      />
                    ))}
                  </div>
                </div>

                {/* CỘT 2: DANH SÁCH BÀI TẬP (FLEX-1) */}
                <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                  {/* Thanh tìm kiếm & Dropdown sắp xếp */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={assignmentSearch}
                        onChange={(e) => setAssignmentSearch(e.target.value)}
                        placeholder="Tìm kiếm bài tập..."
                        className="w-full pl-3 pr-8 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
                      />
                      <Search
                        size={14}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                    </div>

                    <div className="relative">
                      <select
                        value={assignmentSort}
                        onChange={(e) => setAssignmentSort(e.target.value as "alpha" | "newest" | "due")}
                        className="appearance-none py-1.5 pl-3 pr-7 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="newest">Mới nhất</option>
                        <option value="alpha">Tên A-Z</option>
                        <option value="due">Hạn nộp</option>
                      </select>
                      <ChevronDown
                        size={13}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Danh sách thẻ bài tập */}
                  <div className="space-y-2">
                    {filteredAssignments.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <Folder size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
                        <p className="text-xs text-slate-400">Không có bài tập nào trong thư mục này</p>
                      </div>
                    ) : (
                      filteredAssignments.map((assign) => {
                        const isSelected = (activeAssignment?.id || filteredAssignments[0]?.id) === assign.id;
                        const scorePercent =
                          assign.score !== undefined && assign.maxScore && assign.maxScore > 0
                            ? Math.max(0, Math.min(100, Math.round((assign.score / assign.maxScore) * 100)))
                            : 0;
                        return (
                          <div
                            key={assign.id}
                            onClick={() => setSelectedAssignmentId(assign.id)}
                            className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                              isSelected
                                ? "bg-sky-50/85 dark:bg-blue-950/40 border-blue-400 dark:border-blue-500 shadow-2xs"
                                : "bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-800"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                              {/* Icon W xanh dương bo góc */}
                              <div className="size-8 rounded-lg bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                                W
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                                  {assign.title}
                                </strong>
                                {/* Thanh tiến độ đổi màu theo điểm */}
                                <div className="w-full max-w-[200px] h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${getScoreTheme(assign.score).barColor}`}
                                    style={{ width: `${scorePercent}%` }}
                                  />
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {assign.subtypeText ||
                                    (assign.type === "EXAM"
                                      ? "Trắc nghiệm tách câu"
                                      : "Bài tập tự luận")}
                                </p>
                              </div>
                            </div>

                            {/* Điểm số hoặc nhãn trạng thái */}
                            <div className="shrink-0 text-right">
                              {assign.score !== undefined ? (
                                <span className={`text-xs ${getScoreTheme(assign.score).textColor}`}>
                                  {assign.score.toFixed(1)}{assign.maxScore !== undefined ? `/${assign.maxScore}` : ""} điểm
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                                  {assign.status === "SUBMITTED" ? "Đã nộp, chờ chấm" : assign.status === "GRADED" ? "Đã chấm" : "Chưa làm"}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* CỘT 3: CHI TIẾT BÀI TẬP (~320px) */}
                <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
                  {activeAssignment ? (
                    <div className="space-y-4">
                      {/* Khối màu điểm số theo dải điểm (đã bỏ icon emoji theo yêu cầu) */}
                      <div
                        className={`rounded-xl py-2.5 px-4 flex items-center justify-center transition-all ${
                          getScoreTheme(activeAssignment.score).badgeBg
                        }`}
                      >
                        <span className="text-sm font-bold tracking-wide">
                          {activeAssignment.score === undefined && activeAssignment.status === "SUBMITTED"
                            ? "Đã nộp, chờ chấm"
                            : getScoreTheme(activeAssignment.score).label}
                        </span>
                      </div>

                      {/* Tiêu đề bài tập */}
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {activeAssignment.title}
                        </h4>
                      </div>

                      {/* Bảng thông số chi tiết */}
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Số lần làm bài</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeAssignment.attemptLimit ?? "Không giới hạn"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Đã làm</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeAssignment.completedAttempts ?? 0}
                            {activeAssignment.attemptLimit !== undefined ? `/${activeAssignment.attemptLimit}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Lấy điểm</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeAssignment.scoringMethod || "Chưa có thông tin"}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-2 text-slate-600 dark:text-slate-300">
                          <span className="shrink-0">Loại</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                            {activeAssignment.subtypeText || (activeAssignment.type === "EXAM" ? "Trắc nghiệm" : "Tự luận")}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Ngày tạo</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeAssignment.createdAt || "Chưa có thông tin"}
                          </span>
                        </div>
                      </div>

                      {/* Nút thu gọn / mở rộng icon chevron */}
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setIsAssignmentDetailExpanded(!isAssignmentDetailExpanded)
                          }
                          className="p-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                        >
                          <ChevronDown
                            size={14}
                            className={`transition-transform duration-150 ${
                              isAssignmentDetailExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>

                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between">
                        {/* NÚT CHI TIẾT: Xem lại bài làm nếu 1 lần nộp, hoặc mở lịch sử nếu nhiều lần nộp */}
                        <button
                          type="button"
                          onClick={() => {
                            if (activeAssignment.type === "ESSAY") {
                              openAssignment(activeAssignment);
                              return;
                            }
                            const attempt = activeAssignment.latestAttempt;
                            if (attempt) {
                              setSelectedAttemptForReview({
                                examTitle: activeAssignment.title,
                                showAnswersAfterSubmit: activeAssignment.showAnswersAfterSubmit,
                                attempt,
                              });

                            } else {
                              showToast("Bạn chưa nộp lượt làm bài nào cho bài tập này.", {
                                type: "info",
                                actionLabel: "Làm bài ngay",
                                onAction: () => openAssignment(activeAssignment),
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <span>Chi tiết</span>
                          <ArrowRight size={14} />
                        </button>

                        {/* NÚT LÀM BÀI: Để học sinh bắt đầu làm bài kiểm tra */}
                        {activeAssignment.remainingAttempts === 0 || (activeAssignment.type === "ESSAY" && (
                          classAssignments.find((item) => item.id === activeAssignment.id)?.submission?.status === "GRADED" ||
                          (activeAssignment.dueAt ? new Date(activeAssignment.dueAt).getTime() < Date.now() : false)
                        )) ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold cursor-not-allowed opacity-80"
                          >
                            <Lock size={13} />
                            <span>{activeAssignment.type === "ESSAY" ? "Đã đóng nộp bài" : "Hết lượt làm"}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openAssignment(activeAssignment)}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            <Play size={13} />
                            <span>{activeAssignment.type === "ESSAY" ? (activeAssignment.completedAttempts ? "Sửa bài nộp" : "Nộp bài") : "Làm bài"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Chọn một bài tập để xem chi tiết
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 5: BÀI GIẢNG (3 CỘT MASTER-DETAIL THEO THƯ MỤC) ================= */}
          {activeTab === "lectures" && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
              {/* Header tiêu đề danh mục */}
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Bài giảng
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Video bài học chuyên đề, slide trình chiếu và audio ghi âm theo chương mục.
                  </p>
                </div>
              </div>

              {/* Khung 3 cột Master-Detail */}
              <div className="flex flex-col lg:flex-row min-h-[580px]">
                {/* CỘT 1: CÂY THƯ MỤC (~220px) */}
                <div className="w-full lg:w-56 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
                    <span>Thư mục</span>
                    <SlidersHorizontal size={14} className="text-slate-400" />
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedLectureFolder("__ALL__")}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                        selectedLectureFolder === "__ALL__"
                          ? "text-blue-600 dark:text-blue-400 font-bold bg-blue-50/80 dark:bg-blue-950/50"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Folder
                        size={16}
                        className={
                          selectedLectureFolder === "__ALL__"
                            ? "text-blue-600 fill-blue-500/20"
                            : "text-slate-400"
                        }
                      />
                      <span className="truncate">Tất cả bài giảng</span>
                    </button>

                    {lectureFolders.map((folderName) => (
                      <ClassFolderEntry
                        key={folderName}
                        name={folderName}
                        expanded={lectureFolderExpanded[folderName] ?? true}
                        selected={selectedLectureFolder === folderName}
                        onSelect={() => setSelectedLectureFolder(folderName)}
                        onToggle={() => setLectureFolderExpanded((prev) => ({ ...prev, [folderName]: !(lectureFolderExpanded[folderName] ?? true) }))}
                      />
                    ))}
                  </div>
                </div>

                {/* CỘT 2: DANH SÁCH BÀI GIẢNG (FLEX-1) */}
                <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={lectureSearch}
                        onChange={(e) => setLectureSearch(e.target.value)}
                        placeholder="Tìm kiếm bài giảng..."
                        className="w-full pl-3 pr-8 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
                      />
                      <Search
                        size={14}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                    </div>

                    <div className="relative">
                      <select
                        value={lectureSort}
                        onChange={(e) => setLectureSort(e.target.value as "alpha" | "newest" | "type")}
                        className="appearance-none py-1.5 pl-3 pr-7 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="newest">Mới nhất</option>
                        <option value="alpha">Tên A-Z</option>
                        <option value="type">Loại tệp</option>
                      </select>
                      <ChevronDown
                        size={13}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    {filteredLectures.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <Video size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
                        <p className="text-xs text-slate-400">Không có bài giảng nào trong thư mục này</p>
                      </div>
                    ) : (
                      filteredLectures.map((lec) => {
                        const isSelected = (activeLectureItem?.id || filteredLectures[0]?.id) === lec.id;
                        return (
                          <div
                            key={lec.id}
                            onClick={() => setSelectedLectureId(lec.id)}
                            onDoubleClick={() => setSelectedLectureForPage(lec)}
                            title="Bấm đúp để xem bài giảng"
                            className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                              isSelected
                                ? "bg-purple-50/70 dark:bg-purple-950/30 border-purple-400 dark:border-purple-500 shadow-2xs"
                                : "bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-800"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                              <ResourceSourceIcon
                                platform={lec.platform}
                                sourceUrl={lec.sourceUrl}
                                youtubeId={lec.youtubeId}
                                fileName={lec.title}
                                mimeType={lec.mimeType}
                                fileType={lec.fileType}
                                sizeClass="size-9"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                                  {lec.title}
                                </strong>
                                {lec.progressPercent !== undefined && (
                                  <div className="w-full max-w-[200px] h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                    <div className="h-full bg-purple-500 rounded-full" style={{ width: `${lec.progressPercent}%` }} />
                                  </div>
                                )}
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {lec.duration ? `${lec.duration} · ` : ""}GV: {lec.teacher}
                                </p>
                              </div>
                            </div>

                            {lec.progressPercent !== undefined && (
                              <div className="shrink-0 text-right">
                                <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">{lec.progressPercent}% đã xem</span>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* CỘT 3: CHI TIẾT BÀI GIẢNG (~320px) - Chỉ hiển thị Tên bài giảng, Mô tả ngắn gọn và Ngày đăng */}
                <div className="w-full lg:w-80 shrink-0 p-5 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
                  {activeLectureItem ? (
                    <div className="space-y-4">
                      {/* Tiêu đề bài giảng */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 block">
                          Bài giảng
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {activeLectureItem.title}
                        </h4>
                        <div className="inline-flex items-center gap-1.5 pt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <ResourceSourceIcon
                            platform={activeLectureItem.platform}
                            sourceUrl={activeLectureItem.sourceUrl}
                            youtubeId={activeLectureItem.youtubeId}
                            fileName={activeLectureItem.title}
                            mimeType={activeLectureItem.mimeType}
                            fileType={activeLectureItem.fileType}
                            sizeClass="size-5"
                          />
                          <span>
                            {getResourceKindLabel(
                              detectResourceIconKind({
                                platform: activeLectureItem.platform,
                                sourceUrl: activeLectureItem.sourceUrl,
                                youtubeId: activeLectureItem.youtubeId,
                                fileName: activeLectureItem.title,
                                mimeType: activeLectureItem.mimeType,
                                fileType: activeLectureItem.fileType,
                              }),
                            )}
                          </span>
                        </div>
                      </div>


                      {/* Ngày đăng */}
                      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 py-1.5 border-t border-b border-slate-200/60 dark:border-slate-800/60">
                        <span className="flex items-center gap-1.5">
                          <Calendar size={13} className="text-slate-400" />
                          <span>Ngày đăng</span>
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {new Date(activeLectureItem.uploadedAt).toLocaleDateString(locale)}
                        </span>
                      </div>

                      {/* Nút Xem bài giảng: Mở trang chi tiết bài giảng */}
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLectureForPage(activeLectureItem)}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                        >
                          <Play size={14} />
                          <span>Xem bài giảng</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Chọn một bài giảng để xem thông tin
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 6: TÀI LIỆU (3 CỘT MASTER-DETAIL THEO THƯ MỤC) ================= */}
          {activeTab === "materials" && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
              {/* Header tiêu đề danh mục */}
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Tài liệu
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Học liệu số, giáo trình và tài liệu tham khảo phân loại theo thư mục chuyên đề.
                  </p>
                </div>
              </div>

              {/* Khung 3 cột Master-Detail */}
              <div className="flex flex-col lg:flex-row min-h-[580px]">
                {/* CỘT 1: CÂY THƯ MỤC (~220px) */}
                <div className="w-full lg:w-56 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
                    <span>Thư mục</span>
                    <SlidersHorizontal size={14} className="text-slate-400" />
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedMaterialFolder("__ALL__")}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                        selectedMaterialFolder === "__ALL__"
                          ? "text-blue-600 dark:text-blue-400 font-bold bg-blue-50/80 dark:bg-blue-950/50"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Folder
                        size={16}
                        className={
                          selectedMaterialFolder === "__ALL__"
                            ? "text-blue-600 fill-blue-500/20"
                            : "text-slate-400"
                        }
                      />
                      <span className="truncate">Tất cả tài liệu</span>
                    </button>

                    {materialFolders.map((folderName) => (
                      <ClassFolderEntry
                        key={folderName}
                        name={folderName}
                        expanded={materialFolderExpanded[folderName] ?? true}
                        selected={selectedMaterialFolder === folderName}
                        onSelect={() => setSelectedMaterialFolder(folderName)}
                        onToggle={() => setMaterialFolderExpanded((prev) => ({ ...prev, [folderName]: !(materialFolderExpanded[folderName] ?? true) }))}
                      />
                    ))}
                  </div>
                </div>

                {/* CỘT 2: DANH SÁCH TÀI LIỆU (FLEX-1) */}
                <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={materialSearch}
                        onChange={(e) => setMaterialSearch(e.target.value)}
                        placeholder="Tìm kiếm tài liệu..."
                        className="w-full pl-3 pr-8 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
                      />
                      <Search
                        size={14}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                    </div>

                    <div className="relative">
                      <select
                        value={materialSort}
                        onChange={(e) => setMaterialSort(e.target.value as "alpha" | "newest" | "type")}
                        className="appearance-none py-1.5 pl-3 pr-7 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="alpha">Tên A-Z</option>
                        <option value="type">Theo loại tệp</option>
                        <option value="newest">Mới nhất</option>
                      </select>
                      <ChevronDown
                        size={13}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    {filteredMaterials.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <Folder size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
                        <p className="text-xs text-slate-400">Không có tài liệu nào trong thư mục này</p>
                      </div>
                    ) : (
                      filteredMaterials.map((mat) => {
                        const isSelected = (activeMaterialItem?.id || filteredMaterials[0]?.id) === mat.id;
                        return (
                          <ClassMaterialRow
                            key={mat.id}
                            fileType={mat.fileType}
                            mimeType={mat.mimeType}
                            title={mat.title}
                            size={mat.size}
                            uploadedAt={new Date(mat.uploadedAt).toLocaleDateString(locale)}
                            selected={isSelected}
                            onSelect={() => setSelectedMaterialId(mat.id)}
                            onDoubleClick={() => {
                              setMaterialPageFolder(selectedMaterialFolder);
                              setSelectedMaterialForPage(mat);
                            }}
                            trailing={
                              mat.downloadsCount !== undefined ? (
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {mat.downloadsCount} lượt tải
                                </span>
                              ) : undefined
                            }
                          />
                        );
                      })
                    )}
                  </div>
                </div>

                {/* CỘT 3: CHI TIẾT TÀI LIỆU (~320px) */}
                <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
                  {activeMaterialItem ? (
                    <div className="space-y-4">
                      {/* Banner đen bo góc */}
                      <div className="rounded-xl bg-slate-800 text-white py-2.5 px-4 flex items-center justify-center gap-2 shadow-sm min-w-0">
                        <FileText size={16} className="text-emerald-400 shrink-0" />
                        <span className="text-sm font-bold truncate">
                          {activeMaterialItem.fileType.toUpperCase()} · {activeMaterialItem.size}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <h4
                          title={activeMaterialItem.title}
                          className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
                        >
                          {activeMaterialItem.title}
                        </h4>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                          <span className="shrink-0">Định dạng</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100 uppercase truncate">
                            {activeMaterialItem.fileType}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Dung lượng</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeMaterialItem.size}
                          </span>
                        </div>
                        {activeMaterialItem.pageCount !== undefined && (
                          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                            <span>Số trang</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{activeMaterialItem.pageCount} trang</span>
                          </div>
                        )}
                        {activeMaterialItem.downloadsCount !== undefined && (
                          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                            <span>Lượt tải</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{activeMaterialItem.downloadsCount} lượt</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Ngày tải lên</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {new Date(activeMaterialItem.uploadedAt).toLocaleDateString(locale)}
                          </span>
                        </div>
                      </div>

                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setIsMaterialDetailExpanded(!isMaterialDetailExpanded)
                          }
                          className="p-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                        >
                          <ChevronDown
                            size={14}
                            className={`transition-transform duration-150 ${
                              isMaterialDetailExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>

                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMaterialPageFolder(selectedMaterialFolder);
                            setSelectedMaterialForPage(activeMaterialItem);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Xem trước</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void downloadClassMaterial(activeMaterialItem.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                        >
                          <Download size={13} />
                          <span>Tải xuống</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Chọn một tài liệu để xem chi tiết
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>


      {/* ================= MODAL LÀM BÀI KIỂM TRA (MODULE 5) ================= */}
      {examTakingModal}

      {/* Bài tập tự luận dùng API submissions riêng, không dùng lượt làm bài thi. */}
      {activeEssayAssignment && (() => {
        const editable = activeEssayAssignment.status === "PUBLISHED" &&
          activeEssayAssignment.submission?.status !== "GRADED" &&
          new Date(activeEssayAssignment.dueAt).getTime() >= Date.now();
        const storedAttachments = activeEssayAssignment.submission?.attachments ?? [];
        const keptAttachments = storedAttachments.filter((file) => !removedEssayAttachmentIds.includes(file.id));
        const removedAttachments = storedAttachments.filter((file) => removedEssayAttachmentIds.includes(file.id));
        return (
          <div className="fixed inset-0 z-[100] flex flex-col w-screen h-dvh bg-slate-50 dark:bg-slate-950 overflow-hidden" role="presentation">
            <section role="dialog" aria-modal="true" aria-labelledby="essay-submission-title" className="flex flex-col w-full h-full bg-white dark:bg-slate-900 overflow-hidden">
              <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
                <div className="min-w-0">
                  <h2 id="essay-submission-title" className="text-xl font-bold text-slate-900 dark:text-white break-words">{activeEssayAssignment.title}</h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Hạn nộp: {new Date(activeEssayAssignment.dueAt).toLocaleString(locale)}</p>
                </div>
                <button type="button" aria-label="Đóng bài tập" disabled={essaySubmitting} onClick={closeEssayAssignment} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:hover:bg-slate-800 shrink-0"><X size={20} /></button>
              </header>
              <div className="flex-1 overflow-y-auto px-6 py-6">
                <div className="mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 space-y-4">
                    {activeEssayAssignment.description &&
                      activeEssayAssignment.description.trim() !==
                        `Bài tập tự luận: ${activeEssayAssignment.title.trim()}` && (
                        <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-300">
                          {activeEssayAssignment.description}
                        </p>
                      )}
                    {activeEssayAssignment.instructions && <div className="rounded-2xl bg-slate-50 p-5 border border-slate-200/80 dark:border-slate-700 dark:bg-slate-800/70"><h3 className="mb-1.5 font-semibold text-slate-900 dark:text-white">Hướng dẫn</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">{activeEssayAssignment.instructions}</p></div>}
                    {activeEssayAssignment.sourceMaterial && (
                      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 dark:border-sky-900 dark:bg-sky-950/30">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Tệp đề bài</h3>
                        <p className="mt-1 break-all text-sm text-slate-700 dark:text-slate-300">{activeEssayAssignment.sourceMaterial.name}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={() => previewClassMaterial(activeEssayAssignment.sourceMaterial!.id, activeEssayAssignment.sourceMaterial!.name)} className="rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-sky-500">Xem đề</button>
                          <button type="button" onClick={() => void downloadClassMaterial(activeEssayAssignment.sourceMaterial!.id)} className="rounded-lg border border-sky-300 px-3 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-sky-700 dark:text-sky-200 dark:hover:bg-sky-950">Tải đề về</button>
                        </div>
                      </div>
                    )}
                  </div>
                  <form id="essay-submission-form" onSubmit={submitEssayAssignment} className="lg:col-span-7 space-y-4">
                    <div>
                      <label htmlFor="essay-submission-content" className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">Nội dung bài làm</label>
                      <textarea id="essay-submission-content" value={essayContent} onChange={(event) => setEssayContent(event.target.value)} disabled={!editable || essaySubmitting} rows={14} className="w-full resize-y rounded-2xl border border-slate-300 bg-white p-4 text-base leading-relaxed text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" placeholder="Nhập nội dung bài làm của bạn…" />
                    </div>
                    {storedAttachments.length > 0 && (
                      <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">Tệp đã nộp</p>
                        {keptAttachments.map((file) => (
                  <SubmissionFile key={file.id} submissionId={activeEssayAssignment.submission!.id} file={file}>
{editable && (
                                <button
                                  type="button"
                                  disabled={essaySubmitting}
                                  onClick={() => {
                                    setRemovedEssayAttachmentIds((current) =>
                                      current.includes(file.id) ? current : [...current, file.id],
                                    );
                                    setEssayError(null);
                                  }}
                                  className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                                >
                                  Bỏ tệp
                                </button>
                              )}
                  </SubmissionFile>
                ))}
                        {removedAttachments.map((file) => (
                          <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 opacity-75 dark:border-slate-800">
                            <div className="min-w-0 flex-1">
                              <p className="break-all line-through text-slate-400">{file.originalName}</p>
                              <p className="text-xs text-rose-600 dark:text-rose-400">Sẽ xóa khi lưu bài nộp mới</p>
                            </div>
                            {editable && (
                              <button
                                type="button"
                                disabled={essaySubmitting}
                                onClick={() => {
                                  if (keptAttachments.length + 1 + essayFiles.length > 5) {
                                    setEssayError("Mỗi bài nộp được đính kèm tối đa 5 tệp.");
                                    return;
                                  }
                                  setRemovedEssayAttachmentIds((current) => current.filter((id) => id !== file.id));
                                  setEssayError(null);
                                }}
                                className="rounded-lg border border-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/40"
                              >
                                Khôi phục
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {editable && (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4">
                        <span className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">Tệp đính kèm (tối đa 5 tệp, 20 MB/tệp)</span>
                        <div className="flex flex-wrap items-center gap-3">
                          <label
                            htmlFor="essay-submission-files"
                            className={`inline-flex items-center gap-2 rounded-lg bg-sky-100 px-3.5 py-2 text-sm font-semibold text-sky-800 transition hover:bg-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:hover:bg-sky-900/60 ${
                              essaySubmitting || keptAttachments.length + essayFiles.length >= 5
                                ? "pointer-events-none opacity-50"
                                : "cursor-pointer"
                            }`}
                          >
                            <span>Chọn tệp</span>
                            <input
                              id="essay-submission-files"
                              type="file"
                              multiple
                              accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.txt"
                              disabled={essaySubmitting || keptAttachments.length + essayFiles.length >= 5}
                              onChange={(event) => {
                                chooseEssayFiles(event.target.files);
                                event.target.value = "";
                              }}
                              className="sr-only"
                            />
                          </label>
                          <span className="text-sm text-slate-500 dark:text-slate-400">
                            {essayFiles.length === 0
                              ? "Chưa có tệp nào được chọn"
                              : `Đã chọn ${essayFiles.length} tệp`}
                          </span>
                        </div>
                        {essayFiles.map((file, index) => <div key={`${file.name}-${index}`} className="mt-2 flex items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300"><span className="min-w-0 truncate">{file.name}</span><button type="button" disabled={essaySubmitting} onClick={() => setEssayFiles((current) => current.filter((_, position) => position !== index))} className="shrink-0 text-rose-600 hover:underline">Bỏ tệp</button></div>)}
                      </div>
                    )}
                    {!editable && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Bài tập đã đóng hoặc đã chấm điểm. Bạn chỉ có thể xem lại nội dung.</p>}
                    {essayError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{essayError}</p>}
                  </form>
                </div>
              </div>
              <footer className="flex flex-wrap justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
                <button type="button" disabled={essaySubmitting} onClick={closeEssayAssignment} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Đóng</button>
                {editable && <button type="submit" form="essay-submission-form" disabled={essaySubmitting} className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60">{essaySubmitting ? "Đang lưu bài…" : activeEssayAssignment.submission ? "Lưu bài nộp" : "Nộp bài"}</button>}
              </footer>
              {confirmEssaySubmitOpen && (
                <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-essay-submit-title"
                    className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl space-y-4 dark:border-slate-800 dark:bg-[#1a1b22]"
                  >
                    <h3 id="confirm-essay-submit-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Xác nhận nộp bài tự luận
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {activeEssayAssignment.submission
                        ? "Bạn có chắc chắn muốn lưu và nộp lại bài làm này không?"
                        : "Bạn có chắc chắn muốn nộp bài tập này không?"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nội dung: {essayContent.trim() ? `${essayContent.trim().length} ký tự` : "Không nhập chữ"} · Tệp đính kèm: {keptAttachments.length + essayFiles.length} tệp.
                    </p>
                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={essaySubmitting}
                        onClick={() => void executeSubmitEssayAssignment()}
                        className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        {essaySubmitting ? "Đang lưu bài…" : "Xác nhận nộp bài"}
                      </button>
                      <button
                        type="button"
                        disabled={essaySubmitting}
                        onClick={() => setConfirmEssaySubmitOpen(false)}
                        className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs sm:text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Kiểm tra lại
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {/* ================= MODAL XEM LẠI BÀI LÀM (KHI NỘP 1 LẦN HOẶC CHỌN TỪ LỊCH SỬ) ================= */}
      {selectedAttemptForReview && (
        <ReviewAttemptModal
          open={Boolean(selectedAttemptForReview)}
          onClose={() => setSelectedAttemptForReview(null)}
          data={selectedAttemptForReview}
        />
      )}


      {/* THÔNG BÁO TOAST NỘI BỘ THAY THẾ TOÀN BỘ POPUP NATIVE */}
      {toastNotification}
    </div>
  );
}

interface ReviewAttemptModalProps {
  open: boolean;
  onClose: () => void;
  data: {
    examTitle: string;
    showAnswersAfterSubmit?: boolean;
    attempt: AttemptRecord;
  } | null;
}

// Hiển thị toàn bộ nội dung và kết quả chấm điểm của một lượt làm bài kiểm tra.
function ReviewAttemptModal({ open, onClose, data }: ReviewAttemptModalProps) {
  if (!open || !data) return null;
  const { examTitle, showAnswersAfterSubmit, attempt } = data;
  const theme = getScoreTheme(attempt.score);
  const canShowBreakdown = Boolean(showAnswersAfterSubmit) || Boolean(attempt.answers?.some((ans) => ans.awardedScore !== undefined));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Chi tiết bài làm (Lần {attempt.attemptNo})
            </h3>
            <p className="text-xs text-slate-500">{examTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 grid place-items-center cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Khối huy hiệu điểm số lớn với dải màu tương ứng */}
        <div className={`p-4 rounded-xl flex items-center justify-between ${theme.badgeBg}`}>
          <div>
            <span className="text-xs uppercase font-bold tracking-wider opacity-90 block">
              Kết quả chấm điểm
            </span>
            <span className="text-2xl font-black">
              {attempt.score !== undefined ? `${attempt.score.toFixed(1)} / ${attempt.maxScore} điểm` : "Đang chờ chấm điểm"}
            </span>
          </div>
          <div className="text-right text-xs opacity-90">
            <span>Thời gian nộp</span>
            <span className="block font-semibold">{attempt.submittedAt || "Chưa ghi nhận"}</span>
          </div>
        </div>

        {/* Khối nhận xét của giáo viên */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
            Nhận xét của giáo viên
          </span>
          <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
            {attempt.feedback || "Chưa có nhận xét."}
          </p>
        </div>

        {/* Danh sách câu hỏi và đáp án nộp */}
        {!canShowBreakdown && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Chi tiết đúng/sai và đáp án từng câu hiện được ẩn theo thiết lập của giáo viên để đảm bảo công bằng cho cả lớp.
          </div>
        )}
        {canShowBreakdown && attempt.answers && attempt.answers.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
              Chi tiết các câu hỏi ({attempt.answers.length})
            </span>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {attempt.answers.map((ans, i) => (
                <div
                  key={ans.questionId || i}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-start justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <span className="shrink-0">Câu {i + 1}:</span>
                      <RichText className="text-xs font-semibold [&>p]:my-0">{ans.questionTitle || "Chưa có nội dung câu hỏi"}</RichText>
                    </div>
                    {ans.awardedScore !== undefined && ans.maxScore !== undefined && (
                      <span className="text-[11px] text-blue-600 font-bold shrink-0">
                        {ans.awardedScore}/{ans.maxScore}đ
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px] flex flex-wrap items-baseline gap-1">
                    <span className="shrink-0">Đáp án đã nộp:</span>
                    {ans.submittedAnswers?.length ? (
                      <RichText className="font-medium text-slate-700 dark:text-slate-200 [&>p]:my-0">
                        {ans.submittedAnswers.join(", ")}
                      </RichText>
                    ) : (
                      <span className="font-medium text-slate-700 dark:text-slate-200">Chưa có dữ liệu</span>
                    )}
                  </div>
                  {showAnswersAfterSubmit && ans.correctAnswers && ans.correctAnswers.length > 0 && (
                    <div className="text-emerald-700 dark:text-emerald-300 text-[11px] flex flex-wrap items-baseline gap-1">
                      <span className="shrink-0 font-semibold">Đáp án đúng:</span>
                      <RichText className="font-bold text-emerald-800 dark:text-emerald-200 [&>p]:my-0">
                        {ans.correctAnswers.join(", ")}
                      </RichText>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
