"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { apiRequest, publicApiUrl } from "@/lib/api-client";
import { getLectureYoutubeId } from "@/lib/lecture-links";
import { useApp } from "@/providers/app-provider";
import type { RoleCode } from "@wind-of-fall/contracts";
import {
  detectResourceIconKind,
  getResourceShortBadge,
  ResourceSourceIcon,
} from "@/shared/ui/resource-source-icon";

const videoThumbnailCache = new Map<string, string>();
const inFlightThumbnailTasks = new Map<string, Promise<string | null>>();

/** Kiểm tra bài giảng có phải tệp video nội bộ (MP4/WebM/MOV) có thể dựng khung xem trước hay không. */
function isUploadedVideoLecture(params: {
  sourceType?: "LINK" | "FILE";
  mimeType?: string;
  fileType?: string;
  fileName?: string;
  sourceUrl?: string;
}): boolean {
  if (params.sourceType === "LINK" || params.sourceUrl) return false;
  const mime = (params.mimeType ?? "").toLowerCase();
  const ft = (params.fileType ?? "").toLowerCase();
  const name = (params.fileName ?? "").toLowerCase();
  return (
    mime.startsWith("video/") ||
    ft === "mp4" ||
    ft === "webm" ||
    /\.(mp4|webm|mov|m4v)$/.test(name)
  );
}

/** Tải tệp video có chữ ký quyền, trích một khung hình đại diện ở giây 1.2 thành ảnh JPEG nhẹ và giải phóng blob ngay. */
async function captureVideoThumbnail(
  materialId: string,
  roleCode: RoleCode,
): Promise<string | null> {
  const cacheKey = `${roleCode}:${materialId}`;
  const cached = videoThumbnailCache.get(cacheKey);
  if (cached) return cached;

  const existingTask = inFlightThumbnailTasks.get(cacheKey);
  if (existingTask) return existingTask;

  const task = (async (): Promise<string | null> => {
    let objectUrl = "";
    try {
      const access = await apiRequest<{ url: string }>(
        `/materials/${encodeURIComponent(materialId)}/access?action=PREVIEW`,
        { roleCode },
      );
      if (!access?.url) return null;
      const response = await fetch(publicApiUrl(access.url), {
        credentials: "include",
        cache: "no-store",
        headers: { "x-role-code": roleCode },
      });
      if (!response.ok) return null;
      const blob = await response.blob();
      if (!blob.type.startsWith("video/")) return null;
      objectUrl = URL.createObjectURL(blob);

      const dataUrl = await new Promise<string | null>((resolve) => {
        const video = document.createElement("video");
        let settled = false;
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          video.pause();
          video.removeAttribute("src");
          video.load();
          resolve(value);
        };
        const timeout = window.setTimeout(() => finish(null), 8_000);

        video.muted = true;
        video.playsInline = true;
        video.preload = "auto";
        video.src = objectUrl;

        video.onloadedmetadata = () => {
          const targetTime = Number.isFinite(video.duration) && video.duration > 1.5
            ? Math.min(1.2, video.duration * 0.15)
            : 0.1;
          try {
            video.currentTime = targetTime;
          } catch {
            // Giữ khung đầu tiên nếu trình duyệt chưa cho seek.
          }
        };

        video.onseeked = () => {
          window.clearTimeout(timeout);
          try {
            const width = 320;
            const height = 180;
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              finish(null);
              return;
            }
            ctx.drawImage(video, 0, 0, width, height);
            finish(canvas.toDataURL("image/jpeg", 0.78));
          } catch {
            finish(null);
          }
        };

        video.onerror = () => {
          window.clearTimeout(timeout);
          finish(null);
        };
      });

      if (dataUrl) {
        videoThumbnailCache.set(cacheKey, dataUrl);
      }
      return dataUrl;
    } catch {
      return null;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      inFlightThumbnailTasks.delete(cacheKey);
    }
  })();

  inFlightThumbnailTasks.set(cacheKey, task);
  return task;
}

export interface LectureThumbnailPreviewProps {
  materialId: string;
  title: string;
  sourceType?: "LINK" | "FILE";
  platform?: "YOUTUBE" | "FACEBOOK" | "DRIVE" | "DIRECT" | "INVALID";
  sourceUrl?: string;
  youtubeId?: string;
  fileName?: string;
  mimeType?: string;
  fileType?: string;
  size?: "sm" | "lg";
  onClick?: () => void;
}

/** Hiển thị khung xem trước tỷ lệ 16:9 cho từng bài giảng (ảnh YouTube, khung hình MP4 thực hoặc thẻ định dạng). */
export function LectureThumbnailPreview({
  materialId,
  title,
  sourceType,
  platform,
  sourceUrl,
  youtubeId,
  fileName,
  mimeType,
  fileType,
  size = "sm",
  onClick,
}: LectureThumbnailPreviewProps) {
  const { session } = useApp();
  const roleCode = session?.roleCode ?? "LEARNER";
  const containerRef = useRef<HTMLDivElement | null>(null);

  const resolvedYoutubeId = youtubeId || (sourceUrl ? getLectureYoutubeId(sourceUrl) ?? undefined : undefined);
  const isVideoFile = isUploadedVideoLecture({
    sourceType,
    mimeType,
    fileType,
    fileName: fileName || title,
    sourceUrl,
  });

  const [inView, setInView] = useState(size === "lg");
  const [ytFailed, setYtFailed] = useState(false);
  const [videoThumb, setVideoThumb] = useState<string | null>(() =>
    videoThumbnailCache.get(`${roleCode}:${materialId}`) ?? null,
  );

  useEffect(() => {
    if (size === "lg" || inView || !isVideoFile) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView, isVideoFile, size]);

  useEffect(() => {
    setYtFailed(false);
    const cached = videoThumbnailCache.get(`${roleCode}:${materialId}`) ?? null;
    setVideoThumb(cached);
    if (!isVideoFile || !inView || cached || !materialId) return;
    let cancelled = false;
    void captureVideoThumbnail(materialId, roleCode).then((result) => {
      if (!cancelled && result) setVideoThumb(result);
    });
    return () => {
      cancelled = true;
    };
  }, [inView, isVideoFile, materialId, roleCode]);

  const iconKind = detectResourceIconKind({
    platform,
    sourceUrl,
    youtubeId: resolvedYoutubeId,
    fileName: fileName || title,
    mimeType,
    fileType,
  });
  const shortBadge = getResourceShortBadge(iconKind, fileName || title, fileType);
  const showPlayOverlay = Boolean(resolvedYoutubeId) || isVideoFile;

  const imageSrc = resolvedYoutubeId && !ytFailed
    ? `https://i.ytimg.com/vi/${resolvedYoutubeId}/hqdefault.jpg`
    : videoThumb;

  const wrapperClass =
    size === "lg"
      ? "group relative w-full aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 select-none"
      : "group relative w-20 h-11 sm:w-24 sm:h-[54px] shrink-0 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/90 select-none";

  const content = (
    <div ref={containerRef} className={`${wrapperClass} ${onClick ? "cursor-pointer" : ""}`}>
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={title}
          loading="lazy"
          onError={() => {
            if (resolvedYoutubeId) setYtFailed(true);
            else setVideoThumb(null);
          }}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-sky-50/70 dark:from-slate-900 dark:via-slate-800 dark:to-sky-950/50">
          <ResourceSourceIcon
            platform={platform}
            sourceUrl={sourceUrl}
            youtubeId={resolvedYoutubeId}
            fileName={fileName || title}
            mimeType={mimeType}
            fileType={fileType}
            sizeClass={size === "lg" ? "size-12" : "size-6"}
          />
        </div>
      )}

      {showPlayOverlay && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 flex items-center justify-center ${
            imageSrc ? "bg-slate-950/20 group-hover:bg-slate-950/35" : ""
          } transition-colors`}
        >
          <span
            className={`grid place-items-center rounded-full bg-slate-950/70 text-white shadow-sm backdrop-blur-[1px] transition-transform duration-150 group-hover:scale-105 ${
              size === "lg" ? "size-11" : "size-6"
            }`}
          >
            <Play
              size={size === "lg" ? 18 : 11}
              className="fill-current translate-x-[0.5px]"
            />
          </span>
        </span>
      )}

      <span
        className={`pointer-events-none absolute bottom-1 right-1 rounded px-1 py-0.5 font-bold uppercase leading-none tracking-tight ${
          imageSrc
            ? "bg-slate-950/75 text-white"
            : "bg-slate-800/80 text-white dark:bg-slate-950/80"
        } ${size === "lg" ? "text-[10px]" : "text-[9px]"}`}
      >
        {shortBadge.label}
      </span>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Xem bài giảng ${title}`}
        className="block w-full text-left"
      >
        {content}
      </button>
    );
  }

  return content;
}
