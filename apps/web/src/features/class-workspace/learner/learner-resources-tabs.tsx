"use client";

import { ClassMaterialRow } from "@/features/class-workspace/shared/class-material-row";
import { LectureThumbnailPreview } from "@/features/class-workspace/shared/lecture-thumbnail-preview";
import { formatVietnamDateTime } from "@/lib/date-time";
import type { Assignment } from "@/lib/learning-types";
import {
  ResourceSourceIcon,
  detectResourceIconKind,
  getResourceKindLabel,
} from "@/shared/ui/resource-source-icon";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Download,
  Eye,
  FileText,
  Lock,
  Play,
  Search,
  Video,
} from "lucide-react";
import {
  getScoreTheme,
  type AttemptRecord,
  type LearnerAssignmentItem,
  type LearnerLectureItem,
  type LearnerMaterialItem,
} from "./learner-class-workspace.types";

export interface LearnerAssignmentsTabProps {
  assignmentSearch: string;
  assignmentSort: "alpha" | "newest" | "due";
  filteredAssignments: LearnerAssignmentItem[];
  activeAssignment: LearnerAssignmentItem | null;
  classAssignments: Assignment[];
  isAssignmentDetailExpanded?: boolean;
  onSetAssignmentSearch: (search: string) => void;
  onSetAssignmentSort: (sort: "alpha" | "newest" | "due") => void;
  onSelectAssignmentId: (id: string) => void;
  onToggleDetailExpanded?: () => void;
  onOpenAssignment: (assignment: LearnerAssignmentItem) => void;
  onReviewAttempt: (payload: {
    examTitle: string;
    showAnswersAfterSubmit?: boolean;
    attempt: AttemptRecord;
  }) => void;
  onNotifyNoAttempt: (assignment: LearnerAssignmentItem) => void;
}

/** Hiển thị tab Bài tập & Đề kiểm tra 2 cột cho học viên. */
export function LearnerAssignmentsTab({
  assignmentSearch,
  assignmentSort,
  filteredAssignments,
  activeAssignment,
  classAssignments,
  onSetAssignmentSearch,
  onSetAssignmentSort,
  onSelectAssignmentId,
  onOpenAssignment,
  onReviewAttempt,
  onNotifyNoAttempt,
}: LearnerAssignmentsTabProps) {
  return (
    <div className="overflow-hidden">
      <div className="flex flex-col lg:flex-row min-h-[580px]">
        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pr-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={assignmentSearch}
                onChange={(e) => onSetAssignmentSearch(e.target.value)}
                placeholder="Tìm kiếm bài tập..."
                className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
              />
              <Search
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            <div className="relative">
              <select
                value={assignmentSort}
                onChange={(e) => onSetAssignmentSort(e.target.value as "alpha" | "newest" | "due")}
                className="appearance-none py-1.5 pl-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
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

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800">
            {filteredAssignments.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <FileText size={32} className="mx-auto text-slate-300 dark:text-slate-400" />
                <p className="text-xs text-slate-400">Chưa có bài tập nào</p>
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
                    onClick={() => onSelectAssignmentId(assign.id)}
                    className={`flex items-center justify-between px-2.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-l-sky-500 bg-sky-50/75 dark:bg-sky-950/35"
                        : "border-l-transparent hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-3">
                      <div className="size-8 rounded-lg bg-sky-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                        W
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                          {assign.title}
                        </strong>
                        <div className="w-full max-w-[200px] h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${getScoreTheme(assign.score).barColor}`}
                            style={{ width: `${scorePercent}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {assign.subtypeText ||
                            (assign.type === "EXAM" ? "Trắc nghiệm tách câu" : "Bài tập tự luận")}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {assign.score !== undefined ? (
                        <span className={`text-xs ${getScoreTheme(assign.score).textColor}`}>
                          {assign.score.toFixed(1)}
                          {assign.maxScore !== undefined ? `/${assign.maxScore}` : ""} điểm
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                          {assign.status === "SUBMITTED"
                            ? "Đã nộp, chờ chấm"
                            : assign.status === "GRADED"
                              ? "Đã chấm"
                              : "Chưa làm"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="w-full lg:w-[360px] xl:w-[400px] shrink-0 pt-4 lg:pt-0 pb-4 lg:pl-5 space-y-5 flex flex-col justify-between min-w-0">
          {activeAssignment ? (
            <div className="space-y-5 min-w-0">
              <div className="space-y-2 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {activeAssignment.title}
                  </h4>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      getScoreTheme(activeAssignment.score).badgeBg
                    }`}
                  >
                    {activeAssignment.score === undefined && activeAssignment.status === "SUBMITTED"
                      ? "Chờ chấm"
                      : getScoreTheme(activeAssignment.score).label}
                  </span>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800 text-[13px]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Số lần làm bài</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeAssignment.attemptLimit ?? "Không giới hạn"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Đã làm</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeAssignment.completedAttempts ?? 0}
                    {activeAssignment.attemptLimit !== undefined ? `/${activeAssignment.attemptLimit}` : ""}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Lấy điểm</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeAssignment.scoringMethod || "Chưa có thông tin"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">Loại</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                    {activeAssignment.subtypeText || (activeAssignment.type === "EXAM" ? "Trắc nghiệm" : "Tự luận")}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Ngày tạo</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeAssignment.createdAt || "Chưa có thông tin"}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5 pt-1">
                {activeAssignment.remainingAttempts === 0 ||
                (activeAssignment.type === "ESSAY" &&
                  (classAssignments.find((entry) => entry.id === activeAssignment.id)?.submission?.status === "GRADED" ||
                    (activeAssignment.dueAt ? new Date(activeAssignment.dueAt).getTime() < Date.now() : false))) ? (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold cursor-not-allowed opacity-80"
                  >
                    <Lock size={14} />
                    <span>{activeAssignment.type === "ESSAY" ? "Đã đóng nộp bài" : "Hết lượt làm"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenAssignment(activeAssignment)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Play size={14} />
                    <span>
                      {activeAssignment.type === "ESSAY"
                        ? activeAssignment.completedAttempts
                          ? "Sửa bài nộp"
                          : "Nộp bài"
                        : "Làm bài"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (activeAssignment.type === "ESSAY") {
                      onOpenAssignment(activeAssignment);
                      return;
                    }
                    const attempt = activeAssignment.latestAttempt;
                    if (attempt) {
                      onReviewAttempt({
                        examTitle: activeAssignment.title,
                        showAnswersAfterSubmit: activeAssignment.showAnswersAfterSubmit,
                        attempt,
                      });
                    } else {
                      onNotifyNoAttempt(activeAssignment);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Chi tiết</span>
                  <ArrowRight size={14} />
                </button>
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
  );
}

export interface LearnerLecturesTabProps {
  locale: string;
  lectureSearch: string;
  lectureSort: "alpha" | "newest" | "type";
  filteredLectures: LearnerLectureItem[];
  activeLectureItem: LearnerLectureItem | null;
  onSetLectureSearch: (search: string) => void;
  onSetLectureSort: (sort: "alpha" | "newest" | "type") => void;
  onSelectLectureId: (id: string) => void;
  onOpenLecturePage: (lecture: LearnerLectureItem) => void;
}

/** Hiển thị tab Bài giảng 2 cột cho học viên. */
export function LearnerLecturesTab({
  lectureSearch,
  lectureSort,
  filteredLectures,
  activeLectureItem,
  onSetLectureSearch,
  onSetLectureSort,
  onSelectLectureId,
  onOpenLecturePage,
}: LearnerLecturesTabProps) {
  return (
    <div className="overflow-hidden">
      <div className="flex flex-col lg:flex-row min-h-[580px]">
        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pr-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={lectureSearch}
                onChange={(e) => onSetLectureSearch(e.target.value)}
                placeholder="Tìm kiếm bài giảng..."
                className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
              />
              <Search
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            <div className="relative">
              <select
                value={lectureSort}
                onChange={(e) => onSetLectureSort(e.target.value as "alpha" | "newest" | "type")}
                className="appearance-none py-1.5 pl-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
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

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800">
            {filteredLectures.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Video size={32} className="mx-auto text-slate-300 dark:text-slate-400" />
                <p className="text-xs text-slate-400">Chưa có bài giảng nào</p>
              </div>
            ) : (
              filteredLectures.map((lec) => {
                const isSelected = (activeLectureItem?.id || filteredLectures[0]?.id) === lec.id;
                return (
                  <div
                    key={lec.id}
                    onClick={() => onSelectLectureId(lec.id)}
                    onDoubleClick={() => onOpenLecturePage(lec)}
                    title="Bấm đúp để xem bài giảng"
                    className={`flex items-center justify-between px-2.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-l-sky-500 bg-sky-50/75 dark:bg-sky-950/35"
                        : "border-l-transparent hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                      <LectureThumbnailPreview
                        materialId={lec.id}
                        title={lec.title}
                        platform={lec.platform}
                        sourceUrl={lec.sourceUrl}
                        youtubeId={lec.youtubeId}
                        fileName={lec.title}
                        mimeType={lec.mimeType}
                        fileType={lec.fileType}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                          {lec.title}
                        </strong>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Tạo lúc {formatVietnamDateTime(lec.uploadedAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="w-full lg:w-[360px] xl:w-[400px] shrink-0 pt-4 lg:pt-0 pb-4 lg:pl-5 space-y-5 flex flex-col justify-between min-w-0">
          {activeLectureItem ? (
            <div className="space-y-4 min-w-0">
              <LectureThumbnailPreview
                materialId={activeLectureItem.id}
                title={activeLectureItem.title}
                platform={activeLectureItem.platform}
                sourceUrl={activeLectureItem.sourceUrl}
                youtubeId={activeLectureItem.youtubeId}
                fileName={activeLectureItem.title}
                mimeType={activeLectureItem.mimeType}
                fileType={activeLectureItem.fileType}
                size="lg"
                onClick={() => onOpenLecturePage(activeLectureItem)}
              />

              <div className="space-y-2 min-w-0">
                <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {activeLectureItem.title}
                </h4>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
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

              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800 text-[13px]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Calendar size={14} className="text-slate-400" />
                    <span>Ngày tạo</span>
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatVietnamDateTime(activeLectureItem.uploadedAt)}
                  </dd>
                </div>
              </dl>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onOpenLecturePage(activeLectureItem)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Play size={15} />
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

export interface LearnerMaterialsTabProps {
  locale: string;
  materialSearch: string;
  materialSort: "alpha" | "newest" | "type";
  filteredMaterials: LearnerMaterialItem[];
  activeMaterialItem: LearnerMaterialItem | null;
  isMaterialDetailExpanded?: boolean;
  onSetMaterialSearch: (search: string) => void;
  onSetMaterialSort: (sort: "alpha" | "newest" | "type") => void;
  onSelectMaterialId: (id: string) => void;
  onOpenMaterialPage: (mat: LearnerMaterialItem) => void;
  onToggleDetailExpanded?: () => void;
  onDownloadMaterial: (materialId: string) => void;
}

/** Hiển thị tab Tài liệu 2 cột cho học viên kèm xem trước và tải xuống. */
export function LearnerMaterialsTab({
  materialSearch,
  materialSort,
  filteredMaterials,
  activeMaterialItem,
  onSetMaterialSearch,
  onSetMaterialSort,
  onSelectMaterialId,
  onOpenMaterialPage,
  onDownloadMaterial,
}: LearnerMaterialsTabProps) {
  return (
    <div className="overflow-hidden">
      <div className="flex flex-col lg:flex-row min-h-[580px]">
        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pr-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => onSetMaterialSearch(e.target.value)}
                placeholder="Tìm kiếm tài liệu..."
                className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
              />
              <Search
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            <div className="relative">
              <select
                value={materialSort}
                onChange={(e) => onSetMaterialSort(e.target.value as "alpha" | "newest" | "type")}
                className="appearance-none py-1.5 pl-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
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

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800">
            {filteredMaterials.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <FileText size={32} className="mx-auto text-slate-300 dark:text-slate-400" />
                <p className="text-xs text-slate-400">Chưa có tài liệu nào</p>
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
                    uploadedAt={formatVietnamDateTime(mat.uploadedAt)}
                    selected={isSelected}
                    onSelect={() => onSelectMaterialId(mat.id)}
                    onDoubleClick={() => onOpenMaterialPage(mat)}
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

        <div className="w-full lg:w-[360px] xl:w-[400px] shrink-0 pt-4 lg:pt-0 pb-4 lg:pl-5 space-y-5 flex flex-col justify-between min-w-0">
          {activeMaterialItem ? (
            <div className="space-y-5 min-w-0">
              <div className="space-y-2 min-w-0">
                <h4
                  title={activeMaterialItem.title}
                  className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug"
                >
                  {activeMaterialItem.title}
                </h4>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <ResourceSourceIcon
                    fileName={activeMaterialItem.title}
                    fileType={activeMaterialItem.fileType}
                    sizeClass="size-5"
                  />
                  <span>
                    {activeMaterialItem.fileType.toUpperCase()} · {activeMaterialItem.size}
                  </span>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800 text-[13px]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">Định dạng</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 uppercase truncate">
                    {activeMaterialItem.fileType}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Dung lượng</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeMaterialItem.size}
                  </dd>
                </div>
                {activeMaterialItem.pageCount !== undefined && (
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">Số trang</dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100">
                      {activeMaterialItem.pageCount} trang
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Ngày tải lên</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatVietnamDateTime(activeMaterialItem.uploadedAt)}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenMaterialPage(activeMaterialItem)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Eye size={15} />
                  <span>Xem trước</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDownloadMaterial(activeMaterialItem.id)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download size={14} />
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
