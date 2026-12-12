"use client";

import { memo, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, Search } from "lucide-react";
import type { DirectoryUser } from "@/lib/learning-types";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { inputClass } from "@/shared/ui/ui";

export interface InstructorRoleEntry {
  instructorId: string;
  role?: string;
  displayName?: string;
  email?: string | null;
  avatarUrl?: string;
}

export interface InstructorMembersTabProps {
  currentUserId?: string;
  instructorName: string;
  instructorEmail: string | null | undefined;
  instructors?: InstructorRoleEntry[];
  learners: DirectoryUser[];
}

/** Tab Thành viên hợp nhất cả giảng viên phụ trách, đồng giảng viên và danh sách học sinh trong một bảng phẳng. */
export const InstructorMembersTab = memo(function InstructorMembersTab({
  currentUserId,
  instructorName,
  instructorEmail,
  instructors = [],
  learners,
}: InstructorMembersTabProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");

  const coInstructors = useMemo(
    () => instructors.filter((ins) => ins.instructorId !== currentUserId),
    [currentUserId, instructors],
  );

  const filteredLearners = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return learners;
    return learners.filter(
      (learner) =>
        learner.displayName.toLowerCase().includes(query) ||
        (learner.email ?? "").toLowerCase().includes(query),
    );
  }, [learners, searchQuery]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
          Thành viên lớp học ({learners.length} học sinh)
        </h2>
        <div className="relative w-64 max-w-full">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Tìm học sinh theo tên/email..."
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
              <th className="px-3 py-2.5">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Liên hệ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {/* Giảng viên hiện tại */}
            <tr className="bg-sky-50/40 dark:bg-sky-950/20">
              <td className="px-3 py-3 font-semibold flex items-center gap-2 text-slate-900 dark:text-slate-100">
                <UserAvatar name={instructorName} className="size-6 text-[10px]" />
                <span>{instructorName}</span>
              </td>
              <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{instructorEmail || "—"}</td>
              <td className="px-3 py-3">
                <span className="rounded bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 text-sky-700 dark:text-sky-300 font-semibold text-[11px]">
                  Giảng viên chính
                </span>
              </td>
              <td className="px-3 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">Phụ trách</td>
              <td className="px-3 py-3 text-right text-slate-400">—</td>
            </tr>

            {/* Đồng giáo viên / trợ giảng */}
            {coInstructors.map((ins) => (
              <tr key={ins.instructorId} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                <td className="px-3 py-3 font-semibold flex items-center gap-2 text-slate-900 dark:text-slate-100">
                  <UserAvatar
                    avatarUrl={ins.avatarUrl}
                    name={ins.displayName || "Đồng giáo viên"}
                    className="size-6 text-[10px]"
                  />
                  <span>{ins.displayName || "Đồng giáo viên"}</span>
                </td>
                <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{ins.email || "—"}</td>
                <td className="px-3 py-3">
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                    {ins.role === "ASSISTANT" ? "Trợ giảng" : "Đồng giáo viên"}
                  </span>
                </td>
                <td className="px-3 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">Phụ trách</td>
                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => router.push(`/messages?userId=${encodeURIComponent(ins.instructorId)}`)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold transition-colors cursor-pointer"
                    title={`Nhắn tin với ${ins.displayName || "Đồng giáo viên"}`}
                  >
                    <MessageCircle size={14} />
                    <span>Nhắn tin</span>
                  </button>
                </td>
              </tr>
            ))}

            {/* Học sinh */}
            {filteredLearners.map((learner) => (
              <tr key={learner.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                <td className="px-3 py-3 font-medium flex items-center gap-2 text-slate-900 dark:text-slate-100">
                  <UserAvatar name={learner.displayName} className="size-6 text-[10px]" />
                  <span>{learner.displayName}</span>
                </td>
                <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{learner.email || "—"}</td>
                <td className="px-3 py-3 text-slate-600 dark:text-slate-400">Học sinh</td>
                <td className="px-3 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">Đang học</td>
                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => router.push(`/messages?userId=${encodeURIComponent(learner.id)}`)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold transition-colors cursor-pointer"
                    title={`Nhắn tin với ${learner.displayName}`}
                  >
                    <MessageCircle size={14} />
                    <span>Nhắn tin</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});
