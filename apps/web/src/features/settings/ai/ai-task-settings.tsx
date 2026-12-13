"use client";

import {
  AiModelGlyph,
  AiProviderGlyph,
  resolveAiModelVisual,
  resolveAiProviderVisual,
} from "./ai-model-icons";
import { apiRequest } from "@/lib/api-client";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { SearchableSelect } from "@/shared/ui/searchable-select";
import { Button, inputClass } from "@/shared/ui/ui";
import {
  BookOpen,
  ClipboardCheck,
  FileSearch,
  GraduationCap,
  Save,
  ScanLine,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";

type Task =
  | "SCAN_IMAGE"
  | "GENERATE_EXAM"
  | "DOCUMENT_CONTEXT"
  | "DOCUMENT_QA"
  | "LECTURE_QA"
  | "LECTURE_VIDEO"
  | "LECTURE_TTS"
  | "GRADING_ASSIST"
  | "TUTOR_ASSIST";

type Selection = { providerId: string; model: string; contextProviderId?: string };

type Provider = {
  id: string;
  name: string;
  provider: string;
  enabled: boolean;
  hasApiKey: boolean;
  model: string;
};

type Model = { value: string; label: string; description: string };

interface TaskDefinition {
  task: Task;
  label: string;
  scopeBadge: string;
  description: string;
  icon: ComponentType<{ size?: number }>;
}

/** Biểu tượng màn hình bài giảng nội tuyến giúp tránh phát sinh chunk icon mới khi HMR. */
function LectureQaIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="14" x="2" y="3" rx="2" />
      <polygon points="10 7.5 15 10 10 12.5 10 7.5" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
    </svg>
  );
}

const EXAM_AND_TUTOR_TASKS: ReadonlyArray<TaskDefinition> = [
  {
    task: "SCAN_IMAGE",
    label: "Quét ảnh câu hỏi",
    scopeBadge: "OCR & Đối chiếu đề",
    description:
      "Đọc ảnh chụp đề thi đa tệp, bóc tách câu hỏi, phương án, công thức toán và nhận diện bảng đáp án cuối đề.",
    icon: ScanLine,
  },
  {
    task: "GENERATE_EXAM",
    label: "Sinh đề thi",
    scopeBadge: "Tạo đề tự động",
    description:
      "Khởi tạo bộ câu hỏi trắc nghiệm hoặc tự luận bám sát học liệu lớp học và cấu trúc mức độ khó.",
    icon: Sparkles,
  },
  {
    task: "TUTOR_ASSIST",
    label: "Gia sư dẫn dắt bài tập",
    scopeBadge: "Hỏi đáp Socratic",
    description:
      "Dẫn dắt tư duy từng bước theo câu hỏi và cây gợi ý nối tiếp trong đề được giảng viên bật hỏi đáp AI, không tiết lộ đáp án đúng. Nếu để trống sẽ kế thừa model Hỏi đáp tài liệu hoặc provider mặc định.",
    icon: GraduationCap,
  },
];

const DOCUMENT_AND_GRADING_TASKS: ReadonlyArray<TaskDefinition> = [
  {
    task: "DOCUMENT_CONTEXT",
    label: "Trích xuất tài liệu",
    scopeBadge: "Chỉ hỗ trợ Gemini",
    description:
      "Trích xuất văn bản, cấu trúc trang và hình minh họa từ tệp PDF hoặc ảnh chụp học liệu của lớp.",
    icon: FileSearch,
  },
  {
    task: "DOCUMENT_QA",
    label: "Hỏi đáp tài liệu",
    scopeBadge: "Trợ lý học liệu",
    description:
      "Trả lời câu hỏi và tạo cây gợi ý nối tiếp có cache CSDL dựa trên tài liệu PDF, DOCX, văn bản và hình ảnh trong kho học liệu.",
    icon: BookOpen,
  },
  {
    task: "LECTURE_QA",
    label: "Hỏi đáp bài giảng",
    scopeBadge: "Video, Slide & Bài giảng",
    description:
      "Trả lời câu hỏi và tạo cây gợi ý nối tiếp trên bài giảng YouTube, slide PowerPoint (.pptx), video/âm thanh và tài liệu bài giảng. Video/âm thanh cần Gemini; nếu để trống sẽ kế thừa model Hỏi đáp tài liệu.",
    icon: LectureQaIcon,
  },
  {
    task: "LECTURE_VIDEO",
    label: "Tạo video bài giảng AI",
    scopeBadge: "Tài liệu → Kịch bản HTML5",
    description:
      "Phân tích tài liệu PDF/DOCX/TXT/Ảnh để sinh kịch bản slide HTML5/SVG có hoạt ảnh và lời giảng. Nếu để trống sẽ kế thừa Hỏi đáp bài giảng, Hỏi đáp tài liệu hoặc provider mặc định.",
    icon: Sparkles,
  },
  {
    task: "LECTURE_TTS",
    label: "Giọng đọc video bài giảng (TTS)",
    scopeBadge: "ElevenLabs / Gemini / OpenAI",
    description:
      "Chọn nhà cung cấp và model tổng hợp giọng đọc (TTS) ưu tiên khi tạo video bài giảng MP4. Hỗ trợ ElevenLabs (eleven_multilingual_v2, eleven_flash_v2_5, eleven_v3), Gemini TTS hoặc OpenAI TTS.",
    icon: Volume2,
  },
  {
    task: "GRADING_ASSIST",
    label: "Gợi ý chấm bài",
    scopeBadge: "Chấm theo Rubric",
    description:
      "AI đề xuất điểm và phản hồi theo rubric từ văn bản, TXT, DOCX, PDF và ảnh. DOCX được đọc cục bộ; PDF/ảnh dùng model Trích xuất tài liệu. Giảng viên phải kiểm tra bản trích xuất và gợi ý trước khi lưu điểm. Word DOC cũ chưa được hỗ trợ.",
    icon: ClipboardCheck,
  },
];

/** Lọc danh sách nhà cung cấp hợp lệ được phép gán cho từng tác vụ nghiệp vụ. */
function filterEligibleProviders(providers: Provider[], task: Task): Provider[] {
  return providers.filter((item) => {
    if (!item.enabled || !item.hasApiKey) return false;
    if (task === "LECTURE_TTS") {
      return ["ELEVENLABS", "GEMINI", "OPENAI"].includes(item.provider);
    }
    if (item.provider === "ELEVENLABS") return false;
    if (task === "DOCUMENT_CONTEXT") return item.provider === "GEMINI";
    return (
      task === "SCAN_IMAGE" ||
      task === "DOCUMENT_QA" ||
      task === "LECTURE_QA" ||
      task === "LECTURE_VIDEO" ||
      task === "GRADING_ASSIST" ||
      task === "TUTOR_ASSIST" ||
      ["GEMINI", "OPENAI", "CUSTOM"].includes(item.provider)
    );
  });
}

/** Hiển thị ma trận phân công model AI độc lập cho từng chức năng toàn hệ thống. */
export function AiTaskSettings({
  providers,
  catalog,
}: {
  providers: Provider[];
  catalog: Record<string, Model[]>;
}) {
  const { session, notify } = useApp();
  const [saved, setSaved] = useState<Partial<Record<Task, Selection>> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void apiRequest<Partial<Record<Task, Selection>>>("/system/ai-tasks", {
      roleCode: session.roleCode,
    })
      .then((value) => {
        if (!cancelled) setSaved(value);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(
            cause instanceof Error ? cause.message : "Không tải được cấu hình AI.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session.roleCode]);

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-300"
        >
          {error}
        </div>
      ) : !saved ? (
        <p
          role="status"
          className="border-y border-slate-200 dark:border-slate-800 py-6 text-center text-sm text-slate-500 dark:text-slate-400"
        >
          Đang tải cấu hình…
        </p>
      ) : (
        <div className="space-y-5">
          <TaskGroupSection
            title="Khảo thí, Quét đề & Gia sư dẫn dắt"
            tasks={EXAM_AND_TUTOR_TASKS}
            saved={saved}
            onSaved={(task, nextSelection) =>
              setSaved((current) => ({ ...(current ?? {}), [task]: nextSelection }))
            }
            providers={providers}
            catalog={catalog}
            roleCode={session.roleCode}
            notify={notify}
          />
          <TaskGroupSection
            title="Học liệu số & Hỗ trợ chấm bài"
            tasks={DOCUMENT_AND_GRADING_TASKS}
            saved={saved}
            onSaved={(task, nextSelection) =>
              setSaved((current) => ({ ...(current ?? {}), [task]: nextSelection }))
            }
            providers={providers}
            catalog={catalog}
            roleCode={session.roleCode}
            notify={notify}
          />
        </div>
      )}
    </div>
  );
}

/** Hiển thị một nhóm tác vụ AI liên quan dạng danh sách phẳng gọn gàng, không bo card thừa. */
function TaskGroupSection({
  title,
  tasks,
  saved,
  onSaved,
  providers,
  catalog,
  roleCode,
  notify,
}: {
  title: string;
  tasks: ReadonlyArray<TaskDefinition>;
  saved: Partial<Record<Task, Selection>>;
  onSaved: (task: Task, next: Selection) => void;
  providers: Provider[];
  catalog: Record<string, Model[]>;
  roleCode: NonNullable<Parameters<typeof apiRequest>[1]>["roleCode"];
  notify: ReturnType<typeof useApp>["notify"];
}) {
  return (
    <section className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {title}
      </h4>
      <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
        {tasks.map((definition) => (
          <TaskEditor
            key={definition.task}
            definition={definition}
            initial={saved[definition.task]}
            onSaved={(next) => onSaved(definition.task, next)}
            providers={providers}
            catalog={catalog}
            roleCode={roleCode}
            notify={notify}
          />
        ))}
      </div>
    </section>
  );
}

/** Chỉnh và lưu một tác vụ AI độc lập trên một hàng gọn, xóa lựa chọn model khi đổi nhà cung cấp. */
function TaskEditor({
  definition,
  initial,
  onSaved,
  providers,
  catalog,
  roleCode,
  notify,
}: {
  definition: TaskDefinition;
  initial?: Selection;
  onSaved: (next: Selection) => void;
  providers: Provider[];
  catalog: Record<string, Model[]>;
  roleCode: NonNullable<Parameters<typeof apiRequest>[1]>["roleCode"];
  notify: ReturnType<typeof useApp>["notify"];
}) {
  const { task, label, scopeBadge, description, icon: TaskIcon } = definition;
  const { t } = useI18n();
  const [value, setValue] = useState<Selection>(
    initial ?? { providerId: "", model: "" },
  );
  const [committed, setCommitted] = useState<Selection | undefined>(initial);
  const [saving, setSaving] = useState(false);

  const provider = providers.find((item) => item.id === value.providerId);
  const eligibleProviders = filterEligibleProviders(providers, task);

  const fullCatalogModels = catalog[provider?.provider ?? ""] ?? [];
  const rawCatalogModels =
    task === "LECTURE_TTS" &&
    (provider?.provider === "GEMINI" || provider?.provider === "OPENAI")
      ? fullCatalogModels.filter((entry) => /tts/i.test(entry.value))
      : fullCatalogModels;
  const modelOptions =
    value.model &&
    !rawCatalogModels.some((entry) => entry.value === value.model)
      ? [
          {
            value: value.model,
            label: value.model,
            description: "Model đang được gán cho tác vụ này.",
          },
          ...rawCatalogModels,
        ]
      : rawCatalogModels;

  const isDirty =
    (committed?.providerId ?? "") !== value.providerId ||
    (committed?.model ?? "") !== value.model ||
    (committed?.contextProviderId ?? "") !== (value.contextProviderId ?? "");

  /** Lưu cấu hình định tuyến tác vụ lên máy chủ và giữ nguyên dữ liệu nhập nếu có lỗi. */
  const save = async () => {
    setSaving(true);
    try {
      await apiRequest("/system/ai-tasks", {
        method: "POST",
        roleCode,
        body: JSON.stringify({ task, ...value }),
      });
      setCommitted(value);
      onSaved(value);
      notify("Đã lưu cấu hình AI cho tác vụ.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không lưu được cấu hình AI.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <fieldset
      disabled={saving}
      className="min-w-0 py-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_185px_225px_auto] lg:items-center"
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <TaskIcon size={15} />
          <legend className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {label}
          </legend>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            · {scopeBadge}
          </span>
          {isDirty && value.providerId && value.model.trim() ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              <span className="size-1.5 rounded-full bg-amber-500" />
              Chưa lưu
            </span>
          ) : !committed?.providerId ? (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              (Mặc định)
            </span>
          ) : null}
        </div>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>

      <div className="min-w-0">
        <SearchableSelect
          aria-label={`${t("Nhà cung cấp")} ${t(label)}`}
          value={value.providerId}
          onChange={(providerId) => setValue({ providerId, model: "" })}
          options={eligibleProviders.map((item) => {
            const providerMeta = resolveAiProviderVisual(item.provider);
            return {
              value: item.id,
              label: item.name,
              badge: providerMeta.shortLabel,
              description: item.model ? `Mặc định: ${item.model}` : undefined,
              keywords: `${item.name} ${item.provider} ${item.model}`,
              icon: <AiProviderGlyph provider={item.provider} size="xs" />,
            };
          })}
          placeholder="Nhà cung cấp"
        />
      </div>

      <div className="min-w-0">
        {provider?.provider === "CUSTOM" ? (
          <input
            className={inputClass}
            aria-label={`${t("Model")} ${t(label)}`}
            maxLength={200}
            value={value.model}
            onChange={(event) =>
              setValue({ ...value, model: event.target.value })
            }
            placeholder={
              task === "SCAN_IMAGE"
                ? "Nhập model hỗ trợ ảnh"
                : "Nhập tên model Custom"
            }
          />
        ) : (
          <SearchableSelect
            aria-label={`${t("Model")} ${t(label)}`}
            disabled={!provider}
            value={value.model}
            onChange={(model) => setValue({ ...value, model })}
            options={modelOptions.map((entry) => {
              const modelMeta = resolveAiModelVisual(
                entry.value,
                provider?.provider,
              );
              return {
                value: entry.value,
                label: entry.label,
                badge: modelMeta.tierBadge,
                description: entry.description || modelMeta.capabilityLabel,
                keywords: `${entry.value} ${entry.label} ${modelMeta.familyLabel}`,
                icon: (
                  <AiModelGlyph
                    model={entry.value}
                    provider={provider?.provider}
                    size="xs"
                  />
                ),
              };
            })}
            placeholder="Chọn model"
          />
        )}
      </div>

      <div className="flex justify-end shrink-0">
        <Button
          type="button"
          aria-label={saving ? t("Đang lưu…") : t(`Lưu ${label.toLowerCase()}`)}
          variant={isDirty ? "primary" : "secondary"}
          loading={saving}
          disabled={saving || !value.providerId || !value.model.trim()}
          onClick={() => void save()}
        >
          <Save aria-hidden="true" size={14} />
          <span>{saving ? t("Đang lưu…") : "Lưu"}</span>
        </Button>
      </div>

      {task === "GENERATE_EXAM" && provider?.provider === "CUSTOM" ? (
        <div className="lg:col-span-4 border-l-2 border-l-sky-600 pl-3 py-1 flex flex-wrap items-center gap-3 text-xs">
          <div className="w-60 shrink-0">
            <SearchableSelect
              aria-label="Gemini hỗ trợ ngữ cảnh"
              value={value.contextProviderId ?? ""}
              onChange={(contextProviderId) =>
                setValue({ ...value, contextProviderId })
              }
              options={providers
                .filter(
                  (item) =>
                    item.provider === "GEMINI" &&
                    item.enabled &&
                    item.hasApiKey,
                )
                .map((item) => ({
                  value: item.id,
                  label: item.name,
                  badge: "Gemini OCR",
                  description: item.model,
                  icon: <AiProviderGlyph provider="GEMINI" size="xs" />,
                }))}
              placeholder="Gemini hỗ trợ ngữ cảnh"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gemini lấy ngữ cảnh PDF/ảnh; Custom sinh câu hỏi từ văn bản.
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}
