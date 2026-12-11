"use client";

import { ClassFolderEntry } from "@/features/class-detail/class-folder-entry";
import { ClassMaterialRow } from "@/features/class-detail/class-material-row";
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
  Folder,
  Lock,
  Play,
  Search,
  SlidersHorizontal,
  Video,
} from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import {
  getScoreTheme,
  type AttemptRecord,
  type LearnerAssignmentItem,
  type LearnerLectureItem,
  type LearnerMaterialItem,
} from "../learner-class-workspace.types";

export interface LearnerAssignmentsTabProps {
  assignmentFolders: string[];
  selectedAssignmentFolder: string;
  assignmentFolderExpanded: Record<string, boolean>;
  assignmentSearch: string;
  assignmentSort: "alpha" | "newest" | "due";
  filteredAssignments: LearnerAssignmentItem[];
  activeAssignment: LearnerAssignmentItem | null;
  classAssignments: Assignment[];
  isAssignmentDetailExpanded: boolean;
  onSetSelectedAssignmentFolder: (folder: string) => void;
  onSetAssignmentFolderExpanded: Dispatch<SetStateAction<Record<string, boolean>>>;
  onSetAssignmentSearch: (search: string) => void;
  onSetAssignmentSort: (sort: "alpha" | "newest" | "due") => void;
  onSelectAssignmentId: (id: string) => void;
  onToggleDetailExpanded: () => void;
  onOpenAssignment: (assignment: LearnerAssignmentItem) => void;
  onReviewAttempt: (payload: {
    examTitle: string;
    showAnswersAfterSubmit?: boolean;
    attempt: AttemptRecord;
  }) => void;
  onNotifyNoAttempt: (assignment: LearnerAssignmentItem) => void;
}

/** Hiển thị tab Bài tập & Đề kiểm tra 3 cột cho học viên. */
export function LearnerAssignmentsTab({
  assignmentFolders,
  selectedAssignmentFolder,
  assignmentFolderExpanded,
  assignmentSearch,
  assignmentSort,
  filteredAssignments,
  activeAssignment,
  classAssignments,
  isAssignmentDetailExpanded,
  onSetSelectedAssignmentFolder,
  onSetAssignmentFolderExpanded,
  onSetAssignmentSearch,
  onSetAssignmentSort,
  onSelectAssignmentId,
  onToggleDetailExpanded,
  onOpenAssignment,
  onReviewAttempt,
  onNotifyNoAttempt,
}: LearnerAssignmentsTabProps) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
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

      <div className="flex flex-col lg:flex-row min-h-[580px]">
        <div className="w-full lg:w-56 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
            <span>Thư mục</span>
            <SlidersHorizontal size={14} className="text-slate-400" />
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onSetSelectedAssignmentFolder("__ALL__")}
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

            {assignmentFolders.map((folderName) => (
              <ClassFolderEntry
                key={folderName}
                name={folderName}
                expanded={assignmentFolderExpanded[folderName] ?? true}
                selected={selectedAssignmentFolder === folderName}
                onSelect={() => onSetSelectedAssignmentFolder(folderName)}
                onToggle={() =>
                  onSetAssignmentFolderExpanded((prev) => ({
                    ...prev,
                    [folderName]: !(assignmentFolderExpanded[folderName] ?? true),
                  }))
                }
              />
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={assignmentSearch}
                onChange={(e) => onSetAssignmentSearch(e.target.value)}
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
                onChange={(e) => onSetAssignmentSort(e.target.value as "alpha" | "newest" | "due")}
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

        <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
          {activeAssignment ? (
            <div className="space-y-4">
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

              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {activeAssignment.title}
                </h4>
              </div>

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

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onToggleDetailExpanded}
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
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <span>Chi tiết</span>
                  <ArrowRight size={14} />
                </button>

                {activeAssignment.remainingAttempts === 0 ||
                (activeAssignment.type === "ESSAY" &&
                  (classAssignments.find((entry) => entry.id === activeAssignment.id)?.submission?.status === "GRADED" ||
                    (activeAssignment.dueAt ? new Date(activeAssignment.dueAt).getTime() < Date.now() : false))) ? (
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
                    onClick={() => onOpenAssignment(activeAssignment)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Play size={13} />
                    <span>
                      {activeAssignment.type === "ESSAY"
                        ? activeAssignment.completedAttempts
                          ? "Sửa bài nộp"
                          : "Nộp bài"
                        : "Làm bài"}
                    </span>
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
  );
}

export interface LearnerLecturesTabProps {
  locale: string;
  lectureFolders: string[];
  selectedLectureFolder: string;
  lectureFolderExpanded: Record<string, boolean>;
  lectureSearch: string;
  lectureSort: "alpha" | "newest" | "type";
  filteredLectures: LearnerLectureItem[];
  activeLectureItem: LearnerLectureItem | null;
  onSetSelectedLectureFolder: (folder: string) => void;
  onSetLectureFolderExpanded: Dispatch<SetStateAction<Record<string, boolean>>>;
  onSetLectureSearch: (search: string) => void;
  onSetLectureSort: (sort: "alpha" | "newest" | "type") => void;
  onSelectLectureId: (id: string) => void;
  onOpenLecturePage: (lecture: LearnerLectureItem) => void;
}

/** Hiển thị tab Bài giảng 3 cột cho học viên. */
export function LearnerLecturesTab({
  locale,
  lectureFolders,
  selectedLectureFolder,
  lectureFolderExpanded,
  lectureSearch,
  lectureSort,
  filteredLectures,
  activeLectureItem,
  onSetSelectedLectureFolder,
  onSetLectureFolderExpanded,
  onSetLectureSearch,
  onSetLectureSort,
  onSelectLectureId,
  onOpenLecturePage,
}: LearnerLecturesTabProps) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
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

      <div className="flex flex-col lg:flex-row min-h-[580px]">
        <div className="w-full lg:w-56 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
            <span>Thư mục</span>
            <SlidersHorizontal size={14} className="text-slate-400" />
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onSetSelectedLectureFolder("__ALL__")}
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
                onSelect={() => onSetSelectedLectureFolder(folderName)}
                onToggle={() =>
                  onSetLectureFolderExpanded((prev) => ({
                    ...prev,
                    [folderName]: !(lectureFolderExpanded[folderName] ?? true),
                  }))
                }
              />
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={lectureSearch}
                onChange={(e) => onSetLectureSearch(e.target.value)}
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
                onChange={(e) => onSetLectureSort(e.target.value as "alpha" | "newest" | "type")}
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
                    onClick={() => onSelectLectureId(lec.id)}
                    onDoubleClick={() => onOpenLecturePage(lec)}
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
                        <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">
                          {lec.progressPercent}% đã xem
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="w-full lg:w-80 shrink-0 p-5 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
          {activeLectureItem ? (
            <div className="space-y-4">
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

              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 py-1.5 border-t border-b border-slate-200/60 dark:border-slate-800/60">
                <span className="flex items-center gap-1.5">
                  <Calendar size={13} className="text-slate-400" />
                  <span>Ngày đăng</span>
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {new Date(activeLectureItem.uploadedAt).toLocaleDateString(locale)}
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onOpenLecturePage(activeLectureItem)}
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
  );
}

export interface LearnerMaterialsTabProps {
  locale: string;
  materialFolders: string[];
  selectedMaterialFolder: string;
  materialFolderExpanded: Record<string, boolean>;
  materialSearch: string;
  materialSort: "alpha" | "newest" | "type";
  filteredMaterials: LearnerMaterialItem[];
  activeMaterialItem: LearnerMaterialItem | null;
  isMaterialDetailExpanded: boolean;
  onSetSelectedMaterialFolder: (folder: string) => void;
  onSetMaterialFolderExpanded: Dispatch<SetStateAction<Record<string, boolean>>>;
  onSetMaterialSearch: (search: string) => void;
  onSetMaterialSort: (sort: "alpha" | "newest" | "type") => void;
  onSelectMaterialId: (id: string) => void;
  onOpenMaterialPage: (mat: LearnerMaterialItem) => void;
  onToggleDetailExpanded: () => void;
  onDownloadMaterial: (materialId: string) => void;
}

/** Hiển thị tab Tài liệu 3 cột cho học viên kèm xem trước và tải xuống. */
export function LearnerMaterialsTab({
  locale,
  materialFolders,
  selectedMaterialFolder,
  materialFolderExpanded,
  materialSearch,
  materialSort,
  filteredMaterials,
  activeMaterialItem,
  isMaterialDetailExpanded,
  onSetSelectedMaterialFolder,
  onSetMaterialFolderExpanded,
  onSetMaterialSearch,
  onSetMaterialSort,
  onSelectMaterialId,
  onOpenMaterialPage,
  onToggleDetailExpanded,
  onDownloadMaterial,
}: LearnerMaterialsTabProps) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs overflow-hidden">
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

      <div className="flex flex-col lg:flex-row min-h-[580px]">
        <div className="w-full lg:w-56 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
            <span>Thư mục</span>
            <SlidersHorizontal size={14} className="text-slate-400" />
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onSetSelectedMaterialFolder("__ALL__")}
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
                onSelect={() => onSetSelectedMaterialFolder(folderName)}
                onToggle={() =>
                  onSetMaterialFolderExpanded((prev) => ({
                    ...prev,
                    [folderName]: !(materialFolderExpanded[folderName] ?? true),
                  }))
                }
              />
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => onSetMaterialSearch(e.target.value)}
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
                onChange={(e) => onSetMaterialSort(e.target.value as "alpha" | "newest" | "type")}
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

        <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between">
          {activeMaterialItem ? (
            <div className="space-y-4">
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
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {activeMaterialItem.pageCount} trang
                    </span>
                  </div>
                )}
                {activeMaterialItem.downloadsCount !== undefined && (
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>Lượt tải</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {activeMaterialItem.downloadsCount} lượt
                    </span>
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
                  onClick={onToggleDetailExpanded}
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
                  onClick={() => onOpenMaterialPage(activeMaterialItem)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Eye size={13} />
                  <span>Xem trước</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDownloadMaterial(activeMaterialItem.id)}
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
  );
}
