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
  changingWork,
  workDetails,
  examPage,
  onSetAssignmentViewMode,
  onSetAssignmentListDisplayMode,
  onSetAssignmentSort,
  onSetSearchQuery,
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
    <div className="overflow-hidden">
      <div className="flex flex-col lg:flex-row min-h-[620px]">
        {/* DANH SÁCH BÀI TẬP VÀ TOOLBAR TÌM KIẾM */}
        <div className="flex-1 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 py-4 lg:pr-4 flex flex-col space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => onSetAssignmentListDisplayMode("list")}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    assignmentListDisplayMode === "list"
                      ? "bg-blue-600 text-white"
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
                      ? "bg-blue-600 text-white"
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
                  className="w-full pl-3 pr-8 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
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
                  className="py-1.5 pl-3 pr-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="oldest">Cũ nhất</option>
                </select>
                <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={onOpenCreationHub}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} />
                <span>Tạo bài tập</span>
              </button>
            </div>
          </div>

          <div
            className={`flex-1 overflow-y-auto max-h-[540px] pr-1 ${
              assignmentListDisplayMode === "grid"
                ? "grid content-start gap-2.5 sm:grid-cols-2"
                : "divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800"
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
                      className={`w-full text-left cursor-pointer transition-colors ${
                        assignmentListDisplayMode === "grid"
                          ? `flex min-h-32 flex-col items-start justify-between gap-3 p-3.5 rounded-lg border ${
                              isSelected
                                ? "border-sky-400 dark:border-sky-500 bg-sky-50/75 dark:bg-sky-950/35"
                                : "border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-800 bg-white dark:bg-slate-900"
                            }`
                          : `flex items-center justify-between gap-3 px-2.5 py-2.5 border-l-2 ${
                              isSelected
                                ? "border-l-sky-500 bg-sky-50/75 dark:bg-sky-950/35"
                                : "border-l-transparent hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                            }`
                      }`}
                    >
                      <div
                        className={`flex min-w-0 gap-2.5 ${
                          assignmentListDisplayMode === "grid" ? "w-full flex-col items-start" : "items-center"
                        }`}
                      >
                        <div className="size-8 rounded-lg bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0">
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

        {/* CỘT 2: PANEL XEM NHANH THÔNG TIN BÀI TẬP & CỤM NÚT CHỨC NĂNG */}
        <div className="w-full lg:w-[360px] xl:w-[400px] shrink-0 py-4 lg:pl-5 space-y-5 flex flex-col justify-between min-w-0">
          {selectedWork ? (
            <div className="space-y-5 min-w-0">
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {selectedWork.title}
                </h3>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800 text-[13px]">
                {workDetails.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
                    <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenWorkPreview}
                  aria-label="Xem bài tập"
                  title="Xem đề bài tập"
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Eye size={15} className="shrink-0" />
                  <span>Xem bài tập</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSetAssignmentViewMode("detail")}
                    aria-label="Xem chi tiết"
                    title="Xem bảng điểm cả bài tập"
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <BarChart3 size={14} className="shrink-0 text-sky-600 dark:text-sky-400" />
                    <span>Xem chi tiết</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenWorkTrial}
                    aria-label="Làm thử"
                    title="Làm thử bài tập"
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Play size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Làm thử</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Chỉnh sửa bài tập"
                    title="Chỉnh sửa bài tập"
                    onClick={onOpenWorkEdit}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Edit2 size={14} className="shrink-0" />
                    <span>Chỉnh sửa</span>
                  </button>

                  <button
                    type="button"
                    disabled={changingWork}
                    onClick={onToggleVisibility}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {selectedWork.hidden ? (
                      <Eye size={14} className="shrink-0 text-emerald-600" />
                    ) : (
                      <EyeOff size={14} className="shrink-0 text-slate-500" />
                    )}
                    <span>{selectedWork.hidden ? "Hiện bài tập" : "Ẩn bài tập"}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={changingWork}
                  onClick={onDeleteWork}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100/80 dark:hover:bg-rose-900/50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 size={14} className="shrink-0" />
                  <span>Xóa bài tập</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Chọn một bài tập từ cột bên trái để xem thông tin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
