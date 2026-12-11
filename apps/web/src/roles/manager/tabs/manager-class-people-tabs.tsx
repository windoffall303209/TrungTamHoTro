"use client";

import { MessageCircle, Repeat2, Trash2, Upload, UserPlus, Users } from "lucide-react";
import { activeLocale } from "@/i18n/runtime";
import type { ClassRoster, Course, LearningClass } from "@/lib/learning-types";
import { Button, Pagination, StatusBadge, type usePagination } from "@/shared/ui/ui";
import { UserAvatar } from "@/shared/ui/user-avatar";
import type { RemoveTarget } from "@/features/class-detail/class-detail.shared";

export interface ManagerInstructorItem {
  instructorId: string;
  role?: string;
  displayName?: string;
  email?: string | null;
  avatarUrl?: string;
}

export interface ManagerOverviewTabProps {
  item: LearningClass;
  currentClass: LearningClass;
  course: Course | null;
  classGradeLabel: string;
  classSubject?: string;
}

/** Hiển thị tab Tổng quan lớp học cho quản lý trung tâm. */
export function ManagerOverviewTab({
  item,
  currentClass,
  course,
  classGradeLabel,
  classSubject,
}: ManagerOverviewTabProps) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
          Tổng quan lớp học
        </h2>
        <p className="text-xs text-slate-500">
          Thông tin định danh và thông số cơ bản của lớp học.
        </p>
      </div>

      <div className="space-y-1 text-xs divide-y divide-slate-100 dark:divide-slate-800/80">
        <div className="flex items-baseline gap-3 py-2">
          <span className="w-28 sm:w-32 shrink-0 font-medium text-slate-500 dark:text-slate-400">
            Mã lớp:
          </span>
          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
            {item.code}
          </span>
        </div>

        <div className="flex items-baseline gap-3 py-2">
          <span className="w-28 sm:w-32 shrink-0 font-medium text-slate-500 dark:text-slate-400">
            Tên lớp:
          </span>
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {currentClass.name}
          </span>
        </div>

        <div className="flex items-baseline gap-3 py-2">
          <span className="w-28 sm:w-32 shrink-0 font-medium text-slate-500 dark:text-slate-400">
            Khối lớp:
          </span>
          <span className="font-bold text-purple-600 dark:text-purple-400">
            {classGradeLabel || "Chưa xác định"}
          </span>
        </div>

        <div className="flex items-baseline gap-3 py-2">
          <span className="w-28 sm:w-32 shrink-0 font-medium text-slate-500 dark:text-slate-400">
            Môn học:
          </span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400">
            {classSubject ? `Môn ${classSubject}` : course?.name || "Chưa xác định"}
          </span>
        </div>

        <div className="flex items-baseline gap-3 py-2">
          <span className="w-28 sm:w-32 shrink-0 font-medium text-slate-500 dark:text-slate-400">
            Sức chứa:
          </span>
          <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {currentClass.capacity ?? 40} học viên
          </span>
        </div>

        <div className="flex items-baseline gap-3 py-2">
          <span className="w-28 sm:w-32 shrink-0 font-medium text-slate-500 dark:text-slate-400">
            Mô tả:
          </span>
          <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {("description" in currentClass && typeof currentClass.description === "string"
              ? currentClass.description.trim()
              : "") || "Chưa có mô tả cho lớp học này."}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface ManagerInstructorsTabProps {
  instructors: ManagerInstructorItem[];
  onOpenAssignModal: () => void;
  onSelectTransferTarget: (target: { id: string; name: string }) => void;
  onOpenChatWithMember: (member: { id: string; name: string; role: "LEARNER" | "INSTRUCTOR" }) => void;
  onSelectRemoveTarget: (target: RemoveTarget) => void;
}

/** Hiển thị danh sách giảng viên phụ trách của lớp kèm thao tác bổ nhiệm, nhắn tin và gỡ phân công. */
export function ManagerInstructorsTab({
  instructors,
  onOpenAssignModal,
  onSelectTransferTarget,
  onOpenChatWithMember,
  onSelectRemoveTarget,
}: ManagerInstructorsTabProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Giảng viên phụ trách
            </h3>
            <p className="text-xs text-slate-400">
              Danh sách giảng viên phụ trách và quản lý chuyên môn của lớp học.
            </p>
          </div>
          <Button onClick={onOpenAssignModal} className="text-xs">
            <UserPlus size={15} />
            <span>Phân công giảng viên</span>
          </Button>
        </div>

        {instructors.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Chưa có giảng viên nào được phân công vào lớp này.
          </div>
        ) : (
          <div className="space-y-2.5">
            {instructors.map((ins) => {
              const isPrimary = ins.role === "PRIMARY";
              return (
                <div
                  key={ins.instructorId}
                  className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:border-blue-300 dark:hover:border-blue-700 transition-all gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      avatarUrl={ins.avatarUrl}
                      name={ins.displayName || "GV"}
                      className="size-9 rounded-full shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {ins.displayName || "Giảng viên"}
                        </strong>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isPrimary
                              ? "bg-blue-600 text-white"
                              : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          Giảng viên{isPrimary ? " chính" : ""}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {ins.email || "giangvien@wind.edu.vn"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isPrimary ? (
                      <button
                        type="button"
                        title="Bổ nhiệm làm GV chính"
                        onClick={() =>
                          onSelectTransferTarget({
                            id: ins.instructorId,
                            name: ins.displayName || "Giảng viên",
                          })
                        }
                        className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                      >
                        <Repeat2 size={16} />
                      </button>
                    ) : (
                      <div className="w-8" />
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onOpenChatWithMember({
                          id: ins.instructorId,
                          name: ins.displayName || "Giảng viên",
                          role: "INSTRUCTOR",
                        })
                      }
                      className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                      title={`Nhắn tin với ${ins.displayName || "Giảng viên"}`}
                    >
                      <MessageCircle size={16} />
                    </button>

                    <button
                      type="button"
                      title="Gỡ giảng viên khỏi lớp"
                      onClick={() =>
                        onSelectRemoveTarget({
                          kind: "instructors",
                          id: ins.instructorId,
                          name: ins.displayName || "Giảng viên",
                        })
                      }
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export interface ManagerLearnersTabProps {
  activeEnrollments: ClassRoster["enrollments"];
  learnerPagination: ReturnType<typeof usePagination<ClassRoster["enrollments"][number]>>;
  onOpenBulkModal: () => void;
  onOpenEnrollModal: () => void;
  onOpenChatWithMember: (member: { id: string; name: string; role: "LEARNER" | "INSTRUCTOR" }) => void;
  onSelectRemoveTarget: (target: RemoveTarget) => void;
}

/** Hiển thị danh sách học viên ghi danh của lớp kèm phân trang, nhắn tin và gỡ học viên. */
export function ManagerLearnersTab({
  activeEnrollments,
  learnerPagination,
  onOpenBulkModal,
  onOpenEnrollModal,
  onOpenChatWithMember,
  onSelectRemoveTarget,
}: ManagerLearnersTabProps) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Học viên đã ghi danh ({activeEnrollments.length})
            </h3>
            <p className="text-xs text-slate-400">
              Quản lý danh sách học sinh tham gia lớp học và kiểm soát sĩ số.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={onOpenBulkModal} variant="secondary" className="text-xs">
              <Upload size={14} />
              <span>Ghi danh hàng loạt</span>
            </Button>
            <Button onClick={onOpenEnrollModal} className="text-xs">
              <UserPlus size={14} />
              <span>Thêm học viên</span>
            </Button>
          </div>
        </div>

        {activeEnrollments.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400 space-y-2">
            <Users className="mx-auto text-slate-300 dark:text-slate-700" size={32} />
            <p>Chưa có học viên nào được ghi danh vào lớp học này.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-[11px] font-semibold uppercase text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5">Học viên</th>
                  <th className="px-3.5 py-2.5">Ngày ghi danh</th>
                  <th className="px-3.5 py-2.5">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {learnerPagination.pageItems.map((enrollment: ClassRoster["enrollments"][number]) => (
                  <tr
                    key={enrollment.learnerId}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold grid place-items-center text-xs shrink-0">
                          {(enrollment.displayName || enrollment.learnerId).slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <strong className="font-bold text-slate-900 dark:text-slate-100 block truncate">
                            {enrollment.displayName || enrollment.learnerId}
                          </strong>
                          <span className="text-[10px] text-slate-400">
                            Mã: {enrollment.learnerId}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-slate-500">
                      {enrollment.joinedAt ? new Date(enrollment.joinedAt).toLocaleDateString(activeLocale()) : "—"}
                    </td>
                    <td className="px-3.5 py-3">
                      <StatusBadge status={enrollment.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenChatWithMember({
                              id: enrollment.learnerId,
                              name: enrollment.displayName || enrollment.learnerId,
                              role: "LEARNER",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer shrink-0"
                          title={`Nhắn tin với ${enrollment.displayName || enrollment.learnerId}`}
                        >
                          <MessageCircle size={13} />
                          <span>Nhắn tin</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectRemoveTarget({
                              kind: "enrollments",
                              id: enrollment.learnerId,
                              name: enrollment.displayName || enrollment.learnerId,
                            })
                          }
                          className="text-rose-600 hover:text-rose-700 dark:hover:text-rose-400 font-semibold p-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                        >
                          Gỡ học viên
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeEnrollments.length > 0 && (
          <Pagination
            className="pt-2"
            itemLabel="học viên"
            onPageChange={learnerPagination.setPage}
            onPageSizeChange={learnerPagination.setPageSize}
            page={learnerPagination.page}
            pageSize={learnerPagination.pageSize}
            totalItems={learnerPagination.totalItems}
          />
        )}
      </div>
    </div>
  );
}
