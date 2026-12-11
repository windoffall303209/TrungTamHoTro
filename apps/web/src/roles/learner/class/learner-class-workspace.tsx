"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClassFeedView } from "@/features/class-feed/class-feed-view";
import { ClassAvatar } from "@/shared/ui/class-avatar";
import {
  MaterialViewerPage,
  type MaterialViewerItem,
} from "@/features/materials/material-viewer-page";
import { resolveShortMaterialFormat } from "@/shared/ui/resource-source-icon";
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  Video,
  Folder,
  MessageSquare,
  Users,
  Search,
  X,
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
  getLectureAttachedExamTitle,
  getLectureAttachedWorkIds,
  getLectureSourceUrl,
  getLectureYoutubeId,
} from "@/lib/lecture-links";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { ClassGradebookTable, normalizeGradebookResponse } from "@/features/academic/class-gradebook-table";
import { ExamTakingModal, type ExamTakingData } from "./exam-taking-modal";
import { filterLearnerAssignments, filterLearnerFiles, getLearnerFolderNames } from "./learner-class-workspace.helpers";
import { detachOpener, safeExternalUrl } from "@/lib/safe-content";
import type {
  AttemptRecord,
  LearnerAssignmentItem,
  LearnerLectureItem,
  LearnerMaterialItem,
  LearnerSubTab,
} from "./learner-class-workspace.types";
import { LearnerLectureDetailPage } from "./learner-lecture-detail-page";
import { LearnerMembersTab, LearnerScheduleTab } from "./tabs/learner-schedule-members-tabs";
import {
  LearnerAssignmentsTab,
  LearnerLecturesTab,
  LearnerMaterialsTab,
} from "./tabs/learner-resources-tabs";
import {
  LearnerEssaySubmissionModal,
  ReviewAttemptModal,
} from "./modals/learner-submission-modals";

export type { AttemptRecord } from "./learner-class-workspace.types";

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

type SubTab = LearnerSubTab;
type AssignmentItem = LearnerAssignmentItem;
type LectureItem = LearnerLectureItem;
type MaterialItem = LearnerMaterialItem;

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

  const selectedLectureHasAttachedWork = Boolean(
    (selectedLectureForPage?.attachedWorkIds?.length ?? 0) > 0 ||
      selectedLectureForPage?.attachedExamId ||
      selectedLectureForPage?.attachedExamTitle,
  );

  // Chỉ nạp danh sách đề thi/bài tập khi bài giảng đang mở thực sự có đính kèm bài tập/đề thi.
  useEffect(() => {
    if (!selectedLectureHasAttachedWork) return;
    void loadAssignmentsTab();
  }, [selectedLectureHasAttachedWork, loadAssignmentsTab]);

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
        const attachedWorkIds = getLectureAttachedWorkIds(tags);
        const examIdTag = tags.find((t) => t.startsWith("attachedExamId:"));
        const attachedExamTitle = getLectureAttachedExamTitle(tags);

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
          attachedWorkIds,
          attachedExamId: examIdTag ? examIdTag.replace("attachedExamId:", "").trim() : attachedWorkIds[0],
          attachedExamTitle,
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

  // Dùng cùng hộp nộp bài tự luận cho trang chi tiết bài giảng và trang lớp học.
  const essaySubmissionModal = (
    <LearnerEssaySubmissionModal
      assignment={activeEssayAssignment}
      locale={locale}
      essayContent={essayContent}
      essayFiles={essayFiles}
      removedEssayAttachmentIds={removedEssayAttachmentIds}
      essaySubmitting={essaySubmitting}
      essayError={essayError}
      confirmEssaySubmitOpen={confirmEssaySubmitOpen}
      onSetEssayContent={setEssayContent}
      onSetEssayFiles={setEssayFiles}
      onSetRemovedEssayAttachmentIds={setRemovedEssayAttachmentIds}
      onSetEssayError={setEssayError}
      onSetConfirmEssaySubmitOpen={setConfirmEssaySubmitOpen}
      onChooseEssayFiles={chooseEssayFiles}
      onClose={closeEssayAssignment}
      onSubmitForm={submitEssayAssignment}
      onConfirmSubmit={() => void executeSubmitEssayAssignment()}
      onPreviewMaterial={previewClassMaterial}
      onDownloadMaterial={(materialId) => void downloadClassMaterial(materialId)}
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
    return (
      <LearnerLectureDetailPage
        item={item}
        locale={locale}
        selectedLectureForPage={selectedLectureForPage}
        lecturesList={lecturesList}
        assignmentsList={assignmentsList}
        assignmentsLoadedForClass={assignmentsLoadedForClass}
        lectureFolders={lectureFolders}
        lecturePageFolder={lecturePageFolder}
        lectureRightSidebarTab={lectureRightSidebarTab}
        examTakingModal={examTakingModal}
        essaySubmissionModal={essaySubmissionModal}
        toastNotification={toastNotification}
        onBack={() => setSelectedLectureForPage(null)}
        onSelectTab={(tab) => {
          setSelectedLectureForPage(null);
          handleSelectTab(tab);
        }}
        onNotify={(message, tone) => notify(message, tone)}
        onChangeRightSidebarTab={setLectureRightSidebarTab}
        onSelectLecturePageFolder={setLecturePageFolder}
        onSelectLecture={setSelectedLectureForPage}
        onDownloadMaterial={(materialId) => void downloadClassMaterial(materialId)}
        onOpenAssignment={openAssignment}
      />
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
            <LearnerScheduleTab
              classTitle={item.name || item.code}
              locale={locale}
              scheduleView={scheduleView}
              classSessions={classSessions}
              onSetScheduleView={setScheduleView}
              onJoinSession={(entry) => void joinClassSession(entry)}
            />
          )}

          {/* ================= TAB 3: THÀNH VIÊN (KÈM NÚT CHAT CẠNH TỪNG NGƯỜI) ================= */}
          {activeTab === "members" && (
            <LearnerMembersTab
              membersList={membersList}
              onOpenChat={handleOpenChatWithMember}
            />
          )}

          {/* ================= TAB 4: BÀI TẬP & ĐỀ KIỂM TRA (3 CỘT MASTER-DETAIL THEO THƯ MỤC) ================= */}
          {activeTab === "assignments" && (
            <LearnerAssignmentsTab
              assignmentFolders={assignmentFolders}
              selectedAssignmentFolder={selectedAssignmentFolder}
              assignmentFolderExpanded={assignmentFolderExpanded}
              assignmentSearch={assignmentSearch}
              assignmentSort={assignmentSort}
              filteredAssignments={filteredAssignments}
              activeAssignment={activeAssignment ?? null}
              classAssignments={classAssignments}
              isAssignmentDetailExpanded={isAssignmentDetailExpanded}
              onSetSelectedAssignmentFolder={setSelectedAssignmentFolder}
              onSetAssignmentFolderExpanded={setAssignmentFolderExpanded}
              onSetAssignmentSearch={setAssignmentSearch}
              onSetAssignmentSort={setAssignmentSort}
              onSelectAssignmentId={setSelectedAssignmentId}
              onToggleDetailExpanded={() =>
                setIsAssignmentDetailExpanded(!isAssignmentDetailExpanded)
              }
              onOpenAssignment={openAssignment}
              onReviewAttempt={setSelectedAttemptForReview}
              onNotifyNoAttempt={(assignment) =>
                showToast("Bạn chưa nộp lượt làm bài nào cho bài tập này.", {
                  type: "info",
                  actionLabel: "Làm bài ngay",
                  onAction: () => openAssignment(assignment),
                })
              }
            />
          )}

          {/* ================= TAB 5: BÀI GIẢNG (3 CỘT MASTER-DETAIL THEO THƯ MỤC) ================= */}
          {activeTab === "lectures" && (
            <LearnerLecturesTab
              locale={locale}
              lectureFolders={lectureFolders}
              selectedLectureFolder={selectedLectureFolder}
              lectureFolderExpanded={lectureFolderExpanded}
              lectureSearch={lectureSearch}
              lectureSort={lectureSort}
              filteredLectures={filteredLectures}
              activeLectureItem={activeLectureItem ?? null}
              onSetSelectedLectureFolder={setSelectedLectureFolder}
              onSetLectureFolderExpanded={setLectureFolderExpanded}
              onSetLectureSearch={setLectureSearch}
              onSetLectureSort={setLectureSort}
              onSelectLectureId={setSelectedLectureId}
              onOpenLecturePage={setSelectedLectureForPage}
            />
          )}

          {/* ================= TAB 6: TÀI LIỆU (3 CỘT MASTER-DETAIL THEO THƯ MỤC) ================= */}
          {activeTab === "materials" && (
            <LearnerMaterialsTab
              locale={locale}
              materialFolders={materialFolders}
              selectedMaterialFolder={selectedMaterialFolder}
              materialFolderExpanded={materialFolderExpanded}
              materialSearch={materialSearch}
              materialSort={materialSort}
              filteredMaterials={filteredMaterials}
              activeMaterialItem={activeMaterialItem ?? null}
              isMaterialDetailExpanded={isMaterialDetailExpanded}
              onSetSelectedMaterialFolder={setSelectedMaterialFolder}
              onSetMaterialFolderExpanded={setMaterialFolderExpanded}
              onSetMaterialSearch={setMaterialSearch}
              onSetMaterialSort={setMaterialSort}
              onSelectMaterialId={setSelectedMaterialId}
              onOpenMaterialPage={(mat) => {
                setMaterialPageFolder(selectedMaterialFolder);
                setSelectedMaterialForPage(mat);
              }}
              onToggleDetailExpanded={() =>
                setIsMaterialDetailExpanded(!isMaterialDetailExpanded)
              }
              onDownloadMaterial={(materialId) => void downloadClassMaterial(materialId)}
            />
          )}
        </main>
      </div>

      {/* ================= MODAL LÀM BÀI KIỂM TRA (MODULE 5) ================= */}
      {examTakingModal}

      {/* Bài tập tự luận dùng API submissions riêng, không dùng lượt làm bài thi. */}
      {essaySubmissionModal}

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
