"use client";

import { Folder, Play } from "lucide-react";
import { MaterialAiTutorPanel } from "@/features/materials/material-ai-tutor-panel";
import { resolveMaterialMimeType } from "@/features/materials/material-viewer-page";
import { getLectureYoutubeId, type LectureLinkPlatform } from "@/lib/lecture-links";
import { ResourceSourceIcon } from "@/shared/ui/resource-source-icon";

export interface LectureRightSidebarEntry {
  id: string;
  title: string;
  platform?: LectureLinkPlatform | "DIRECT";
  sourceUrl?: string;
  youtubeId?: string;
  fileName?: string;
  mimeType?: string;
  fileType?: string;
  sizeBytes?: number;
}

export interface LectureRightSidebarProps<T extends LectureRightSidebarEntry> {
  activeTab: "playlist" | "ai";
  onChangeTab: (tab: "playlist" | "ai") => void;
  activeLecture: T;
  playlist: readonly T[];
  onSelectLecture: (lecture: T) => void;
}

/** Cột bên phải trang chi tiết bài giảng: chuyển đổi giữa Danh sách phát và khung Hỏi đáp AI đa lượt. */
export function LectureRightSidebar<T extends LectureRightSidebarEntry>({
  activeTab,
  onChangeTab,
  activeLecture,
  playlist,
  onSelectLecture,
}: LectureRightSidebarProps<T>) {
  const activeYoutubeId =
    activeLecture.youtubeId || getLectureYoutubeId(activeLecture.sourceUrl) || undefined;
  const resolvedMime = resolveMaterialMimeType(
    activeLecture.fileType,
    activeLecture.mimeType ?? (activeLecture.sourceUrl ? "text/uri-list" : undefined),
    activeLecture.fileName || activeLecture.title,
  );

  return (
    <aside className="w-full shrink-0 lg:w-[380px] xl:w-[420px] 2xl:w-[460px] lg:sticky lg:top-[4.5rem] lg:h-[calc(100dvh-5.5rem)] lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-5 flex flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div
          role="tablist"
          aria-label="Chế độ cột bên phải trang xem bài giảng"
          className="flex shrink-0 items-center gap-1 border-b border-slate-200 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "playlist"}
            onClick={() => onChangeTab("playlist")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 -mb-px px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "playlist"
                ? "border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Folder size={14} className="shrink-0" />
            <span>Danh sách</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ai"}
            onClick={() => onChangeTab("ai")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 -mb-px px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "ai"
                ? "border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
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
              className="size-3.5 shrink-0"
            >
              <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
            </svg>
            <span>Hỏi đáp AI</span>
          </button>
        </div>

        {activeTab === "ai" ? (
          <MaterialAiTutorPanel
            materialId={activeLecture.id}
            materialTitle={activeLecture.title}
            resolvedMimeType={resolvedMime}
            sizeBytes={activeLecture.sizeBytes}
            resourceKind="lecture"
            sourceUrl={activeLecture.sourceUrl}
            youtubeId={activeYoutubeId}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-1.5">
            <div className="flex shrink-0 items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                Danh sách bài giảng
              </span>
              <span className="tabular-nums">{playlist.length} bài giảng</span>
            </div>

            <div className="min-h-0 flex-1 space-y-1 max-h-[420px] lg:max-h-none overflow-y-auto pr-0.5">
                {playlist.map((lec) => {
                  const isPlaying = lec.id === activeLecture.id;
                  const ytId = lec.youtubeId || getLectureYoutubeId(lec.sourceUrl);
                  return (
                    <div
                      key={lec.id}
                      onClick={() => onSelectLecture(lec)}
                      className={`flex items-center gap-2.5 p-2 rounded-lg transition-colors cursor-pointer ${
                        isPlaying
                          ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                          : "hover:bg-slate-100/80 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <div className="relative w-18 h-11 rounded-md overflow-hidden bg-slate-900 shrink-0 border border-slate-200/80 dark:border-slate-800">
                        {ytId ? (
                          <img
                            src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                            alt={lec.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-slate-800">
                            <ResourceSourceIcon
                              platform={lec.platform}
                              sourceUrl={lec.sourceUrl}
                              youtubeId={ytId ?? undefined}
                              fileName={lec.fileName || lec.title}
                              mimeType={lec.mimeType}
                              fileType={lec.fileType}
                              sizeClass="size-7"
                            />
                          </div>
                        )}
                        {isPlaying && (
                          <div className="absolute inset-0 bg-sky-600/45 grid place-items-center">
                            <Play size={14} className="text-white fill-white" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <strong
                          title={lec.title}
                          className={`text-xs font-semibold block truncate ${
                            isPlaying
                              ? "text-sky-700 dark:text-sky-300"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {lec.title}
                        </strong>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ytId || lec.fileType === "mp4" ? "Video bài giảng" : "Tài liệu học tập"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
        )}
      </div>
    </aside>
  );
}
