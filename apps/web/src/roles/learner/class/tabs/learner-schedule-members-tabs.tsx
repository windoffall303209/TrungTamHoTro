"use client";

import { canLearnerJoinSession } from "@/features/class-detail/live-session-utils";
import type { LiveSession } from "@/lib/learning-types";
import { LayoutGrid, List, MessageCircle } from "lucide-react";

export interface LearnerScheduleTabProps {
  classTitle: string;
  locale: string;
  scheduleView: "week" | "month";
  classSessions: LiveSession[];
  onSetScheduleView: (view: "week" | "month") => void;
  onJoinSession: (session: LiveSession) => void;
}

/** Hiển thị lịch học trực tuyến dạng tuần (lưới) hoặc dạng tháng (danh sách) cho học viên. */
export function LearnerScheduleTab({
  classTitle,
  locale,
  scheduleView,
  classSessions,
  onSetScheduleView,
  onJoinSession,
}: LearnerScheduleTabProps) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Lịch học của {classTitle}
          </h3>
          <p className="text-xs text-slate-500">
            Theo dõi các ca học và thời khóa biểu của lớp học.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => onSetScheduleView("week")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              scheduleView === "week"
                ? "bg-white dark:bg-slate-900 text-blue-600"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <LayoutGrid size={14} />
            <span>Dạng tuần (Lưới)</span>
          </button>
          <button
            type="button"
            onClick={() => onSetScheduleView("month")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              scheduleView === "month"
                ? "bg-white dark:bg-slate-900 text-blue-600"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <List size={14} />
            <span>Dạng tháng (Danh sách)</span>
          </button>
        </div>
      </div>

      {classSessions.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">Lớp chưa có buổi học trực tuyến nào.</p>
      ) : scheduleView === "week" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2">
          {Array.from({ length: 7 }, (_, index) => {
            const day = new Date();
            day.setHours(0, 0, 0, 0);
            day.setDate(day.getDate() - ((day.getDay() + 6) % 7) + index);
            const daySessions = classSessions.filter(
              (entry) => new Date(entry.startsAt).toDateString() === day.toDateString(),
            );
            return (
              <div
                key={day.toISOString()}
                className="p-3 rounded-lg border bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 min-h-36"
              >
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-700 pb-2 mb-2">
                  <span className="text-xs font-bold">{day.toLocaleDateString(locale, { weekday: "long" })}</span>
                  <span className="text-[10px] text-slate-500">
                    {day.toLocaleDateString(locale, { day: "2-digit", month: "2-digit" })}
                  </span>
                </div>
                {daySessions.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic text-center pt-4">Không có lịch</p>
                ) : (
                  <div className="space-y-3">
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
                      return (
                        <div
                          key={entry.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5"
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
                          <p className="text-[10px] text-slate-500">
                            {new Date(entry.startsAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}{" "}
                            – {new Date(entry.endsAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                          </p>
                          {canLearnerJoinSession(entry) ? (
                            <button
                              type="button"
                              onClick={() => onJoinSession(entry)}
                              className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 px-2 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Vào phòng
                            </button>
                          ) : entry.status === "SCHEDULED" ? (
                            <button
                              type="button"
                              disabled
                              className="w-full rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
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

/** Hiển thị danh sách giảng viên và học viên trong lớp kèm nút nhắn tin trực tiếp 1-1. */
export function LearnerMembersTab({
  membersList,
  onOpenChat,
}: LearnerMembersTabProps) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-4">
      <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Thành viên lớp ({membersList.length})
        </h3>
        <p className="text-xs text-slate-500">
          Danh sách giáo viên phụ trách và học sinh trong lớp. Nhấn nút Nhắn tin để trò chuyện trực tiếp.
        </p>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {membersList.map((member) => (
          <div
            key={member.id}
            className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`size-10 rounded-full grid place-items-center text-xs font-bold text-white shrink-0 ${
                  member.isTeacher
                    ? "bg-gradient-to-tr from-purple-600 to-indigo-600"
                    : "bg-gradient-to-tr from-blue-600 to-cyan-500"
                }`}
              >
                {member.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {member.name}
                  </strong>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      member.isTeacher
                        ? "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {member.role}
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate">{member.email}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenChat(member)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer shrink-0"
              title={`Nhắn tin với ${member.name}`}
            >
              <MessageCircle size={14} />
              <span className="hidden sm:inline">Nhắn tin</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
