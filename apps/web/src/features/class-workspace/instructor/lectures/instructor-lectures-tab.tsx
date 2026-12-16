"use client";

import { memo, useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  Edit3,
  Eye,
  EyeOff,
  Play,
  Plus,
  Search,
  Trash2,
  Video,
} from "lucide-react";
import {
  ResourceSourceIcon,
  detectResourceIconKind,
  getResourceKindLabel,
} from "@/shared/ui/resource-source-icon";
import { formatVietnamDateTime } from "@/lib/date-time";
import { LectureThumbnailPreview } from "@/features/class-workspace/shared/lecture-thumbnail-preview";
import { filterClassResources, type LectureItem } from "@/features/class-workspace/instructor/instructor-class-workspace.helpers";

export interface InstructorLecturesTabProps {
  lectures: LectureItem[];
  selectedLectureId: string;
  canManageClassContent: boolean;
  onSelectLectureId: (id: string) => void;
  onOpenLecturePage: (lecture: LectureItem) => void;
  onOpenAddLecture: () => void;
  onToggleVisibility: (id: string, visibility: "PUBLISHED" | "HIDDEN", title: string) => void;
  onEditLecture: (lecture: LectureItem) => void;
  onDeleteLecture: (id: string, title: string) => void;
}

/** Tab Bài giảng tách độc lập, hiển thị danh sách phẳng kèm tìm kiếm và chi tiết bài giảng. */
export const InstructorLecturesTab = memo(function InstructorLecturesTab({
  lectures,
  selectedLectureId,
  canManageClassContent,
  onSelectLectureId,
  onOpenLecturePage,
  onOpenAddLecture,
  onToggleVisibility,
  onEditLecture,
  onDeleteLecture,
}: InstructorLecturesTabProps) {
  const [lectureSearch, setLectureSearch] = useState("");
  const [lectureSort, setLectureSort] = useState<"alpha" | "newest" | "type">("newest");

  const filteredLectures = useMemo(
    () => filterClassResources(lectures, "__ALL__", lectureSearch, lectureSort, false),
    [lectures, lectureSearch, lectureSort],
  );

  const activeLectureItem = useMemo(() => {
    if (filteredLectures.length === 0) return null;
    return filteredLectures.find((item) => item.id === selectedLectureId) || filteredLectures[0] || null;
  }, [filteredLectures, selectedLectureId]);

  return (
    <div className="overflow-hidden">
      {/* Khung 2 cột Master-Detail */}
      <div className="flex flex-col lg:flex-row min-h-[580px]">
        {/* DANH SÁCH BÀI GIẢNG */}
        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pr-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <input
                type="text"
                value={lectureSearch}
                onChange={(e) => setLectureSearch(e.target.value)}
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
                onChange={(e) => setLectureSort(e.target.value as "alpha" | "newest" | "type")}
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

            {canManageClassContent && (
              <button
                type="button"
                onClick={onOpenAddLecture}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus size={14} />
                <span>Thêm bài giảng</span>
              </button>
            )}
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
                        sourceType={lec.sourceType}
                        platform={lec.platform}
                        sourceUrl={lec.sourceUrl}
                        youtubeId={lec.youtubeId}
                        fileName={lec.fileName || lec.title}
                        mimeType={lec.mimeType}
                        fileType={lec.fileType}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                            {lec.title}
                          </strong>
                          {lec.visibility === "HIDDEN" && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <EyeOff size={11} />
                              <span>Đã ẩn</span>
                            </span>
                          )}
                        </div>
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

        {/* CỘT 2: CHI TIẾT BÀI GIẢNG */}
        <div className="w-full lg:w-[360px] xl:w-[400px] shrink-0 py-4 lg:pl-5 space-y-5 flex flex-col justify-between min-w-0">
          {activeLectureItem ? (
            <div className="space-y-4 min-w-0">
              <LectureThumbnailPreview
                materialId={activeLectureItem.id}
                title={activeLectureItem.title}
                sourceType={activeLectureItem.sourceType}
                platform={activeLectureItem.platform}
                sourceUrl={activeLectureItem.sourceUrl}
                youtubeId={activeLectureItem.youtubeId}
                fileName={activeLectureItem.fileName || activeLectureItem.title}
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
                    fileName={activeLectureItem.fileName || activeLectureItem.title}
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
                        fileName: activeLectureItem.fileName || activeLectureItem.title,
                        mimeType: activeLectureItem.mimeType,
                        fileType: activeLectureItem.fileType,
                      }),
                    )}
                  </span>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800 text-[13px]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Trạng thái</dt>
                  <dd>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        activeLectureItem.visibility === "HIDDEN"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      }`}
                    >
                      {activeLectureItem.visibility === "HIDDEN" ? (
                        <>
                          <EyeOff size={12} />
                          <span>Đã ẩn</span>
                        </>
                      ) : (
                        <>
                          <Eye size={12} />
                          <span>Đang hiển thị</span>
                        </>
                      )}
                    </span>
                  </dd>
                </div>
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

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenLecturePage(activeLectureItem)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Play size={15} className="shrink-0" />
                  <span>Xem bài giảng</span>
                </button>

                {canManageClassContent && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleVisibility(
                            activeLectureItem.id,
                            activeLectureItem.visibility,
                            activeLectureItem.title,
                          )
                        }
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {activeLectureItem.visibility === "HIDDEN" ? (
                          <Eye size={14} className="shrink-0 text-emerald-600" />
                        ) : (
                          <EyeOff size={14} className="shrink-0 text-slate-500" />
                        )}
                        <span>
                          {activeLectureItem.visibility === "HIDDEN" ? "Hiển thị" : "Ẩn bài giảng"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditLecture(activeLectureItem)}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Edit3 size={14} className="shrink-0" />
                        <span>Chỉnh sửa</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteLecture(activeLectureItem.id, activeLectureItem.title)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100/80 dark:hover:bg-rose-900/50 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} className="shrink-0" />
                      <span>Xóa bài giảng</span>
                    </button>
                  </>
                )}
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
});
