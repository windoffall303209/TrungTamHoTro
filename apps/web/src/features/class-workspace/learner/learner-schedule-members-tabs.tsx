"use client";

import { useMemo, useState } from "react";
import { canLearnerJoinSession } from "@/features/class-workspace/shared/schedule/live-session-utils";
import type { LiveSession } from "@/lib/learning-types";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { inputClass } from "@/shared/ui/ui";
import { ChevronLeft, ChevronRight, LayoutGrid, List, MessageCircle, Search } from "lucide-react";

export interface LearnerScheduleTabProps {
  classTitle?: string;
  locale: string;
  scheduleView: "week" | "month";
  classSessions: LiveSession[];
  onSetScheduleView: (view: "week" | "month") => void;
  onJoinSession: (session: LiveSession) => void;
}

/** Tính ngày thứ Hai đầu tuần chứa mốc ngày đầu vào. */
function getMondayOfWeek(source: Date): Date {
  const date = new Date(source);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

/** Hiển thị lịch học trực tuyến dạng tuần (lưới phẳng) hoặc dạng tháng (danh sách) đồng bộ với giao diện giảng viên. */
export function LearnerScheduleTab({
  locale,
  scheduleView,
  classSessions,
  onSetScheduleView,
  onJoinSession,
}: LearnerScheduleTabProps) {
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  const currentMonday = useMemo(() => getMondayOfWeek(currentDate), [currentDate]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const day = new Date(currentMonday);
        day.setDate(currentMonday.getDate() + index);
        return day;
      }),
    [currentMonday],
  );

  const periodLabel = useMemo(() => {
    if (scheduleView === "week") {
      const sunday = weekDays[6] ?? currentMonday;
      const fmt = (d: Date) =>
        `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
      return `Tuần ${fmt(currentMonday)} - ${fmt(sunday)}, ${currentMonday.getFullYear()}`;
    }
    return `Tháng ${currentDate.getMonth() + 1}, ${currentDate.getFullYear()}`;
  }, [currentDate, currentMonday, scheduleView, weekDays]);

  const shiftPeriod = (direction: -1 | 1) => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (scheduleView === "week") {
        next.setDate(next.getDate() + direction * 7);
      } else {
        next.setMonth(next.getMonth() + direction);
      }
      return next;
    });
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => onSetScheduleView("week")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
              scheduleView === "week"
                ? "bg-sky-600 text-white"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <LayoutGrid size={13} />
            <span>Tuần</span>
          </button>
          <button
            type="button"
            onClick={() => onSetScheduleView("month")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
              scheduleView === "month"
                ? "bg-sky-600 text-white"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <List size={13} />
            <span>Tháng</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Thời gian trước"
            className="size-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 px-2 min-w-36 text-center tabular-nums">
            {periodLabel}
          </span>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Thời gian sau"
            className="size-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date())}
            className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            Hôm nay
          </button>
        </div>
      </div>

      {classSessions.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">Lớp chưa có buổi học trực tuyến nào.</p>
      ) : scheduleView === "week" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 border-t border-l border-slate-300 dark:border-slate-700">
          {weekDays.map((day) => {
            const isToday = day.toDateString() === today.toDateString();
            const daySessions = classSessions.filter(
              (entry) => new Date(entry.startsAt).toDateString() === day.toDateString(),
            );
            return (
              <div
                key={day.toISOString()}
                className={`border-r border-b border-slate-300 dark:border-slate-700 flex flex-col min-h-44 ${
                  isToday
                    ? "bg-sky-50/40 dark:bg-sky-950/20"
                    : "bg-white dark:bg-slate-950/30"
                }`}
              >
                <div
                  className={`flex items-center justify-between px-2.5 py-2 border-b border-slate-300 dark:border-slate-700 ${
                    isToday
                      ? "bg-sky-100/60 dark:bg-sky-950/50"
                      : "bg-slate-50/80 dark:bg-slate-900/60"
                  }`}
                >
                  <span
                    className={`text-xs font-bold ${
                      isToday
                        ? "text-sky-700 dark:text-sky-300"
                        : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {day.toLocaleDateString(locale, { weekday: "short" })}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {day.toLocaleDateString(locale, { day: "2-digit", month: "2-digit" })}
                  </span>
                </div>
                {daySessions.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 italic text-center py-8 px-2">
                    Không có lịch học
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-700">
                    {daySessions.map((entry) => {
                      const statusText =
                        entry.status === "CANCELLED"
                          ? "Đã hủy"
                          : entry.status === "COMPLETED"
                            ? "Đã kết thúc"
                            : entry.status === "LIVE"
                              ? "Đang diễn ra"
                              : new Date(entry.startsAt) < new Date()
                                ? "Đã kết thúc"
                                : "Sắp diễn ra";
                      const accentClass =
                        entry.status === "LIVE"
                          ? "border-l-rose-500"
                          : entry.status === "SCHEDULED"
                            ? "border-l-sky-600"
                            : "border-l-slate-300 dark:border-l-slate-600";
                      return (
                        <div
                          key={entry.id}
                          className={`p-2.5 border-l-2 ${accentClass} space-y-1.5`}
                        >
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              entry.status === "LIVE"
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                                : entry.status === "COMPLETED"
                                  ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  : entry.status === "CANCELLED"
                                    ? "bg-slate-200 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400"
                                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            }`}
                          >
                            {statusText}
                          </span>
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{entry.title}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {new Date(entry.startsAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}{" "}
                            – {new Date(entry.endsAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                          </p>
                          {canLearnerJoinSession(entry) ? (
                            <button
                              type="button"
                              onClick={() => onJoinSession(entry)}
                              className="w-full rounded-md bg-sky-600 hover:bg-sky-700 px-2 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Vào phòng
                            </button>
                          ) : entry.status === "SCHEDULED" ? (
                            <button
                              type="button"
                              disabled
                              className="w-full rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
                            >
                              Chưa tới giờ
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
          {[...classSessions]
            .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
            .map((entry) => {
              const startObj = new Date(entry.startsAt);
              const endObj = new Date(entry.endsAt);
              const statusText =
                entry.status === "CANCELLED"
                  ? "Đã hủy"
                  : entry.status === "COMPLETED"
                    ? "Đã kết thúc"
                    : entry.status === "LIVE"
                      ? "Đang diễn ra"
                      : startObj < new Date()
                        ? "Đã kết thúc"
                        : "Sắp diễn ra";
              return (
                <div
                  key={entry.id}
                  className="py-2.5 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 shrink-0 sm:w-44 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {startObj.toLocaleDateString(locale)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>
                        {startObj.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                        –
                        {endObj.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                      <strong className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {entry.title}
                      </strong>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          entry.status === "LIVE"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                            : entry.status === "COMPLETED"
                              ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              : entry.status === "CANCELLED"
                                ? "bg-slate-200 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400"
                                : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>
                  </div>
                  {canLearnerJoinSession(entry) ? (
                    <button
                      type="button"
                      onClick={() => onJoinSession(entry)}
                      className="rounded-lg bg-sky-600 hover:bg-sky-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer shrink-0"
                    >
                      Vào phòng
                    </button>
                  ) : entry.status === "SCHEDULED" ? (
                    <button
                      type="button"
                      disabled
                      className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed shrink-0"
                    >
                      Chưa tới giờ
                    </button>
                  ) : null}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

export interface LearnerMemberEntry {
  id: string;
  name: string;
  role: string;
  email?: string | null;
  isTeacher: boolean;
}

export interface LearnerMembersTabProps {
  membersList: LearnerMemberEntry[];
  onOpenChat: (member: { id: string; name: string; role: string }) => void;
}

/** Hiển thị danh sách thành viên lớp dạng bảng phẳng đồng bộ 100% với giao diện giảng viên. */
export function LearnerMembersTab({
  membersList,
  onOpenChat,
}: LearnerMembersTabProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredMembers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return membersList;
    return membersList.filter(
      (member) =>
        member.name.toLowerCase().includes(query) ||
        (member.email ?? "").toLowerCase().includes(query),
    );
  }, [membersList, searchQuery]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
          Thành viên lớp học ({membersList.length})
        </h2>
        <div className="relative w-64 max-w-full">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Tìm thành viên theo tên/email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`${inputClass} pl-9 pr-3 text-xs`}
          />
        </div>
      </div>

      <div className="overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-bold text-[11px]">
            <tr>
              <th className="px-3 py-2.5">Họ và tên</th>
              <th className="px-3 py-2.5">Email</th>
              <th className="px-3 py-2.5">Vai trò</th>
              <th className="px-3 py-2.5 text-right">Liên hệ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredMembers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">
                  Không tìm thấy thành viên nào phù hợp.
                </td>
              </tr>
            ) : (
              filteredMembers.map((member) => (
                <tr
                  key={member.id}
                  className={
                    member.isTeacher
                      ? "bg-sky-50/40 dark:bg-sky-950/20"
                      : "hover:bg-slate-50 dark:hover:bg-slate-900/40"
                  }
                >
                  <td className="px-3 py-3 font-semibold flex items-center gap-2 text-slate-900 dark:text-slate-100">
                    <UserAvatar name={member.name} className="size-6 text-[10px]" />
                    <span>{member.name}</span>
                  </td>
                  <td className="px-3 py-3 text-slate-500 dark:text-slate-400">
                    {member.email || "—"}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded px-2 py-0.5 font-semibold text-[11px] ${
                        member.isTeacher
                          ? "bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {member.role}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenChat(member)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold transition-colors cursor-pointer"
                      title={`Nhắn tin với ${member.name}`}
                    >
                      <MessageCircle size={13} />
                      <span className="hidden sm:inline">Nhắn tin</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
