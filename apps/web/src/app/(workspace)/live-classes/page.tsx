"use client";

import { activeLocale } from "@/i18n/runtime";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Pencil,
  Play,
  Radio,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccessDenied } from "@/shared/auth/access-denied";
import { PageHeader } from "@/shared/ui/page-header";
import { SectionState } from "@/shared/ui/section-state";
import { SearchableSelect } from "@/shared/ui/searchable-select";
import {
  Button,
  Field,
  inputClass,
  Modal,
  withInputError,
} from "@/shared/ui/ui";
import {
  sanitizeSingleLineInput,
  sanitizeUrlInput,
  validateTextLength,
} from "@wind-of-fall/contracts";
import type { PaginatedResponse } from "@/lib/use-server-pagination";
import { apiRequest } from "@/lib/api-client";
import { localDateTimeToIso, toLocalDateTimeInput } from "@/lib/date-time";
import type { LearningClass, LiveSession } from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import {
  GOOGLE_MEET_URL_ERROR,
  normalizeGoogleMeetUrlInput,
} from "@/features/class-workspace/shared/schedule/live-session-utils";
import { safeExternalUrl } from "@/lib/safe-content";

const WORKSPACE_ROLES = [
  "SYSTEM_ADMIN",
  "CENTER_MANAGER",
  "INSTRUCTOR",
  "LEARNER",
] as const;

const WEEK_DAY_NAMES = [
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
  "Chủ nhật",
] as const;

// Lấy mốc thời gian ngày thứ Hai đầu tuần từ một ngày bất kỳ.
function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

// Kiểm tra hai đối tượng thời gian có cùng ngày tháng năm hay không.
function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

// Định dạng ngày và tháng dạng DD/MM từ đối tượng thời gian.
function formatDateDayMonth(d: Date): string {
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  return `${day}/${month}`;
}

// Xác định nhãn trạng thái buổi học thống nhất giữa chế độ tuần và tháng cho cả giáo viên và học sinh.
function getSessionDisplayStatus(
  sessionItem: Pick<LiveSession, "status" | "startsAt">,
  nowMs: number,
): string {
  if (sessionItem.status === "LIVE") return "Đang diễn ra";
  if (sessionItem.status === "CANCELLED") return "Đã hủy";
  if (sessionItem.status === "COMPLETED") return "Đã kết thúc";
  return nowMs < new Date(sessionItem.startsAt).getTime()
    ? "Sắp diễn ra"
    : "Đã kết thúc";
}

// Xác định lớp màu huy hiệu trạng thái buổi học trên danh sách dạng tháng.
function getMonthStatusBadgeClass(status: LiveSession["status"]): string {
  if (status === "LIVE") {
    return "border-rose-200/80 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300";
  }
  if (status === "CANCELLED") {
    return "border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 text-slate-500 line-through dark:text-slate-400";
  }
  if (status === "COMPLETED") {
    return "border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300";
  }
  return "border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300";
}

/** Hiển thị lịch học tổng hợp theo tuần và tháng của các lớp đối với giáo viên và học sinh. */
export default function LiveClassesPage() {
  const { session, notify } = useApp();
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();

  const knownWorkspaceRole = (WORKSPACE_ROLES as readonly string[]).includes(
    session.roleCode,
  );
  const instructor = session.roleCode === "INSTRUCTOR";
  const learner = session.roleCode === "LEARNER";
  const hasAggregatedSchedule = instructor || learner;
  const classIdParam = searchParams.get("classId")?.trim() ?? "";
  const sessionIdParam = searchParams.get("sessionId")?.trim() ?? "";
  const redirectHref = classIdParam
    ? `/courses/classes/${encodeURIComponent(classIdParam)}?tab=schedule${sessionIdParam ? `&sessionId=${encodeURIComponent(sessionIdParam)}` : ""}`
    : "/courses";

  const [items, setItems] = useState<LiveSession[]>([]);
  const [classes, setClasses] = useState<LearningClass[]>([]);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(false);
  const loadRequestVersion = useRef(0);
  const [scheduleView, setScheduleView] = useState<"week" | "month">("week");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LiveSession | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [form, setForm] = useState({
    classId: "",
    title: "",
    startsAt: "",
    endsAt: "",
    provider: "GOOGLE_MEET",
    meetingUrl: "",
  });
  const [formErrors, setFormErrors] = useState<{
    classId?: string;
    title?: string;
    startsAt?: string;
    endsAt?: string;
    meetingUrl?: string;
  }>({});

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const currentMonday = useMemo(() => getMonday(currentDate), [currentDate]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(currentMonday);
      d.setDate(currentMonday.getDate() + i);
      return d;
    });
  }, [currentMonday]);

  const classById = useMemo(
    () => new Map(classes.map((entry) => [entry.id, entry])),
    [classes],
  );

  const periodLabel = useMemo(() => {
    if (scheduleView === "week") {
      const sunday = weekDays[6] ?? currentMonday;
      const mDay = currentMonday.getDate();
      const mMonth = currentMonday.getMonth() + 1;
      const sDay = sunday.getDate();
      const sMonth = sunday.getMonth() + 1;
      const year = sunday.getFullYear();
      return `${t("Tuần")} ${mDay}/${mMonth} - ${sDay}/${sMonth}, ${year}`;
    }
    const month = currentDate.getMonth() + 1;
    const year = currentDate.getFullYear();
    return `${t("Tháng")} ${month}, ${year}`;
  }, [scheduleView, currentMonday, weekDays, currentDate, t]);

  // Chuyển sang tuần hoặc tháng trước đó.
  const handlePrevPeriod = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (scheduleView === "week") {
        next.setDate(next.getDate() - 7);
      } else {
        next.setMonth(next.getMonth() - 1);
      }
      return next;
    });
  };

  // Chuyển sang tuần hoặc tháng tiếp theo.
  const handleNextPeriod = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (scheduleView === "week") {
        next.setDate(next.getDate() + 7);
      } else {
        next.setMonth(next.getMonth() + 1);
      }
      return next;
    });
  };

  // Quay về mốc tuần hoặc tháng hiện tại.
  const handleToday = () => {
    setCurrentDate(new Date());
  };

  useEffect(() => {
    if (!knownWorkspaceRole || hasAggregatedSchedule) return;
    if (classIdParam || !sessionIdParam) {
      router.replace(redirectHref);
      return;
    }
    const controller = new AbortController();
    void apiRequest<LiveSession[]>("/sessions", {
      roleCode: session.roleCode,
      signal: controller.signal,
    })
      .then((rows) => {
        if (controller.signal.aborted) return;
        const matched = Array.isArray(rows)
          ? rows.find((entry) => entry.id === sessionIdParam)
          : undefined;
        router.replace(
          matched
            ? `/courses/classes/${encodeURIComponent(matched.classId)}?tab=schedule&sessionId=${encodeURIComponent(sessionIdParam)}`
            : "/courses",
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) router.replace("/courses");
      });
    return () => controller.abort();
  }, [
    classIdParam,
    hasAggregatedSchedule,
    knownWorkspaceRole,
    redirectHref,
    router,
    session.roleCode,
    sessionIdParam,
  ]);

  /** Nạp danh sách lớp và buổi học trong cửa sổ tuần hoặc tháng cho giáo viên và học sinh. */
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!hasAggregatedSchedule || !mountedRef.current) return;
    const requestVersion = ++loadRequestVersion.current;
    setLoading(true);
    try {
      let rangeStart: Date;
      let rangeEnd: Date;
      if (scheduleView === "week") {
        rangeStart = new Date(currentMonday);
        rangeStart.setHours(0, 0, 0, 0);
        rangeEnd = new Date(weekDays[6] ?? currentMonday);
        rangeEnd.setHours(23, 59, 59, 999);
      } else {
        rangeStart = new Date(
          currentDate.getFullYear(),
          currentDate.getMonth(),
          1,
          0,
          0,
          0,
          0,
        );
        rangeEnd = new Date(
          currentDate.getFullYear(),
          currentDate.getMonth() + 1,
          0,
          23,
          59,
          59,
          999,
        );
      }
      const params = new URLSearchParams({
        page: "1",
        pageSize: "100",
        from: rangeStart.toISOString(),
        to: rangeEnd.toISOString(),
      });
      const [sessionsResult, classData] = await Promise.all([
        apiRequest<PaginatedResponse<LiveSession> | LiveSession[]>(
          `/sessions/page?${params.toString()}`,
          { roleCode: session.roleCode, signal },
        ),
        apiRequest<LearningClass[]>("/classes", {
          roleCode: session.roleCode,
          signal,
        }),
      ]);
      if (
        signal?.aborted ||
        !mountedRef.current ||
        requestVersion !== loadRequestVersion.current
      ) {
        return;
      }
      if (Array.isArray(sessionsResult)) {
        setItems(sessionsResult);
      } else {
        setItems(Array.isArray(sessionsResult.items) ? sessionsResult.items : []);
      }
      setClasses(Array.isArray(classData) ? classData : []);
    } catch (error) {
      if (
        !signal?.aborted &&
        mountedRef.current &&
        requestVersion === loadRequestVersion.current
      ) {
        notify(
          error instanceof Error ? error.message : "Không tải được lịch học.",
          "error",
        );
      }
    } finally {
      if (
        !signal?.aborted &&
        mountedRef.current &&
        requestVersion === loadRequestVersion.current
      ) {
        setLoading(false);
      }
    }
  }, [
    currentDate,
    currentMonday,
    hasAggregatedSchedule,
    notify,
    scheduleView,
    session.roleCode,
    weekDays,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    if (!hasAggregatedSchedule) {
      return () => {
        mountedRef.current = false;
      };
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 0);
    return () => {
      mountedRef.current = false;
      loadRequestVersion.current += 1;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasAggregatedSchedule, load]);

  const resolvedSessionIdRef = useRef<string | null>(null);

  /** Đưa buổi học được mở từ lịch hoặc thông báo vào giữa vùng nhìn, tự nhảy đúng tuần nếu khác tuần đang xem. */
  useEffect(() => {
    if (!hasAggregatedSchedule) return;
    const sessionId = searchParams.get("sessionId");
    if (!sessionId) {
      resolvedSessionIdRef.current = null;
      return;
    }
    if (loading) return;
    if (items.some((entry) => entry.id === sessionId)) {
      const timer = window.setTimeout(() => {
        const node = document.getElementById(`session-${sessionId}`);
        if (node) node.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
      return () => window.clearTimeout(timer);
    }
    if (resolvedSessionIdRef.current === sessionId) return;
    resolvedSessionIdRef.current = sessionId;
    const controller = new AbortController();
    void apiRequest<LiveSession[]>("/sessions", {
      roleCode: session.roleCode,
      signal: controller.signal,
    })
      .then((rows) => {
        if (controller.signal.aborted) return;
        const target = Array.isArray(rows)
          ? rows.find((entry) => entry.id === sessionId)
          : undefined;
        if (target) {
          setCurrentDate(new Date(target.startsAt));
          return;
        }
        notify(
          "Buổi học không còn khả dụng hoặc bạn không có quyền xem.",
          "error",
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          notify(
            "Buổi học không còn khả dụng hoặc bạn không có quyền xem.",
            "error",
          );
        }
      });
    return () => controller.abort();
  }, [hasAggregatedSchedule, items, loading, notify, searchParams, session.roleCode]);

  useEffect(() => {
    if (!hasAggregatedSchedule) return;
    // Cập nhật mốc thời gian dùng để tính trạng thái sắp diễn ra/đang học trên giao diện.
    const updateClock = () => setClock(Date.now());
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, [hasAggregatedSchedule]);

  /** Kiểm tra hợp lệ từng trường của form tạo hoặc đổi lịch buổi học. */
  const validateLiveSessionForm = (isEditing: boolean): string | null => {
    const normalizedMeetUrl = normalizeGoogleMeetUrlInput(form.meetingUrl);
    const startMs = form.startsAt ? Date.parse(localDateTimeToIso(form.startsAt)) : NaN;
    const endMs = form.endsAt ? Date.parse(localDateTimeToIso(form.endsAt)) : NaN;
    const nextErrors = {
      classId: !isEditing && !form.classId ? "Vui lòng chọn lớp học." : undefined,
      title: validateTextLength(form.title, 3, 255, "Tên buổi học") || undefined,
      startsAt: !form.startsAt || !Number.isFinite(startMs) ? "Vui lòng chọn thời gian bắt đầu hợp lệ." : undefined,
      endsAt:
        !form.endsAt || !Number.isFinite(endMs)
          ? "Vui lòng chọn thời gian kết thúc hợp lệ."
          : Number.isFinite(startMs) && endMs <= startMs
            ? "Thời gian kết thúc phải muộn hơn thời gian bắt đầu."
            : undefined,
      meetingUrl:
        form.provider === "GOOGLE_MEET" && !normalizedMeetUrl ? GOOGLE_MEET_URL_ERROR : undefined,
    };
    setFormErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return null;
    return normalizedMeetUrl ?? "";
  };

  /** Tạo buổi học mới gắn link Google Meet và chuẩn hóa mốc thời gian sang ISO. */
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    const normalizedMeetUrl = validateLiveSessionForm(false);
    if (normalizedMeetUrl === null) return;
    try {
      await apiRequest(`/instructor/classes/${form.classId}/sessions`, {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          title: form.title.trim(),
          startsAt: localDateTimeToIso(form.startsAt),
          endsAt: localDateTimeToIso(form.endsAt),
          provider: form.provider,
          ...(normalizedMeetUrl ? { meetingUrl: normalizedMeetUrl } : {}),
        }),
      });
      notify("Đã thêm buổi học mới thành công.");
      setOpen(false);
      setFormErrors({});
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không lên lịch được.",
        "error",
      );
    }
  };

  /** Chuẩn hóa dữ liệu buổi học vào input datetime-local theo giờ địa phương và mở hộp thoại đổi lịch. */
  const openEdit = (item: LiveSession) => {
    setEditing(item);
    setFormErrors({});
    setForm({
      classId: item.classId,
      title: item.title,
      startsAt: toLocalDateTimeInput(item.startsAt),
      endsAt: toLocalDateTimeInput(item.endsAt),
      provider: item.provider,
      meetingUrl: item.hostUrl || item.attendeeUrl || "",
    });
    setOpen(true);
  };

  /** Đổi lịch buổi học và để máy chủ phát thông báo cho lớp. */
  const update = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const normalizedMeetUrl = validateLiveSessionForm(true);
    if (normalizedMeetUrl === null) return;
    try {
      await apiRequest(`/instructor/sessions/${editing.id}`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({
          title: form.title.trim(),
          startsAt: localDateTimeToIso(form.startsAt),
          endsAt: localDateTimeToIso(form.endsAt),
          provider: form.provider,
          ...(normalizedMeetUrl ? { meetingUrl: normalizedMeetUrl } : {}),
        }),
      });
      notify("Đã đổi lịch và gửi thông báo cho lớp.");
      setOpen(false);
      setEditing(null);
      setFormErrors({});
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không đổi được lịch.",
        "error",
      );
    }
  };

  /** Hủy buổi học chưa diễn ra và làm mới lịch sau khi API gửi thông báo. */
  const cancel = async (item: LiveSession) => {
    if (!window.confirm(`${t("Hủy buổi học")}?`)) return;
    try {
      await apiRequest(`/instructor/sessions/${item.id}/cancel`, {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({}),
      });
      notify("Đã hủy buổi học và gửi thông báo.");
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không hủy được buổi học.",
        "error",
      );
    }
  };

  /** Chuyển trạng thái vận hành của buổi học qua endpoint giảng viên. */
  const transition = async (
    item: LiveSession,
    status: "LIVE" | "COMPLETED" | "CANCELLED",
  ) => {
    try {
      await apiRequest(`/instructor/sessions/${item.id}/status`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ status }),
      });
      notify(`Đã chuyển buổi học sang ${status}.`);
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không đổi được trạng thái.",
        "error",
      );
    }
  };

  /** Mở liên kết phòng học trực tuyến được máy chủ xác thực theo vai trò giáo viên hoặc học sinh. */
  const join = async (item: LiveSession) => {
    const meetingWindow = window.open("", "_blank");
    if (!meetingWindow) {
      notify("Trình duyệt đã chặn cửa sổ phòng học.", "error");
      return;
    }
    meetingWindow.opener = null;
    try {
      const endpoint = learner
        ? `/learner/sessions/${item.id}/join`
        : `/sessions/${item.id}/join`;
      const result = await apiRequest<{
        attendeeUrl: string;
        joinedAt: string;
      }>(endpoint, {
        method: "POST",
        roleCode: session.roleCode,
      });
      const meetingUrl = safeExternalUrl(result.attendeeUrl);
      if (!meetingUrl) throw new Error("Liên kết phòng học không hợp lệ.");
      meetingWindow.location.replace(meetingUrl);
      notify(
        `Đã mở liên kết phòng học lúc ${new Date(result.joinedAt).toLocaleTimeString(activeLocale())}.`,
      );
    } catch (error) {
      meetingWindow.close();
      notify(
        error instanceof Error ? error.message : "Chưa thể vào lớp.",
        "error",
      );
    }
  };

  if (!knownWorkspaceRole) return <AccessDenied />;
  if (!hasAggregatedSchedule) return null;

  const monthSessions = items
    .filter((entry) => {
      const d = new Date(entry.startsAt);
      return (
        d.getMonth() === currentDate.getMonth() &&
        d.getFullYear() === currentDate.getFullYear()
      );
    })
    .sort(
      (left, right) =>
        new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime(),
    );

  return (
    <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-3">
        <PageHeader
          title={t("Lịch học")}
          description={
            learner
              ? t(
                  "Lịch học tổng hợp theo tuần và tháng của tất cả các lớp đang theo học.",
                )
              : t(
                  "Lịch giảng dạy tổng hợp theo tuần và tháng của tất cả các lớp phụ trách.",
                )
          }
          actions={
            instructor ? (
              <Button
                onClick={() => {
                  setEditing(null);
                  const preselectedClassId =
                    classIdParam &&
                    classes.some((entry) => entry.id === classIdParam)
                      ? classIdParam
                      : (classes[0]?.id ?? "");
                  setForm({
                    classId: preselectedClassId,
                    title: "",
                    startsAt: "",
                    endsAt: "",
                    provider: "GOOGLE_MEET",
                    meetingUrl: "",
                  });
                  setOpen(true);
                }}
              >
                <CalendarPlus size={17} />
                {t("Lên lịch")}
              </Button>
            ) : undefined
          }
        />
      </div>

      {/* Thanh công cụ lịch học: Chuyển Tuần/Tháng và Điều hướng thời gian */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setScheduleView("week")}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
              scheduleView === "week"
                ? "bg-sky-600 text-white"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {t("Tuần")}
          </button>
          <button
            type="button"
            onClick={() => setScheduleView("month")}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
              scheduleView === "month"
                ? "bg-sky-600 text-white"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {t("Tháng")}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevPeriod}
            className="size-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            title={t("Thời gian trước")}
          >
            <ChevronLeft size={16} />
          </button>

          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 px-2 min-w-36 sm:min-w-44 text-center">
            {periodLabel}
          </span>

          <button
            type="button"
            onClick={handleNextPeriod}
            className="size-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            title={t("Thời gian sau")}
          >
            <ChevronRight size={16} />
          </button>

          <button
            type="button"
            onClick={handleToday}
            className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {t("Hôm nay")}
          </button>
        </div>
      </div>

      <SectionState loading={loading} empty={false}>
        {scheduleView === "week" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 border-t border-l border-slate-300 dark:border-slate-700 shadow-[0_1px_2px_rgb(30_41_59/0.04),0_12px_32px_-24px_rgb(30_41_59/0.35)] dark:shadow-none">
            {weekDays.map((colDate, idx) => {
              const daySessions = items
                .filter((entry) => isSameDay(new Date(entry.startsAt), colDate))
                .sort(
                  (left, right) =>
                    new Date(left.startsAt).getTime() -
                    new Date(right.startsAt).getTime(),
                );
              const isColToday = isSameDay(colDate, new Date());
              const dayName = WEEK_DAY_NAMES[idx] ?? "Thứ 2";

              return (
                <div
                  key={idx}
                  className={`border-r border-b border-slate-300 dark:border-slate-700 flex flex-col min-h-56 ${
                    isColToday
                      ? "bg-sky-50/40 dark:bg-sky-950/20"
                      : "bg-white dark:bg-slate-950/30"
                  }`}
                >
                  <div
                    className={`px-2.5 py-2 border-b border-slate-300 dark:border-slate-700 ${
                      isColToday
                        ? "bg-sky-100/60 dark:bg-sky-950/50"
                        : "bg-slate-50/80 dark:bg-slate-900/60"
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold ${
                        isColToday
                          ? "text-sky-700 dark:text-sky-300"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {t(dayName)}
                      {isColToday ? ` · ${t("Hôm nay")}` : ""}
                    </p>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums">
                      {formatDateDayMonth(colDate)}
                    </p>
                  </div>

                  {daySessions.length > 0 ? (
                    <div className="divide-y divide-slate-200 dark:divide-slate-700 flex-1">
                      {daySessions.map((sessionItem) => {
                        const isLive = sessionItem.status === "LIVE";
                        const joinable =
                          sessionItem.status === "SCHEDULED" ||
                          sessionItem.status === "LIVE";
                        const classInfo = classById.get(sessionItem.classId);
                        const accentClass = isLive
                          ? "border-l-rose-500"
                          : sessionItem.status === "SCHEDULED"
                            ? "border-l-sky-600"
                            : "border-l-slate-300 dark:border-l-slate-600";

                        return (
                          <div
                            key={sessionItem.id}
                            id={`session-${sessionItem.id}`}
                            className={`p-2.5 border-l-2 ${accentClass} space-y-1.5`}
                          >
                            <div className="flex items-center justify-between gap-1 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${getMonthStatusBadgeClass(sessionItem.status)}`}
                              >
                                <Radio
                                  size={10}
                                  className={isLive ? "animate-pulse" : ""}
                                />
                                <span>
                                  {t(getSessionDisplayStatus(sessionItem, clock))}
                                </span>
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                {sessionItem.provider.replace("_", " ")}
                              </span>
                            </div>

                            <div>
                              {classInfo ? (
                                <p className="text-[10px] font-semibold text-sky-700 dark:text-sky-400 truncate">
                                  {classInfo.code} · {classInfo.name}
                                </p>
                              ) : null}
                              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                                {sessionItem.title}
                              </h3>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1 font-medium tabular-nums">
                                <Clock size={11} className="shrink-0" />
                                <span>
                                  {new Date(
                                    sessionItem.startsAt,
                                  ).toLocaleTimeString(activeLocale(), {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                  {" - "}
                                  {new Date(
                                    sessionItem.endsAt,
                                  ).toLocaleTimeString(activeLocale(), {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </p>
                            </div>

                            {instructor || joinable ? (
                              <div className="pt-1.5 flex flex-col gap-1">
                                {instructor ? (
                                  <>
                                    {sessionItem.status === "SCHEDULED" && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void transition(sessionItem, "LIVE")
                                        }
                                        className="w-full py-1 px-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                                      >
                                        <Play size={11} /> {t("Bắt đầu ca dạy")}
                                      </button>
                                    )}
                                    {sessionItem.status === "LIVE" && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void transition(
                                            sessionItem,
                                            "COMPLETED",
                                          )
                                        }
                                        className="w-full py-1 px-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                      >
                                        {t("Kết thúc ca dạy")}
                                      </button>
                                    )}
                                    {joinable && (
                                      <button
                                        type="button"
                                        onClick={() => void join(sessionItem)}
                                        className="w-full py-1 px-2 rounded-md border border-slate-300 dark:border-slate-700 hover:border-sky-500 text-slate-700 dark:text-slate-200 text-[10px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
                                      >
                                        {t("Vào phòng")} <ExternalLink size={11} />
                                      </button>
                                    )}
                                  </>
                                ) : isLive ? (
                                  <button
                                    type="button"
                                    onClick={() => void join(sessionItem)}
                                    className="w-full py-1.5 px-2 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                                  >
                                    {t("Vào phòng")} <ExternalLink size={11} />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    className="w-full py-1.5 px-2 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-semibold cursor-not-allowed"
                                  >
                                    {t("Chưa tới giờ")}
                                  </button>
                                )}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center py-10 px-2 text-center text-[11px] text-slate-400 dark:text-slate-500 italic bg-[repeating-linear-gradient(135deg,transparent_0_9px,color-mix(in_srgb,var(--neutral-400)_10%,transparent)_9px_10px)] dark:bg-none">
                      {t("Không có lịch học")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            {monthSessions.length === 0 ? (
              <div className="border-t border-b border-slate-200 dark:border-slate-800 py-10 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
                {t("Không có lịch học trong tháng này")}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {monthSessions.map((item) => {
                  const classInfo = classById.get(item.classId);
                  const statusLabel = t(getSessionDisplayStatus(item, clock));
                  const startObj = new Date(item.startsAt);
                  const endObj = new Date(item.endsAt);

                  return (
                    <article
                      className="py-3 px-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                      id={`session-${item.id}`}
                      key={item.id}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 min-w-0 flex-1">
                        <div className="flex items-center gap-2 shrink-0 sm:w-40 text-xs tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatDateDayMonth(startObj)}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {startObj.toLocaleTimeString(activeLocale(), {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            –
                            {endObj.toLocaleTimeString(activeLocale(), {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {classInfo ? (
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-mono font-semibold shrink-0">
                                {classInfo.code}
                              </span>
                            ) : null}
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {item.title}
                            </h2>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0 ${getMonthStatusBadgeClass(item.status)}`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          {classInfo ? (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              {classInfo.name} · {item.provider.replace("_", " ")}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {instructor && item.status === "SCHEDULED" ? (
                          <button
                            type="button"
                            onClick={() => void transition(item, "LIVE")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Play size={13} />
                            <span>{t("Bắt đầu")}</span>
                          </button>
                        ) : null}
                        {instructor && item.status === "LIVE" ? (
                          <button
                            type="button"
                            onClick={() => void transition(item, "COMPLETED")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>{t("Kết thúc")}</span>
                          </button>
                        ) : null}
                        {instructor &&
                        item.status === "SCHEDULED" &&
                        new Date(item.startsAt) > new Date() ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Pencil size={12} />
                              <span>{t("Đổi lịch")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void cancel(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 size={12} />
                              <span>{t("Hủy")}</span>
                            </button>
                          </>
                        ) : null}
                        {instructor ? (
                          item.status === "SCHEDULED" || item.status === "LIVE" ? (
                            <button
                              type="button"
                              onClick={() => void join(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <span>{t("Vào phòng")}</span>
                              <ExternalLink size={12} />
                            </button>
                          ) : null
                        ) : item.status === "LIVE" ? (
                          <button
                            type="button"
                            onClick={() => void join(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>{t("Vào phòng")}</span>
                            <ExternalLink size={12} />
                          </button>
                        ) : item.status === "SCHEDULED" ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold cursor-not-allowed"
                          >
                            {t("Chưa tới giờ")}
                          </button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </SectionState>

      {instructor ? (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={editing ? t("Đổi lịch buổi học") : t("Thêm buổi học mới")}
        >
          <form
            className="space-y-4"
            noValidate
            onSubmit={(e) => void (editing ? update(e) : create(e))}
          >
            <Field error={formErrors.classId} label="Lớp học">
              <SearchableSelect
                aria-label="Tìm và chọn lớp học"
                disabled={Boolean(editing)}
                onChange={(value) => {
                  setForm({ ...form, classId: value });
                  if (formErrors.classId) setFormErrors((prev) => ({ ...prev, classId: undefined }));
                }}
                options={classes.map((item) => ({
                  value: item.id,
                  label: `${item.code} — ${item.name}`,
                  description: item.term,
                  keywords: item.id,
                }))}
                placeholder="Gõ mã hoặc tên lớp để lọc…"
                value={form.classId}
              />
            </Field>
            <Field error={formErrors.title} label="Tên buổi học">
              <input
                aria-invalid={Boolean(formErrors.title) || undefined}
                className={withInputError(inputClass, formErrors.title)}
                maxLength={255}
                required
                value={form.title}
                onChange={(e) => {
                  const cleaned = sanitizeSingleLineInput(e.target.value, 255);
                  setForm({ ...form, title: cleaned });
                  if (formErrors.title) {
                    setFormErrors((prev) => ({
                      ...prev,
                      title: validateTextLength(cleaned, 3, 255, "Tên buổi học") || undefined,
                    }));
                  }
                }}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field error={formErrors.startsAt} label="Bắt đầu">
                <input
                  aria-invalid={Boolean(formErrors.startsAt) || undefined}
                  className={withInputError(inputClass, formErrors.startsAt)}
                  required
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(e) => {
                    setForm({ ...form, startsAt: e.target.value });
                    if (formErrors.startsAt) setFormErrors((prev) => ({ ...prev, startsAt: undefined }));
                  }}
                />
              </Field>
              <Field error={formErrors.endsAt} label="Kết thúc">
                <input
                  aria-invalid={Boolean(formErrors.endsAt) || undefined}
                  className={withInputError(inputClass, formErrors.endsAt)}
                  required
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={(e) => {
                    setForm({ ...form, endsAt: e.target.value });
                    if (formErrors.endsAt) setFormErrors((prev) => ({ ...prev, endsAt: undefined }));
                  }}
                />
              </Field>
            </div>
            <Field error={formErrors.meetingUrl} label="Link Google Meet">
              <input
                aria-invalid={Boolean(formErrors.meetingUrl) || undefined}
                className={withInputError(inputClass, formErrors.meetingUrl)}
                maxLength={1000}
                placeholder="https://meet.google.com/abc-defg-hij"
                required={form.provider === "GOOGLE_MEET"}
                type="url"
                value={form.meetingUrl}
                onChange={(e) => {
                  const cleaned = sanitizeUrlInput(e.target.value, 1000);
                  setForm({ ...form, meetingUrl: cleaned });
                  if (formErrors.meetingUrl) {
                    setFormErrors((prev) => ({
                      ...prev,
                      meetingUrl:
                        form.provider === "GOOGLE_MEET" && !normalizeGoogleMeetUrlInput(cleaned)
                          ? GOOGLE_MEET_URL_ERROR
                          : undefined,
                    }));
                  }
                }}
              />
            </Field>
            <Button disabled={!editing && !form.classId} type="submit">
              {t("Xác nhận lịch")}
            </Button>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
