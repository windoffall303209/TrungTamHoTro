"use client";

import { detectLectureLinkPlatform, type LectureLinkPlatform } from "@/lib/lecture-links";

export type ResourceIconKind =
  | "youtube"
  | "drive"
  | "facebook"
  | "word"
  | "pdf"
  | "txt"
  | "xlsx"
  | "pptx"
  | "image"
  | "video"
  | "audio"
  | "file";

export interface ResourceIconDetectInput {
  platform?: LectureLinkPlatform | "DIRECT";
  sourceUrl?: string;
  youtubeId?: string;
  mimeType?: string;
  fileName?: string;
  fileType?: string;
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const DOC_MIME = "application/msword";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const XLS_MIME = "application/vnd.ms-excel";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const PPT_MIME = "application/vnd.ms-powerpoint";

/** Nhận diện chuẩn nền tảng (YouTube, Google Drive, Facebook) hoặc loại tệp (Word, PDF, TXT...) để hiển thị icon tương ứng. */
export function detectResourceIconKind({
  platform,
  sourceUrl,
  youtubeId,
  mimeType,
  fileName,
  fileType,
}: ResourceIconDetectInput): ResourceIconKind {
  if (platform === "YOUTUBE" || youtubeId) return "youtube";
  if (platform === "DRIVE") return "drive";
  if (platform === "FACEBOOK") return "facebook";

  if (sourceUrl) {
    const detected = detectLectureLinkPlatform(sourceUrl);
    if (detected === "YOUTUBE") return "youtube";
    if (detected === "DRIVE") return "drive";
    if (detected === "FACEBOOK") return "facebook";
  }

  const mime = (mimeType ?? "").trim().toLowerCase();
  if (mime === "application/pdf" || mime.includes("pdf")) return "pdf";
  if (mime === DOCX_MIME || mime === DOC_MIME || mime.includes("word")) return "word";
  if (mime === "text/plain") return "txt";
  if (mime === XLSX_MIME || mime === XLS_MIME || mime.includes("sheet") || mime.includes("excel")) return "xlsx";
  if (mime === PPTX_MIME || mime === PPT_MIME || mime.includes("presentation") || mime.includes("powerpoint")) return "pptx";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";

  const trimmedName = (fileName ?? "").trim();
  const dotIndex = trimmedName.lastIndexOf(".");
  const rawExt = dotIndex > 0 ? trimmedName.slice(dotIndex + 1).trim().toLowerCase() : "";
  const extFromName = /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : "";
  const normalizedType = (fileType ?? "").trim().toLowerCase();
  const candidate = extFromName || normalizedType;

  if (candidate === "pdf") return "pdf";
  if (candidate === "doc" || candidate === "docx" || candidate === "word") return "word";
  if (candidate === "txt" || candidate === "text" || candidate === "plain") return "txt";
  if (candidate === "xlsx" || candidate === "xls" || candidate === "csv") return "xlsx";
  if (candidate === "pptx" || candidate === "ppt" || candidate === "slide") return "pptx";
  if (/^(png|jpe?g|webp|gif|bmp|svg|image)$/.test(candidate)) return "image";
  if (/^(mp4|webm|mov|mkv|avi|video)$/.test(candidate)) return "video";
  if (/^(mp3|wav|m4a|aac|ogg|audio)$/.test(candidate)) return "audio";
  return "file";
}

/** Trả về nhãn tiếng Việt ngắn gọn mô tả nguồn bài giảng hoặc định dạng tài liệu. */
export function getResourceKindLabel(kind: ResourceIconKind): string {
  switch (kind) {
    case "youtube":
      return "YouTube";
    case "drive":
      return "Google Drive";
    case "facebook":
      return "Facebook";
    case "word":
      return "Word";
    case "pdf":
      return "PDF";
    case "txt":
      return "Văn bản TXT";
    case "xlsx":
      return "Excel";
    case "pptx":
      return "PowerPoint";
    case "image":
      return "Hình ảnh";
    case "video":
      return "Video";
    case "audio":
      return "Âm thanh";
    default:
      return "Tệp tài liệu";
  }
}

/** Chuẩn hóa mã định dạng ngắn gọn (pdf, docx, xlsx, pptx, txt, mp4...) từ tên tệp và MIME type, không để tràn chuỗi vnd.openxmlformats. */
export function resolveShortMaterialFormat(fileName?: string, mimeType?: string): string {
  const trimmedName = (fileName ?? "").trim();
  const dotIndex = trimmedName.lastIndexOf(".");
  const rawExt = dotIndex > 0 ? trimmedName.slice(dotIndex + 1).trim().toLowerCase() : "";
  if (/^[a-z0-9]{1,8}$/.test(rawExt)) {
    return rawExt;
  }

  const mime = (mimeType ?? "").trim().toLowerCase();
  if (mime.includes("wordprocessingml")) return "docx";
  if (mime === DOC_MIME || mime.includes("msword")) return "doc";
  if (mime.includes("spreadsheetml")) return "xlsx";
  if (mime === XLS_MIME || mime.includes("ms-excel") || mime.includes("excel")) return "xls";
  if (mime.includes("presentationml")) return "pptx";
  if (mime === PPT_MIME || mime.includes("ms-powerpoint") || mime.includes("powerpoint")) return "ppt";
  if (mime.includes("pdf")) return "pdf";
  if (mime === "text/plain") return "txt";
  if (mime === "text/csv") return "csv";
  if (mime === "text/markdown") return "md";
  if (mime === "text/uri-list") return "link";
  if (mime === "audio/mpeg") return "mp3";

  const subtype = mime.split("/").pop()?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (/^[a-z0-9]{1,8}$/.test(subtype)) {
    return subtype;
  }
  return "file";
}

/** Trả về nhãn viết tắt ngắn gọn an toàn dùng cho badge cạnh tiêu đề tài liệu. */
export function getResourceShortBadge(kind: ResourceIconKind, fileName?: string, fileType?: string): {
  label: string;
  badgeClass: string;
} {
  const trimmedName = (fileName ?? "").trim();
  const dotIndex = trimmedName.lastIndexOf(".");
  const rawExt = dotIndex > 0 ? trimmedName.slice(dotIndex + 1).trim().toLowerCase() : "";
  const ext = /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : undefined;
  const fallbackExt = (fileType ?? "").trim().toLowerCase();
  switch (kind) {
    case "youtube":
      return { label: "YouTube", badgeClass: "bg-red-600 text-white" };
    case "drive":
      return { label: "Drive", badgeClass: "bg-sky-600 text-white" };
    case "facebook":
      return { label: "Facebook", badgeClass: "bg-blue-600 text-white" };
    case "pdf":
      return { label: "PDF", badgeClass: "bg-rose-600 text-white" };
    case "word":
      return { label: ext === "doc" || fallbackExt === "doc" ? "DOC" : "DOCX", badgeClass: "bg-blue-600 text-white" };
    case "txt":
      return { label: "TXT", badgeClass: "bg-teal-700 text-white" };
    case "xlsx":
      return { label: ext === "xls" ? "XLS" : "XLSX", badgeClass: "bg-emerald-600 text-white" };
    case "pptx":
      return { label: ext === "ppt" ? "PPT" : "PPTX", badgeClass: "bg-amber-600 text-white" };
    case "image":
      return { label: ext && /^(png|jpe?g|webp|gif)$/i.test(ext) ? ext.toUpperCase() : "IMG", badgeClass: "bg-emerald-600 text-white" };
    case "video":
      return { label: "MP4", badgeClass: "bg-purple-600 text-white" };
    case "audio":
      return { label: "MP3", badgeClass: "bg-amber-600 text-white" };
    default:
      return { label: "FILE", badgeClass: "bg-slate-600 text-white" };
  }
}

interface ResourceSourceIconProps extends ResourceIconDetectInput {
  sizeClass?: string;
}

/** Hiển thị icon vector nhận diện trực quan theo nền tảng (YouTube, Google Drive, Facebook) hoặc định dạng tệp (Word, PDF, TXT...). */
export function ResourceSourceIcon({
  sizeClass = "size-9",
  ...detectInput
}: ResourceSourceIconProps) {
  const kind = detectResourceIconKind(detectInput);
  const label = getResourceKindLabel(kind);

  if (kind === "youtube") {
    return (
      <span
        data-icon-kind="youtube"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200/80 dark:border-red-900/60 flex items-center justify-center shrink-0 shadow-2xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4.2" fill="#FF0000" />
          <path d="M10 9.1L15.6 12L10 14.9V9.1Z" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (kind === "drive") {
    return (
      <span
        data-icon-kind="drive"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" aria-hidden="true">
          <path d="M8.5 4H15.5L21 13.5H14L8.5 4Z" fill="#FFC107" />
          <path d="M3 13.5L8.5 4L12 10L6.5 19.5L3 13.5Z" fill="#0F9D58" />
          <path d="M6.5 19.5L10 13.5H21L17.5 19.5H6.5Z" fill="#4285F4" />
        </svg>
      </span>
    );
  }

  if (kind === "facebook") {
    return (
      <span
        data-icon-kind="facebook"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900/60 flex items-center justify-center shrink-0 shadow-2xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#1877F2" />
          <path
            d="M15.3 13.2L15.8 10.2H12.9V8.3C12.9 7.4 13.3 6.6 14.7 6.6H16V4.1C16 4.1 14.8 3.9 13.6 3.9C11.1 3.9 9.5 5.4 9.5 8.1V10.2H6.9V13.2H9.5V20.5H12.9V13.2H15.3Z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
    );
  }

  if (kind === "word") {
    return (
      <span
        data-icon-kind="word"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" aria-hidden="true">
          <path
            d="M5 3.5A1.5 1.5 0 0 1 6.5 2H14l5 5v13.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17Z"
            fill="rgba(255,255,255,0.16)"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <text
            x="12"
            y="16.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9.2"
            fontWeight="800"
            fontFamily="Arial, sans-serif"
          >
            W
          </text>
        </svg>
      </span>
    );
  }

  if (kind === "pdf") {
    return (
      <span
        data-icon-kind="pdf"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[78%] h-[78%]" aria-hidden="true">
          <path
            d="M5 3.5A1.5 1.5 0 0 1 6.5 2H14l5 5v13.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17Z"
            fill="rgba(255,255,255,0.16)"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <rect x="3.5" y="10.5" width="17" height="7" rx="1.6" fill="#FFFFFF" />
          <text
            x="12"
            y="15.8"
            textAnchor="middle"
            fill="#E11D48"
            fontSize="5.4"
            fontWeight="900"
            fontFamily="Arial, sans-serif"
          >
            PDF
          </text>
        </svg>
      </span>
    );
  }

  if (kind === "txt") {
    return (
      <span
        data-icon-kind="txt"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[76%] h-[76%]" aria-hidden="true">
          <path
            d="M5 3.5A1.5 1.5 0 0 1 6.5 2H14l5 5v13.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17Z"
            fill="rgba(255,255,255,0.14)"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <line x1="8" y1="8.2" x2="15" y2="8.2" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="4" y="11" width="16" height="6.8" rx="1.6" fill="#FFFFFF" />
          <text
            x="12"
            y="16.1"
            textAnchor="middle"
            fill="#0F766E"
            fontSize="5.3"
            fontWeight="900"
            fontFamily="Arial, sans-serif"
          >
            TXT
          </text>
        </svg>
      </span>
    );
  }

  if (kind === "xlsx") {
    return (
      <span
        data-icon-kind="xlsx"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[74%] h-[74%]" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="2.5" fill="rgba(255,255,255,0.15)" stroke="#FFFFFF" strokeWidth="1.4" />
          <line x1="4" y1="10" x2="20" y2="10" stroke="#FFFFFF" strokeWidth="1.3" />
          <line x1="4" y1="15" x2="20" y2="15" stroke="#FFFFFF" strokeWidth="1.3" />
          <line x1="10.5" y1="4" x2="10.5" y2="20" stroke="#FFFFFF" strokeWidth="1.3" />
        </svg>
      </span>
    );
  }

  if (kind === "pptx") {
    return (
      <span
        data-icon-kind="pptx"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[76%] h-[76%]" aria-hidden="true">
          <rect x="3.5" y="4.5" width="17" height="12.5" rx="2" fill="rgba(255,255,255,0.16)" stroke="#FFFFFF" strokeWidth="1.4" />
          <line x1="12" y1="17" x2="12" y2="20.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="8" y1="20.5" x2="16" y2="20.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <text x="12" y="12.8" textAnchor="middle" fill="#FFFFFF" fontSize="5.4" fontWeight="900" fontFamily="Arial, sans-serif">
            PPT
          </text>
        </svg>
      </span>
    );
  }

  if (kind === "image") {
    return (
      <span
        data-icon-kind="image"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="#FFFFFF" strokeWidth="1.7" />
          <circle cx="8.5" cy="9.5" r="1.6" fill="#FFFFFF" />
          <path d="M5 17.5L10.5 12.2L14 15.5L16.5 13.2L19.5 17.5H5Z" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (kind === "video") {
    return (
      <span
        data-icon-kind="video"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2.8" fill="rgba(255,255,255,0.16)" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M10 9L15.5 12L10 15V9Z" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (kind === "audio") {
    return (
      <span
        data-icon-kind="audio"
        aria-label={label}
        title={label}
        className={`${sizeClass} rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className="w-[66%] h-[66%]" aria-hidden="true">
          <path
            d="M9 17.5A2.5 2.5 0 1 1 6.5 15 2.5 2.5 0 0 1 9 17.5Zm9-2A2.5 2.5 0 1 1 15.5 13 2.5 2.5 0 0 1 18 15.5ZM9 15V6.5L18 5v8"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      data-icon-kind="file"
      aria-label={label}
      title={label}
      className={`${sizeClass} rounded-xl bg-slate-600 text-white flex items-center justify-center shrink-0 shadow-xs`}
    >
      <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" aria-hidden="true">
        <path
          d="M5 3.5A1.5 1.5 0 0 1 6.5 2H14l5 5v13.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17Z"
          fill="rgba(255,255,255,0.16)"
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
        <line x1="8" y1="11.5" x2="16" y2="11.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="8" y1="15" x2="14" y2="15" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </span>
  );
}
