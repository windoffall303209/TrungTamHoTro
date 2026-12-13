import type { ReactNode } from "react";
import { formatVietnamDateTime } from "@/lib/date-time";
import { ResourceSourceIcon } from "@/shared/ui/resource-source-icon";

interface ClassMaterialRowProps {
  fileType: string;
  mimeType?: string;
  sourceUrl?: string;
  title: string;
  size?: string;
  uploadedAt: string;
  selected: boolean;
  onSelect: () => void;
  onDoubleClick?: () => void;
  titleBadge?: ReactNode;
  trailing?: ReactNode;
}

/** Hiển thị một hàng chọn học liệu dùng chung giữa giảng viên, học viên và quản lý. */
export function ClassMaterialRow({
  fileType,
  mimeType,
  sourceUrl,
  title,
  size,
  uploadedAt,
  selected,
  onSelect,
  onDoubleClick,
  titleBadge,
  trailing,
}: ClassMaterialRowProps) {
  return (
    <div
      onClick={onSelect}
      onDoubleClick={onDoubleClick}
      className={`flex items-center justify-between px-2.5 py-2.5 border-l-2 transition-colors cursor-pointer ${
        selected
          ? "border-l-sky-500 bg-sky-50/75 dark:bg-sky-950/35"
          : "border-l-transparent hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-3">
        <ResourceSourceIcon
          fileName={title}
          fileType={fileType}
          mimeType={mimeType}
          sourceUrl={sourceUrl}
          sizeClass="size-8"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          {titleBadge ? (
            <div className="flex items-center gap-2 min-w-0">
              <strong
                title={title}
                className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate"
              >
                {title}
              </strong>
              {titleBadge}
            </div>
          ) : (
            <strong
              title={title}
              className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block truncate"
            >
              {title}
            </strong>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {size ? `${size} · ` : ""}Tải lên {formatVietnamDateTime(uploadedAt)}
          </p>
        </div>
      </div>
      {trailing ? <div className="shrink-0 text-right">{trailing}</div> : null}
    </div>
  );
}
