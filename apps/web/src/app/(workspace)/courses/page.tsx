"use client";

import {
  ArrowRight,
  GraduationCap,
  ImagePlus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AccessDenied } from "@/shared/auth/access-denied";
import { ClassAvatar } from "@/shared/ui/class-avatar";
import { SectionState } from "@/shared/ui/section-state";
import { WelcomeBanner } from "@/shared/ui/welcome-banner";
import { useServerPagination, type PaginatedResponse } from "@/lib/use-server-pagination";
import { Button, Field, inputClass, Modal, Pagination, StatusBadge, withInputError } from "@/shared/ui/ui";
import {
  sanitizeIntegerInput,
  sanitizeSingleLineInput,
  validateIntegerRange,
  validateTextLength,
} from "@wind-of-fall/contracts";
import { apiRequest } from "@/lib/api-client";
import { localDateTimeToIso, toLocalDateTimeInput } from "@/lib/date-time";
import {
  CUSTOM_OPTION_VALUE,
  formatGradeLabel,
  K12_GRADES,
  K12_SUBJECTS,
  type LearningClass,
} from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { hasPermission } from "@/lib/access-control";

const blankClass = {
  code: "",
  name: "",
  term: "2026-2027",
  grade: "",
  customGrade: "",
  subject: "",
  customSubject: "",
  startAt: "",
  endAt: "",
  capacity: 40,
  timezone: "Asia/Bangkok",
  allowPeerGradeViewing: false,
  allowLearnerFeedPosting: true,
  description: "",
};

const MAX_CLASS_AVATAR_BYTES = 3 * 1024 * 1024;
/** Lời nhắn dưới lời chào theo vai trò đang đăng nhập. */
function welcomeMessageFor(roleCode: string): string {
  if (roleCode === "LEARNER") return "Chọn một lớp bên dưới để tiếp tục bài học hôm nay. Học một chút mỗi ngày nhé!";
  if (roleCode === "INSTRUCTOR") return "Chọn lớp để đăng bài, giao bài tập và chấm điểm cho học viên.";
  return "Theo dõi, kích hoạt và điều hành các lớp học của trung tâm tại đây.";
}

/** Kiểm tra một giá trị khối có nằm trong 12 khối chuẩn K-12 hay không. */
function isStandardGrade(value?: string | null): boolean {
  if (!value) return false;
  return K12_GRADES.some((item) => item.value === value);
}

/** Hiển thị danh sách lớp học phẳng theo vai trò kèm bộ lọc Khối/Môn và luồng mở lớp mới. */
export default function CoursesPage() {
  const router = useRouter();
  const { session, notify } = useApp();
  const [classes, setClasses] = useState<LearningClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [classForm, setClassForm] = useState(blankClass);
  const [classErrors, setClassErrors] = useState<{
    grade?: string;
    subject?: string;
    name?: string;
    capacity?: string;
  }>({});
  const [classCapacityText, setClassCapacityText] = useState("40");
  const [newClassAvatarFile, setNewClassAvatarFile] = useState<File | null>(null);
  const [newClassAvatarPreview, setNewClassAvatarPreview] = useState<string | null>(null);
  const newClassAvatarInputRef = useRef<HTMLInputElement>(null);
  const loadRequestId = useRef(0);
  const loadControllerRef = useRef<AbortController | null>(null);

  // Bộ lọc lớp học: Khối, Môn, Từ khóa
  const [gradeFilter, setGradeFilter] = useState<string>("");
  const [subjectFilter, setSubjectFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");

  const allowed = ["SYSTEM_ADMIN", "CENTER_MANAGER", "INSTRUCTOR", "LEARNER"].includes(session.roleCode);
  const manager =
    ["SYSTEM_ADMIN", "CENTER_MANAGER"].includes(session.roleCode) &&
    hasPermission(session, "course:manage");

  const effectiveClassGrade =
    classForm.grade === CUSTOM_OPTION_VALUE
      ? classForm.customGrade.trim()
      : classForm.grade.trim();
  const effectiveClassSubject =
    classForm.subject === CUSTOM_OPTION_VALUE
      ? classForm.customSubject.trim()
      : classForm.subject.trim();

  /** Dọn ảnh đại diện lớp đang chờ tải lên để tránh rò rỉ object URL. */
  const clearNewClassAvatar = useCallback(() => {
    setNewClassAvatarFile(null);
    setNewClassAvatarPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (newClassAvatarPreview) URL.revokeObjectURL(newClassAvatarPreview);
    };
  }, [newClassAvatarPreview]);

  /** Chọn ảnh đại diện tùy chọn khi mở lớp mới (PNG/JPEG/WebP tối đa 3 MB). */
  const handleSelectNewClassAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size <= 0 || file.size > MAX_CLASS_AVATAR_BYTES) {
      notify("Ảnh đại diện lớp học phải có kích thước từ 1 byte đến 3 MB.", "error");
      return;
    }
    setNewClassAvatarFile(file);
    setNewClassAvatarPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return URL.createObjectURL(file);
    });
  };

  /** Mở modal tạo lớp học mới với mã và các thông số mặc định. */
  const openCreateClassModal = () => {
    const autoCode = `LOP-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const future = new Date(Date.now() + 180 * 86400000);
    clearNewClassAvatar();
    setClassForm({
      ...blankClass,
      code: autoCode,
      startAt: toLocalDateTimeInput(now),
      endAt: toLocalDateTimeInput(future),
    });
    setClassCapacityText("40");
    setClassErrors({});
    setCreateOpen(true);
  };

  // Danh sách các môn học có thể lọc (từ chuẩn K-12 + dữ liệu lớp hiện tại)
  const availableSubjects = useMemo(() => {
    const list = new Set<string>(K12_SUBJECTS);
    classes.forEach((cl) => {
      if (
        !gradeFilter ||
        (gradeFilter === CUSTOM_OPTION_VALUE
          ? Boolean(cl.grade && !isStandardGrade(String(cl.grade)))
          : String(cl.grade) === gradeFilter)
      ) {
        if (cl.subject) list.add(cl.subject);
      }
    });
    return Array.from(list);
  }, [classes, gradeFilter]);

  const classPagination = useServerPagination(10);
  const { page: classPage, pageSize: classPageSize, syncResponse: syncClassPage } = classPagination;

  /** Nạp danh sách lớp học phân trang từ máy chủ theo bộ lọc hiện tại. */
  const load = useCallback(async () => {
    if (!allowed) return;
    loadControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;
    const requestId = ++loadRequestId.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(classPage),
        pageSize: String(classPageSize),
      });
      if (searchQuery.trim()) params.set("query", searchQuery.trim());
      if (gradeFilter) params.set("grade", gradeFilter);
      if (subjectFilter) params.set("subject", subjectFilter);
      const classData = await apiRequest<PaginatedResponse<LearningClass>>(
        `/classes/page?${params.toString()}`,
        { roleCode: session.roleCode, signal: controller.signal },
      );
      if (requestId !== loadRequestId.current || controller.signal.aborted) return;
      setClasses(classData.items);
      syncClassPage(classData);
    } catch (error) {
      if (requestId === loadRequestId.current && !controller.signal.aborted) {
        notify(error instanceof Error ? error.message : "Không tải được danh sách lớp.", "error");
      }
    } finally {
      if (requestId === loadRequestId.current && !controller.signal.aborted) setLoading(false);
    }
  }, [
    allowed,
    classPage,
    classPageSize,
    gradeFilter,
    notify,
    searchQuery,
    session.roleCode,
    subjectFilter,
    syncClassPage,
  ]);

  useEffect(() => {
    void load();
    return () => {
      loadRequestId.current += 1;
      loadControllerRef.current?.abort();
    };
  }, [load]);

  /** Tạo lớp học mới trực tiếp theo Khối và Môn học. */
  const createClass = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextClassErrors = {
      grade: !effectiveClassGrade
        ? "Vui lòng chọn hoặc nhập khối học."
        : validateTextLength(effectiveClassGrade, 1, 100, "Khối học") || undefined,
      subject: !effectiveClassSubject
        ? "Vui lòng chọn hoặc nhập môn học."
        : validateTextLength(effectiveClassSubject, 1, 100, "Môn học") || undefined,
      name: validateTextLength(classForm.name, 2, 200, "Tên lớp") || undefined,
      capacity: validateIntegerRange(classCapacityText, 1, 500, "Sức chứa") || undefined,
    };
    setClassErrors(nextClassErrors);
    if (
      nextClassErrors.grade ||
      nextClassErrors.subject ||
      nextClassErrors.name ||
      nextClassErrors.capacity
    ) {
      return;
    }
    setSaving(true);
    try {
      const autoCode = classForm.code?.trim() || `LOP-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date();
      const future = new Date(Date.now() + 180 * 86400000);
      const startAt = classForm.startAt ? localDateTimeToIso(classForm.startAt) : now.toISOString();
      const endAt = classForm.endAt ? localDateTimeToIso(classForm.endAt) : future.toISOString();

      const created = await apiRequest<LearningClass>("/manager/classes", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          code: autoCode,
          name: classForm.name.trim(),
          term: classForm.term || "2026-2027",
          timezone: classForm.timezone || "Asia/Bangkok",
          grade: effectiveClassGrade,
          subject: effectiveClassSubject,
          capacity: Number(classCapacityText),
          allowPeerGradeViewing: classForm.allowPeerGradeViewing,
          allowLearnerFeedPosting: classForm.allowLearnerFeedPosting,
          startAt,
          endAt,
        }),
      });
      if (newClassAvatarFile && created?.id) {
        try {
          const avatarForm = new FormData();
          avatarForm.append("file", newClassAvatarFile, newClassAvatarFile.name);
          await apiRequest(`/classes/${encodeURIComponent(created.id)}/avatar`, {
            method: "POST",
            roleCode: session.roleCode,
            body: avatarForm,
          });
        } catch (avatarError) {
          notify(
            avatarError instanceof Error
              ? `Đã mở lớp nhưng chưa tải được ảnh đại diện: ${avatarError.message}`
              : "Đã mở lớp nhưng chưa tải được ảnh đại diện.",
            "error",
          );
        }
      }
      notify("Đã mở lớp học mới.");
      setCreateOpen(false);
      clearNewClassAvatar();
      setClassForm(blankClass);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không tạo được lớp.", "error");
    } finally {
      setSaving(false);
    }
  };

  /** Kích hoạt lớp nháp để đưa vào vận hành. */
  const activate = async (item: LearningClass) => {
    try {
      await apiRequest(`/manager/classes/${item.id}/activate`, {
        method: "POST",
        roleCode: session.roleCode,
      });
      notify("Lớp đã được kích hoạt.");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không kích hoạt được.", "error");
    }
  };

  if (!allowed) return <AccessDenied />;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-5">
      <div className="min-w-0 w-full space-y-4">
        <WelcomeBanner name={session.user?.name} message={welcomeMessageFor(session.roleCode)} />

        {/* Thanh tìm kiếm, lọc và nút Mở lớp học phẳng */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                classPagination.resetPage();
              }}
              placeholder="Tìm kiếm lớp học theo tên, mã lớp, học kỳ..."
              className={`${inputClass} pl-9 pr-8`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  classPagination.resetPage();
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="w-36 sm:w-40 shrink-0">
            <select
              aria-label="Lọc theo khối"
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value);
                classPagination.resetPage();
              }}
              className={`${inputClass} h-9 text-xs font-semibold`}
            >
              <option value="">Tất cả khối</option>
              {K12_GRADES.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
              <option value={CUSTOM_OPTION_VALUE}>Khác</option>
            </select>
          </div>

          <div className="w-40 sm:w-44 shrink-0">
            <select
              aria-label="Lọc theo môn học"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                classPagination.resetPage();
              }}
              className={`${inputClass} h-9 text-xs font-semibold`}
            >
              <option value="">Tất cả môn</option>
              {availableSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value={CUSTOM_OPTION_VALUE}>Khác (tùy chỉnh)</option>
            </select>
          </div>

          {(gradeFilter || subjectFilter || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setGradeFilter("");
                setSubjectFilter("");
                setSearchQuery("");
                classPagination.resetPage();
              }}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              title="Đặt lại bộ lọc"
            >
              <RotateCcw size={13} />
              <span>Đặt lại</span>
            </button>
          )}

          {manager ? (
            <Button onClick={openCreateClassModal} className="shrink-0">
              <Plus size={15} />
              Mở lớp học
            </Button>
          ) : null}
        </div>

        <SectionState loading={loading} empty={classes.length === 0}>
          <section className="min-w-0">
            {classes.length === 0 ? (
              <div className="py-16 text-center space-y-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8">
                <GraduationCap className="mx-auto text-slate-300 dark:text-slate-600" size={36} />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Không tìm thấy lớp học nào
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  {searchQuery || gradeFilter || subjectFilter
                    ? "Thử thay đổi bộ lọc khối/môn hoặc từ khóa tìm kiếm."
                    : manager
                      ? "Chưa có lớp học nào được mở trong hệ thống."
                      : "Bạn hiện chưa tham gia lớp học nào."}
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/60 shadow-[0_1px_2px_rgb(30_41_59/0.04),0_12px_32px_-24px_rgb(30_41_59/0.35)] dark:shadow-none divide-y divide-slate-100 dark:divide-slate-800">
                {classes.map((item) => {
                  const metaParts = [
                    item.grade ? formatGradeLabel(item.grade) : null,
                    item.subject || null,
                  ].filter(Boolean);
                  return (
                    <div
                      key={item.id}
                      onClick={() => router.push(`/courses/classes/${item.id}`)}
                      className="group relative cursor-pointer py-3.5 px-4 sm:px-5 hover:bg-sky-50/60 dark:hover:bg-slate-800/50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:rounded-r-full before:bg-sky-500 before:opacity-0 before:transition-opacity hover:before:opacity-100"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClassAvatar
                          avatarUrl={item.avatarUrl}
                          name={item.name || item.code}
                          sizeClass="size-10"
                          iconSize={18}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors truncate">
                              {item.name || item.code}
                            </h3>
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 uppercase">
                              {item.code}
                            </span>
                          </div>
                          {metaParts.length > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              {metaParts.join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 flex-wrap md:flex-nowrap justify-between md:justify-end shrink-0">
                        {manager && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <UserCheck size={14} className="shrink-0" />
                            <span>
                              GV: <strong className="text-slate-800 dark:text-slate-200">{item.instructorIds?.length ?? 0}</strong>
                            </span>
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <Users size={14} className="shrink-0" />
                          <span>
                            Sĩ số: <strong className="text-slate-800 dark:text-slate-200">{item.learnerIds?.length ?? 0}/{item.capacity ?? 40}</strong>
                          </span>
                        </div>

                        <StatusBadge status={item.status} />

                        {manager && item.status === "DRAFT" ? (
                          <Button
                            variant="secondary"
                            className="min-h-8 h-8 px-2.5 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              void activate(item);
                            }}
                          >
                            Kích hoạt
                          </Button>
                        ) : null}

                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400">
                          <span>{manager ? "Điều hành" : "Vào lớp"}</span>
                          <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <Pagination
              className="mt-4"
              itemLabel="lớp học"
              onPageChange={classPagination.setPage}
              onPageSizeChange={classPagination.setPageSize}
              page={classPagination.displayPage}
              pageSize={classPagination.pageSize}
              totalItems={classPagination.totalItems}
            />
          </section>
        </SectionState>
      </div>

      {/* MODAL MỞ LỚP HỌC */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Mở lớp học">
        <form className="space-y-4" noValidate onSubmit={(e) => void createClass(e)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field error={classErrors.grade} label="Khối">
              <div className="space-y-2">
                <select
                  aria-invalid={Boolean(classErrors.grade) || undefined}
                  aria-label="Chọn khối"
                  className={withInputError(inputClass, classErrors.grade)}
                  required
                  value={classForm.grade}
                  onChange={(e) => {
                    setClassForm({
                      ...classForm,
                      grade: e.target.value,
                      customGrade:
                        e.target.value === CUSTOM_OPTION_VALUE ? classForm.customGrade : "",
                    });
                    if (classErrors.grade) setClassErrors((prev) => ({ ...prev, grade: undefined }));
                  }}
                >
                  <option value="">-- Chọn khối --</option>
                  {K12_GRADES.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                  <option value={CUSTOM_OPTION_VALUE}>Khác</option>
                </select>
                {classForm.grade === CUSTOM_OPTION_VALUE && (
                  <input
                    type="text"
                    aria-label="Tên khối tùy chỉnh"
                    className={withInputError(inputClass, classErrors.grade)}
                    required
                    minLength={1}
                    maxLength={100}
                    placeholder="Nhập tên khối bất kỳ..."
                    value={classForm.customGrade}
                    onChange={(e) => {
                      const cleaned = sanitizeSingleLineInput(e.target.value, 100);
                      setClassForm({ ...classForm, customGrade: cleaned });
                      if (classErrors.grade && cleaned.trim()) {
                        setClassErrors((prev) => ({ ...prev, grade: undefined }));
                      }
                    }}
                  />
                )}
              </div>
            </Field>

            <Field error={classErrors.subject} label="Môn học">
              <div className="space-y-2">
                <select
                  aria-invalid={Boolean(classErrors.subject) || undefined}
                  aria-label="Chọn môn học"
                  className={withInputError(inputClass, classErrors.subject)}
                  required
                  value={classForm.subject}
                  onChange={(e) => {
                    setClassForm({
                      ...classForm,
                      subject: e.target.value,
                      customSubject:
                        e.target.value === CUSTOM_OPTION_VALUE ? classForm.customSubject : "",
                    });
                    if (classErrors.subject) setClassErrors((prev) => ({ ...prev, subject: undefined }));
                  }}
                >
                  <option value="">-- Chọn môn học --</option>
                  {K12_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value={CUSTOM_OPTION_VALUE}>Khác</option>
                </select>
                {classForm.subject === CUSTOM_OPTION_VALUE && (
                  <input
                    type="text"
                    aria-label="Tên môn học tùy chỉnh"
                    className={withInputError(inputClass, classErrors.subject)}
                    required
                    minLength={1}
                    maxLength={100}
                    placeholder="Nhập tên môn học bất kỳ..."
                    value={classForm.customSubject}
                    onChange={(e) => {
                      const cleaned = sanitizeSingleLineInput(e.target.value, 100);
                      setClassForm({ ...classForm, customSubject: cleaned });
                      if (classErrors.subject && cleaned.trim()) {
                        setClassErrors((prev) => ({ ...prev, subject: undefined }));
                      }
                    }}
                  />
                )}
              </div>
            </Field>
          </div>

          <Field error={classErrors.name} label="Tên lớp">
            <input
              aria-invalid={Boolean(classErrors.name) || undefined}
              className={withInputError(inputClass, classErrors.name)}
              required
              minLength={2}
              maxLength={200}
              placeholder="VD: Lớp 11A1 - Chuyên Tin"
              value={classForm.name}
              onChange={(e) => {
                const cleaned = sanitizeSingleLineInput(e.target.value, 200);
                setClassForm({ ...classForm, name: cleaned });
                if (classErrors.name || cleaned.trim().length > 0) {
                  setClassErrors((prev) => ({
                    ...prev,
                    name: validateTextLength(cleaned, 2, 200, "Tên lớp") || undefined,
                  }));
                }
              }}
            />
          </Field>

          <Field error={classErrors.capacity} label="Sức chứa">
            <input
              aria-invalid={Boolean(classErrors.capacity) || undefined}
              className={withInputError(inputClass, classErrors.capacity)}
              inputMode="numeric"
              maxLength={3}
              type="text"
              value={classCapacityText}
              onChange={(e) => {
                const digits = sanitizeIntegerInput(e.target.value, 3);
                setClassCapacityText(digits);
                setClassForm({ ...classForm, capacity: digits ? Number(digits) : 0 });
                setClassErrors((prev) => ({
                  ...prev,
                  capacity: validateIntegerRange(digits, 1, 500, "Sức chứa") || undefined,
                }));
              }}
            />
          </Field>

          <Field label="Ảnh đại diện lớp học (không bắt buộc)">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
              <ClassAvatar
                avatarUrl={newClassAvatarPreview}
                name={classForm.name || classForm.code || "Lớp học"}
                sizeClass="size-12"
                iconSize={22}
              />
              <div className="flex-1 min-w-44 space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Không chọn ảnh sẽ dùng icon mặc định. Hỗ trợ PNG, JPEG, WebP tối đa 3 MB.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={newClassAvatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Chọn ảnh đại diện khi tạo lớp"
                    className="hidden"
                    onChange={handleSelectNewClassAvatar}
                  />
                  <button
                    type="button"
                    onClick={() => newClassAvatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ImagePlus size={13} />
                    <span>Chọn ảnh đại diện</span>
                  </button>
                  {newClassAvatarPreview && (
                    <button
                      type="button"
                      onClick={clearNewClassAvatar}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Dùng icon mặc định</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Field>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
              <input
                type="checkbox"
                checked={classForm.allowPeerGradeViewing}
                onChange={(event) =>
                  setClassForm((current) => ({
                    ...current,
                    allowPeerGradeViewing: event.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-sky-600"
              />
              <span>
                <strong className="block text-slate-900 dark:text-slate-100">
                  Cho phép học sinh xem bảng điểm
                </strong>
                <span className="text-slate-500 dark:text-slate-400">
                  Học sinh chỉ xem bảng điểm, không có thao tác chấm bài hay xem chi tiết bài làm.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
              <input
                type="checkbox"
                checked={classForm.allowLearnerFeedPosting}
                onChange={(event) =>
                  setClassForm((current) => ({
                    ...current,
                    allowLearnerFeedPosting: event.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-sky-600"
              />
              <span>
                <strong className="block text-slate-900 dark:text-slate-100">
                  Cho phép học sinh đăng bài trên bảng tin
                </strong>
                <span className="text-slate-500 dark:text-slate-400">
                  Học sinh có thể tạo bài viết mới kèm ảnh/tệp trên bảng tin lớp học.
                </span>
              </span>
            </label>
          </div>

          <Button
            disabled={!effectiveClassGrade || !effectiveClassSubject || classForm.name.trim().length < 2}
            loading={saving}
            type="submit"
          >
            Mở lớp
          </Button>
        </form>
      </Modal>
    </div>
  );
}
