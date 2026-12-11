"use client";

import { Download, Eye, EyeOff, FileText, Folder, Play, Search, Video } from "lucide-react";
import { activeLocale } from "@/i18n/runtime";
import type { Assignment, Exam, LearningClass, Material } from "@/lib/learning-types";
import { ClassMaterialRow } from "@/features/class-detail/class-material-row";
import {
  isLectureMaterial,
  toLectureItem,
  toMaterialDisplayItem,
} from "@/roles/instructor/class/instructor-class-workspace.helpers";
import { ResourceSourceIcon } from "@/shared/ui/resource-source-icon";
import { Pagination } from "@/shared/ui/ui";
import { ManagerFolderSidebar } from "../manager-folder-sidebar";
import { buildManagerFolderView } from "../manager-folder-view";

/** Dùng chung ô tìm kiếm của ba danh sách bài tập, tài liệu và bài giảng trong màn hình quản lý lớp. */
export function ManagerFolderSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full pl-3 pr-8 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
      />
      <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
    </div>
  );
}

export interface ManagerAssignmentsTabProps {
  currentClass: LearningClass;
  classAssignments: Assignment[];
  classExams: Exam[];
  assignmentsLoading: boolean;
  examPage: {
    total: number;
    page: number;
    pageSize: number;
    loading: boolean;
    setPage: (page: number) => void;
    setPageSize: (size: number) => void;
  };
  selectedAssignmentFolder: string;
  assignmentSearch: string;
  selectedAssignmentId: string;
  onSelectFolder: (folder: string) => void;
  onSearchChange: (value: string) => void;
  onSelectAssignmentId: (id: string) => void;
}

/** Hiển thị tab Bài tập & Đề thi 3 cột chỉ xem dành cho quản lý trung tâm. */
export function ManagerAssignmentsTab({
  currentClass,
  classAssignments,
  classExams,
  assignmentsLoading,
  examPage,
  selectedAssignmentFolder,
  assignmentSearch,
  selectedAssignmentId,
  onSelectFolder,
  onSearchChange,
  onSelectAssignmentId,
}: ManagerAssignmentsTabProps) {
  const rawAssignments = [
    ...classAssignments
      .filter((row) => row.classId === currentClass.id)
      .map((assignment) => ({
        ...assignment,
        folder: "Bài tập chung",
        dueDate: new Date(assignment.dueAt).toLocaleString(activeLocale()),
        status: assignment.hidden
          ? "Đã ẩn"
          : assignment.status === "CLOSED"
            ? "Đã kết thúc"
            : "Đang mở",
      })),
    ...classExams
      .filter((row) => row.classId === currentClass.id)
      .map((exam) => ({
        id: exam.id,
        title: exam.title,
        folder: "Đề thi",
        dueDate: new Date(exam.closeAt).toLocaleString(activeLocale()),
        status: exam.hidden
          ? "Đã ẩn"
          : {
              DRAFT: "Bản nháp",
              PENDING_REVIEW: "Chờ duyệt",
              PUBLISHED: "Đã phát hành",
              CLOSED: "Đã kết thúc",
            }[exam.status],
        hidden: Boolean(exam.hidden),
        description: "",
        instructions: exam.questionIds.length + " câu · " + exam.durationMinutes + " phút",
      })),
  ];
  const { counts, filtered, active: activeAsg } = buildManagerFolderView(
    rawAssignments,
    selectedAssignmentFolder,
    assignmentSearch,
    selectedAssignmentId,
  );

  const matchingAssignments = classAssignments.filter((row) =>
    row.title.toLowerCase().includes(assignmentSearch.trim().toLowerCase()),
  ).length;
  if (counts.has("Bài tập chung")) counts.set("Bài tập chung", matchingAssignments);
  if (examPage.total || selectedAssignmentFolder === "Đề thi") counts.set("Đề thi", examPage.total);
  const folders = Array.from(counts.keys());

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Bài tập ({currentClass.name})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Danh sách bài tập và đề kiểm tra phân bổ theo cấu trúc thư mục (Chế độ xem dành cho Quản trị viên).
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row min-h-[540px]">
        <ManagerFolderSidebar
          title="Thư mục"
          allLabel="Tất cả bài tập"
          totalCount={matchingAssignments + examPage.total}
          folders={folders}
          counts={counts}
          selectedFolder={selectedAssignmentFolder}
          onSelectFolder={onSelectFolder}
          tone="blue"
        />

        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <ManagerFolderSearch value={assignmentSearch} onChange={onSearchChange} placeholder="Tìm kiếm bài tập..." />

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Folder size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs text-slate-400">
                  {assignmentsLoading || examPage.loading
                    ? "Đang tải bài tập…"
                    : "Không có bài tập nào trong thư mục này"}
                </p>
              </div>
            ) : (
              filtered.map((assign) => {
                const isSelected = activeAsg?.id === assign.id;
                return (
                  <div
                    key={assign.id}
                    onClick={() => onSelectAssignmentId(assign.id)}
                    className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-sky-50/85 dark:bg-blue-950/40 border-blue-400 dark:border-blue-500 shadow-2xs"
                        : "bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-800"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                      <div className="size-8 rounded-lg bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                        W
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                          {assign.title}
                        </strong>
                        <p className="text-[11px] text-slate-500">Hạn nộp · {assign.dueDate}</p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          assign.status === "Đang mở"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : assign.status === "Sắp diễn ra"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {assign.status}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {selectedAssignmentFolder !== "Bài tập chung" && examPage.total > examPage.pageSize && (
            <Pagination
              compact
              totalItems={examPage.total}
              page={examPage.page}
              pageSize={examPage.pageSize}
              onPageChange={examPage.setPage}
              onPageSizeChange={examPage.setPageSize}
              itemLabel="đề thi"
            />
          )}
        </div>

        <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
          {activeAsg ? (
            <div className="space-y-4">
              <div className="rounded-xl py-2 px-3 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/50 flex items-center justify-between">
                <span className="text-xs font-bold text-blue-700 dark:text-blue-300">Trạng thái:</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    activeAsg.status === "Đang mở"
                      ? "bg-emerald-600 text-white"
                      : activeAsg.status === "Sắp diễn ra"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white"
                  }`}
                >
                  {activeAsg.status}
                </span>
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {activeAsg.title}
                </h4>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Thư mục: {activeAsg.folder}
                </span>
              </div>

              <p className="text-xs">Hạn nộp · {activeAsg.dueDate}</p>
              {!activeAsg.hidden && (
                <div className="space-y-2 text-sm whitespace-pre-wrap">
                  <p>{activeAsg.description}</p>
                  <p>{activeAsg.instructions}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Chọn một bài tập để xem chi tiết
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface ManagerMaterialsTabProps {
  currentClass: LearningClass;
  classMaterials: Material[];
  materialsLoading: boolean;
  primaryInstructorName?: string;
  selectedMaterialFolder: string;
  materialSearch: string;
  selectedMaterialId: string;
  onSelectFolder: (folder: string) => void;
  onSearchChange: (value: string) => void;
  onSelectMaterialId: (id: string) => void;
  onOpenMaterialViewer: (materialId: string) => void;
  onDownloadMaterial: (materialId: string, visibility: "PUBLISHED" | "HIDDEN") => void;
  onNotifyHiddenMaterial: () => void;
}

/** Hiển thị tab Tài liệu 3 cột chỉ xem cho quản lý trung tâm kèm xem trước và tải xuống. */
export function ManagerMaterialsTab({
  currentClass,
  classMaterials,
  materialsLoading,
  primaryInstructorName,
  selectedMaterialFolder,
  materialSearch,
  selectedMaterialId,
  onSelectFolder,
  onSearchChange,
  onSelectMaterialId,
  onOpenMaterialViewer,
  onDownloadMaterial,
  onNotifyHiddenMaterial,
}: ManagerMaterialsTabProps) {
  const rawMaterials = classMaterials
    .filter((material) => !isLectureMaterial(material))
    .map((material) => {
      const display = toMaterialDisplayItem(material);
      return {
        ...display,
        author: primaryInstructorName || material.ownerId || "Giảng viên phụ trách",
      };
    });

  const { folders, counts, filtered, active: activeMat } = buildManagerFolderView(
    rawMaterials,
    selectedMaterialFolder,
    materialSearch,
    selectedMaterialId,
  );

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Tài liệu ({currentClass.name})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Học liệu số, giáo trình và tài liệu tham khảo phân loại theo thư mục (Chế độ xem dành cho Quản trị viên).
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row min-h-[540px]">
        <ManagerFolderSidebar
          title="Thư mục"
          allLabel="Tất cả tài liệu"
          totalCount={rawMaterials.length}
          folders={folders}
          counts={counts}
          selectedFolder={selectedMaterialFolder}
          onSelectFolder={onSelectFolder}
          tone="blue"
        />

        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <ManagerFolderSearch value={materialSearch} onChange={onSearchChange} placeholder="Tìm kiếm tài liệu..." />

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Folder size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs text-slate-400">
                  {materialsLoading
                    ? "Đang tải danh sách tài liệu..."
                    : "Không có tài liệu nào trong thư mục này"}
                </p>
              </div>
            ) : (
              filtered.map((mat) => {
                const isSelected = activeMat?.id === mat.id;
                return (
                  <ClassMaterialRow
                    key={mat.id}
                    fileType={mat.fileType}
                    mimeType={classMaterials.find((entry) => entry.id === mat.id)?.mimeType}
                    title={mat.title}
                    size={mat.size}
                    uploadedAt={mat.uploadedAt}
                    selected={isSelected}
                    onSelect={() => onSelectMaterialId(mat.id)}
                    onDoubleClick={() => {
                      if (mat.visibility === "HIDDEN") {
                        onNotifyHiddenMaterial();
                        return;
                      }
                      onOpenMaterialViewer(mat.id);
                    }}
                    trailing={
                      mat.visibility === "HIDDEN" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-bold">
                          <EyeOff size={11} />
                          Đã ẩn
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Đang hiển thị
                        </span>
                      )
                    }
                  />
                );
              })
            )}
          </div>
        </div>

        <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
          {activeMat ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-800 text-white py-2.5 px-4 flex items-center justify-center gap-2 shadow-sm">
                <FileText size={16} className="text-emerald-400" />
                <span className="text-sm font-bold">
                  {activeMat.fileType.toUpperCase()} · {activeMat.size}
                </span>
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {activeMat.title}
                </h4>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Thư mục: {activeMat.folder}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Trạng thái</span>
                  {activeMat.visibility === "HIDDEN" ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                      <EyeOff size={12} />
                      Đã ẩn
                    </span>
                  ) : (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Đang hiển thị
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Định dạng</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 uppercase">
                    {activeMat.fileType}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Dung lượng</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeMat.size}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Người tải lên</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[140px]">
                    {activeMat.author}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Ngày tải lên</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeMat.uploadedAt}
                  </span>
                </div>
              </div>

              {activeMat.visibility === "HIDDEN" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Tài liệu đang ở trạng thái đã ẩn nên quản trị viên không thể xem hoặc tải xuống.
                </div>
              )}

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={activeMat.visibility === "HIDDEN"}
                  onClick={() => onOpenMaterialViewer(activeMat.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Eye size={13} />
                  <span>Xem trước</span>
                </button>

                <button
                  type="button"
                  disabled={activeMat.visibility === "HIDDEN"}
                  onClick={() => onDownloadMaterial(activeMat.id, activeMat.visibility)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
  );
}

export interface ManagerLecturesTabProps {
  currentClass: LearningClass;
  classMaterials: Material[];
  materialsLoading: boolean;
  primaryInstructorName?: string;
  selectedLectureFolder: string;
  lectureSearch: string;
  selectedLectureId: string;
  onSelectFolder: (folder: string) => void;
  onSearchChange: (value: string) => void;
  onSelectLectureId: (id: string) => void;
  onPreviewLecture: (
    materialId: string,
    title: string,
    visibility: "PUBLISHED" | "HIDDEN",
    sourceUrl?: string,
  ) => void;
}

/** Hiển thị tab Bài giảng 3 cột chỉ xem cho quản lý trung tâm. */
export function ManagerLecturesTab({
  currentClass,
  classMaterials,
  materialsLoading,
  primaryInstructorName,
  selectedLectureFolder,
  lectureSearch,
  selectedLectureId,
  onSelectFolder,
  onSearchChange,
  onSelectLectureId,
  onPreviewLecture,
}: ManagerLecturesTabProps) {
  const rawLectures = classMaterials
    .filter((material) => isLectureMaterial(material))
    .map((material) => {
      const lec = toLectureItem(material, primaryInstructorName || "Giảng viên phụ trách");
      const createdDate = material.createdAt ? new Date(material.createdAt) : null;
      const uploadedAtLabel =
        createdDate && !Number.isNaN(createdDate.getTime())
          ? createdDate.toLocaleDateString(activeLocale())
          : "—";
      return {
        id: lec.id,
        title: lec.title,
        folder: lec.folder?.trim() || "Chuyên đề chung",
        fileType: lec.fileType || (lec.sourceType === "LINK" ? "link" : "mp4"),
        mimeType: material.mimeType,
        platform: lec.platform,
        youtubeId: lec.youtubeId,
        teacher: lec.teacher || primaryInstructorName || "Giảng viên phụ trách",
        uploadedAt: uploadedAtLabel,
        visibility: lec.visibility,
        sourceType: lec.sourceType,
        sourceUrl: lec.sourceUrl,
      };
    });

  const { folders, counts, filtered, active: activeLec } = buildManagerFolderView(
    rawLectures,
    selectedLectureFolder,
    lectureSearch,
    selectedLectureId,
  );

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Bài giảng ({currentClass.name})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Video bài học chuyên đề, slide trình chiếu và audio ghi âm theo chương mục (Chế độ xem dành cho Quản trị viên).
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row min-h-[540px]">
        <ManagerFolderSidebar
          title="Chuyên đề"
          allLabel="Tất cả bài giảng"
          totalCount={rawLectures.length}
          folders={folders}
          counts={counts}
          selectedFolder={selectedLectureFolder}
          onSelectFolder={onSelectFolder}
          tone="purple"
        />

        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <ManagerFolderSearch value={lectureSearch} onChange={onSearchChange} placeholder="Tìm kiếm bài giảng..." />

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Video size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs text-slate-400">
                  {materialsLoading
                    ? "Đang tải danh sách bài giảng..."
                    : "Không có bài giảng nào trong thư mục này"}
                </p>
              </div>
            ) : (
              filtered.map((lec) => {
                const isSelected = activeLec?.id === lec.id;
                return (
                  <div
                    key={lec.id}
                    onClick={() => onSelectLectureId(lec.id)}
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
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          GV: {lec.teacher} · Đăng ngày {lec.uploadedAt}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {lec.visibility === "HIDDEN" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-bold">
                          <EyeOff size={11} />
                          Đã ẩn
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Đang hiển thị
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="w-full lg:w-80 shrink-0 p-5 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
          {activeLec ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 block">
                  Bài giảng chuyên đề
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {activeLec.title}
                </h4>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Thư mục: {activeLec.folder}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Trạng thái</span>
                  {activeLec.visibility === "HIDDEN" ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                      <EyeOff size={12} />
                      Đã ẩn
                    </span>
                  ) : (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Đang hiển thị
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Giảng viên</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[140px]">
                    {activeLec.teacher}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Loại nguồn</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeLec.sourceType === "LINK" ? "Liên kết ngoài" : "Tệp bài giảng"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Ngày đăng</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeLec.uploadedAt}
                  </span>
                </div>
              </div>

              {activeLec.visibility === "HIDDEN" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Bài giảng đang ở trạng thái đã ẩn nên quản trị viên không thể xem hoặc tải xuống.
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  disabled={activeLec.visibility === "HIDDEN"}
                  onClick={() =>
                    onPreviewLecture(
                      activeLec.id,
                      activeLec.title,
                      activeLec.visibility,
                      activeLec.sourceUrl,
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
  );
}
