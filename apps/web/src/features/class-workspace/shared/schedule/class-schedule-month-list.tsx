import { Ban, Pencil, Play, Radio, Square, Video } from "lucide-react";
import type { LiveSession } from "@/lib/learning-types";

export interface ClassScheduleMonthRow {
  id?: string;
  date: string;
  time: string;
  title: string;
  status: string;
  meetingUrl?: string;
  sessionStatus?: LiveSession["status"];
  isActionable?: boolean;
  waitingBeforeStart?: boolean;
  canEditOrCancel?: boolean;
  canTransition?: boolean;
}

// Xác định màu nhãn theo trạng thái diễn ra của buổi học.
function statusBadgeClassName(status: string): string {
  if (status === "Đang diễn ra") {
    return "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300";
  }
  if (status === "Hôm nay") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
  }
  if (status === "Đã diễn ra" || status === "Đã kết thúc") {
    return "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300";
  }
  if (status === "Đã hủy") {
    return "bg-slate-200 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400";
  }
  return "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300";
}

/** Hiển thị các buổi học ở chế độ tháng cho màn hình giảng viên và quản lý. */
export function ClassScheduleMonthList({
  rows,
  onJoin,
  onEdit,
  onCancel,
  onStart,
  onComplete,
}: {
  rows: ClassScheduleMonthRow[];
  onJoin: (row: ClassScheduleMonthRow) => void;
  onEdit?: (row: ClassScheduleMonthRow) => void;
  onCancel?: (row: ClassScheduleMonthRow) => void;
  onStart?: (row: ClassScheduleMonthRow) => void;
  onComplete?: (row: ClassScheduleMonthRow) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="border-t border-b border-slate-200 dark:border-slate-800 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Không có lịch học trong tháng này.
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
      {rows.map((row, index) => {
        const showJoin =
          row.isActionable !== false &&
          row.sessionStatus !== "CANCELLED" &&
          row.sessionStatus !== "COMPLETED";

        return (
          <div
            key={row.id ?? `${row.date}-${row.title}-${index}`}
            className="py-2.5 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 shrink-0 sm:w-44 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{row.date}</span>
                <span className="text-slate-400">·</span>
                <span>{row.time}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                <strong className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {row.title}
                </strong>
                <span
                  className={
                    "px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 " +
                    statusBadgeClassName(row.status)
                  }
                >
                  {row.status}
                </span>
                {row.meetingUrl ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                    <Video size={11} />
                    Meet
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {row.canTransition && row.sessionStatus === "SCHEDULED" && onStart ? (
                <button
                  type="button"
                  onClick={() => onStart(row)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Radio size={12} />
                  <span>Bắt đầu</span>
                </button>
              ) : null}
              {row.canTransition && row.sessionStatus === "LIVE" && onComplete ? (
                <button
                  type="button"
                  onClick={() => onComplete(row)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Square size={12} />
                  <span>Kết thúc</span>
                </button>
              ) : null}
              {row.canEditOrCancel && onEdit ? (
                <button
                  type="button"
                  onClick={() => onEdit(row)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Pencil size={12} />
                  <span>Sửa</span>
                </button>
              ) : null}
              {row.canEditOrCancel && onCancel ? (
                <button
                  type="button"
                  onClick={() => onCancel(row)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Ban size={12} />
                  <span>Hủy</span>
                </button>
              ) : null}
              {showJoin ? (
                <button
                  type="button"
                  onClick={() => onJoin(row)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play size={12} />
                  <span>Vào phòng</span>
                </button>
              ) : row.waitingBeforeStart ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold cursor-not-allowed"
                >
                  <span>Chưa tới giờ</span>
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
