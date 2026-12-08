"use client";

<<<<<<< HEAD
import { CheckCheck, Eye, History, RotateCcw, Trash2, Undo2, Upload, UserPlus, UsersRound } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/page-header";
import { SearchableSelect } from "@/components/searchable-select";
import { Button, Field, inputClass, Modal, Tabs } from "@/components/ui";
import { UserPicker } from "@/components/user-picker";
import { apiRequest, previewApiFile } from "@/lib/api-client";
import { MaterialSearchControls, useMaterialSearch } from "@/components/material-search";
import { hasPermission } from "@/lib/access-control";
import { useScrollToLinked } from "@/lib/deep-link";
import type { ChatReport, ClassRoster, EnrollmentImportResult, Exam, InstructorRole, LearningClass, Material } from "@/lib/learning-types";
import { activeLocale } from "@/i18n/runtime";
import { useApp } from "@/providers/app-provider";

type ReviewDecision = "APPROVE" | "RETURN";
type ChatReportAction = "RECALL" | "DISMISS" | "RESTORE" | "UPHOLD";

// Tiêu đề hộp thoại và yêu cầu lý do cho từng quyết định với báo cáo tin nhắn.
const CHAT_DECISIONS: Record<ChatReportAction, { title: string; label: string; required: boolean; done: string }> = {
  RECALL: { title: "Thu hồi tin nhắn", label: "Lý do thu hồi — người gửi sẽ nhận được", required: true, done: "Đã thu hồi tin nhắn và báo cho người gửi, người báo cáo." },
  DISMISS: { title: "Bỏ qua báo cáo", label: "Ghi chú — không bắt buộc", required: false, done: "Đã bỏ qua báo cáo và thông báo người báo cáo." },
  RESTORE: { title: "Khôi phục tin nhắn", label: "Kết luận kháng nghị — người gửi sẽ nhận được", required: true, done: "Đã khôi phục tin nhắn và báo cho người gửi." },
  UPHOLD: { title: "Giữ nguyên thu hồi", label: "Kết luận kháng nghị — người gửi sẽ nhận được", required: true, done: "Đã giữ nguyên thu hồi và báo cho người gửi." },
};

/** Tập trung thao tác nhân sự lớp, ghi danh và duyệt nội dung/đề thi. */
=======
import { Trash2, UserPlus, UsersRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessDenied } from "@/shared/auth/access-denied";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchableSelect } from "@/shared/ui/searchable-select";
import { Button, Field, inputClass } from "@/shared/ui/ui";
import { UserPicker } from "@/shared/ui/user-picker";
import { apiRequest } from "@/lib/api-client";
import { hasPermission } from "@/lib/access-control";
import type { ClassRoster, EnrollmentImportResult, InstructorRole, LearningClass } from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";

/** Quản lý nhân sự và thành viên các lớp học. */
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
export default function ClassOperationsPage() {
  const { session, notify } = useApp();
  const searchParams = useSearchParams();
  const canManage = ["SYSTEM_ADMIN", "CENTER_MANAGER"].includes(session.roleCode) && hasPermission(session, "class:manage");
  const [classes, setClasses] = useState<LearningClass[]>([]);
  const [member, setMember] = useState({ classId: "", instructorId: "", instructorRole: "PRIMARY" as InstructorRole, learnerId: "" });
  const [roster, setRoster] = useState<ClassRoster | null>(null);
  const [bulkLearners, setBulkLearners] = useState("");
  const [importResults, setImportResults] = useState<EnrollmentImportResult[]>([]);
<<<<<<< HEAD
  const [reviewingExam, setReviewingExam] = useState<Exam | null>(null);
  const [decision, setDecision] = useState<ReviewDecision>("APPROVE");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [activeTab, setActiveTab] = useState<"members" | "materials" | "exams" | "chat-reports">(searchParams.get("tab") === "chat-reports" ? "chat-reports" : "members");
  const [chatReportView, setChatReportView] = useState<"OPEN" | "DONE">("OPEN");
  const [chatReports, setChatReports] = useState<ChatReport[]>([]);
  const [chatDecision, setChatDecision] = useState<{ report: ChatReport; action: ChatReportAction } | null>(null);
  const [chatNote, setChatNote] = useState("");
  const [chatSaving, setChatSaving] = useState(false);
  const linkedChatReportId = searchParams.get("reportId") ?? undefined;
=======
  const activeClassId = useRef("");
  const rosterRequestVersion = useRef(0);
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5

  /** Nạp danh sách lớp và khởi tạo lớp được chọn. */
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!canManage) return;
    try {
      const classData = await apiRequest<LearningClass[]>("/classes", { roleCode: session.roleCode, signal });
      if (signal?.aborted) return;
      setClasses(classData);
      setMember((current) => ({ ...current, classId: current.classId || classData[0]?.id || "" }));
    } catch (error) {
      if (!signal?.aborted) notify(error instanceof Error ? error.message : "Không tải được dữ liệu điều hành.", "error");
    }
  }, [canManage, notify, session.roleCode]);

  /** Nạp giảng viên và học viên của lớp để hiển thị, phân công hoặc gỡ thành viên. */
  const loadRoster = useCallback(async (classId: string, signal?: AbortSignal) => {
    if (!classId || !canManage || classId !== activeClassId.current) return;
    const requestVersion = ++rosterRequestVersion.current;
    try {
      const data = await apiRequest<ClassRoster>(`/manager/classes/${classId}/roster`, { roleCode: session.roleCode, signal });
      if (requestVersion === rosterRequestVersion.current && !signal?.aborted && classId === activeClassId.current) setRoster(data);
    } catch (error) {
      if (requestVersion === rosterRequestVersion.current && !signal?.aborted && classId === activeClassId.current) {
        notify(error instanceof Error ? error.message : "Không tải được danh sách lớp.", "error");
      }
    }
  }, [canManage, notify, session.roleCode]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load]);

  useEffect(() => {
    activeClassId.current = member.classId;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadRoster(member.classId, controller.signal), 0);
    return () => { window.clearTimeout(timer); controller.abort(); rosterRequestVersion.current += 1; };
  }, [loadRoster, member.classId]);

<<<<<<< HEAD
  /** Nạp báo cáo tin nhắn đang chờ hoặc đã xử lý. */
  const loadChatReports = useCallback(async () => {
    if (!canManage) return;
    try { setChatReports(await apiRequest<ChatReport[]>(`/chat/reports?view=${chatReportView}`, { roleCode: session.roleCode })); }
    catch (error) { notify(error instanceof Error ? error.message : "Không tải được báo cáo tin nhắn.", "error"); }
  }, [canManage, chatReportView, notify, session.roleCode]);

  useEffect(() => { const timer = window.setTimeout(() => void loadChatReports(), 0); return () => window.clearTimeout(timer); }, [loadChatReports]);

  // Mở từ thông báo khi đang ở trang này: chuyển sang tab báo cáo tin nhắn đang chờ.
  useEffect(() => {
    if (searchParams.get("tab") !== "chat-reports") return;
    const timer = window.setTimeout(() => { setActiveTab("chat-reports"); setChatReportView("OPEN"); }, 0);
    return () => window.clearTimeout(timer);
  }, [searchParams]);
  useScrollToLinked(linkedChatReportId ? `chat-report-${linkedChatReportId}` : undefined, activeTab === "chat-reports" && chatReports.length > 0);

  /** Lưu quyết định với báo cáo tin nhắn hoặc kháng nghị của người gửi. */
  const resolveChatReport = async (event: FormEvent) => {
    event.preventDefault();
    if (!chatDecision) return;
    setChatSaving(true);
    try {
      await apiRequest(`/chat/reports/${chatDecision.report.id}`, { method: "PATCH", roleCode: session.roleCode, body: JSON.stringify({ action: chatDecision.action, note: chatNote.trim() || undefined }) });
      notify(CHAT_DECISIONS[chatDecision.action].done);
      setChatDecision(null);
      setChatNote("");
      await loadChatReports();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không xử lý được báo cáo.", "error");
    } finally {
      setChatSaving(false);
    }
  };

  /** Gọi đúng endpoint để phân công giảng viên hoặc ghi danh học viên đã chọn. */
=======
  /** Phân công giảng viên hoặc ghi danh học viên đã chọn vào lớp. */
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const assign = async (kind: "instructors" | "enrollments") => {
    const userId = kind === "instructors" ? member.instructorId : member.learnerId;
    if (!member.classId || !userId.trim()) return;
    try {
      await apiRequest(`/manager/classes/${member.classId}/${kind}`, {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify(kind === "instructors" ? { userId: userId.trim(), role: member.instructorRole } : { userId: userId.trim() }),
      });
      notify(kind === "instructors" ? "Đã phân công giảng viên." : "Đã ghi danh học viên.");
      setMember({ ...member, [kind === "instructors" ? "instructorId" : "learnerId"]: "" });
      await load();
      await loadRoster(member.classId);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không cập nhật được thành viên.", "error");
    }
  };

  /** Ghi danh hàng loạt từ danh sách tài khoản nhập vào và hiển thị kết quả từng dòng. */
  const importEnrollments = async () => {
    const userIds = bulkLearners.split(/[\n,;]+/).map((value) => value.trim()).filter(Boolean);
    if (!member.classId || !userIds.length) return;
    try {
      const results = await apiRequest<EnrollmentImportResult[]>(`/manager/classes/${member.classId}/enrollments/import`, {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({ userIds }),
      });
      setImportResults(results);
      setBulkLearners("");
      await Promise.all([load(), loadRoster(member.classId)]);
      notify(`Đã xử lý ${results.length} dòng ghi danh.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không nhập được danh sách.", "error");
    }
  };

  /** Gỡ thành viên khỏi đúng nhóm nhân sự của lớp rồi tải lại danh sách. */
  const removeMember = async (kind: "instructors" | "enrollments", userId: string) => {
    const reason = window.prompt(kind === "instructors" ? "Lý do gỡ phân công giảng viên" : "Lý do gỡ học viên khỏi lớp");
    if (!reason) return;
    try {
      await apiRequest(`/manager/classes/${member.classId}/${kind}/${userId}/remove`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ reason }),
      });
      await Promise.all([load(), loadRoster(member.classId)]);
      notify("Đã cập nhật thành viên và lưu lịch sử.");
    } catch (error) {
<<<<<<< HEAD
      notify(error instanceof Error ? error.message : "Không kiểm duyệt được học liệu.", "error");
    }
  };

  /** Mở bản xem trước để quản lý đọc nội dung trước khi quyết định. */
  const previewMaterial = async (item: Material) => {
    try {
      const access = await apiRequest<{ url: string }>(`/materials/${item.id}/access?action=PREVIEW`, { roleCode: session.roleCode });
      await previewApiFile(access.url, session.roleCode, item.name);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không mở được bản xem trước.", "error");
    }
  };

  /** Mở hộp thoại duyệt và đặt lại quyết định/ghi chú cho đúng đề thi. */
  const openExamReview = (item: Exam) => {
    setReviewingExam(item);
    setDecision("APPROVE");
    setReviewNote("");
  };

  /** Gửi quyết định duyệt đề thi và làm mới hàng đợi sau khi thành công. */
  const submitExamReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reviewingExam) return;
    if (decision === "RETURN" && reviewNote.trim().length < 5) {
      notify("Lý do trả đề phải có ít nhất 5 ký tự.", "error");
      return;
    }
    setReviewing(true);
    try {
      await apiRequest(`/manager/exams/${reviewingExam.id}/approve`, {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({ decision, reviewNote: reviewNote.trim() || undefined }),
      });
      notify(decision === "APPROVE" ? "Đã phê duyệt và khóa phiên bản đề thi." : "Đã trả đề cho giảng viên chỉnh sửa.");
      setReviewingExam(null);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không cập nhật được kết quả duyệt đề.", "error");
    } finally {
      setReviewing(false);
=======
      notify(error instanceof Error ? error.message : "Không gỡ được thành viên.", "error");
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    }
  };

  if (!canManage) return <AccessDenied />;
  const selectedClassObj = classes.find((c) => c.id === member.classId);

  return (
<<<<<<< HEAD
    <div className="mx-auto max-w-7xl px-5 py-8 md:px-8 md:py-10">
      <PageHeader eyebrow="Center Management" title="Điều hành lớp học" description="Phân công, ghi danh, duyệt học liệu và phê duyệt đề thi theo đúng vai trò." />
      <Tabs className="mt-6" items={[{ value: "members", label: "Thành viên lớp", count: (roster?.instructors.length ?? 0) + (roster?.enrollments.filter((item) => item.status === "ACTIVE").length ?? 0) }, { value: "materials", label: "Học liệu chờ duyệt", count: materialSearch.total }, { value: "exams", label: "Đề thi chờ duyệt", count: pendingExams.length }, { value: "chat-reports", label: "Báo cáo tin nhắn", count: chatReportView === "OPEN" ? chatReports.length : undefined }]} label="Chọn nghiệp vụ điều hành" onChange={setActiveTab} value={activeTab} />
=======
    <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
      <PageHeader
        title="Điều hành lớp học"
        description="Phân công giảng viên, ghi danh và quản lý thành viên các lớp học."
      />
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5

      <div className="mt-4 flex flex-col lg:flex-row items-start gap-5">
        <aside className="w-full lg:w-64 shrink-0 space-y-3.5">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-xs space-y-1">
            <div className="px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Nghiệp vụ điều hành
            </div>

            <div className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 shadow-2xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <UsersRound size={18} className="text-sky-600 dark:text-sky-400" />
                <span className="truncate">Thành viên lớp</span>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums bg-sky-200/60 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200">
                {(roster?.instructors.length ?? 0) + (roster?.enrollments.filter((item) => item.status === "ACTIVE").length ?? 0)}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 p-4 shadow-xs text-xs space-y-2.5 hidden lg:block">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tóm tắt điều hành</div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>Tổng lớp:</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">{classes.length} lớp</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>Học viên đang học:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{roster?.enrollments.filter((item) => item.status === "ACTIVE").length ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>Giảng viên:</span>
              <span className="font-bold text-sky-600 dark:text-sky-400 tabular-nums">{roster?.instructors.length ?? 0}</span>
            </div>
            {selectedClassObj && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 truncate">
                Đang tác nghiệp: <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedClassObj.code}</span>
              </div>
            )}
          </div>
        </aside>

<<<<<<< HEAD
      {activeTab === "chat-reports" ? <section className="mt-7 border-y border-[var(--rule-strong)] bg-[var(--surface)]/65 p-6">
          <h2 className="font-heading text-xl font-extrabold">Báo cáo tin nhắn</h2>
          <div className="mt-4 flex gap-2">
            <Button onClick={() => setChatReportView("OPEN")} type="button" variant={chatReportView === "OPEN" ? "primary" : "ghost"}>Cần xử lý</Button>
            <Button onClick={() => setChatReportView("DONE")} type="button" variant={chatReportView === "DONE" ? "primary" : "ghost"}>Đã xử lý</Button>
          </div>
          <div className="mt-4 space-y-3">
            {chatReports.length ? chatReports.map((report) => (
              <article className="rounded-xl bg-slate-50 p-4" id={`chat-report-${report.id}`} key={report.id}>
                <p className="text-xs text-slate-500">{report.conversationType === "CLASS" ? "Chat lớp" : "Chat riêng"}: {report.conversationTitle} · {new Date(report.createdAt).toLocaleString(activeLocale())}</p>
                <div className="mt-2 rounded-lg border border-[var(--rule)] bg-[var(--surface)] p-3 text-sm">
                  <p className="text-xs font-bold text-[var(--accent)]">{report.message.senderName}{report.message.recalled ? " · đã thu hồi" : ""}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{report.message.content}</p>
                  {report.message.attachmentNames.length ? <p className="mt-1 text-xs text-slate-500">Tệp: {report.message.attachmentNames.join(", ")}</p> : null}
                </div>
                <p className="mt-2 text-sm"><span className="font-bold">{report.reporterName}</span> báo cáo: {report.reason}</p>
                {report.status !== "OPEN" ? <p className="mt-2 text-xs text-slate-500">{report.status === "DISMISSED" ? "Đã bỏ qua" : "Đã thu hồi tin nhắn"}{report.resolvedAt ? ` · ${new Date(report.resolvedAt).toLocaleString(activeLocale())}` : ""}{report.resolution ? ` · ${report.resolution}` : ""}</p> : null}
                {report.appeal ? (
                  <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                    <p><span className="font-bold">Người gửi kháng nghị:</span> {report.appeal.reason}</p>
                    {report.appeal.resolvedAt ? <p className="mt-1 text-xs text-slate-600">{report.status === "RESTORED" ? "Đã khôi phục tin nhắn" : "Giữ nguyên thu hồi"} · {new Date(report.appeal.resolvedAt).toLocaleString(activeLocale())}{report.appeal.resolution ? ` · ${report.appeal.resolution}` : ""}</p> : null}
                  </div>
                ) : null}
                {report.status === "OPEN" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button onClick={() => setChatDecision({ report, action: "RECALL" })} type="button" variant="danger"><Undo2 size={15} />Thu hồi tin nhắn</Button>
                    <Button onClick={() => setChatDecision({ report, action: "DISMISS" })} type="button" variant="secondary">Bỏ qua</Button>
                  </div>
                ) : report.status === "APPEALED" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button onClick={() => setChatDecision({ report, action: "RESTORE" })} type="button"><RotateCcw size={15} />Khôi phục tin nhắn</Button>
                    <Button onClick={() => setChatDecision({ report, action: "UPHOLD" })} type="button" variant="secondary">Giữ nguyên thu hồi</Button>
                  </div>
                ) : null}
              </article>
            )) : <p className="py-8 text-center text-sm text-slate-400">{chatReportView === "OPEN" ? "Không có báo cáo tin nhắn cần xử lý." : "Chưa có báo cáo tin nhắn đã xử lý."}</p>}
          </div>
        </section> : null}

      <Modal open={Boolean(chatDecision)} onClose={() => { if (!chatSaving) { setChatDecision(null); setChatNote(""); } }} title={chatDecision ? CHAT_DECISIONS[chatDecision.action].title : ""} description={chatDecision ? `${chatDecision.report.message.senderName}: ${chatDecision.report.message.content.slice(0, 120)}` : undefined}>
        {chatDecision ? (
          <form className="space-y-4" onSubmit={(event) => void resolveChatReport(event)}>
            <Field label={CHAT_DECISIONS[chatDecision.action].label}>
              <textarea autoFocus className={inputClass} maxLength={1000} minLength={CHAT_DECISIONS[chatDecision.action].required ? 3 : undefined} required={CHAT_DECISIONS[chatDecision.action].required} rows={4} value={chatNote} onChange={(event) => setChatNote(event.target.value)} />
            </Field>
            <Button loading={chatSaving} type="submit" variant={chatDecision.action === "RECALL" ? "danger" : "primary"}>Xác nhận</Button>
          </form>
        ) : null}
      </Modal>

      <Modal open={Boolean(reviewingExam)} onClose={() => setReviewingExam(null)} title="Phê duyệt đề thi" description={reviewingExam ? `${reviewingExam.title} · phiên bản ${reviewingExam.version}` : undefined}>
        <form className="space-y-4" onSubmit={(event) => void submitExamReview(event)}>
          <Field label="Quyết định">
            <select className={inputClass} value={decision} onChange={(event) => setDecision(event.target.value as ReviewDecision)}>
              <option value="APPROVE">Phê duyệt và xuất bản</option>
              <option value="RETURN">Trả về để chỉnh sửa</option>
            </select>
          </Field>
          <Field label={decision === "RETURN" ? "Lý do trả đề — bắt buộc" : "Ghi chú duyệt — không bắt buộc"}>
            <textarea className={inputClass} minLength={decision === "RETURN" ? 5 : undefined} required={decision === "RETURN"} rows={4} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} />
          </Field>
          <Button loading={reviewing} type="submit" variant={decision === "RETURN" ? "danger" : "primary"}>
            {decision === "RETURN" ? <RotateCcw size={16} /> : <CheckCheck size={16} />}{decision === "RETURN" ? "Trả đề" : "Phê duyệt"}
          </Button>
        </form>
      </Modal>
=======
        <main className="flex-1 min-w-0 w-full space-y-4">
          <section className="space-y-4">
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap sm:flex-nowrap items-center gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <UsersRound size={17} className="text-sky-600 dark:text-sky-400" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Lớp tác nghiệp:</span>
              </div>
              <div className="flex-1 min-w-[240px]">
                <SearchableSelect
                  aria-label="Tìm và chọn lớp học"
                  onChange={(value) => {
                    setMember({ ...member, classId: value });
                    setRoster(null);
                    setImportResults([]);
                  }}
                  options={classes.map((item) => ({
                    value: item.id,
                    label: `${item.code} — ${item.name}`,
                    description: `${item.term} · ${item.status}`,
                    keywords: item.id,
                  }))}
                  placeholder="Gõ mã hoặc tên lớp để lọc…"
                  value={member.classId}
                />
              </div>
              {selectedClassObj && (
                <div className="shrink-0 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 text-xs font-bold tabular-nums">
                    {roster?.enrollments.filter((item) => item.status === "ACTIVE").length ?? 0} học viên
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 border border-purple-200/80 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 text-xs font-bold tabular-nums">
                    {roster?.instructors.length ?? 0} giảng viên
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">Đội ngũ giảng dạy</h3>
                  <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px_auto]">
                    <UserPicker
                      classId={member.classId}
                      label="Chọn giảng viên"
                      onChange={(userId) => setMember({ ...member, instructorId: userId })}
                      role="INSTRUCTOR"
                      value={member.instructorId}
                    />
                    <Field label="Vai trò">
                      <select
                        className={inputClass}
                        value={member.instructorRole}
                        onChange={(event) => setMember({ ...member, instructorRole: event.target.value as InstructorRole })}
                      >
                        <option value="PRIMARY">Giảng viên chính</option>
                        <option value="CO_INSTRUCTOR">Đồng giảng viên</option>
                      </select>
                    </Field>
                    <div className="flex items-end">
                      <Button
                        aria-label="Phân công giảng viên"
                        disabled={!member.instructorId}
                        onClick={() => void assign("instructors")}
                      >
                        <UserPlus size={16} /> Thêm
                      </Button>
                    </div>
                  </div>

                  <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                    {roster?.instructors.length ? (
                      roster.instructors.map((item) => (
                        <div className="flex items-center justify-between gap-3 py-3" key={item.instructorId}>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="size-8 rounded-full bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 font-bold grid place-items-center text-xs shrink-0">
                              {(item.displayName ?? item.instructorId).slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                                {item.displayName ?? item.instructorId}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {item.email ? `${item.email} · ` : ""}
                                <span className={item.role === "PRIMARY" ? "text-purple-600 dark:text-purple-400 font-semibold" : ""}>
                                  {item.role === "PRIMARY" ? "Giảng viên chính" : "Đồng giảng viên"}
                                </span>
                              </p>
                            </div>
                          </div>
                          <Button
                            aria-label={`Gỡ ${item.displayName ?? item.instructorId}`}
                            onClick={() => void removeMember("instructors", item.instructorId)}
                            variant="ghost"
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1.5 h-auto"
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-xs text-slate-400">Chưa có giảng viên nào được phân công.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">Ghi danh học viên</h3>
                  <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <UserPicker
                      classId={member.classId}
                      label="Chọn học viên"
                      onChange={(userId) => setMember({ ...member, learnerId: userId })}
                      role="LEARNER"
                      value={member.learnerId}
                    />
                    <div className="flex items-end">
                      <Button
                        aria-label="Ghi danh học viên"
                        disabled={!member.learnerId}
                        onClick={() => void assign("enrollments")}
                      >
                        <UserPlus size={16} /> Ghi danh
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <Field label="Ghi danh hàng loạt (nhập ID học viên, phân tách bằng dấu phẩy hoặc xuống dòng)">
                      <textarea
                        className={`${inputClass} text-xs`}
                        onChange={(event) => setBulkLearners(event.target.value)}
                        placeholder="usr-learner-01, usr-learner-02..."
                        rows={2}
                        value={bulkLearners}
                      />
                    </Field>
                    <div className="mt-2 flex justify-end">
                      <Button
                        disabled={!bulkLearners.trim()}
                        onClick={() => void importEnrollments()}
                        variant="secondary"
                      >
                        Nhập danh sách
                      </Button>
                    </div>
                  </div>

                  {importResults.length ? (
                    <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 text-xs space-y-1 max-h-32 overflow-y-auto">
                      {importResults.map((item, index) => (
                        <p
                          className={
                            item.status === "ENROLLED"
                              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                              : item.status === "FAILED"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-amber-600 dark:text-amber-400"
                          }
                          key={`${item.userId}-${index}`}
                        >
                          {item.userId}: {item.message}
                        </p>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-5 max-h-56 divide-y divide-slate-100 dark:divide-slate-800 overflow-auto border-t border-slate-100 dark:border-slate-800">
                    {roster?.enrollments.filter((item) => item.status === "ACTIVE").map((item) => (
                      <div className="flex items-center justify-between gap-3 py-2.5" key={item.learnerId}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="size-7 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-bold grid place-items-center text-xs shrink-0">
                            {(item.displayName ?? item.learnerId).slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                              {item.displayName ?? item.learnerId}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {item.email ? `${item.email} · ` : ""}
                              {item.source === "MANUAL" ? "Thủ công" : "Nhập hàng loạt"}
                            </p>
                          </div>
                        </div>
                        <Button
                          aria-label={`Gỡ ${item.displayName ?? item.learnerId}`}
                          onClick={() => void removeMember("enrollments", item.learnerId)}
                          variant="ghost"
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1 h-auto"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    </div>
  );
}
