"use client";

import { InlineFilePreview } from "@/features/academic/inline-file-preview";
import { LectureSidebarNavigation } from "@/features/class-detail/lecture-sidebar-navigation";
import { LectureRightSidebar } from "@/features/materials/lecture-right-sidebar";
import { isMaterialAiQaSupported } from "@/features/materials/material-ai-tutor-panel";
import { resolveMaterialMimeType } from "@/features/materials/material-viewer-page";
import { copyTextToClipboard } from "@/lib/clipboard";
import type { LearningClass } from "@/lib/learning-types";
import {
  detectResourceIconKind,
  getResourceShortBadge,
} from "@/shared/ui/resource-source-icon";
import {
  ArrowLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Link as LinkIcon,
  Share2,
  Trash2,
} from "lucide-react";
import {
  getLectureEmbedUrl,
  type AttachableClassWork,
  type LectureItem,
} from "./instructor-class-workspace.helpers";
import type { InstructorSubTab } from "./instructor-class-workspace";

export interface InstructorLectureDetailPageProps {
  item: LearningClass;
  locale: string;
  canManageClassContent: boolean;
  selectedLectureForPage: LectureItem;
  lectures: LectureItem[];
  lectureFolders: string[];
  selectedLectureFolder: string;
  lectureRightSidebarTab: "playlist" | "ai";
  attachableWorks: AttachableClassWork[];
  loadingAttachedWorks: boolean;
  onBack: () => void;
  onSelectTab: (tab: InstructorSubTab) => void;
  onNotify: (message: string, tone: "success" | "error") => void;
  onChangeRightSidebarTab: (tab: "playlist" | "ai" | ((prev: "playlist" | "ai") => "playlist" | "ai")) => void;
  onSelectLectureFolder: (folder: string) => void;
  onSelectLecture: (lecture: LectureItem) => void;
  onOpenEditLecture: (lecture: LectureItem) => void;
  onDeleteLecture: (lectureId: string, lectureTitle: string) => void;
  onDownloadMaterial: (materialId: string) => void;
  onOpenAttachedWork: (work: AttachableClassWork) => void;
}

/** Hiển thị trang xem chi tiết bài giảng 3 cột của giảng viên kèm playlist và trợ lý AI. */
export function InstructorLectureDetailPage({
  item,
  locale,
  canManageClassContent,
  selectedLectureForPage,
  lectures,
  lectureFolders,
  selectedLectureFolder,
  lectureRightSidebarTab,
  attachableWorks,
  loadingAttachedWorks,
  onBack,
  onSelectTab,
  onNotify,
  onChangeRightSidebarTab,
  onSelectLectureFolder,
  onSelectLecture,
  onOpenEditLecture,
  onDeleteLecture,
  onDownloadMaterial,
  onOpenAttachedWork,
}: InstructorLectureDetailPageProps) {
  const lecturePlaylist = lectures.filter(
    (l) => selectedLectureFolder === "__ALL__" || l.folder === selectedLectureFolder,
  );
  const attachedWorkIdSet = new Set(selectedLectureForPage.attachedWorkIds ?? []);
  if (selectedLectureForPage.attachedExamId) {
    attachedWorkIdSet.add(selectedLectureForPage.attachedExamId);
  }
  const hasAttachedWorkReference =
    attachedWorkIdSet.size > 0 || Boolean(selectedLectureForPage.attachedExamTitle);
  const attachedWorks = attachableWorks.filter(
    (work) =>
      attachedWorkIdSet.has(work.id) ||
      (selectedLectureForPage.attachedExamTitle &&
        work.title === selectedLectureForPage.attachedExamTitle),
  );
  const resolvedLectureMime = resolveMaterialMimeType(
    selectedLectureForPage.fileType,
    selectedLectureForPage.mimeType ?? (selectedLectureForPage.sourceUrl ? "text/uri-list" : undefined),
    selectedLectureForPage.fileName || selectedLectureForPage.title,
  );
  const canAskAiOnLecture = isMaterialAiQaSupported(
    resolvedLectureMime,
    selectedLectureForPage.fileName || selectedLectureForPage.title,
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
      fileName: selectedLectureForPage.fileName || selectedLectureForPage.title,
      mimeType: selectedLectureForPage.mimeType,
      fileType: selectedLectureForPage.fileType,
    }),
    selectedLectureForPage.fileName || selectedLectureForPage.title,
    selectedLectureForPage.fileType,
  );
  const parsedLectureDate = new Date(selectedLectureForPage.uploadedAt);
  const formattedLectureDate = Number.isNaN(parsedLectureDate.getTime())
    ? selectedLectureForPage.uploadedAt
    : parsedLectureDate.toLocaleDateString(locale);

  return (
    <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* CỘT 1: HEADER DỌC LỚP HỌC (CHUẨN ẢNH 2) */}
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
                {item.name || "Lớp học"}
              </h2>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                Mã lớp: <strong className="text-blue-600 dark:text-blue-400">{item.code || "OPS-K01"}</strong>
              </p>
            </div>

            {/* Chia sẻ lớp học */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Chia sẻ lớp học
              </span>
              <div className="flex items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate flex-1 font-mono">
                  {typeof window !== "undefined" ? window.location.href : `https://windedu.vn/c/${item.code}`}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await copyTextToClipboard(window.location.href);
                      onNotify("Đã sao chép link lớp học!", "success");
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

            {/* Mô tả cho lớp học */}
            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span>Mô tả cho lớp học</span>
              <span className="text-blue-600 font-bold cursor-pointer hover:underline">+ Thêm</span>
            </div>

            {/* Danh mục các chức năng con */}
            <LectureSidebarNavigation
              onSelectTab={(tab) => {
                onBack();
                onSelectTab(tab);
              }}
            />
          </div>
        </aside>

        {/* CỘT 2: Ở GIỮA - NỘI DUNG BÀI GIẢNG / PHIẾU BÀI TẬP & BÀI TẬP ĐÍNH KÈM */}
        <main className="flex-1 min-w-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
            {/* Header: Nút quay lại + Tên bài giảng (truncate ...) + Hàng nút thao tác dạng icon-only */}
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
                {canManageClassContent && (
                  <>
                    <button
                      type="button"
                      aria-label="Chỉnh sửa"
                      title="Chỉnh sửa"
                      onClick={() => onOpenEditLecture(selectedLectureForPage)}
                      className="inline-flex size-9 items-center justify-center rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/80 cursor-pointer transition-colors"
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Xóa"
                      title="Xóa"
                      onClick={() => onDeleteLecture(selectedLectureForPage.id, selectedLectureForPage.title)}
                      className="inline-flex size-9 items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/80 cursor-pointer transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Khung phát bài giảng (Player 16:9 YouTube/Video hoặc Phiếu bài tập trắc nghiệm toán học chuẩn Ảnh 2) */}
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
                    className="font-semibold text-sky-600 underline underline-offset-2 hover:text-sky-700"
                  >
                    bấm vào đây để mở trang bài giảng
                  </a>
                  .
                </p>
              </div>
            ) : selectedLectureForPage.sourceType === "LINK" && selectedLectureForPage.sourceUrl ? (
              <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-950">
                <LinkIcon size={36} className="text-sky-600" />
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  Nếu không xem được trong trang, hãy mở bài giảng từ liên kết bên dưới.
                </p>
                <a
                  href={selectedLectureForPage.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                >
                  Mở bài giảng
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

            {/* Trạng thái hiển thị & ngày đăng bài giảng */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Trạng thái hiển thị
                </span>
                {formattedLectureDate && (
                  <span>
                    Ngày đăng:{" "}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formattedLectureDate}
                    </strong>
                  </span>
                )}
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                  selectedLectureForPage.visibility === "HIDDEN"
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {selectedLectureForPage.visibility === "HIDDEN" ? (
                  <>
                    <EyeOff size={13} />
                    <span>Đã ẩn với học sinh</span>
                  </>
                ) : (
                  <>
                    <Eye size={13} />
                    <span>Đang hiển thị</span>
                  </>
                )}
              </span>
            </div>

            {/* Danh sách bài tập và đề kiểm tra được đính kèm trực tiếp với bài giảng. */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Bài tập đính kèm
              </span>

              {attachedWorks.map((work) => (
                <button
                  key={work.id}
                  type="button"
                  onClick={() => onOpenAttachedWork(work)}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-xs transition-all cursor-pointer group text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`size-9 rounded-lg text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs ${
                        work.kind === "EXAM" ? "bg-blue-600" : "bg-purple-600"
                      }`}
                    >
                      {work.kind === "EXAM" ? "TN" : "TL"}
                    </div>
                    <div className="min-w-0">
                      <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition-colors block truncate">
                        {work.title}
                      </strong>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {work.kind === "EXAM" ? "Trắc nghiệm" : "Tự luận"}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    size={16}
                    className="text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0"
                  />
                </button>
              ))}

              {attachedWorks.length === 0 &&
                (hasAttachedWorkReference && loadingAttachedWorks ? (
                  <p className="text-xs text-slate-500">Đang tải...</p>
                ) : (
                  <p className="text-xs text-slate-500">Chưa có bài tập đính kèm.</p>
                ))}
            </div>
          </div>
        </main>

        {/* CỘT 3: CỘT PHẢI - CHUYỂN ĐỔI DANH SÁCH BÀI GIẢNG & HỎI ĐÁP AI ĐA LƯỢT */}
        <LectureRightSidebar
          activeTab={lectureRightSidebarTab}
          onChangeTab={onChangeRightSidebarTab}
          activeLecture={selectedLectureForPage}
          playlist={lecturePlaylist}
          folders={lectureFolders}
          selectedFolder={selectedLectureFolder}
          onSelectFolder={onSelectLectureFolder}
          onSelectLecture={onSelectLecture}
        />
      </div>
    </div>
  );
}
