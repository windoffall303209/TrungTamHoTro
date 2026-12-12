"use client";

import { Check, CirclePlus, Eye, FileQuestion, ImagePlus, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessDenied } from "@/shared/auth/access-denied";
import { PageHeader } from "@/shared/ui/page-header";
import { QuestionRenderPreview } from "@/features/questions/question-render-preview";
import { useServerPagination, type PaginatedResponse } from "@/shared/hooks/use-server-pagination";
import { SectionState } from "@/shared/ui/section-state";
import { SearchableSelect } from "@/shared/ui/searchable-select";
import { Button, Field, FormattedTextarea, inputClass, Modal, Pagination, StatusBadge } from "@/shared/ui/ui";
import { hasPermission } from "@/lib/access-control";
import { apiRequest } from "@/lib/api-client";
import type { Course, Question, QuestionImportResult } from "@/lib/learning-types";
import { formatFileSize } from "@/lib/materials";
import { useApp } from "@/providers/app-provider";

type QuestionType = Question["type"];
type QuestionForm = { courseId: string; type: QuestionType; content: string; options: string[]; correctAnswers: string[]; difficulty: Question["difficulty"]; tags: string };
type FormErrors = Partial<Record<"courseId" | "content" | "options" | "correctAnswers" | "image", string>>;

const typeMeta: Record<QuestionType, { label: string; description: string }> = {
  SINGLE_CHOICE: { label: "Một đáp án", description: "Người học chọn đúng một lựa chọn." },
  MULTIPLE_CHOICE: { label: "Nhiều đáp án", description: "Người học có thể chọn nhiều lựa chọn đúng." },
  TRUE_FALSE: { label: "Đúng / Sai", description: "Hai lựa chọn cố định, chọn một đáp án đúng." },
  SHORT_ANSWER: { label: "Trả lời ngắn", description: "Người học nhập câu trả lời; giảng viên chấm thủ công." },
  ESSAY: { label: "Tự luận", description: "Người học viết bài; giảng viên chấm thủ công." },
};
const objectiveTypes: QuestionType[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"];
/** Tạo state biểu mẫu mới để không tái sử dụng tham chiếu giữa các lần mở editor. */
const createBlankForm = (): QuestionForm => ({ courseId: "", type: "SINGLE_CHOICE", content: "", options: ["", ""], correctAnswers: [], difficulty: 2, tags: "" });
/** Chuẩn hóa khoảng trắng và chuyển tags dạng chuỗi thành payload mảng cho API. */
const toPayload = (form: QuestionForm) => ({ ...form, content: form.content.trim(), options: form.options.map((value) => value.trim()).filter(Boolean), correctAnswers: form.correctAnswers.map((value) => value.trim()).filter(Boolean), tags: form.tags.split(",").map((value) => value.trim()).filter(Boolean) });

/** Kiểm tra quy tắc theo loại câu hỏi trước khi gửi; API vẫn là lớp xác thực có thẩm quyền. */
const validateForm = (form: QuestionForm): FormErrors => {
  const errors: FormErrors = {};
  const options = form.options.map((value) => value.trim()).filter(Boolean);
  if (!form.courseId) errors.courseId = "Chọn khóa học để phân loại và tái sử dụng câu hỏi.";
  if (form.content.trim().length < 5) errors.content = "Nội dung cần ít nhất 5 ký tự.";
  if (objectiveTypes.includes(form.type)) {
    if (options.length < 2) errors.options = "Câu trắc nghiệm cần ít nhất hai lựa chọn có nội dung.";
    else if (new Set(options).size !== options.length) errors.options = "Các lựa chọn không được trùng nhau.";
    if (form.type === "MULTIPLE_CHOICE" && form.correctAnswers.length < 1) errors.correctAnswers = "Chọn ít nhất một đáp án đúng.";
    if ((form.type === "SINGLE_CHOICE" || form.type === "TRUE_FALSE") && form.correctAnswers.length !== 1) errors.correctAnswers = "Chọn đúng một đáp án đúng.";
  }
  return errors;
};

const QUESTION_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const QUESTION_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/** Render bản xem trước nội dung giàu định dạng, công thức LaTeX, ảnh và các lựa chọn. */
function QuestionPreview({ form, imageUrl }: { form: QuestionForm; imageUrl?: string }) {
  const isObjective = objectiveTypes.includes(form.type);
  const visibleOptions = isObjective ? form.options.filter((option) => option.trim()) : [];
  const correctOptionIndexes = visibleOptions
    .map((option, index) => (form.correctAnswers.includes(option) ? index : -1))
    .filter((index) => index >= 0);

  return (
    <aside className="lg:sticky lg:top-0 lg:self-start">
      <div className="border-y border-slate-300 dark:border-slate-700 bg-[var(--canvas)] px-5 py-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3"><h3 className="font-bold text-slate-900 dark:text-slate-100">Xem trước khi lưu</h3><span className="text-xs font-bold text-slate-600 dark:text-slate-400">{typeMeta[form.type].label}</span></div>
        <div className="py-5">
          <QuestionRenderPreview
            content={form.content}
            emptyContentText="Nội dung câu hỏi sẽ xuất hiện tại đây."
            imageUrl={imageUrl}
            options={visibleOptions}
            correctOptionIndexes={correctOptionIndexes}
            referenceAnswers={!isObjective ? form.correctAnswers.filter((ans) => ans.trim()) : []}
            referenceLabel={form.type === "ESSAY" ? "Hướng dẫn chấm:" : "Ý trả lời tham khảo:"}
          />
          {!visibleOptions.length && form.type === "SHORT_ANSWER" ? <div className="mt-4 min-h-11 border-b border-slate-300 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-400">Câu trả lời ngắn của học viên</div>
            : !visibleOptions.length && form.type === "ESSAY" ? <div className="mt-4 min-h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-sm text-slate-600 dark:text-slate-400">Bài làm tự luận của học viên</div> : null}
        </div>
        <p className="border-t border-slate-200 dark:border-slate-800 pt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">Hỗ trợ Markdown cho chữ đậm/nghiêng và LaTeX cho công thức trong nội dung lẫn lựa chọn.</p>
      </div>
    </aside>
  );
}

/** Quản lý ngân hàng câu hỏi, editor theo loại, ảnh minh họa và nhập hàng loạt. */
export default function QuestionsPage() {
  const { session, notify } = useApp();
  const searchParams = useSearchParams();
  const selectedCourseId = searchParams?.get("courseId") ?? "";
  const canView = ["SYSTEM_ADMIN", "INSTRUCTOR"].includes(session.roleCode) && hasPermission(session, "question:view");
  const canManage = session.roleCode === "INSTRUCTOR" && hasPermission(session, "question:manage");
  const canViewCourses = hasPermission(session, "course:view");
  const [items, setItems] = useState<Question[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({ courseId: selectedCourseId, type: "", difficulty: "", tag: "" });
  const [loading, setLoading] = useState(true);
  const pagination = useServerPagination(10);
  const { page: questionPage, pageSize: questionPageSize, syncResponse: syncQuestionPage } = pagination;
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorPreviewOpen, setEditorPreviewOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<QuestionForm>(createBlankForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importResults, setImportResults] = useState<QuestionImportResult[]>([]);
  const [existingImage, setExistingImage] = useState<Pick<Question, "imageUrl" | "imageName" | "imageSizeBytes"> | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const loadRequestId = useRef(0);
  const loadControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setFilters((current) => current.courseId === selectedCourseId ? current : { ...current, courseId: selectedCourseId });
  }, [selectedCourseId]);

  // Giải phóng URL ảnh tạm khi thay ảnh hoặc rời khỏi màn hình câu hỏi.
  useEffect(() => () => { if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl); }, [imagePreviewUrl]);

  // Nạp danh sách khóa học một lần để hiển thị bộ chọn và hạn chế gọi lại khi gõ tìm kiếm.
  useEffect(() => {
    if (!canView || !canViewCourses) return;
    let active = true;
    apiRequest<Course[]>("/manager/courses", { roleCode: session.roleCode })
      .then((courseData) => {
        if (active && Array.isArray(courseData)) setCourses(courseData);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [canView, canViewCourses, session.roleCode]);

  /** Nạp câu hỏi theo trang từ máy chủ dựa trên bộ lọc hiện tại và hủy truy vấn cũ đang bay. */
  const load = useCallback(async () => {
    if (!canView) return;
    const requestId = ++loadRequestId.current;
    loadControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    params.set("page", String(questionPage));
    params.set("pageSize", String(questionPageSize));
    try {
      const pageResult = await apiRequest<PaginatedResponse<Question>>(
        `/instructor/question-bank/questions/page?${params.toString()}`,
        { roleCode: session.roleCode, signal: controller.signal },
      );
      if (controller.signal.aborted || requestId !== loadRequestId.current) return;
      setItems(pageResult.items);
      syncQuestionPage(pageResult);
    } catch (error) {
      if (!controller.signal.aborted && requestId === loadRequestId.current) notify(error instanceof Error ? error.message : "Không tải được câu hỏi.", "error");
    } finally {
      if (!controller.signal.aborted && requestId === loadRequestId.current) setLoading(false);
    }
  }, [canView, filters, notify, questionPage, questionPageSize, query, session.roleCode, syncQuestionPage]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 180);
    return () => { clearTimeout(timer); loadRequestId.current += 1; loadControllerRef.current?.abort(); };
  }, [load]);

  /** Thu hồi URL xem trước và xóa tệp ảnh chỉ tồn tại cục bộ. */
  const clearLocalImage = () => {
    setImageFile(null); setImagePreviewUrl(null);
  };
  /** Đóng editor và xóa mọi state ảnh/bản ghi đang chỉnh sửa. */
  const closeEditor = () => { clearLocalImage(); setExistingImage(null); setRemoveExistingImage(false); setEditorPreviewOpen(false); setEditorOpen(false); };
  /** Khởi tạo một biểu mẫu sạch cho luồng tạo câu hỏi. */
  const openCreate = () => { clearLocalImage(); setEditingId(null); setExistingImage(null); setRemoveExistingImage(false); setForm(createBlankForm()); setErrors({}); setEditorPreviewOpen(false); setEditorOpen(true); };
  /** Đưa câu hỏi hiện có vào editor và giữ metadata ảnh đã lưu trên máy chủ. */
  const openEdit = (item: Question) => {
    clearLocalImage(); setEditingId(item.id); setErrors({}); setExistingImage(item.imageUrl ? item : null); setRemoveExistingImage(false); setEditorPreviewOpen(false);
    setForm({ courseId: item.courseId, type: item.type, content: item.content, options: item.options.length ? [...item.options] : ["", ""], correctAnswers: [...item.correctAnswers], difficulty: item.difficulty, tags: item.tags.join(", ") });
    setEditorOpen(true);
  };
  /** Kiểm tra MIME/kích thước ảnh câu hỏi và tạo bản xem trước tạm thời. */
  const selectImage = (file?: File) => {
    setErrors((current) => ({ ...current, image: undefined }));
    if (!file) return;
    if (!QUESTION_IMAGE_TYPES.includes(file.type)) { setErrors((current) => ({ ...current, image: "Chỉ chấp nhận ảnh PNG, JPEG hoặc WebP." })); return; }
    if (file.size < 1 || file.size > QUESTION_IMAGE_MAX_BYTES) { setErrors((current) => ({ ...current, image: "Ảnh phải có kích thước từ 1 byte đến 8 MB." })); return; }
    clearLocalImage();
    setImageFile(file); setImagePreviewUrl(URL.createObjectURL(file)); setRemoveExistingImage(false);
  };
  /** Xác thực biểu mẫu, lưu câu hỏi rồi đồng bộ thao tác thêm/xóa ảnh nếu có. */
  const saveQuestion = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateForm(form); setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { notify("Câu hỏi còn nội dung cần kiểm tra. Các lỗi đã được đánh dấu trong biểu mẫu.", "error"); return; }
    setSaving(true);
    try {
      let saved = await apiRequest<Question>(`/instructor/question-bank/questions${editingId ? `/${editingId}` : ""}`, { method: editingId ? "PATCH" : "POST", roleCode: session.roleCode, body: JSON.stringify(toPayload(form)) });
      if (imageFile) {
        const body = new FormData(); body.set("file", imageFile);
        saved = await apiRequest<Question>(`/instructor/question-bank/questions/${saved.id}/image`, { method: "POST", roleCode: session.roleCode, body });
      } else if (removeExistingImage && saved.imageUrl) {
        saved = await apiRequest<Question>(`/instructor/question-bank/questions/${saved.id}/image`, { method: "DELETE", roleCode: session.roleCode });
      }
      notify(editingId ? "Đã tạo và công bố phiên bản câu hỏi mới." : "Đã thêm và công bố câu hỏi vào ngân hàng.");
      closeEditor(); setEditingId(null); setForm(createBlankForm()); await load();
    } catch (error) { notify(error instanceof Error ? error.message : "Không lưu được câu hỏi.", "error"); }
    finally { setSaving(false); }
  };
  /** Phân tích dữ liệu nhập hàng loạt và tạo các câu hỏi hợp lệ trong khóa học. */
  const importQuestions = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true);
    try {
      const questions = importText.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line) as unknown);
      const results = await apiRequest<QuestionImportResult[]>("/instructor/question-bank/questions/import", { method: "POST", roleCode: session.roleCode, body: JSON.stringify({ questions }) });
      setImportResults(results); notify(`Đã xử lý ${results.length} dòng; ${results.filter((item) => item.status === "IMPORTED").length} dòng thành công.`); await load();
    } catch (error) { notify(error instanceof Error ? `Dữ liệu nhập không hợp lệ: ${error.message}` : "Không nhập được câu hỏi.", "error"); }
    finally { setSaving(false); }
  };
  /** Đổi loại câu và tái lập các trường đáp án phù hợp để tránh state không hợp lệ. */
  const changeType = (type: QuestionType) => {
    setErrors({});
    setForm((current) => {
      const reusableOptions = current.options.filter((option) => !["Đúng", "Sai"].includes(option));
      return { ...current, type, options: type === "TRUE_FALSE" ? ["Đúng", "Sai"] : objectiveTypes.includes(type) ? (reusableOptions.length >= 2 ? reusableOptions : ["", ""]) : [], correctAnswers: [] };
    });
  };
  /** Cập nhật một lựa chọn đồng thời thay thế giá trị tương ứng trong đáp án đúng. */
  const updateOption = (index: number, value: string) => {
    setForm((current) => { const previous = current.options[index] ?? ""; return { ...current, options: current.options.map((option, optionIndex) => optionIndex === index ? value : option), correctAnswers: current.correctAnswers.map((answer) => answer === previous ? value : answer) }; });
    setErrors((current) => ({ ...current, options: undefined }));
  };
  /** Bật/tắt đáp án đúng theo quy tắc một lựa chọn hoặc nhiều lựa chọn. */
  const toggleCorrect = (option: string) => {
    if (!option.trim()) return;
    setForm((current) => ({ ...current, correctAnswers: current.type === "MULTIPLE_CHOICE" ? current.correctAnswers.includes(option) ? current.correctAnswers.filter((answer) => answer !== option) : [...current.correctAnswers, option] : [option] }));
    setErrors((current) => ({ ...current, correctAnswers: undefined }));
  };
  /** Xóa lựa chọn và đồng thời loại nó khỏi tập đáp án đúng để giữ state nhất quán. */
  const removeOption = (index: number) => setForm((current) => { const removed = current.options[index]; return { ...current, options: current.options.filter((_, optionIndex) => optionIndex !== index), correctAnswers: current.correctAnswers.filter((answer) => answer !== removed) }; });

  if (!canView) return <AccessDenied />;
  return (
    <div className="w-full space-y-4">
      <PageHeader title="Ngân hàng câu hỏi" description="Soạn câu hỏi đa môn, định dạng chữ và công thức, kiểm tra trước khi đưa vào đề." actions={canManage ? <><Link className="inline-flex min-h-9.5 items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 hover:border-[var(--accent)]" href="/questions/scan"><ImagePlus size={16} />Quét ảnh đề</Link><Button onClick={() => setImportOpen(true)} variant="secondary" className="h-9.5 text-xs sm:text-sm"><Upload size={16} />Nhập JSONL</Button><Button onClick={openCreate} className="h-9.5 text-xs sm:text-sm"><Plus size={16} />Soạn câu hỏi</Button></> : undefined} />
      <section className="my-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 sm:p-4 shadow-xs">
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative md:col-span-2"><Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input aria-label="Tìm câu hỏi" className={`${inputClass} pl-9 text-xs sm:text-sm`} placeholder="Tìm nội dung hoặc thẻ…" value={query} onChange={(event) => { setQuery(event.target.value); pagination.resetPage(); }} /></div>
          {!selectedCourseId ? <SearchableSelect aria-label="Tìm và lọc khóa học" onChange={(value) => { setFilters({ ...filters, courseId: value }); pagination.resetPage(); }} options={courses.map((course) => ({ value: course.id, label: `${course.code} — ${course.name}`, description: `Phiên bản ${course.version}`, keywords: course.id }))} placeholder="Mọi khóa học" value={filters.courseId} /> : null}
          <select aria-label="Lọc dạng câu hỏi" className={`${inputClass} text-xs sm:text-sm`} value={filters.type} onChange={(event) => { setFilters({ ...filters, type: event.target.value }); pagination.resetPage(); }}><option value="">Mọi dạng</option>{Object.entries(typeMeta).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}</select>
          <select aria-label="Lọc độ khó" className={`${inputClass} text-xs sm:text-sm`} value={filters.difficulty} onChange={(event) => { setFilters({ ...filters, difficulty: event.target.value }); pagination.resetPage(); }}><option value="">Mọi độ khó</option><option value="1">Dễ</option><option value="2">Trung bình</option><option value="3">Khó</option></select>
          <input aria-label="Lọc chính xác theo thẻ" className={`${inputClass} text-xs sm:text-sm`} placeholder="Lọc chính xác theo thẻ…" value={filters.tag} onChange={(event) => { setFilters({ ...filters, tag: event.target.value }); pagination.resetPage(); }} />
        </div>
      </section>
      <SectionState loading={loading} empty={items.length === 0}>
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1 text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>{pagination.totalItems} câu hỏi phù hợp</span>
            <span>Trang {pagination.displayPage}/{pagination.totalPages}</span>
          </div>
          <div className="space-y-2.5">
            {items.map((item, index) => {
              const isObjective = objectiveTypes.includes(item.type);
              const correctOptionIndexes = isObjective
                ? item.correctAnswers.map((answer) => item.options.indexOf(answer)).filter((optionIndex) => optionIndex >= 0)
                : [];
              return (
              <article className="grid gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 sm:p-4 shadow-xs transition-all hover:border-sky-300 dark:hover:border-sky-700 md:grid-cols-[auto_minmax(0,1fr)_auto]" key={item.id}>
                <div className="grid size-10 place-items-center rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-extrabold text-sm border border-sky-100 dark:border-sky-800">
                  {(pagination.displayPage - 1) * pagination.pageSize + index + 1}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {typeMeta[item.type].label} · {item.difficulty === 1 ? "Dễ" : item.difficulty === 2 ? "Trung bình" : "Khó"} · Phiên bản {item.version}
                    </span>
                  </div>
                  <QuestionRenderPreview
                    className="mt-2"
                    content={item.content}
                    imageUrl={item.imageUrl}
                    options={isObjective ? item.options : []}
                    correctOptionIndexes={correctOptionIndexes}
                    referenceAnswers={!isObjective ? item.correctAnswers : []}
                    referenceLabel={item.type === "ESSAY" ? "Hướng dẫn chấm:" : "Ý trả lời tham khảo:"}
                  />
                  {!item.correctAnswers.length ? <p className="mt-2 text-xs text-slate-400">Chấm thủ công</p> : null}
                  <p className="mt-2 text-xs text-slate-400">{item.tags.length ? item.tags.map((tag) => `#${tag}`).join(" · ") : "Chưa gắn thẻ"}</p>
                </div>
                {canManage ? (
                  <div className="flex flex-wrap items-start justify-end gap-2">
                    <Button aria-label="Sửa thành phiên bản mới" onClick={() => openEdit(item)} variant="secondary" className="h-8 text-xs"><Pencil size={13} />Sửa</Button>
                    <FileQuestion aria-label="Đã công bố" className="ml-2 mt-1 text-emerald-600" size={22} />
                  </div>
                ) : null}
              </article>
              );
            })}
          </div>
          <Pagination itemLabel="câu hỏi" onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} page={pagination.displayPage} pageSize={pagination.pageSize} totalItems={pagination.totalItems} />
        </div>
      </SectionState>

      <Modal description={editingId ? "Bản hiện tại không thay đổi; lần lưu này tạo một phiên bản mới." : "Chọn dạng câu hỏi, nhập nội dung rồi kiểm tra bản xem trước trước khi lưu."} onClose={closeEditor} open={editorOpen} size="xl" title={editingId ? "Tạo phiên bản câu hỏi" : "Soạn câu hỏi"}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            {editorPreviewOpen ? "Bản xem trước giao diện sau khi render LaTeX" : "Dùng thanh công cụ cho chữ đậm, chữ nghiêng và công thức LaTeX."}
          </p>
          <Button
            aria-pressed={editorPreviewOpen}
            className="h-8 text-xs"
            onClick={() => setEditorPreviewOpen((prev) => !prev)}
            type="button"
            variant="secondary"
          >
            {editorPreviewOpen ? <Pencil size={13} /> : <Eye size={14} />}
            {editorPreviewOpen ? "Quay lại chỉnh sửa" : "Xem giao diện"}
          </Button>
        </div>
        <form className={editorPreviewOpen ? "space-y-6" : "grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]"} onSubmit={(event) => void saveQuestion(event)}>
          {editorPreviewOpen ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60">
                    {typeMeta[form.type].label}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                    {form.difficulty === 1 ? "Dễ" : form.difficulty === 2 ? "Trung bình" : "Khó"}
                  </span>
                </div>
                <QuestionRenderPreview
                  content={form.content}
                  imageUrl={imagePreviewUrl ?? (!removeExistingImage ? existingImage?.imageUrl : undefined)}
                  options={objectiveTypes.includes(form.type) ? form.options.filter((option) => option.trim()) : []}
                  correctOptionIndexes={
                    objectiveTypes.includes(form.type)
                      ? form.options
                          .filter((option) => option.trim())
                          .map((option, optionIndex) => (form.correctAnswers.includes(option) ? optionIndex : -1))
                          .filter((optionIndex) => optionIndex >= 0)
                      : []
                  }
                  referenceAnswers={!objectiveTypes.includes(form.type) ? form.correctAnswers.filter((ans) => ans.trim()) : []}
                  referenceLabel={form.type === "ESSAY" ? "Hướng dẫn chấm:" : "Ý trả lời tham khảo:"}
                />
                {form.tags.trim() ? (
                  <p className="text-xs text-slate-400">
                    {form.tags
                      .split(",")
                      .map((tag) => tag.trim())
                      .filter(Boolean)
                      .map((tag) => `#${tag}`)
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <Button loading={saving} type="submit">{editingId ? "Lưu phiên bản" : "Lưu câu hỏi"}</Button>
                <p className="text-xs text-slate-600 dark:text-slate-400">Câu hỏi được công bố ngay sau khi lưu thành công.</p>
              </div>
            </div>
          ) : (
            <>
          <div className="min-w-0 space-y-6">
            <section className="space-y-4"><div><h3 className="font-bold">Phân loại câu hỏi</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Thông tin này quyết định cách học viên trả lời và cách hệ thống chấm.</p></div>
              <div className="grid gap-3 sm:grid-cols-2"><div><Field label="Khóa học"><SearchableSelect aria-label="Tìm và chọn khóa học" onChange={(value) => { setForm({ ...form, courseId: value }); setErrors({ ...errors, courseId: undefined }); }} options={courses.map((course) => ({ value: course.id, label: `${course.code} — ${course.name}`, description: `Phiên bản ${course.version}`, keywords: course.id }))} placeholder="Gõ mã hoặc tên khóa học…" value={form.courseId} /></Field>{errors.courseId ? <p className="mt-1 text-xs font-semibold text-[var(--danger)]">{errors.courseId}</p> : null}</div><Field label="Độ khó"><select className={inputClass} value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: Number(event.target.value) as Question["difficulty"] })}><option value={1}>Dễ</option><option value={2}>Trung bình</option><option value={3}>Khó</option></select></Field></div>
              <fieldset><legend className="text-sm font-bold">Dạng câu hỏi</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{Object.entries(typeMeta).map(([value, meta]) => { const selected = form.type === value; return <button aria-pressed={selected} className={`min-h-16 rounded-xl border p-3 text-left transition-colors ${selected ? "border-[var(--action)] bg-sky-700 text-white" : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:border-[var(--accent)]"}`} key={value} onClick={() => changeType(value as QuestionType)} type="button"><span className="block text-sm font-bold">{meta.label}</span><span className={`mt-1 block text-xs leading-5 ${selected ? "text-[var(--rule)]" : "text-slate-600 dark:text-slate-400"}`}>{meta.description}</span></button>; })}</div></fieldset>
            </section>
            <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-6"><div><h3 className="font-bold">Nội dung hiển thị</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Dùng thanh công cụ cho chữ đậm, chữ nghiêng và công thức LaTeX.</p></div><FormattedTextarea error={errors.content} label="Nội dung câu hỏi" minLength={5} onChange={(content) => { setForm({ ...form, content }); setErrors({ ...errors, content: undefined }); }} placeholder={"Ví dụ: Tính **giá trị** của $x$ khi $2x + 4 = 10$."} required rows={5} value={form.content} />
              <div><p className="text-sm font-bold">Ảnh minh họa <span className="font-medium text-slate-600 dark:text-slate-400">— không bắt buộc</span></p><div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-[var(--canvas)] p-4"><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-bold text-slate-900 dark:text-slate-100 hover:border-[var(--accent)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]"><ImagePlus size={17} />{imageFile || existingImage?.imageUrl && !removeExistingImage ? "Thay ảnh" : "Chọn ảnh"}<input accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; selectImage(file); event.currentTarget.value = ""; }} type="file" /></label>{imageFile ? <><span className="min-w-0 flex-1 truncate text-sm text-slate-600 dark:text-slate-400">{imageFile.name} · {formatFileSize(imageFile.size)}</span><Button onClick={clearLocalImage} type="button" variant="ghost"><Trash2 size={16} />Bỏ ảnh mới</Button></> : existingImage?.imageUrl && !removeExistingImage ? <><span className="min-w-0 flex-1 truncate text-sm text-slate-600 dark:text-slate-400">{existingImage.imageName ?? "Ảnh hiện tại"}{existingImage.imageSizeBytes ? ` · ${formatFileSize(existingImage.imageSizeBytes)}` : ""}</span><Button onClick={() => setRemoveExistingImage(true)} type="button" variant="ghost"><Trash2 size={16} />Xóa ảnh</Button></> : <span className="text-sm text-slate-600 dark:text-slate-400">PNG, JPEG hoặc WebP · tối đa 8 MB</span>}</div>{errors.image ? <p className="mt-2 text-xs font-semibold text-[var(--danger)]">{errors.image}</p> : null}{removeExistingImage ? <button className="mt-2 text-sm font-bold text-sky-700 dark:text-sky-300 underline underline-offset-4" onClick={() => setRemoveExistingImage(false)} type="button">Hoàn tác xóa ảnh hiện tại</button> : null}</div>
            </section>
            {objectiveTypes.includes(form.type) ? <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-6"><div><h3 className="font-bold">Lựa chọn và đáp án đúng</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Mỗi lựa chọn là một mục riêng. Chọn đáp án đúng ngay bên cạnh, không cần gõ lại.</p></div>
              <div className="space-y-3">{form.options.map((option, index) => <div className="grid gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[var(--canvas)] p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start" key={index}><button aria-label={`Đánh dấu lựa chọn ${String.fromCharCode(65 + index)} là đáp án đúng`} aria-pressed={form.correctAnswers.includes(option) && Boolean(option.trim())} className={`mt-7 grid size-10 place-items-center rounded-lg border text-xs font-bold ${form.correctAnswers.includes(option) && option.trim() ? "border-[var(--success)] bg-[var(--success-fill)] text-[var(--status-on-fill)]" : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400"}`} disabled={!option.trim()} onClick={() => toggleCorrect(option)} title="Đánh dấu đáp án đúng" type="button">{form.correctAnswers.includes(option) && option.trim() ? <Check size={17} /> : String.fromCharCode(65 + index)}</button><FormattedTextarea compact disabled={form.type === "TRUE_FALSE"} label={`Lựa chọn ${String.fromCharCode(65 + index)}`} onChange={(value) => updateOption(index, value)} rows={2} value={option} />{form.type !== "TRUE_FALSE" && form.options.length > 2 ? <button aria-label={`Xóa lựa chọn ${String.fromCharCode(65 + index)}`} className="mt-7 grid size-10 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]" onClick={() => removeOption(index)} type="button"><Trash2 size={16} /></button> : <span />}</div>)}</div>
              {errors.options ? <p className="text-xs font-semibold text-[var(--danger)]">{errors.options}</p> : null}{errors.correctAnswers ? <p className="text-xs font-semibold text-[var(--danger)]">{errors.correctAnswers}</p> : null}{form.type !== "TRUE_FALSE" ? <Button onClick={() => setForm({ ...form, options: [...form.options, ""] })} type="button" variant="secondary"><CirclePlus size={16} />Thêm lựa chọn</Button> : null}
            </section> : null}
            {form.type === "SHORT_ANSWER" ? <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-6"><div><h3 className="font-bold">Ý trả lời tham khảo</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Không bắt buộc. Giảng viên vẫn là người chấm câu trả lời ngắn.</p></div>{form.correctAnswers.map((answer, index) => <div className="flex gap-2" key={index}><input aria-label={`Ý trả lời tham khảo ${index + 1}`} className={inputClass} onChange={(event) => setForm({ ...form, correctAnswers: form.correctAnswers.map((item, answerIndex) => answerIndex === index ? event.target.value : item) })} value={answer} /><button aria-label={`Xóa ý trả lời ${index + 1}`} className="grid size-11 shrink-0 place-items-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]" onClick={() => setForm({ ...form, correctAnswers: form.correctAnswers.filter((_, answerIndex) => answerIndex !== index) })} type="button"><Trash2 size={16} /></button></div>)}<Button onClick={() => setForm({ ...form, correctAnswers: [...form.correctAnswers, ""] })} type="button" variant="secondary"><CirclePlus size={16} />Thêm ý tham khảo</Button></section> : null}
            {form.type === "ESSAY" ? <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-6"><div><h3 className="font-bold">Hướng dẫn chấm</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Không hiển thị cho học viên trong lúc làm bài. Có thể dùng định dạng và công thức.</p></div><FormattedTextarea label="Đáp án tham khảo hoặc tiêu chí chấm" onChange={(value) => setForm({ ...form, correctAnswers: value.trim() ? [value] : [] })} placeholder="Nêu các ý chính, tiêu chí hoặc công thức cần có trong bài làm…" rows={4} value={form.correctAnswers[0] ?? ""} /></section> : null}
            <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-6"><Field label="Thẻ phân loại — phân tách bằng dấu phẩy"><input className={inputClass} placeholder="ngữ pháp, chương-2, ôn-tập" value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} /></Field><div className="flex flex-wrap items-center gap-3"><Button loading={saving} type="submit">{editingId ? "Lưu phiên bản" : "Lưu câu hỏi"}</Button><p className="text-xs text-slate-600 dark:text-slate-400">Câu hỏi được công bố ngay sau khi lưu thành công.</p></div></section>
          </div><QuestionPreview form={form} imageUrl={imagePreviewUrl ?? (!removeExistingImage ? existingImage?.imageUrl : undefined)} />
            </>
          )}
        </form>
      </Modal>
      <Modal open={importOpen} onClose={() => { setImportOpen(false); setImportResults([]); }} title="Nhập câu hỏi JSONL" description="Mỗi dòng là một đối tượng JSON. Trường content, options và correctAnswers chấp nhận Markdown + LaTeX."><form className="space-y-4" onSubmit={(event) => void importQuestions(event)}><Field label="Dữ liệu JSONL"><textarea className={`${inputClass} font-mono text-xs`} minLength={2} placeholder={'{"courseId":"course-web","type":"TRUE_FALSE","content":"**Mệnh đề:** $2 + 2 = 4$","options":["Đúng","Sai"],"correctAnswers":["Đúng"],"difficulty":1,"tags":["toán"]}'} required rows={8} value={importText} onChange={(event) => setImportText(event.target.value)} /></Field><Button loading={saving} type="submit"><Upload size={15} />Kiểm tra và nhập</Button></form>{importResults.length ? <div className="mt-5 space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">{importResults.map((result) => <div className={`rounded-lg px-3 py-2 text-sm ${result.status === "IMPORTED" ? "bg-[var(--success-soft)] text-[var(--success-deep)]" : "bg-[var(--danger-soft)] text-[var(--danger-dark)]"}`} key={result.row}>Dòng {result.row}: {result.message}</div>)}</div> : null}</Modal>
    </div>
  );
}
