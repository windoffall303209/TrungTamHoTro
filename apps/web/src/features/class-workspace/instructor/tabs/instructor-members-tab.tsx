"use client";

import { memo, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, MessageCircle, Search, Trash2, Upload, UserPlus } from "lucide-react";
import type { DirectoryUser } from "@/lib/learning-types";
import type { RemoveTarget } from "@/features/class-workspace/shared/class-detail.shared";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { Button, inputClass } from "@/shared/ui/ui";

export interface InstructorRoleEntry {
  instructorId: string;
  role?: string;
  displayName?: string;
  email?: string | null;
  avatarUrl?: string;
}

export interface ClassMemberAdminActions {
  canManage: boolean;
  onOpenAssignInstructor: () => void;
  onOpenEnrollLearner: () => void;
  onOpenBulkImport: () => void;
  onTransferPrimary: (target: { id: string; name: string }) => void;
  onRemoveMember: (target: RemoveTarget) => void;
}

export interface InstructorMembersTabProps {
  currentUserId?: string;
  isClassAdmin?: boolean;
  instructorName: string;
  instructorEmail: string | null | undefined;
  instructors?: InstructorRoleEntry[];
  learners: DirectoryUser[];
  adminActions?: ClassMemberAdminActions;
}

/** Tab Thành viên hợp nhất giảng viên, đồng giảng viên và học sinh trong một bảng phẳng, hỗ trợ thao tác quản trị cho Admin/Manager. */
export const InstructorMembersTab = memo(function InstructorMembersTab({
  currentUserId,
  isClassAdmin = false,
  instructorName,
  instructorEmail,
  instructors = [],
  learners,
  adminActions,
}: InstructorMembersTabProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");

  // Với Giáo viên, tách riêng bản thân (nếu là GV trong lớp) và đồng giảng viên; với Admin/Manager hiển thị toàn bộ danh sách GV của lớp.
  const showSelfAsInstructorRow = !isClassAdmin;
  const listedInstructors = useMemo(
    () =>
      showSelfAsInstructorRow
        ? instructors.filter((ins) => ins.instructorId !== currentUserId)
        : instructors,
    [currentUserId, instructors, showSelfAsInstructorRow],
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

  const canManage = Boolean(adminActions?.canManage);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
          Thành viên lớp học ({learners.length} học sinh)
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60 max-w-full">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Tìm học sinh theo tên/email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${inputClass} pl-9 pr-3 text-xs`}
            />
          </div>
          {canManage && adminActions && (
            <>
              <Button
                variant="secondary"
                className="min-h-8 h-8 px-2.5 text-xs"
                onClick={adminActions.onOpenAssignInstructor}
              >
                <UserPlus size={13} />
                <span>Phân công GV</span>
              </Button>
              <Button
                variant="secondary"
                className="min-h-8 h-8 px-2.5 text-xs"
                onClick={adminActions.onOpenBulkImport}
              >
                <Upload size={13} />
                <span>Nhập hàng loạt</span>
              </Button>
              <Button
                className="min-h-8 h-8 px-2.5 text-xs"
                onClick={adminActions.onOpenEnrollLearner}
              >
                <UserPlus size={13} />
                <span>Thêm học viên</span>
              </Button>
            </>
          )}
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
              <th className="px-3 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {showSelfAsInstructorRow && (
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
            )}

            {listedInstructors.map((ins) => {
              const isPrimary = ins.role === "PRIMARY";
              const displayName = ins.displayName || "Giảng viên";
              return (
                <tr
                  key={ins.instructorId}
                  className={isPrimary ? "bg-sky-50/40 dark:bg-sky-950/20" : "hover:bg-slate-50 dark:hover:bg-slate-900/40"}
                >
                  <td className="px-3 py-3 font-semibold flex items-center gap-2 text-slate-900 dark:text-slate-100">
                    <UserAvatar avatarUrl={ins.avatarUrl} name={displayName} className="size-6 text-[10px]" />
                    <span>{displayName}</span>
                  </td>
                  <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{ins.email || "—"}</td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded px-2 py-0.5 font-semibold text-[11px] ${
                        isPrimary
                          ? "bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {isPrimary ? "Giảng viên chính" : ins.role === "ASSISTANT" ? "Trợ giảng" : "Đồng giảng viên"}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">Phụ trách</td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {ins.instructorId !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => router.push(`/messages?userId=${encodeURIComponent(ins.instructorId)}`)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold transition-colors cursor-pointer"
                          title={`Nhắn tin với ${displayName}`}
                        >
                          <MessageCircle size={13} />
                          <span>Nhắn tin</span>
                        </button>
                      )}
                      {canManage && adminActions && !isPrimary && (
                        <button
                          type="button"
                          onClick={() => adminActions.onTransferPrimary({ id: ins.instructorId, name: displayName })}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                          title="Chuyển làm Giảng viên chính"
                        >
                          <ArrowLeftRight size={13} />
                          <span>GV chính</span>
                        </button>
                      )}
                      {canManage && adminActions && (
                        <button
                          type="button"
                          onClick={() =>
                            adminActions.onRemoveMember({
                              kind: "instructors",
                              id: ins.instructorId,
                              name: displayName,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition-colors cursor-pointer"
                          title={`Gỡ ${displayName} khỏi lớp`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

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
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => router.push(`/messages?userId=${encodeURIComponent(learner.id)}`)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold transition-colors cursor-pointer"
                      title={`Nhắn tin với ${learner.displayName}`}
                    >
                      <MessageCircle size={13} />
                      <span>Nhắn tin</span>
                    </button>
                    {canManage && adminActions && (
                      <button
                        type="button"
                        onClick={() =>
                          adminActions.onRemoveMember({
                            kind: "enrollments",
                            id: learner.id,
                            name: learner.displayName,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition-colors cursor-pointer"
                        title={`Gỡ ${learner.displayName} khỏi lớp`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});
