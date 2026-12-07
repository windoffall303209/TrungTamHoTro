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

/** Định dạng kích thước tệp hiển thị thân thiện khi dữ liệu chỉ có sizeBytes thô. */
function formatDisplaySize(size?: string, sizeBytes?: number): string {
  if (size && size.trim() && size.trim() !== "—") return size;
  if (typeof sizeBytes !== "number" || sizeBytes <= 0) return "—";
  const sizeMb = sizeBytes / (1024 * 1024);
  return sizeMb >= 1 ? `${sizeMb.toFixed(1)} MB` : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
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
    <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* CỘT 1: ĐIỀU HƯỚNG LỚP HỌC HOẶC THƯ MỤC KHO HỌC LIỆU */}
        <aside className="w-full lg:w-56 shrink-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-4">
            <div>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 transition-colors mb-3 cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>{backLabel}</span>
              </button>

              {classContext && (
                <>
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {classContext.name}
                  </h2>
                  {classContext.code && (
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                      Mã lớp: <strong className="text-blue-600 dark:text-blue-400">{classContext.code}</strong>
                    </p>
                  )}
                </>
              )}

              {libraryContext && (
                <div className="space-y-1.5">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {libraryContext.folderName || material.folder || "Thư mục tài liệu"}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {material.kind === "lectures" ? "Kho bài giảng số" : "Kho học liệu lớp học"}
                  </p>
                </div>
              )}
            </div>

            {classContext?.shareUrl && classContext.onCopyShareLink && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Chia sẻ lớp học
                </span>
                <div className="flex items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate flex-1 font-mono">
                    {classContext.shareUrl}
                  </span>
                  <button
                    type="button"
                    onClick={classContext.onCopyShareLink}
                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
                    title="Sao chép link"
                  >
                    <Share2 size={13} />
                  </button>
                </div>
              </div>
            )}

            {classContext?.customSidebarNav}

            {classContext?.onSelectTab && (
              <LectureSidebarNavigation
                activeTab="materials"
                onSelectTab={classContext.onSelectTab}
              />
            )}

            {libraryContext && libraryContext.breadcrumbs.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Vị trí lưu trữ
                </p>
                <nav aria-label="Đường dẫn vị trí tài liệu" className="space-y-1">
                  {libraryContext.breadcrumbs.map((crumb, index) =>
                    crumb.onClick ? (
                      <button
                        key={`${crumb.label}-${index}`}
                        type="button"
                        onClick={crumb.onClick}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-blue-600 transition-colors cursor-pointer truncate block"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <div
                        key={`${crumb.label}-${index}`}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 truncate"
                      >
                        {crumb.label}
                      </div>
                    ),
                  )}
                </nav>
              </div>
            )}
          </div>
        </aside>

        {/* CỘT 2: Ở GIỮA - TRÌNH XEM TÀI LIỆU CỠ LỚN, THAO TÁC VÀ THÔNG TIN CHI TIẾT */}
        <main className="flex-1 min-w-0 space-y-4 w-full">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
            {/* Thanh tiêu đề tài liệu và các nút thao tác dạng icon gọn gàng */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onBack}
                  title={material.title}
                  className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 hover:text-blue-600 transition-colors cursor-pointer min-w-0 max-w-full"
                >
                  <ArrowLeft size={18} className="shrink-0 text-slate-500" />
                  <span className="min-w-0 truncate">{material.title}</span>
                </button>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${activeBadge.badgeClass}`}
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
                    className={`inline-flex size-9 items-center justify-center rounded-xl shadow-xs transition-colors cursor-pointer ${
                      rightSidebarTab === "ai"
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
                <button
                  type="button"
                  aria-label="Tải xuống tài liệu"
                  title="Tải xuống tài liệu"
                  onClick={() => onDownload(material)}
                  className="inline-flex size-9 items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  <Download size={16} />
                </button>

                {managementActions?.onEdit && (
                  <button
                    type="button"
                    aria-label="Chỉnh sửa"
                    title="Chỉnh sửa"
                    onClick={() => managementActions.onEdit?.(material)}
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/80 cursor-pointer transition-colors"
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
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition-colors"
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
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/80 cursor-pointer transition-colors"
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
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/80 cursor-pointer transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Khung đọc tài liệu chuyên dụng toàn diện */}
            {isMediaFile ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950/5 dark:bg-slate-950 p-3">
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
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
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
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft size={14} />
                    <span>Tài liệu trước</span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextMaterial}
                    onClick={() => nextMaterial && onSelectMaterial(nextMaterial)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>Tài liệu tiếp</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* CỘT 3: CỘT PHẢI - CHUYỂN ĐỔI GIỮA DANH SÁCH TÀI LIỆU VÀ HỎI ĐÁP AI ĐA LƯỢT */}
        <aside
          className={`w-full shrink-0 space-y-4 transition-all ${
            rightSidebarTab === "ai" ? "lg:w-96" : "lg:w-80"
          }`}
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3">
            <div
              role="tablist"
              aria-label="Chế độ cột bên phải trang xem tài liệu"
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-800/80"
            >
              <button
                type="button"
                role="tab"
                aria-selected={rightSidebarTab === "playlist"}
                onClick={() => setRightSidebarTab("playlist")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  rightSidebarTab === "playlist"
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
                aria-selected={rightSidebarTab === "ai"}
                onClick={() => setRightSidebarTab("ai")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  rightSidebarTab === "ai"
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
                  <div className="space-y-1.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Folder size={15} className="text-blue-600 fill-blue-500/20" />
                      <span>Thư mục tài liệu</span>
                    </div>
                    <select
                      aria-label="Chọn thư mục tài liệu"
                      value={selectedFolder}
                      onChange={(e) => onSelectFolder(e.target.value)}
                      className="w-full py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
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
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <Folder size={15} className="text-blue-600 fill-blue-500/20" />
                    <span className="truncate">{selectedFolder || material.folder || "Tài liệu"}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {selectedFolder === "__ALL__" ? allFolderLabel : selectedFolder}
                    </span>
                    <span>{playlist.length} tài liệu</span>
                  </div>

                  <div className="space-y-2 max-h-[560px] overflow-y-auto pr-0.5">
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
                            className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer ${
                              isCurrent
                                ? "bg-blue-50/80 dark:bg-blue-950/40 border-blue-500 dark:border-blue-400 shadow-2xs"
                                : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700"
                            }`}
                          >
                            <ResourceSourceIcon
                              fileName={entry.title}
                              mimeType={entry.mimeType}
                              fileType={entry.fileType}
                              sizeClass="size-10"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <strong
                                  title={entry.title}
                                  className={`text-xs font-bold block truncate ${
                                    isCurrent
                                      ? "text-blue-700 dark:text-blue-400"
                                      : "text-slate-900 dark:text-slate-100"
                                  }`}
                                >
                                  {entry.title}
                                </strong>
                                {entry.visibility === "HIDDEN" && (
                                  <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    <EyeOff size={9} />
                                    <span>Ẩn</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 truncate">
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
