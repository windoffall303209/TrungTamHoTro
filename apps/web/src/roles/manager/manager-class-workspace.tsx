"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  FileText,
  Folder,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Settings,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/shared/ui/ui";
import type { usePagination } from "@/shared/ui/ui";
import { ClassWorkspaceShell } from "@/shared/layout/class-workspace-shell";
import { ClassFeedView } from "@/features/class-feed/class-feed-view";
import { ClassSchedulePanel } from "@/features/class-detail/class-schedule-panel";
import { MaterialViewerPage, type MaterialViewerItem } from "@/features/materials/material-viewer-page";
import { hasPermission } from "@/lib/access-control";
import { useI18n } from "@/providers/i18n-provider";
import { apiRequest, downloadApiFile, previewApiFile } from "@/lib/api-client";
import { copyTextToClipboard } from "@/lib/clipboard";
import { useClassExamPage } from "@/lib/class-exams";
import { isMaterialForClass, loadClassMaterials } from "@/lib/materials";
import { useApp } from "@/providers/app-provider";
import type {
  Assignment,
  ClassClosureReadiness,
  ClassRoster,
  Course,
  EnrollmentImportResult,
  InstructorRole,
  LearningClass,
  Material,
} from "@/lib/learning-types";
import { type RemoveTarget } from "@/features/class-detail/class-detail.shared";
import { isLectureMaterial, toMaterialDisplayItem } from "@/roles/instructor/class/instructor-class-workspace.helpers";
import { detachOpener } from "@/lib/safe-content";
import {
  ManagerInstructorsTab,
  ManagerLearnersTab,
  ManagerOverviewTab,
} from "./tabs/manager-class-people-tabs";
import {
  ManagerAssignmentsTab,
  ManagerLecturesTab,
  ManagerMaterialsTab,
} from "./tabs/manager-class-resources-tabs";
import { ManagerClassModals } from "./modals/manager-class-modals";

export type ManagerSubTab =
  | "overview"
  | "feed"
  | "instructors"
  | "learners"
  | "schedule"
  | "assignments"
  | "materials"
  | "lectures";

export interface ManagerClassWorkspaceProps {
  item: LearningClass;
  course: Course | null;
  roster: ClassRoster | null;
  readiness: ClassClosureReadiness | null;
  saving: boolean;
  onBack: () => void;
  onClassUpdated?: (updated: LearningClass) => void;
  instructorForm: { userId: string; role: InstructorRole };
  setInstructorForm: React.Dispatch<React.SetStateAction<{ userId: string; role: InstructorRole }>>;
  learnerId: string;
  setLearnerId: React.Dispatch<React.SetStateAction<string>>;
  bulkLearners: string;
  setBulkLearners: React.Dispatch<React.SetStateAction<string>>;
  importResults: EnrollmentImportResult[];
  removeTarget: RemoveTarget | null;
  setRemoveTarget: React.Dispatch<React.SetStateAction<RemoveTarget | null>>;
  transferTarget: { id: string; name: string } | null;
  setTransferTarget: React.Dispatch<React.SetStateAction<{ id: string; name: string } | null>>;
  activeEnrollments: ClassRoster["enrollments"];
  instructors: Array<{
    instructorId: string;
    role?: string;
    displayName?: string;
    email?: string | null;
    avatarUrl?: string;
  }>;
  primaryInstructor?: {
    instructorId: string;
    role?: string;
    displayName?: string;
    email?: string | null;
    avatarUrl?: string;
  };
  learnerPagination: ReturnType<typeof usePagination<ClassRoster["enrollments"][number]>>;
  assignInstructor: (event: React.FormEvent) => Promise<void>;
  transferPrimary: (event: React.FormEvent) => Promise<void>;
  enrollLearner: (event: React.FormEvent) => Promise<void>;
  importEnrollments: (event: React.FormEvent) => Promise<void>;
  removeMember: (event: React.FormEvent) => Promise<void>;
  activate: () => Promise<void>;
}

/** Không gian làm việc quản trị chi tiết lớp dành riêng cho Quản lý trung tâm. */
export function ManagerClassWorkspace({
  item,
  course,
  readiness,
  saving,
  onBack,
  onClassUpdated,
  instructorForm,
  setInstructorForm,
  learnerId,
  setLearnerId,
  bulkLearners,
  setBulkLearners,
  importResults,
  removeTarget,
  setRemoveTarget,
  transferTarget,
  setTransferTarget,
  activeEnrollments,
  instructors,
  primaryInstructor,
  learnerPagination,
  assignInstructor,
  transferPrimary,
  enrollLearner,
  importEnrollments,
  removeMember,
  activate,
}: ManagerClassWorkspaceProps) {
  const { notify, session } = useApp();
  const { t, locale } = useI18n();
  const notifyRef = useRef(notify);
  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);
  const [currentClass, setCurrentClass] = useState<LearningClass>(item);
  const canManageSchedule =
    ["CENTER_MANAGER", "SYSTEM_ADMIN"].includes(session.roleCode) &&
    (session.permissions.length === 0 || hasPermission(session, "class:manage")) &&
    currentClass.status !== "CLOSED";
  const canTransitionSession =
    session.roleCode === "SYSTEM_ADMIN" || hasPermission(session, "session:manage");
  const [activeTab, setActiveTab] = useState<ManagerSubTab>(() => {
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab") as ManagerSubTab | null;
      const validTabs: ManagerSubTab[] = [
        "overview",
        "feed",
        "instructors",
        "learners",
        "schedule",
        "assignments",
        "materials",
        "lectures",
      ];
      if (tabParam && validTabs.includes(tabParam)) return tabParam;
    }
    return "overview";
  });

  useEffect(() => {
    // Chuyển thẳng sang tab Lịch học khi người dùng mở thông báo buổi học ngay trong lớp đang xem.
    const handleExternalTabSelect = (event: Event) => {
      const detail = (event as CustomEvent<{ classId?: string; tab?: string }>).detail;
      if (detail?.classId === item.id && detail.tab === "schedule") {
        setActiveTab("schedule");
      }
    };
    window.addEventListener("select-class-tab", handleExternalTabSelect);
    return () => window.removeEventListener("select-class-tab", handleExternalTabSelect);
  }, [item.id]);
  const [copiedLink, setCopiedLink] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyRequest = useRef(0);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Trạng thái cài đặt lớp học
  const [settingsForm, setSettingsForm] = useState({
    name: item.name,
    capacity: item.capacity ?? 40,
    description: "description" in item && typeof item.description === "string" ? item.description : "",
    allowPeerGradeViewing: item.allowPeerGradeViewing ?? false,
    allowLearnerFeedPosting: item.allowLearnerFeedPosting ?? true,
  });

  // Trạng thái xác nhận kích hoạt/đóng lớp học
  const [confirmActivateOpen, setConfirmActivateOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [closingClass, setClosingClass] = useState(false);
  const [closeReadiness, setCloseReadiness] = useState<ClassClosureReadiness | null>(readiness);
  const [closeReadinessLoading, setCloseReadinessLoading] = useState(false);
  const [closeReadinessError, setCloseReadinessError] = useState("");
  const closeReadinessRequestRef = useRef(0);

  // Trạng thái tab Bài tập (chuẩn giao diện học sinh)
  const [selectedAssignmentFolder, setSelectedAssignmentFolder] = useState<string>("__ALL__");
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");

  // Trạng thái học liệu & bài giảng thật tải từ máy chủ
  const [classMaterials, setClassMaterials] = useState<Material[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const loadedMaterialsFor = useRef<{ classId: string; roleCode: string } | null>(null);
  const needsMaterials = activeTab === "materials" || activeTab === "lectures";

  // Trạng thái tab Bài giảng (chuẩn giao diện học sinh)
  const [selectedLectureFolder, setSelectedLectureFolder] = useState<string>("__ALL__");
  const [lectureSearch, setLectureSearch] = useState("");
  const [selectedLectureId, setSelectedLectureId] = useState<string>("");

  // Trạng thái tab Tài liệu (chuẩn giao diện học sinh)
  const [selectedMaterialFolder, setSelectedMaterialFolder] = useState<string>("__ALL__");
  const [materialSearch, setMaterialSearch] = useState("");
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>("");
  const [selectedMaterialForPageId, setSelectedMaterialForPageId] = useState<string | null>(null);
  const [materialPageFolder, setMaterialPageFolder] = useState<string>("__ALL__");

  // Đồng bộ lại khi prop item thay đổi
  useEffect(() => {
    setSelectedMaterialForPageId(null);
    setCurrentClass(item);
    setSettingsForm({
      name: item.name,
      capacity: item.capacity ?? 40,
      description: "description" in item && typeof item.description === "string" ? item.description : "",
      allowPeerGradeViewing: item.allowPeerGradeViewing ?? false,
      allowLearnerFeedPosting: item.allowLearnerFeedPosting ?? true,
    });
  }, [item]);

  const examPage = useClassExamPage(currentClass.id, session.roleCode, activeTab === "assignments", assignmentSearch, "newest",
    () => notifyRef.current("Không tải được đầy đủ bài tập của lớp.", "error"));
  const classExams = examPage.rows;
  const [classAssignments, setClassAssignments] = useState<Assignment[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);

  // Load current visibility whenever the manager opens the assignments tab.
  useEffect(() => {
    if (activeTab !== "assignments") return;
    const controller = new AbortController();
    setClassAssignments([]);
    setAssignmentsLoading(true);
    void apiRequest<Assignment[]>("/academic/assignments?classId=" + encodeURIComponent(currentClass.id), {
      roleCode: session.roleCode, signal: controller.signal,
    }).then(rows => {
      if (!controller.signal.aborted) setClassAssignments(rows);
    }).catch(() => {
      if (!controller.signal.aborted) notifyRef.current("Không tải được đầy đủ bài tập của lớp.", "error");
    }).finally(() => {
      if (!controller.signal.aborted) setAssignmentsLoading(false);
    });
    return () => controller.abort();
  }, [activeTab, currentClass.id, session.roleCode]);

  // Hai tab học liệu dùng chung danh sách đã tải thành công cho lớp và vai trò hiện tại.
  useEffect(() => {
    if (!needsMaterials) return;
    const loaded = loadedMaterialsFor.current;
    if (loaded?.classId === currentClass.id && loaded.roleCode === session.roleCode) return;
    loadedMaterialsFor.current = null;
    const controller = new AbortController();
    let active = true;
    setClassMaterials([]);
    setMaterialsLoading(true);
    loadClassMaterials<Material>(currentClass.id, {
      roleCode: session.roleCode,
      signal: controller.signal,
    })
      .then((materials) => {
        if (!active) return;
        loadedMaterialsFor.current = { classId: currentClass.id, roleCode: session.roleCode };
        setClassMaterials(
          materials.filter((material) => isMaterialForClass(material, currentClass.id)),
        );
      })
      .catch((error) => {
        if (!active || controller.signal.aborted) return;
        setClassMaterials([]);
        notifyRef.current(
          error instanceof Error ? error.message : "Không thể tải danh sách học liệu của lớp.",
          "error",
        );
      })
      .finally(() => {
        if (active) setMaterialsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [needsMaterials, currentClass.id, session.roleCode]);

  // Mở xem trước học liệu hoặc liên kết bài giảng; chặn quản trị viên mở mục đang ẩn.
  const handlePreviewMaterial = async (
    materialId: string,
    title: string,
    visibility: "PUBLISHED" | "HIDDEN",
    sourceUrl?: string,
  ) => {
    if (visibility === "HIDDEN") {
      notify("Tài liệu đang ở trạng thái đã ẩn nên quản trị viên không thể xem hoặc tải xuống.", "error");
      return;
    }
    if (sourceUrl) {
      window.open(sourceUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const previewWindow = detachOpener(window.open("", "_blank"));
    if (!previewWindow) {
      notify("Trình duyệt đã chặn cửa sổ xem trước.", "error");
      return;
    }
    try {
      const access = await apiRequest<{ url: string }>(
        `/materials/${encodeURIComponent(materialId)}/access?action=PREVIEW`,
        { roleCode: session.roleCode },
      );
      await previewApiFile(access.url, session.roleCode, title, previewWindow);
    } catch (error) {
      previewWindow.close();
      notify(error instanceof Error ? error.message : "Không thể xem trước tài liệu.", "error");
    }
  };

  // Tải xuống tệp học liệu; chặn quản trị viên tải mục đang ẩn.
  const handleDownloadMaterial = async (materialId: string, visibility: "PUBLISHED" | "HIDDEN") => {
    if (visibility === "HIDDEN") {
      notify("Tài liệu đang ở trạng thái đã ẩn nên quản trị viên không thể xem hoặc tải xuống.", "error");
      return;
    }
    try {
      const access = await apiRequest<{ url: string }>(
        `/materials/${encodeURIComponent(materialId)}/access?action=DOWNLOAD`,
        { roleCode: session.roleCode },
      );
      await downloadApiFile(access.url, session.roleCode);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể tải xuống tài liệu.", "error");
    }
  };

  useEffect(() => () => {
    copyRequest.current += 1;
    closeReadinessRequestRef.current += 1;
    if (copyTimer.current !== null) clearTimeout(copyTimer.current);
  }, []);

  // Cập nhật điều kiện đóng lớp từ máy chủ mỗi khi mở hộp thoại xác nhận.
  const refreshCloseReadiness = async () => {
    const requestId = ++closeReadinessRequestRef.current;
    setCloseReadinessLoading(true);
    setCloseReadinessError("");
    try {
      const latest = await apiRequest<ClassClosureReadiness>(
        `/manager/classes/${item.id}/closure-readiness`,
      );
      if (requestId === closeReadinessRequestRef.current) setCloseReadiness(latest);
    } catch (error) {
      if (requestId === closeReadinessRequestRef.current) {
        setCloseReadiness(null);
        setCloseReadinessError(error instanceof Error ? error.message : "Không kiểm tra được điều kiện đóng lớp.");
      }
    } finally {
      if (requestId === closeReadinessRequestRef.current) setCloseReadinessLoading(false);
    }
  };

  // Mở xác nhận và bỏ dữ liệu cũ trong lúc điều kiện đóng lớp được làm mới.
  const openCloseConfirmation = () => {
    setCloseReadiness(readiness);
    setConfirmCloseOpen(true);
    void refreshCloseReadiness();
  };

  // Hủy yêu cầu kiểm tra đang chạy khi người dùng đóng hộp thoại.
  const dismissCloseConfirmation = () => {
    if (closingClass) return;
    closeReadinessRequestRef.current += 1;
    setCloseReadinessLoading(false);
    setConfirmCloseOpen(false);
  };

  const classGrade = currentClass.grade ?? course?.grade;
  const classGradeLabel = classGrade
    ? /^\d+$/.test(String(classGrade).trim())
      ? `Khối ${String(classGrade).trim()}`
      : String(classGrade).trim()
    : "";
  const classSubject = currentClass.subject ?? course?.subject;

  /** Kích hoạt mở Chat Mini Size trực tiếp với một thành viên */
  const handleOpenChatWithMember = (member: { id: string; name: string; role: "LEARNER" | "INSTRUCTOR" }) => {
    window.dispatchEvent(
      new CustomEvent("open-mini-chat", {
        detail: {
          id: member.id,
          name: member.name,
          role: member.role,
        },
      }),
    );
  };

  /** Sao chép liên kết lớp học vào bộ nhớ tạm */
  const handleCopyLink = async () => {
    const request = ++copyRequest.current;
    if (copyTimer.current !== null) clearTimeout(copyTimer.current);
    copyTimer.current = null;
    setCopiedLink(false);
    try {
      await copyTextToClipboard(window.location.href);
      if (request !== copyRequest.current) return;
      setCopiedLink(true);
      copyTimer.current = setTimeout(() => {
        copyTimer.current = null;
        setCopiedLink(false);
      }, 2000);
    } catch {
      if (request === copyRequest.current) notify("Không thể sao chép liên kết lớp học.", "error");
    }
  };

  /** Lưu các cài đặt cập nhật của lớp học */
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await apiRequest<LearningClass>(`/classes/${encodeURIComponent(item.id)}/settings`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({
          name: settingsForm.name.trim(),
          capacity: Number(settingsForm.capacity),
          allowPeerGradeViewing: settingsForm.allowPeerGradeViewing,
          allowLearnerFeedPosting: settingsForm.allowLearnerFeedPosting,
        }),
      });
      setCurrentClass(updated);
      onClassUpdated?.(updated);
      notify("Đã cập nhật cài đặt lớp học thành công.", "success");
      setSettingsModalOpen(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không lưu được cài đặt lớp.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  /** Tải ảnh đại diện lớp học thay cho icon mặc định từ màn hình quản lý. */
  const handleSelectClassAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingAvatar) return;
    if (file.size <= 0 || file.size > 3 * 1024 * 1024) {
      notify("Ảnh đại diện lớp học phải có kích thước từ 1 byte đến 3 MB.", "error");
      return;
    }
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file, file.name);
      const updated = await apiRequest<LearningClass>(`/classes/${encodeURIComponent(item.id)}/avatar`, {
        method: "POST",
        roleCode: session.roleCode,
        body: formData,
      });
      setCurrentClass(updated);
      onClassUpdated?.(updated);
      notify("Đã cập nhật ảnh đại diện lớp học.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không tải được ảnh đại diện lớp học.", "error");
    } finally {
      setUploadingAvatar(false);
    }
  };

  /** Gỡ ảnh đại diện lớp học để quay về icon mặc định. */
  const handleRemoveClassAvatar = async () => {
    if (!currentClass.avatarUrl || uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      const updated = await apiRequest<LearningClass>(`/classes/${encodeURIComponent(item.id)}/avatar`, {
        method: "DELETE",
        roleCode: session.roleCode,
      });
      setCurrentClass(updated);
      onClassUpdated?.(updated);
      notify("Đã chuyển lớp học về icon mặc định.", "info");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không gỡ được ảnh đại diện lớp học.", "error");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const navMenuItems: Array<{
    id: ManagerSubTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: "overview", label: "Tổng quan", icon: LayoutDashboard },
    { id: "feed", label: "Bảng tin lớp học", icon: MessageSquare },
    {
      id: "instructors",
      label: "Giảng viên",
      icon: UserCheck,
      count: instructors.length,
    },
    {
      id: "learners",
      label: "Học viên & Ghi danh",
      icon: Users,
      count: activeEnrollments.length,
    },
    { id: "schedule", label: "Lịch học", icon: CalendarDays },
    { id: "assignments", label: "Bài tập", icon: FileText },
    { id: "materials", label: "Tài liệu", icon: Folder },
    { id: "lectures", label: "Bài giảng", icon: Video },
  ];

  const managerVisibleMaterials = classMaterials
    .filter((material) => !isLectureMaterial(material) && material.visibility !== "HIDDEN")
    .map((material): MaterialViewerItem => {
      const display = toMaterialDisplayItem(material);
      return {
        id: display.id,
        title: display.title,
        fileType: display.fileType,
        mimeType: material.mimeType,
        sizeBytes: material.sizeBytes,
        size: display.size,
        uploadedAt: display.uploadedAt,
        folder: display.folder,
        visibility: display.visibility,
        authorName: primaryInstructor?.displayName || material.ownerId || "Giảng viên phụ trách",
      };
    });
  const activeManagerViewerMaterial = selectedMaterialForPageId
    ? (managerVisibleMaterials.find((entry) => entry.id === selectedMaterialForPageId) ?? null)
    : null;
  const managerViewerFolders = Array.from(
    new Set(managerVisibleMaterials.map((entry) => entry.folder || "Tài liệu chung")),
  ).sort((a, b) => a.localeCompare(b, "vi"));

  const managerMetaParts = [
    classGradeLabel || null,
    classSubject ? `Môn ${classSubject}` : null,
    course?.name || null,
  ].filter(Boolean);

  return (
    <div>
      {activeManagerViewerMaterial ? (
        <div className="w-full px-4 sm:px-6 lg:px-8 py-5">
        <MaterialViewerPage
          material={activeManagerViewerMaterial}
          materials={managerVisibleMaterials}
          folders={managerViewerFolders}
          selectedFolder={materialPageFolder}
          onSelectFolder={setMaterialPageFolder}
          onSelectMaterial={(next) => setSelectedMaterialForPageId(next.id)}
          onBack={() => setSelectedMaterialForPageId(null)}
          backLabel="Quay lại tài liệu"
          allFolderLabel="Tất cả tài liệu"
          showVisibilityStatus={true}
          onDownload={(target) => void handleDownloadMaterial(target.id, target.visibility ?? "PUBLISHED")}
          classContext={{
            name: currentClass.name,
            code: currentClass.code,
            shareUrl:
              typeof window !== "undefined"
                ? `${window.location.origin}/classes/${currentClass.id}`
                : `/classes/${currentClass.id}`,
            onCopyShareLink: handleCopyLink,
            customSidebarNav: (
              <nav className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 py-1">
                  Phân hệ quản trị
                </p>
                {navMenuItems.map(({ id, label, icon: Icon }) => {
                  const isActive = id === "materials";
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedMaterialForPageId(null);
                        setActiveTab(id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                        isActive
                          ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shadow-2xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <Icon size={15} className={isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-400"} />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </nav>
            ),
          }}
        />
        </div>
      ) : (
      <ClassWorkspaceShell
        classNameTitle={currentClass.name}
        classCode={item.code}
        avatarUrl={currentClass.avatarUrl}
        metaText={managerMetaParts.join(" · ") || undefined}
        statusNode={
          currentClass.status === "CLOSED" ? (
            <span className="rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              Đã đóng lớp
            </span>
          ) : null
        }
        onBack={onBack}
        onCopyLink={handleCopyLink}
        copyLinkLabel={copiedLink ? "Đã sao chép!" : "Sao chép link"}
        headerActions={
          <>
            {currentClass.status === "DRAFT" && (
              <Button
                loading={saving}
                onClick={() => setConfirmActivateOpen(true)}
                className="min-h-8 h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 size={14} />
                <span>Kích hoạt lớp</span>
              </Button>
            )}
            {currentClass.status !== "DRAFT" && currentClass.status !== "CLOSED" && (
              <Button
                loading={closingClass}
                onClick={openCloseConfirmation}
                variant="danger"
                className="min-h-8 h-8 px-3 text-xs"
              >
                <Lock size={14} />
                <span>Đóng lớp</span>
              </Button>
            )}
          </>
        }
        navItems={navMenuItems}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        sidebarExtra={
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              <Settings size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
              <span className="truncate">Cài đặt lớp</span>
            </button>
          </div>
        }
      >
          {/* TAB 1: TỔNG QUAN */}
          {activeTab === "overview" && (
            <ManagerOverviewTab
              item={item}
              currentClass={currentClass}
              course={course}
              classGradeLabel={classGradeLabel}
              classSubject={classSubject}
            />
          )}

          {/* TAB 2: BẢNG TIN LỚP HỌC (CLASS FEED) */}
          {activeTab === "feed" && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
              <div className="pb-3 mb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Bảng tin lớp học
                  </h3>
                  <p className="text-xs text-slate-400">
                    Theo dõi các bài viết, trao đổi giữa giáo viên và học sinh.
                  </p>
                </div>
              </div>
              <ClassFeedView
                classItem={item}
                courseName={course?.name}
                teacherName={primaryInstructor?.displayName || "Giáo viên phụ trách"}
              />
            </div>
          )}

          {/* TAB 3: GIẢNG VIÊN */}
          {activeTab === "instructors" && (
            <ManagerInstructorsTab
              instructors={instructors}
              onOpenAssignModal={() => setAssignModalOpen(true)}
              onSelectTransferTarget={setTransferTarget}
              onOpenChatWithMember={handleOpenChatWithMember}
              onSelectRemoveTarget={setRemoveTarget}
            />
          )}

          {/* TAB 4: HỌC VIÊN & GHI DANH */}
          {activeTab === "learners" && (
            <ManagerLearnersTab
              activeEnrollments={activeEnrollments}
              learnerPagination={learnerPagination}
              onOpenBulkModal={() => setBulkModalOpen(true)}
              onOpenEnrollModal={() => setEnrollModalOpen(true)}
              onOpenChatWithMember={handleOpenChatWithMember}
              onSelectRemoveTarget={setRemoveTarget}
            />
          )}

          {/* TAB 5: LỊCH HỌC */}
          {activeTab === "schedule" && (
            <ClassSchedulePanel
              classItem={currentClass}
              roleCode={session.roleCode}
              canManage={canManageSchedule}
              canTransitionStatus={canTransitionSession}
              addButtonLabel="Thêm buổi học"
              locale={locale}
              notify={notify}
              t={t}
            />
          )}

          {/* TAB 6: BÀI TẬP */}
          {activeTab === "assignments" && (
            <ManagerAssignmentsTab
              currentClass={currentClass}
              classAssignments={classAssignments}
              classExams={classExams}
              assignmentsLoading={assignmentsLoading}
              examPage={examPage}
              selectedAssignmentFolder={selectedAssignmentFolder}
              assignmentSearch={assignmentSearch}
              selectedAssignmentId={selectedAssignmentId}
              onSelectFolder={setSelectedAssignmentFolder}
              onSearchChange={setAssignmentSearch}
              onSelectAssignmentId={setSelectedAssignmentId}
            />
          )}

          {/* TAB 7: TÀI LIỆU */}
          {activeTab === "materials" && (
            <ManagerMaterialsTab
              currentClass={currentClass}
              classMaterials={classMaterials}
              materialsLoading={materialsLoading}
              primaryInstructorName={primaryInstructor?.displayName}
              selectedMaterialFolder={selectedMaterialFolder}
              materialSearch={materialSearch}
              selectedMaterialId={selectedMaterialId}
              onSelectFolder={setSelectedMaterialFolder}
              onSearchChange={setMaterialSearch}
              onSelectMaterialId={setSelectedMaterialId}
              onOpenMaterialViewer={(materialId) => {
                setMaterialPageFolder(selectedMaterialFolder);
                setSelectedMaterialForPageId(materialId);
              }}
              onDownloadMaterial={(materialId, visibility) =>
                void handleDownloadMaterial(materialId, visibility)
              }
              onNotifyHiddenMaterial={() =>
                notify(
                  "Tài liệu đang ở trạng thái đã ẩn nên quản trị viên không thể xem hoặc tải xuống.",
                  "error",
                )
              }
            />
          )}

          {/* TAB 8: BÀI GIẢNG */}
          {activeTab === "lectures" && (
            <ManagerLecturesTab
              currentClass={currentClass}
              classMaterials={classMaterials}
              materialsLoading={materialsLoading}
              primaryInstructorName={primaryInstructor?.displayName}
              selectedLectureFolder={selectedLectureFolder}
              lectureSearch={lectureSearch}
              selectedLectureId={selectedLectureId}
              onSelectFolder={setSelectedLectureFolder}
              onSearchChange={setLectureSearch}
              onSelectLectureId={setSelectedLectureId}
              onPreviewLecture={(materialId, title, visibility, sourceUrl) =>
                void handlePreviewMaterial(materialId, title, visibility, sourceUrl)
              }
            />
          )}
      </ClassWorkspaceShell>
      )}

      <ManagerClassModals
        item={item}
        currentClass={currentClass}
        saving={saving}
        settingsModalOpen={settingsModalOpen}
        onCloseSettingsModal={() => setSettingsModalOpen(false)}
        settingsForm={settingsForm}
        setSettingsForm={setSettingsForm}
        savingSettings={savingSettings}
        uploadingAvatar={uploadingAvatar}
        avatarInputRef={avatarInputRef}
        onSelectClassAvatar={handleSelectClassAvatar}
        onRemoveClassAvatar={handleRemoveClassAvatar}
        onSaveSettings={handleSaveSettings}
        confirmActivateOpen={confirmActivateOpen}
        onCloseConfirmActivate={() => setConfirmActivateOpen(false)}
        onConfirmActivate={async () => {
          try {
            await activate();
            setCurrentClass((prev) => ({ ...prev, status: "ACTIVE" }));
            notify("Đã kích hoạt lớp học thành công.", "success");
          } catch (err) {
            notify(err instanceof Error ? err.message : "Kích hoạt lớp thất bại.", "error");
          } finally {
            setConfirmActivateOpen(false);
          }
        }}
        confirmCloseOpen={confirmCloseOpen}
        onDismissCloseConfirmation={dismissCloseConfirmation}
        closeReadiness={closeReadiness}
        closeReadinessLoading={closeReadinessLoading}
        closeReadinessError={closeReadinessError}
        closingClass={closingClass}
        onConfirmCloseClass={async () => {
          setClosingClass(true);
          try {
            await apiRequest(`/manager/classes/${item.id}/close`, {
              method: "POST",
              body: JSON.stringify({
                closeReason: "Kết thúc khóa học",
                archivePolicy: "STANDARD_RETENTION",
              }),
            });
            setCurrentClass((prev) => ({ ...prev, status: "CLOSED" }));
            notify("Đã đóng lớp học thành công.", "success");
            closeReadinessRequestRef.current += 1;
            setCloseReadinessLoading(false);
            setConfirmCloseOpen(false);
          } catch (err) {
            notify(err instanceof Error ? err.message : "Đóng lớp thất bại.", "error");
            void refreshCloseReadiness();
          } finally {
            setClosingClass(false);
          }
        }}
        assignModalOpen={assignModalOpen}
        onCloseAssignModal={() => setAssignModalOpen(false)}
        instructorForm={instructorForm}
        setInstructorForm={setInstructorForm}
        onAssignInstructor={assignInstructor}
        enrollModalOpen={enrollModalOpen}
        onCloseEnrollModal={() => setEnrollModalOpen(false)}
        learnerId={learnerId}
        setLearnerId={setLearnerId}
        onEnrollLearner={enrollLearner}
        bulkModalOpen={bulkModalOpen}
        onCloseBulkModal={() => setBulkModalOpen(false)}
        bulkLearners={bulkLearners}
        setBulkLearners={setBulkLearners}
        importResults={importResults}
        onImportEnrollments={importEnrollments}
        transferTarget={transferTarget}
        onCloseTransferTarget={() => setTransferTarget(null)}
        onTransferPrimary={transferPrimary}
        removeTarget={removeTarget}
        onCloseRemoveTarget={() => setRemoveTarget(null)}
        onRemoveMember={removeMember}
      />
    </div>
  );
}
