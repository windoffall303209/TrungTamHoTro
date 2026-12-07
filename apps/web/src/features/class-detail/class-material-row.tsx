import type { ReactNode } from "react";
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
      className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
        selected
          ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-500 shadow-2xs"
          : "bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
        <ResourceSourceIcon
          fileName={title}
          fileType={fileType}
          mimeType={mimeType}
          sourceUrl={sourceUrl}
          sizeClass="size-9"
        />
        <div className="min-w-0 flex-1 space-y-1">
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
            {size ? `${size} · ` : ""}Tải lên {uploadedAt}
          </p>
        </div>
      </div>
      {trailing ? <div className="shrink-0 text-right">{trailing}</div> : null}
    </div>
  );
}
