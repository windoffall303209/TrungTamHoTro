"use client";

import { InlineFilePreview } from "@/features/academic/inline-file-preview";
import { LectureSidebarNavigation } from "@/features/class-detail/lecture-sidebar-navigation";
import { LectureRightSidebar } from "@/features/materials/lecture-right-sidebar";
import { isMaterialAiQaSupported } from "@/features/materials/material-ai-tutor-panel";
import { resolveMaterialMimeType } from "@/features/materials/material-viewer-page";
import { copyTextToClipboard } from "@/lib/clipboard";
import { getLectureEmbedUrl } from "@/lib/lecture-links";
import type { LearningClass } from "@/lib/learning-types";
import {
  detectResourceIconKind,
  getResourceShortBadge,
} from "@/shared/ui/resource-source-icon";
import { ArrowLeft, ArrowRight, FileText, Share2 } from "lucide-react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import type {
  LearnerAssignmentItem,
  LearnerLectureItem,
  LearnerSubTab,
} from "./learner-class-workspace.types";

export interface LearnerLectureDetailPageProps {
  item: LearningClass;
  locale: string;
  selectedLectureForPage: LearnerLectureItem;
  lecturesList: LearnerLectureItem[];
  assignmentsList: LearnerAssignmentItem[];
  assignmentsLoadedForClass: string | null;
  lectureFolders: string[];
  lecturePageFolder: string;
  lectureRightSidebarTab: "playlist" | "ai";
  examTakingModal: ReactNode;
  essaySubmissionModal?: ReactNode;
  toastNotification: ReactNode;
  onBack: () => void;
  onSelectTab: (tab: LearnerSubTab) => void;
  onNotify: (message: string, tone: "success" | "error") => void;
  onChangeRightSidebarTab: Dispatch<SetStateAction<"playlist" | "ai">>;
  onSelectLecturePageFolder: (folder: string) => void;
  onSelectLecture: (lecture: LearnerLectureItem) => void;
  onDownloadMaterial: (materialId: string) => void;
  onOpenAssignment: (assignment: LearnerAssignmentItem) => void;
}

/** Hiển thị trang chi tiết bài giảng 3 cột cho học viên kèm danh sách phát và gia sư AI. */
export function LearnerLectureDetailPage({
  item,
  locale,
  selectedLectureForPage,
  lecturesList,
  assignmentsList,
  assignmentsLoadedForClass,
  lectureFolders,
  lecturePageFolder,
  lectureRightSidebarTab,
  examTakingModal,
  essaySubmissionModal,
  toastNotification,
  onBack,
  onSelectTab,
  onNotify,
  onChangeRightSidebarTab,
  onSelectLecturePageFolder,
  onSelectLecture,
  onDownloadMaterial,
  onOpenAssignment,
}: LearnerLectureDetailPageProps) {
  const lecturePlaylist = lecturesList.filter(
    (l) => lecturePageFolder === "__ALL__" || l.folder === lecturePageFolder,
  );
  const attachedWorkIdSet = new Set(selectedLectureForPage.attachedWorkIds ?? []);
  if (selectedLectureForPage.attachedExamId) {
    attachedWorkIdSet.add(selectedLectureForPage.attachedExamId);
  }
  const hasAttachedWorkReference =
    attachedWorkIdSet.size > 0 || Boolean(selectedLectureForPage.attachedExamTitle);
  const lectureAttachedAssignments = assignmentsList.filter(
    (assignment) =>
      attachedWorkIdSet.has(assignment.id) ||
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
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <aside className="w-full lg:w-56 shrink-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-4">
            <div>
              <button
                type="button"
                onClick={onBack}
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
                      onNotify("Không thể sao chép liên kết lớp học.", "error");
                    }
                  }}
                  className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
                  title="Sao chép link"
                >
                  <Share2 size={13} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span>Mô tả cho lớp học</span>
              <span className="text-blue-600 font-bold cursor-pointer hover:underline">+ Thêm</span>
            </div>

            <LectureSidebarNavigation
              onSelectTab={(tab) => {
                onBack();
                onSelectTab(tab);
              }}
            />
          </div>
        </aside>

        <main className="flex-1 min-w-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onBack}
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
                      onChangeRightSidebarTab((prev) => (prev === "ai" ? "playlist" : "ai"))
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
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Nếu không xem được trong trang,{" "}
                  <a
                    href={selectedLectureForPage.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-600 underline underline-offset-2 hover:text-blue-700"
                  >
                    bấm vào đây để mở trang bài giảng
                  </a>
                  .
                </p>
              </div>
            ) : selectedLectureForPage.sourceUrl ? (
              <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-950">
                <FileText size={38} className="text-blue-500" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedLectureForPage.title}</p>
                <p className="text-xs text-slate-500">Nếu không xem được trong trang, hãy mở bài giảng từ liên kết bên dưới.</p>
                <a
                  href={selectedLectureForPage.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Mở bài giảng từ liên kết
                </a>
              </div>
            ) : (
              <div className="space-y-2">
                <InlineFilePreview
                  key={selectedLectureForPage.id}
                  materialId={selectedLectureForPage.id}
                  title={selectedLectureForPage.title}
                />
                <button
                  type="button"
                  className="text-sm font-semibold underline"
                  onClick={() => onDownloadMaterial(selectedLectureForPage.id)}
                >
                  Tải xuống
                </button>
              </div>
            )}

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

            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Bài tập & tài liệu đính kèm
              </span>

              {lectureAttachedAssignments.map((assignment) => (
                <button
                  key={assignment.id}
                  type="button"
                  onClick={() => onOpenAssignment(assignment)}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 transition-colors text-left"
                >
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{assignment.title}</span>
                  <ArrowRight size={16} className="text-blue-600" />
                </button>
              ))}
              {lectureAttachedAssignments.length === 0 &&
                (hasAttachedWorkReference &&
                assignmentsLoadedForClass !== item.id ? (
                  <p className="text-xs text-slate-500">Đang tải...</p>
                ) : (
                  <p className="text-xs text-slate-500">Chưa có bài tập đính kèm.</p>
                ))}
            </div>
          </div>
        </main>

        <LectureRightSidebar
          activeTab={lectureRightSidebarTab}
          onChangeTab={onChangeRightSidebarTab}
          activeLecture={selectedLectureForPage}
          playlist={lecturePlaylist}
          folders={lectureFolders}
          selectedFolder={lecturePageFolder}
          onSelectFolder={onSelectLecturePageFolder}
          onSelectLecture={onSelectLecture}
        />
      </div>

      {examTakingModal}
      {essaySubmissionModal}
      {toastNotification}
    </div>
  );
}
