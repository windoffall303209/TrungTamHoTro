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
  folders: readonly string[];
  selectedFolder: string;
  onSelectFolder: (folder: string) => void;
  onSelectLecture: (lecture: T) => void;
}

/** Cột bên phải trang chi tiết bài giảng: chuyển đổi giữa Danh sách phát theo thư mục và khung Hỏi đáp AI đa lượt. */
export function LectureRightSidebar<T extends LectureRightSidebarEntry>({
  activeTab,
  onChangeTab,
  activeLecture,
  playlist,
  folders,
  selectedFolder,
  onSelectFolder,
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
    <aside
      className={`w-full shrink-0 space-y-4 transition-all ${
        activeTab === "ai" ? "lg:w-96" : "lg:w-80"
      }`}
    >
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3">
        <div
          role="tablist"
          aria-label="Chế độ cột bên phải trang xem bài giảng"
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "playlist"}
            onClick={() => onChangeTab("playlist")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTab === "playlist"
                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Folder size={13} className="shrink-0 text-blue-600 dark:text-blue-400" />
            <span>Danh sách</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ai"}
            onClick={() => onChangeTab("ai")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTab === "ai"
                ? "bg-indigo-600 text-white shadow-2xs"
                : "text-indigo-700 hover:bg-indigo-50/70 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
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
          <>
            <div className="space-y-1.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Folder size={15} className="text-blue-600 fill-blue-500/20" />
                <span>Thư mục bài giảng</span>
              </div>
              <select
                aria-label="Chọn thư mục bài giảng"
                value={selectedFolder}
                onChange={(e) => onSelectFolder(e.target.value)}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="__ALL__">Tất cả bài giảng</option>
                {folders.map((folderName) => (
                  <option key={folderName} value={folderName}>
                    {folderName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                  {selectedFolder === "__ALL__" ? "Tất cả bài giảng" : selectedFolder}
                </span>
                <span>{playlist.length} bài giảng</span>
              </div>

              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
                {playlist.map((lec) => {
                  const isPlaying = lec.id === activeLecture.id;
                  const ytId = lec.youtubeId || getLectureYoutubeId(lec.sourceUrl);
                  return (
                    <div
                      key={lec.id}
                      onClick={() => onSelectLecture(lec)}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isPlaying
                          ? "bg-blue-50/80 dark:bg-blue-950/40 border-blue-500 dark:border-blue-400 shadow-2xs"
                          : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="relative w-20 h-12 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-200 dark:border-slate-800">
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
                              sizeClass="size-8"
                            />
                          </div>
                        )}
                        {isPlaying && (
                          <div className="absolute inset-0 bg-blue-600/40 grid place-items-center">
                            <Play size={14} className="text-white fill-white animate-pulse" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <strong
                          title={lec.title}
                          className={`text-xs font-bold block truncate ${
                            isPlaying
                              ? "text-blue-700 dark:text-blue-400"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {lec.title}
                        </strong>
                        <p className="text-[10px] text-slate-400 truncate">
                          {ytId || lec.fileType === "mp4" ? "Video bài giảng" : "Tài liệu học tập"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
