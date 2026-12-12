"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Move,
  Share2,
  Trash2,
} from "lucide-react";
import { DocumentRichViewer } from "@/features/academic/document-rich-viewer";
import { formatFileSize } from "@/lib/materials";
import { InlineFilePreview } from "@/features/academic/inline-file-preview";
import {
  LectureSidebarNavigation,
  type LectureSidebarTab,
} from "@/features/class-detail/lecture-sidebar-navigation";
import {
  MaterialAiTutorPanel,
  isMaterialAiQaSupported,
} from "@/features/materials/material-ai-tutor-panel";
import {
  ResourceSourceIcon,
  detectResourceIconKind,
  getResourceShortBadge,
} from "@/shared/ui/resource-source-icon";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const DOC_MIME = "application/msword";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

export interface MaterialViewerItem {
  id: string;
  title: string;
  fileType: string;
  mimeType?: string;
  sizeBytes?: number;
  size?: string;
  uploadedAt: string;
  folder?: string;
  visibility?: "PUBLISHED" | "HIDDEN";
  authorName?: string;
  downloadsCount?: number;
  kind?: "materials" | "lectures";
  sourceUrl?: string;
  youtubeId?: string;
}

export interface MaterialViewerClassContext {
  name: string;
  code?: string;
  shareUrl?: string;
  onCopyShareLink?: () => void;
  onSelectTab?: (tab: LectureSidebarTab) => void;
  customSidebarNav?: ReactNode;
}

export interface MaterialViewerLibraryBreadcrumb {
  label: string;
  onClick?: () => void;
}

export interface MaterialViewerLibraryContext {
  breadcrumbs: MaterialViewerLibraryBreadcrumb[];
  folderName?: string;
}

export interface MaterialViewerManagementActions {
  onEdit?: (material: MaterialViewerItem) => void;
  onToggleVisibility?: (material: MaterialViewerItem) => void;
  onMove?: (material: MaterialViewerItem) => void;
  onDelete?: (material: MaterialViewerItem) => void;
}

export interface MaterialViewerPageProps {
  material: MaterialViewerItem;
  materials: MaterialViewerItem[];
  folders: string[];
  selectedFolder: string;
  onSelectFolder: (folder: string) => void;
  onSelectMaterial: (material: MaterialViewerItem) => void;
  onBack: () => void;
  backLabel?: string;
  allFolderLabel?: string;
  showFolderSelector?: boolean;
  showVisibilityStatus?: boolean;
  onDownload: (material: MaterialViewerItem) => void;
  classContext?: MaterialViewerClassContext;
  libraryContext?: MaterialViewerLibraryContext;
  managementActions?: MaterialViewerManagementActions;
}

/** Suy ra MIME type chính xác để truyền cho trình xem đa định dạng khi nguồn dữ liệu chỉ có đuôi tệp. */
export function resolveMaterialMimeType(
  fileType?: string,
  mimeType?: string,
  title?: string,
): string {
  const normalizedMime = mimeType?.trim();
  if (normalizedMime && normalizedMime !== "application/octet-stream") {
    return normalizedMime;
  }
  const titleExtension = title?.split(".").pop()?.trim().toLowerCase() ?? "";
  const ext = titleExtension && titleExtension !== title?.trim().toLowerCase()
    ? titleExtension
    : (fileType ?? "").trim().toLowerCase();

  if (ext === "pdf") return "application/pdf";
  if (ext === "docx") return DOCX_MIME;
  if (ext === "doc") return DOC_MIME;
  if (ext === "pptx") return PPTX_MIME;
  if (ext === "txt") return "text/plain";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "mp4") return "video/mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "wav") return "audio/wav";
  if (ext === "m4a") return "audio/mp4";
  if (ext === "ogg") return "audio/ogg";
  return normalizedMime || "application/octet-stream";
}

/** Xác định nhãn ngắn và màu sắc hiển thị theo định dạng tệp tài liệu. */
function resolveMaterialBadgeMeta(
  fileType?: string,
  mimeType?: string,
  title?: string,
): { label: string; badgeClass: string } {
  const kind = detectResourceIconKind({ fileName: title, mimeType, fileType });
  return getResourceShortBadge(kind, title, fileType);
}

/** Định dạng kích thước tệp hiển thị ưu tiên từ số byte gốc để tránh sai lệch đơn vị. */
function formatDisplaySize(size?: string, sizeBytes?: number): string {
  if (typeof sizeBytes === "number" && Number.isFinite(sizeBytes) && sizeBytes > 0) {
    return formatFileSize(sizeBytes);
  }
  if (size && size.trim() && size.trim() !== "—") return size;
  return "—";
}

/** Trang chi tiết xem tài liệu 3 cột đồng bộ với trải nghiệm trang chi tiết bài giảng. */
export function MaterialViewerPage({
  material,
  materials,
  folders,
  selectedFolder,
  onSelectFolder,
  onSelectMaterial,
  onBack,
  backLabel = "Quay lại tài liệu",
  allFolderLabel = "Tất cả tài liệu",
  showFolderSelector = true,
  showVisibilityStatus = false,
  onDownload,
  classContext,
  libraryContext,
  managementActions,
}: MaterialViewerPageProps) {
  const [rightSidebarTab, setRightSidebarTab] = useState<"playlist" | "ai">("playlist");
  const resolvedMime = resolveMaterialMimeType(material.fileType, material.mimeType, material.title);
  const isMediaFile = resolvedMime.startsWith("video/") || resolvedMime.startsWith("audio/");
  const canAskAiOnMaterial = isMaterialAiQaSupported(resolvedMime, material.title, {
    sourceUrl: material.sourceUrl,
    youtubeId: material.youtubeId,
  });
  const activeBadge = resolveMaterialBadgeMeta(material.fileType, material.mimeType, material.title);
  const displaySize = formatDisplaySize(material.size, material.sizeBytes);

  const playlist =
    selectedFolder === "__ALL__"
      ? materials
      : materials.filter((item) => (item.folder || "Tài liệu chung") === selectedFolder);
  const currentIndex = playlist.findIndex((item) => item.id === material.id);
  const prevMaterial = currentIndex > 0 ? playlist[currentIndex - 1] ?? null : null;
  const nextMaterial =
    currentIndex >= 0 && currentIndex < playlist.length - 1 ? playlist[currentIndex + 1] ?? null : null;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* CỘT 1: ĐIỀU HƯỚNG LỚP HỌC HOẶC THƯ MỤC KHO HỌC LIỆU */}
        <aside className="w-full lg:w-44 xl:w-48 shrink-0 lg:border-r lg:border-slate-200 dark:lg:border-slate-800 lg:pr-4 space-y-3">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 transition-colors mb-2.5 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>{backLabel}</span>
            </button>

            {classContext && (
              <>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {classContext.name}
                </h2>
                <div className="mt-1 flex items-center justify-between gap-2">
                  {classContext.code && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Mã lớp: <strong className="text-sky-600 dark:text-sky-400 font-semibold">{classContext.code}</strong>
                    </p>
                  )}
                  {classContext.shareUrl && classContext.onCopyShareLink && (
                    <button
                      type="button"
                      onClick={classContext.onCopyShareLink}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      title="Sao chép link"
                      aria-label="Sao chép link"
                    >
                      <Share2 size={13} />
                    </button>
                  )}
                </div>
              </>
            )}

            {libraryContext && (
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {libraryContext.folderName || material.folder || "Thư mục tài liệu"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {material.kind === "lectures" ? "Kho bài giảng số" : "Kho học liệu lớp học"}
                </p>
              </div>
            )}
          </div>

          {classContext?.customSidebarNav}

          {classContext?.onSelectTab && (
            <LectureSidebarNavigation
              activeTab="materials"
              onSelectTab={classContext.onSelectTab}
            />
          )}

          {libraryContext && libraryContext.breadcrumbs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <nav aria-label="Đường dẫn vị trí tài liệu" className="space-y-0.5">
                {libraryContext.breadcrumbs.map((crumb, index) =>
                  crumb.onClick ? (
                    <button
                      key={`${crumb.label}-${index}`}
                      type="button"
                      onClick={crumb.onClick}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-sky-600 transition-colors cursor-pointer truncate block"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <div
                      key={`${crumb.label}-${index}`}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 truncate"
                    >
                      {crumb.label}
                    </div>
                  ),
                )}
              </nav>
            </div>
          )}
        </aside>

        {/* CỘT 2: Ở GIỮA - TRÌNH XEM TÀI LIỆU CỠ LỚN, THAO TÁC VÀ THÔNG TIN CHI TIẾT */}
        <div className="flex-1 min-w-0 space-y-4 w-full">
          {/* Thanh tiêu đề tài liệu và các nút thao tác dạng icon gọn gàng */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={onBack}
                title={material.title}
                className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer min-w-0 max-w-full"
              >
                <ArrowLeft size={17} className="shrink-0 text-slate-500" />
                <span className="min-w-0 truncate">{material.title}</span>
              </button>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${activeBadge.badgeClass}`}
              >
                {activeBadge.label}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canAskAiOnMaterial && (
                <button
                  type="button"
                  aria-label="Hỏi đáp AI"
                  aria-pressed={rightSidebarTab === "ai"}
                  title={rightSidebarTab === "ai" ? "Đang mở Hỏi đáp AI" : "Hỏi đáp AI"}
                  onClick={() =>
                    setRightSidebarTab((prev) => (prev === "ai" ? "playlist" : "ai"))
                  }
                  className={`inline-flex size-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    rightSidebarTab === "ai"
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
              <button
                type="button"
                aria-label="Tải xuống tài liệu"
                title="Tải xuống tài liệu"
                onClick={() => onDownload(material)}
                className="inline-flex size-9 items-center justify-center rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors cursor-pointer"
              >
                <Download size={16} />
              </button>

              {managementActions?.onEdit && (
                <button
                  type="button"
                  aria-label="Chỉnh sửa"
                  title="Chỉnh sửa"
                  onClick={() => managementActions.onEdit?.(material)}
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <Edit3 size={16} />
                </button>
              )}

              {managementActions?.onToggleVisibility && (
                <button
                  type="button"
                  aria-label={material.visibility === "HIDDEN" ? "Hiển thị" : "Ẩn"}
                  title={material.visibility === "HIDDEN" ? "Hiển thị" : "Ẩn"}
                  onClick={() => managementActions.onToggleVisibility?.(material)}
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  {material.visibility === "HIDDEN" ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              )}

              {managementActions?.onMove && (
                <button
                  type="button"
                  aria-label="Di chuyển"
                  title="Di chuyển"
                  onClick={() => managementActions.onMove?.(material)}
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/80 cursor-pointer transition-colors"
                >
                  <Move size={16} />
                </button>
              )}

              {managementActions?.onDelete && (
                <button
                  type="button"
                  aria-label="Xóa"
                  title="Xóa"
                  onClick={() => managementActions.onDelete?.(material)}
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/80 cursor-pointer transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Khung đọc tài liệu chuyên dụng toàn diện */}
          {isMediaFile ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950/5 dark:bg-slate-950 p-3">
              <InlineFilePreview
                key={material.id}
                materialId={material.id}
                title={material.title}
              />
            </div>
          ) : (
            <DocumentRichViewer
              key={material.id}
              kind="MATERIAL"
              material={{
                id: material.id,
                name: material.title,
                mimeType: resolvedMime,
                sizeBytes: material.sizeBytes,
              }}
              heightClass="h-[84dvh] min-h-[760px]"
            />
          )}

          {/* Thanh thông tin tóm tắt & điều hướng Trước / Sau */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <FileText size={13} className="text-slate-400" />
                <span>
                  Định dạng:{" "}
                  <strong className="text-slate-900 dark:text-slate-100 uppercase">
                    {activeBadge.label}
                  </strong>
                </span>
              </span>
              <span>
                Dung lượng:{" "}
                <strong className="text-slate-900 dark:text-slate-100">{displaySize}</strong>
              </span>
              <span>
                Thư mục:{" "}
                <strong className="text-slate-900 dark:text-slate-100">
                  {material.folder || "Tài liệu chung"}
                </strong>
              </span>
              {material.uploadedAt && (
                <span>
                  Ngày tải lên:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {material.uploadedAt}
                  </strong>
                </span>
              )}
              {material.authorName && (
                <span>
                  Người tải lên:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {material.authorName}
                  </strong>
                </span>
              )}
              {material.downloadsCount !== undefined && (
                <span>
                  Lượt tải:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {material.downloadsCount}
                  </strong>
                </span>
              )}
              {showVisibilityStatus && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    material.visibility === "HIDDEN"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  }`}
                >
                  {material.visibility === "HIDDEN" ? (
                    <>
                      <EyeOff size={12} />
                      <span>Đã ẩn với học sinh</span>
                    </>
                  ) : (
                    <>
                      <Eye size={12} />
                      <span>Đang hiển thị</span>
                    </>
                  )}
                </span>
              )}
            </div>

            {playlist.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!prevMaterial}
                  onClick={() => prevMaterial && onSelectMaterial(prevMaterial)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>Tài liệu trước</span>
                </button>
                <button
                  type="button"
                  disabled={!nextMaterial}
                  onClick={() => nextMaterial && onSelectMaterial(nextMaterial)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Tài liệu tiếp</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CỘT 3: CỘT PHẢI - CHUYỂN ĐỔI GIỮA DANH SÁCH TÀI LIỆU VÀ HỎI ĐÁP AI ĐA LƯỢT */}
        <aside
          className={`w-full shrink-0 transition-all lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-5 ${
            rightSidebarTab === "ai"
              ? "lg:w-[460px] xl:w-[500px] 2xl:w-[560px]"
              : "lg:w-72 xl:w-80"
          }`}
        >
          <div className="space-y-3">
            <div
              role="tablist"
              aria-label="Chế độ cột bên phải trang xem tài liệu"
              className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={rightSidebarTab === "playlist"}
                onClick={() => setRightSidebarTab("playlist")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 -mb-px px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  rightSidebarTab === "playlist"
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
                aria-selected={rightSidebarTab === "ai"}
                onClick={() => setRightSidebarTab("ai")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 -mb-px px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  rightSidebarTab === "ai"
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

            {rightSidebarTab === "ai" ? (
              <MaterialAiTutorPanel
                materialId={material.id}
                materialTitle={material.title}
                resolvedMimeType={resolvedMime}
                sizeBytes={material.sizeBytes}
                resourceKind={material.kind === "lectures" ? "lecture" : "material"}
                sourceUrl={material.sourceUrl}
                youtubeId={material.youtubeId}
              />
            ) : (
              <>
                {showFolderSelector ? (
                  <div className="space-y-1.5 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Folder size={14} className="text-sky-600 dark:text-sky-400" />
                      <span>Thư mục tài liệu</span>
                    </div>
                    <select
                      aria-label="Chọn thư mục tài liệu"
                      value={selectedFolder}
                      onChange={(e) => onSelectFolder(e.target.value)}
                      className="w-full py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:border-sky-500"
                    >
                      <option value="__ALL__">{allFolderLabel}</option>
                      {folders.map((folderName) => (
                        <option key={folderName} value={folderName}>
                          {folderName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                    <Folder size={14} className="text-sky-600 dark:text-sky-400" />
                    <span className="truncate">{selectedFolder || material.folder || "Tài liệu"}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {selectedFolder === "__ALL__" ? allFolderLabel : selectedFolder}
                    </span>
                    <span className="tabular-nums">{playlist.length} tài liệu</span>
                  </div>

                  <div className="space-y-1 max-h-[600px] overflow-y-auto pr-0.5">
                    {playlist.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        Không có tài liệu nào trong thư mục này.
                      </p>
                    ) : (
                      playlist.map((entry) => {
                        const isCurrent = entry.id === material.id;
                        const entrySize = formatDisplaySize(entry.size, entry.sizeBytes);
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => onSelectMaterial(entry)}
                            aria-current={isCurrent ? "true" : undefined}
                            className={`w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                              isCurrent
                                ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                                : "hover:bg-slate-100/80 dark:hover:bg-slate-800/60"
                            }`}
                          >
                            <ResourceSourceIcon
                              fileName={entry.title}
                              mimeType={entry.mimeType}
                              fileType={entry.fileType}
                              sizeClass="size-8"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <strong
                                  title={entry.title}
                                  className={`text-xs font-semibold block truncate ${
                                    isCurrent
                                      ? "text-sky-700 dark:text-sky-300"
                                      : "text-slate-900 dark:text-slate-100"
                                  }`}
                                >
                                  {entry.title}
                                </strong>
                                {entry.visibility === "HIDDEN" && (
                                  <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    <EyeOff size={9} />
                                    <span>Ẩn</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {entrySize !== "—" ? `${entrySize} · ` : ""}
                                {entry.uploadedAt}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
