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
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <aside className="w-full lg:w-44 xl:w-48 shrink-0 lg:border-r lg:border-slate-200 dark:lg:border-slate-800 lg:pr-4 space-y-3">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 transition-colors mb-2.5 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Quay lại bài giảng</span>
            </button>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {item.name || item.code}
            </h2>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Mã lớp: <strong className="text-sky-600 dark:text-sky-400 font-semibold">{item.code}</strong>
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await copyTextToClipboard(window.location.href);
                  } catch {
                    onNotify("Không thể sao chép liên kết lớp học.", "error");
                  }
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                title="Sao chép link lớp học"
                aria-label="Sao chép link lớp học"
              >
                <Share2 size={13} />
              </button>
            </div>
          </div>

          <LectureSidebarNavigation
            onSelectTab={(tab) => {
              onBack();
              onSelectTab(tab);
            }}
          />
        </aside>

        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={onBack}
                title={selectedLectureForPage.title}
                className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer min-w-0 max-w-full"
              >
                <ArrowLeft size={17} className="shrink-0 text-slate-500" />
                <span className="min-w-0 truncate">{selectedLectureForPage.title}</span>
              </button>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${lectureBadge.badgeClass}`}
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
                  className={`inline-flex size-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    lectureRightSidebarTab === "ai"
                      ? "bg-sky-600 text-white hover:bg-sky-700"
                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50"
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
              <div className="w-full aspect-video rounded-lg overflow-hidden bg-black border border-slate-200 dark:border-slate-800">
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
                  className="font-semibold text-sky-600 underline underline-offset-2 hover:text-sky-700 dark:text-sky-400"
                >
                  bấm vào đây để mở trang bài giảng
                </a>
                .
              </p>
            </div>
          ) : selectedLectureForPage.sourceUrl ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-950">
              <FileText size={38} className="text-sky-600 dark:text-sky-400" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedLectureForPage.title}</p>
              <p className="text-xs text-slate-500">Nếu không xem được trong trang, hãy mở bài giảng từ liên kết bên dưới.</p>
              <a
                href={selectedLectureForPage.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700"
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
                className="text-sm font-semibold text-sky-600 hover:text-sky-700 underline cursor-pointer"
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

          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Bài tập & tài liệu đính kèm
            </span>

            {lectureAttachedAssignments.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {lectureAttachedAssignments.map((assignment) => (
                  <button
                    key={assignment.id}
                    type="button"
                    onClick={() => onOpenAssignment(assignment)}
                    className="w-full flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer group"
                  >
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      {assignment.title}
                    </span>
                    <ArrowRight size={15} className="text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors" />
                  </button>
                ))}
              </div>
            )}
            {lectureAttachedAssignments.length === 0 &&
              (hasAttachedWorkReference &&
              assignmentsLoadedForClass !== item.id ? (
                <p className="text-xs text-slate-500">Đang tải...</p>
              ) : (
                <p className="text-xs text-slate-500">Chưa có bài tập đính kèm.</p>
              ))}
          </div>
        </div>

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
