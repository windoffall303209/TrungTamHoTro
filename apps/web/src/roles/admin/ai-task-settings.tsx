"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api-client";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { SearchableSelect } from "@/shared/ui/searchable-select";

type Task = "SCAN_IMAGE" | "GENERATE_EXAM" | "DOCUMENT_CONTEXT" | "DOCUMENT_QA" | "STUDY_GUIDE" | "GRADING_ASSIST";
type Selection = { providerId: string; model: string; contextProviderId?: string };
type Provider = { id: string; name: string; provider: string; enabled: boolean; hasApiKey: boolean; model: string };
type Model = { value: string; label: string; description: string };

const TASKS: Task[] = ["SCAN_IMAGE", "GENERATE_EXAM", "DOCUMENT_CONTEXT", "DOCUMENT_QA", "STUDY_GUIDE", "GRADING_ASSIST"];

/** Hiển thị các phân công AI độc lập do quản trị viên quản lý. */
export function AiTaskSettings({ providers, catalog }: { providers: Provider[]; catalog: Record<string, Model[]> }) {
  const { session, notify } = useApp();
  const [saved, setSaved] = useState<Partial<Record<Task, Selection>> | null>(null);
  const [error, setError] = useState("");
  // Model tải từ tài khoản của từng provider, dùng chung cho mọi tác vụ chọn provider đó.
  const [discovered, setDiscovered] = useState<Record<string, Model[]>>({});
  const [loadingProviderId, setLoadingProviderId] = useState("");
  useEffect(() => {
    let cancelled = false;
    void apiRequest<Partial<Record<Task, Selection>>>("/system/ai-tasks", { roleCode: session.roleCode }).then((value) => { if (!cancelled) setSaved(value); }).catch((cause: unknown) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Không tải được cấu hình AI."); });
    return () => { cancelled = true; };
  }, [session.roleCode]);

  /** Tải danh sách model mà API key của provider nhìn thấy. */
  const loadModels = async (providerId: string) => {
    setLoadingProviderId(providerId);
    try {
      const models = await apiRequest<Model[]>(`/system/ai-providers/${encodeURIComponent(providerId)}/models`, { roleCode: session.roleCode });
      setDiscovered((current) => ({ ...current, [providerId]: models }));
      notify(`Đã tải ${models.length} model từ tài khoản.`);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Không tải được danh sách model từ nhà cung cấp.", "error");
    } finally {
      setLoadingProviderId("");
    }
  };

  return <div className="border-t border-[var(--rule)] px-5 py-5 md:px-6"><h3 className="font-bold">AI theo chức năng</h3><p className="mt-1 text-sm text-[var(--ink-soft)]">Áp dụng cho toàn hệ thống. Giảng viên không chọn hoặc thay đổi model.</p>{error ? <p role="alert">{error}</p> : !saved ? <p role="status">Đang tải cấu hình…</p> : TASKS.map((task) => <TaskEditor key={task} task={task} initial={saved[task]} providers={providers} catalog={catalog} discovered={discovered} loadingProviderId={loadingProviderId} onLoadModels={loadModels} roleCode={session.roleCode} notify={notify} />)}</div>;
}

<<<<<<< HEAD:apps/web/src/components/ai-task-settings.tsx
/** Chỉnh và lưu một tác vụ: chọn model từ danh sách tải về, gợi ý sẵn hoặc nhập tay. */
function TaskEditor({ task, initial, providers, catalog, discovered, loadingProviderId, onLoadModels, roleCode, notify }: { task: Task; initial?: Selection; providers: Provider[]; catalog: Record<string, Model[]>; discovered: Record<string, Model[]>; loadingProviderId: string; onLoadModels: (providerId: string) => Promise<void>; roleCode: NonNullable<Parameters<typeof apiRequest>[1]>["roleCode"]; notify: ReturnType<typeof useApp>["notify"] }) {
=======
/** Chỉnh và lưu một tác vụ, xóa lựa chọn model khi đổi provider. */
function TaskEditor({ task, initial, providers, catalog, roleCode, notify }: { task: Task; initial?: Selection; providers: Provider[]; catalog: Record<string, Model[]>; roleCode: NonNullable<Parameters<typeof apiRequest>[1]>["roleCode"]; notify: ReturnType<typeof useApp>["notify"] }) {
  const { t } = useI18n();
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/web/src/roles/admin/ai-task-settings.tsx
  const [value, setValue] = useState<Selection>(initial ?? { providerId: "", model: "" });
  const [configured, setConfigured] = useState(Boolean(initial));
  const [manual, setManual] = useState(false);
  const [saving, setSaving] = useState(false);
  const provider = providers.find((item) => item.id === value.providerId);
  const label = task === "SCAN_IMAGE" ? "Quét ảnh câu hỏi" : task === "DOCUMENT_CONTEXT" ? "Trích xuất tài liệu" : task === "DOCUMENT_QA" ? "Hỏi đáp tài liệu" : task === "STUDY_GUIDE" ? "Bộ ôn tập" : task === "GRADING_ASSIST" ? "Gợi ý chấm bài" : "Sinh đề thi";
  // Ưu tiên model tải từ tài khoản; chưa tải thì dùng gợi ý sẵn. Luôn giữ model đang lưu để không bị đổi âm thầm.
  const modelOptions = useMemo(() => {
    const source = (provider && discovered[provider.id]) ?? (provider && provider.provider !== "CUSTOM" ? catalog[provider.provider] ?? [] : []);
    if (!value.model || source.some((item) => item.value === value.model)) return source;
    return [{ value: value.model, label: value.model, description: "Model đang được cấu hình; hãy kiểm tra lại khả dụng." }, ...source];
  }, [catalog, discovered, provider, value.model]);
  // Custom chưa tải được danh sách thì chỉ có thể nhập tay.
  const typing = manual || (provider?.provider === "CUSTOM" && !discovered[provider.id]);

  /** Lưu cấu hình và giữ nguyên form khi máy chủ từ chối. */
  const save = async () => {
    setSaving(true);
    try { await apiRequest("/system/ai-tasks", { method: "POST", roleCode, body: JSON.stringify({ task, ...value, model: value.model.trim() }) }); setConfigured(true); notify("Đã lưu cấu hình AI cho tác vụ."); }
    catch (error) { notify(error instanceof Error ? error.message : "Không lưu được cấu hình AI.", "error"); }
    finally { setSaving(false); }
  };
<<<<<<< HEAD:apps/web/src/components/ai-task-settings.tsx
  return <fieldset disabled={saving} className="mt-5 grid min-w-0 gap-3 border-t border-[var(--rule)] pt-4 sm:grid-cols-2"><legend className="font-semibold">{label}</legend>{task === "GRADING_ASSIST" ? <p className="text-sm text-[var(--ink-soft)] sm:col-span-2">AI đề xuất điểm và phản hồi theo rubric từ văn bản, TXT, DOCX, PDF và ảnh. DOCX được đọc cục bộ; PDF/ảnh dùng model Trích xuất tài liệu. Giảng viên phải kiểm tra bản trích xuất và gợi ý trước khi lưu điểm. Word DOC cũ chưa được hỗ trợ.</p> : null}{task === "STUDY_GUIDE" && !configured ? <p className="text-sm text-[var(--ink-soft)] sm:col-span-2">Chưa cấu hình riêng: bộ ôn tập đang dùng model của Hỏi đáp tài liệu.</p> : null}<label className="min-w-0 text-sm">Nhà cung cấp<SearchableSelect aria-label={`Nhà cung cấp ${label}`} value={value.providerId} onChange={(providerId) => { setValue({ providerId, model: "" }); setManual(false); }} options={providers.filter((item) => item.enabled && item.hasApiKey && (task === "DOCUMENT_CONTEXT" ? item.provider === "GEMINI" : task === "GENERATE_EXAM" ? ["GEMINI", "OPENAI", "CUSTOM"].includes(item.provider) : true)).map((item) => ({ value: item.id, label: item.name }))} placeholder="Chọn nhà cung cấp đang bật" /></label><div className="min-w-0 text-sm"><label>Model{typing ? <input className="mt-1 w-full rounded-xl border border-[var(--rule)] bg-[var(--surface)] p-3" aria-label={`Model ${label}`} disabled={!provider} maxLength={200} value={value.model} onChange={(event) => setValue({ ...value, model: event.target.value })} placeholder={task === "SCAN_IMAGE" ? "Nhập model hỗ trợ ảnh" : "Nhập đúng tên model của nhà cung cấp"} /> : <SearchableSelect aria-label={`Model ${label}`} disabled={!provider} value={value.model} onChange={(model) => setValue({ ...value, model })} options={modelOptions} placeholder="Chọn model" />}</label>{provider ? <div className="mt-1 flex flex-wrap gap-3 text-xs"><button className="action-link" disabled={loadingProviderId === provider.id} onClick={() => void onLoadModels(provider.id)} type="button">{loadingProviderId === provider.id ? "Đang tải model…" : discovered[provider.id] ? "Tải lại model từ tài khoản" : "Tải model từ tài khoản"}</button>{provider.provider !== "CUSTOM" || discovered[provider.id] ? <button className="action-link" onClick={() => setManual((current) => !current)} type="button">{manual ? "Chọn từ danh sách" : "Nhập tay"}</button> : null}</div> : null}</div>{task === "GENERATE_EXAM" && provider?.provider === "CUSTOM" ? <div className="sm:col-span-2"><label className="text-sm">Gemini hỗ trợ ngữ cảnh<SearchableSelect aria-label="Gemini hỗ trợ ngữ cảnh" value={value.contextProviderId ?? ""} onChange={(contextProviderId) => setValue({ ...value, contextProviderId })} options={providers.filter((item) => item.provider === "GEMINI" && item.enabled && item.hasApiKey).map((item) => ({ value: item.id, label: item.name, description: item.model }))} placeholder="Chọn Gemini để đọc tài liệu và tìm web" /></label><p className="mt-2 text-sm text-[var(--ink-soft)]">Gemini lấy ngữ cảnh; Custom sinh câu hỏi từ văn bản. Cả hai provider đều có thể phát sinh phí. Tài liệu hỗ trợ PDF và ảnh.</p></div> : null}<button type="button" disabled={saving || !value.providerId || !value.model.trim()} onClick={() => void save()} className="min-h-11 justify-self-start rounded-xl bg-[var(--ink)] px-4 py-2 text-[var(--surface)] disabled:opacity-50">{saving ? "Đang lưu…" : `Lưu ${label.toLowerCase()}`}</button></fieldset>;
=======
  return <fieldset disabled={saving} className="mt-5 grid min-w-0 gap-3 border-t border-[var(--rule)] pt-4 sm:grid-cols-2"><legend className="font-semibold">{label}</legend>{task === "GRADING_ASSIST" ? <p className="text-sm text-[var(--ink-soft)] sm:col-span-2">AI đề xuất điểm và phản hồi theo rubric từ văn bản, TXT, DOCX, PDF và ảnh. DOCX được đọc cục bộ; PDF/ảnh dùng model Trích xuất tài liệu. Giảng viên phải kiểm tra bản trích xuất và gợi ý trước khi lưu điểm. Word DOC cũ chưa được hỗ trợ.</p> : null}<label className="min-w-0 text-sm">Nhà cung cấp<SearchableSelect aria-label={`${t("Nhà cung cấp")} ${t(label)}`} value={value.providerId} onChange={(providerId) => setValue({ providerId, model: "" })} options={providers.filter((item) => item.enabled && item.hasApiKey && (task === "DOCUMENT_CONTEXT" ? item.provider === "GEMINI" : task === "SCAN_IMAGE" || task === "DOCUMENT_QA" || task === "GRADING_ASSIST" || ["GEMINI", "OPENAI", "CUSTOM"].includes(item.provider))).map((item) => ({ value: item.id, label: item.name }))} placeholder="Chọn nhà cung cấp đang bật" /></label><label className="min-w-0 text-sm">Model{provider?.provider === "CUSTOM" ? <input className="mt-1 w-full rounded-xl border border-[var(--rule)] bg-[var(--surface)] p-3" aria-label={`${t("Model")} ${t(label)}`} maxLength={200} value={value.model} onChange={(event) => setValue({ ...value, model: event.target.value })} placeholder={task === "SCAN_IMAGE" ? "Nhập model hỗ trợ ảnh" : "Nhập tên model Custom"} /> : <SearchableSelect aria-label={`${t("Model")} ${t(label)}`} disabled={!provider} value={value.model} onChange={(model) => setValue({ ...value, model })} options={catalog[provider?.provider ?? ""] ?? []} placeholder="Chọn model" />}</label>{task === "GENERATE_EXAM" && provider?.provider === "CUSTOM" ? <div className="sm:col-span-2"><label className="text-sm">Gemini hỗ trợ ngữ cảnh<SearchableSelect aria-label="Gemini hỗ trợ ngữ cảnh" value={value.contextProviderId ?? ""} onChange={(contextProviderId) => setValue({ ...value, contextProviderId })} options={providers.filter((item) => item.provider === "GEMINI" && item.enabled && item.hasApiKey).map((item) => ({ value: item.id, label: item.name, description: item.model }))} placeholder="Chọn Gemini để đọc tài liệu và tìm web" /></label><p className="mt-2 text-sm text-[var(--ink-soft)]">Gemini lấy ngữ cảnh; Custom sinh câu hỏi từ văn bản. Cả hai provider đều có thể phát sinh phí. Tài liệu hỗ trợ PDF và ảnh.</p></div> : null}<button type="button" disabled={saving || !value.providerId || !value.model.trim()} onClick={() => void save()} className="min-h-11 justify-self-start rounded-xl bg-[var(--ink)] px-4 py-2 text-[var(--surface)] disabled:opacity-50">{saving ? t("Đang lưu…") : t(`Lưu ${label.toLowerCase()}`)}</button></fieldset>;
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/web/src/roles/admin/ai-task-settings.tsx
}
