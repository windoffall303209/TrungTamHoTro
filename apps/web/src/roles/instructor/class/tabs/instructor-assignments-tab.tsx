"use client";

import type {
  Assignment,
  AssignmentSubmission,
  DirectoryUser,
  Exam,
} from "@/lib/learning-types";
import { Pagination } from "@/shared/ui/ui";
import {
  BarChart3,
  ChevronDown,
  Edit2,
  Eye,
  EyeOff,
  Filter,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { ClassWorkDetailView } from "../class-work-detail-view";
import type { ClassQuestion } from "../instructor-class-workspace.helpers";

export type AssignmentPreviewItem = Assignment & {
  folder?: string;
  durationMinutes?: number;
  totalQuestions?: number;
  questions?: ClassQuestion[];
  questionIds?: string[];
};

export interface InstructorAssignmentsTabProps {
  roleCode: "SYSTEM_ADMIN" | "CENTER_MANAGER" | "INSTRUCTOR" | "LEARNER";
  locale: string;
  learners: DirectoryUser[];
  assignments: AssignmentPreviewItem[];
  visibleExams: Exam[];
  selectedWork: Exam | AssignmentPreviewItem | null | undefined;
  selectedClassExam: Exam | undefined;
  selectedAssignment: AssignmentPreviewItem | null;
  selectedSubmissions: AssignmentSubmission[];
  submissionsByAssignment: Record<string, AssignmentSubmission[]>;
  assignmentViewMode: "list" | "detail";
  assignmentListDisplayMode: "list" | "grid";
  assignmentSort: "newest" | "oldest";
  searchQuery: string;
  selectedFolder: string;
  customFolders: string[];
  changingWork: boolean;
  workDetails: Array<[string, string | number | undefined]>;
  examPage: {
    total: number;
    page: number;
    pageSize: number;
    setPage: (page: number) => void;
    setPageSize: (pageSize: number) => void;
  };
  onSetAssignmentViewMode: (mode: "list" | "detail") => void;
  onSetAssignmentListDisplayMode: (mode: "list" | "grid") => void;
  onSetAssignmentSort: (sort: "newest" | "oldest") => void;
  onSetSearchQuery: (query: string) => void;
  onSetSelectedFolder: (folder: string) => void;
  onOpenNewFolderModal: () => void;
  onOpenCreationHub: () => void;
  onSelectExam: (examId: string) => void;
  onSelectAssignment: (assignment: AssignmentPreviewItem) => void;
  onOpenWorkPreview: () => void;
  onOpenWorkTrial: () => void;
  onOpenWorkEdit: () => void;
  onToggleVisibility: () => void;
  onDeleteWork: () => void;
  onPreviewMaterial: (materialId: string) => void;
  onDownloadMaterial: (materialId: string) => void;
}

/** Hiển thị tab Bài tập 3 cột của giảng viên và chuyển sang màn hình chi tiết/bảng điểm khi chọn. */
export function InstructorAssignmentsTab({
  roleCode,
  locale,
  learners,
  assignments,
  visibleExams,
  selectedWork,
  selectedClassExam,
  selectedAssignment,
  selectedSubmissions,
  submissionsByAssignment,
  assignmentViewMode,
  assignmentListDisplayMode,
  assignmentSort,
  searchQuery,
  selectedFolder,
  customFolders,
  changingWork,
  workDetails,
  examPage,
  onSetAssignmentViewMode,
  onSetAssignmentListDisplayMode,
  onSetAssignmentSort,
  onSetSearchQuery,
  onSetSelectedFolder,
  onOpenNewFolderModal,
  onOpenCreationHub,
  onSelectExam,
  onSelectAssignment,
  onOpenWorkPreview,
  onOpenWorkTrial,
  onOpenWorkEdit,
  onToggleVisibility,
  onDeleteWork,
  onPreviewMaterial,
  onDownloadMaterial,
}: InstructorAssignmentsTabProps) {
  if (assignmentViewMode === "detail" && selectedWork) {
    return (
      <ClassWorkDetailView
        key={selectedWork.id}
        work={
          selectedClassExam
            ? { kind: "EXAM", exam: selectedClassExam }
            : { kind: "ASSIGNMENT", assignment: selectedAssignment! }
        }
        roleCode={roleCode}
        locale={locale}
        learners={learners}
        submissions={selectedSubmissions}
        changingWork={changingWork}
        onBack={() => onSetAssignmentViewMode("list")}
        onOpenPreviewModal={onOpenWorkPreview}
        onTryWork={onOpenWorkTrial}
        onEditWork={onOpenWorkEdit}
        onToggleVisibility={onToggleVisibility}
        onDeleteWork={onDeleteWork}
        onPreviewMaterial={onPreviewMaterial}
        onDownloadMaterial={onDownloadMaterial}
      />
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
      <div className="flex flex-col lg:flex-row min-h-[620px]">
        {/* CỘT 1: CÂY THƯ MỤC BÀI TẬP */}
        <div className="w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/40 dark:bg-slate-900/40 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Filter size={14} className="text-slate-500" />
                <span>Thư mục</span>
              </div>
              <button
                type="button"
                onClick={onOpenNewFolderModal}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-blue-600 transition cursor-pointer"
                title="Tạo thư mục mới"
              >
                <FolderPlus size={15} />
              </button>
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => onSetSelectedFolder("__ALL__")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition text-left cursor-pointer ${
                  selectedFolder === "__ALL__" || selectedFolder === "Tất cả bài tập"
                    ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Folder
                  size={16}
                  className={
                    selectedFolder === "__ALL__" || selectedFolder === "Tất cả bài tập"
                      ? "text-blue-600 fill-blue-500/20"
                      : "text-blue-500"
                  }
                />
                <span className="truncate">Tất cả bài tập</span>
              </button>

              {customFolders.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onSetSelectedFolder(f)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition text-left cursor-pointer ${
                    selectedFolder === f
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Folder
                    size={15}
                    className={selectedFolder === f ? "text-blue-600 fill-blue-500/20" : "text-slate-400"}
                  />
                  <span className="truncate">{f}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* CỘT 2: DANH SÁCH BÀI TẬP VÀ TOOLBAR TÌM KIẾM */}
        <div className="flex-1 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 flex flex-col space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => onSetAssignmentListDisplayMode("list")}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    assignmentListDisplayMode === "list"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                  title="Hiển thị dạng danh sách"
                >
                  <List size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onSetAssignmentListDisplayMode("grid")}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    assignmentListDisplayMode === "grid"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                  title="Hiển thị dạng lưới"
                >
                  <LayoutGrid size={14} />
                </button>
              </div>

              <div className="relative w-44 sm:w-56">
                <input
                  type="text"
                  placeholder="Tìm kiếm..."
                  value={searchQuery}
                  onChange={(e) => onSetSearchQuery(e.target.value)}
                  className="w-full pl-3 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
                <Search size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <select
                  aria-label="Sắp xếp bài tập"
                  value={assignmentSort}
                  onChange={(event) => onSetAssignmentSort(event.target.value as "newest" | "oldest")}
                  className="py-1.5 pl-3 pr-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="oldest">Cũ nhất</option>
                </select>
                <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={onOpenCreationHub}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus size={14} />
                <span>Tạo bài tập</span>
              </button>
            </div>
          </div>

          <div
            className={`flex-1 overflow-y-auto max-h-[540px] pr-1 ${
              assignmentListDisplayMode === "grid" ? "grid content-start gap-3 sm:grid-cols-2" : "space-y-2"
            }`}
          >
            {assignments.length === 0 && visibleExams.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Chưa có bài tập nào. Bấm &quot;+ Tạo bài tập&quot; để thêm mới.
              </div>
            ) : (
              [...visibleExams, ...assignments]
                .filter((work) => work.title.toLowerCase().includes(searchQuery.trim().toLowerCase()))
                .sort((left, right) => {
                  const leftTime = Date.parse("openAt" in left ? left.openAt : left.createdAt) || 0;
                  const rightTime = Date.parse("openAt" in right ? right.openAt : right.createdAt) || 0;
                  return assignmentSort === "newest" ? rightTime - leftTime : leftTime - rightTime;
                })
                .map((work) => {
                  const exam = "attemptLimit" in work;
                  const isSelected = selectedWork?.id === work.id;
                  const loadedSubmissions = submissionsByAssignment[work.id];
                  const submittedCount = loadedSubmissions
                    ? new Set(loadedSubmissions.map((submission) => submission.learnerId)).size
                    : !exam && typeof work.submissionCount === "number"
                      ? work.submissionCount
                      : 0;
                  return (
                    <button
                      type="button"
                      key={work.id}
                      aria-pressed={isSelected}
                      onClick={() => {
                        if (exam) onSelectExam(work.id);
                        else onSelectAssignment(work);
                      }}
                      className={`w-full rounded-xl border text-left cursor-pointer transition ${
                        assignmentListDisplayMode === "grid"
                          ? "flex min-h-36 flex-col items-start justify-between gap-4 p-4"
                          : "flex items-center justify-between gap-3 p-3.5"
                      } ${
                        isSelected
                          ? "border-blue-400 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 shadow-2xs"
                          : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 bg-white dark:bg-slate-900"
                      }`}
                    >
                      <div
                        className={`flex min-w-0 gap-3 ${
                          assignmentListDisplayMode === "grid" ? "w-full flex-col items-start" : "items-center"
                        }`}
                      >
                        <div className="size-8 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                          W
                        </div>
                        <div className="min-w-0">
                          <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {work.title}
                            {work.hidden && (
                              <span className="ml-2 text-xs text-amber-600 dark:text-amber-400">Đã ẩn</span>
                            )}
                          </strong>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {exam ? "Trắc nghiệm" : "Tự luận"}
                          </p>
                        </div>
                      </div>

                      <div className={`${assignmentListDisplayMode === "grid" ? "w-full text-left" : "text-right"} shrink-0`}>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {exam ? work.questionIds.length + " câu" : submittedCount + "/" + learners.length + " đã nộp"}
                        </span>
                      </div>
                    </button>
                  );
                })
            )}
          </div>
          {examPage.total > examPage.pageSize && (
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

        {/* CỘT 3: PANEL XEM NHANH THÔNG TIN BÀI TẬP & CỤM NÚT CHỨC NĂNG */}
        <div className="w-full lg:w-80 shrink-0 p-5 space-y-5 bg-slate-50/30 dark:bg-slate-950/20 flex flex-col justify-between">
          {selectedWork ? (
            <div className="space-y-4">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {selectedWork.title}
              </h3>
              <dl className="space-y-2 text-xs divide-y divide-slate-100 dark:divide-slate-800/80 pt-1">
                {workDetails.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 pt-2">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="text-right font-bold text-slate-900 dark:text-slate-100">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onOpenWorkPreview}
                  aria-label="Xem bài tập"
                  title="Xem đề bài tập"
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>Xem bài tập</span>
                  <Eye size={16} className="shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onSetAssignmentViewMode("detail")}
                  aria-label="Xem chi tiết"
                  title="Xem bảng điểm cả bài tập"
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>Xem chi tiết</span>
                  <BarChart3 size={16} className="shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onOpenWorkTrial}
                  aria-label="Làm thử"
                  title="Làm thử bài tập"
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>Làm thử</span>
                  <Play size={16} className="shrink-0" />
                </button>

                <button
                  type="button"
                  aria-label="Chỉnh sửa bài tập"
                  title="Chỉnh sửa bài tập"
                  onClick={onOpenWorkEdit}
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                >
                  <span>Chỉnh sửa</span>
                  <Edit2 size={16} className="shrink-0" />
                </button>

                <button
                  type="button"
                  disabled={changingWork}
                  onClick={onToggleVisibility}
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  <span>{selectedWork.hidden ? "Hiện bài tập" : "Ẩn bài tập"}</span>
                  {selectedWork.hidden ? (
                    <Eye size={16} className="shrink-0 text-emerald-600" />
                  ) : (
                    <EyeOff size={16} className="shrink-0 text-slate-500" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={changingWork}
                  onClick={onDeleteWork}
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-bold transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  <span>Xóa bài tập</span>
                  <Trash2 size={16} className="shrink-0" />
                </button>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">
              Chọn một bài tập từ cột bên trái để xem thông tin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
