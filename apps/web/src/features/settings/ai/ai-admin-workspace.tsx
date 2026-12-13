"use client";

import {
  AiModelGlyph,
  AiModelIdentityBadge,
  AiOfficialProviderLogo,
  resolveAiModelVisual,
  resolveAiProviderVisual,
} from "./ai-model-icons";
import type {
  AiProvider,
  AiProviderType,
  ModelCatalog,
  ModelOption,
  Settings,
} from "@/features/settings/settings.shared";
import { activeLocale } from "@/i18n/runtime";
import { apiRequest } from "@/lib/api-client";
import { useApp } from "@/providers/app-provider";
import { SearchableSelect } from "@/shared/ui/searchable-select";
import { Button, Field, FieldError, inputClass, StatusBadge, Tabs, withInputError } from "@/shared/ui/ui";
import {
  sanitizeIntegerInput,
  sanitizeSingleLineInput,
  sanitizeUrlInput,
  validateIntegerRange,
  validateTextLength,
  validateUrl,
} from "@wind-of-fall/contracts";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AiTaskSettings } from "./ai-task-settings";

type AiWorkspaceTab = "providers" | "routing" | "quota";

interface ApiKeyDraftRow {
  rowKey: string;
  slotId?: string;
  label: string;
  maskedKey?: string;
  apiKey: string;
}

const TOP_ROW_PROVIDERS: ReadonlyArray<{
  type: Exclude<AiProviderType, "CUSTOM">;
  title: string;
}> = [
  { type: "GEMINI", title: "Google Gemini" },
  { type: "NVIDIA_NIM", title: "NVIDIA" },
  { type: "OPENAI", title: "OpenAI" },
];

const SECOND_ROW_BUILTIN_PROVIDERS: ReadonlyArray<{
  type: Exclude<AiProviderType, "CUSTOM">;
  title: string;
}> = [{ type: "ELEVENLABS", title: "ElevenLabs" }];

const DEFAULT_MODEL_BY_PROVIDER: Record<AiProviderType, string> = {
  GEMINI: "gemini-2.5-flash",
  NVIDIA_NIM: "nvidia/nemotron-nano-12b-v2-vl",
  OPENAI: "gpt-4o-mini",
  ELEVENLABS: "eleven_multilingual_v2",
  CUSTOM: "",
};

const QUOTA_PRESETS = [
  {
    id: "compact",
    label: "Tiết kiệm",
    perQuestion: 2,
    perExam: 10,
    note: "Phù hợp bài kiểm tra nhanh 10–15 phút.",
  },
  {
    id: "balanced",
    label: "Tiêu chuẩn",
    perQuestion: 3,
    perExam: 15,
    note: "Cân bằng giữa gợi mở tư duy và chi phí token.",
  },
  {
    id: "deep",
    label: "Ôn luyện sâu",
    perQuestion: 5,
    perExam: 30,
    note: "Phù hợp đề tự luận hoặc bài tập rèn luyện ở nhà.",
  },
] as const;

const MATERIAL_QUOTA_PRESETS = [
  {
    id: "material-compact",
    label: "Tiết kiệm",
    perItem: 10,
    perDay: 30,
    note: "Phù hợp tra cứu ngắn các tài liệu tóm tắt.",
  },
  {
    id: "material-balanced",
    label: "Tiêu chuẩn",
    perItem: 15,
    perDay: 50,
    note: "Cân bằng giữa tự học tài liệu và kiểm soát chi phí AI.",
  },
  {
    id: "material-deep",
    label: "Nghiên cứu sâu",
    perItem: 30,
    perDay: 120,
    note: "Phù hợp giáo trình dài, tài liệu chuyên đề nhiều trang.",
  },
] as const;

const LECTURE_QUOTA_PRESETS = [
  {
    id: "lecture-compact",
    label: "Tiết kiệm",
    perItem: 10,
    perDay: 30,
    note: "Phù hợp bài giảng ngắn hoặc tóm tắt nhanh.",
  },
  {
    id: "lecture-balanced",
    label: "Tiêu chuẩn",
    perItem: 15,
    perDay: 50,
    note: "Cân bằng giữa hỏi đáp video/slide và chi phí xử lý đa phương thức.",
  },
  {
    id: "lecture-deep",
    label: "Ôn luyện sâu",
    perItem: 30,
    perDay: 120,
    note: "Phù hợp bài giảng video dài, slide nhiều nội dung cần đào sâu.",
  },
] as const;

/** Khởi tạo danh sách dòng nhập API key từ cấu hình nhà cung cấp hiện tại. */
function buildInitialKeyDrafts(target: AiProvider | null): ApiKeyDraftRow[] {
  if (target?.apiKeySlots && target.apiKeySlots.length > 0) {
    return target.apiKeySlots.map((slot, index) => ({
      rowKey: `saved-${slot.id}-${index}`,
      slotId: slot.id,
      label: slot.label || `Key ${index + 1}`,
      maskedKey: slot.maskedKey,
      apiKey: "",
    }));
  }
  if (target?.hasApiKey) {
    return [
      {
        rowKey: "saved-legacy-0",
        slotId: "key-1",
        label: "Key 1",
        maskedKey: target.maskedApiKey,
        apiKey: "",
      },
    ];
  }
  return [
    {
      rowKey: "new-0",
      label: "Key 1",
      apiKey: "",
    },
  ];
}

/** Giao diện quản trị AI & Quét đề hiển thị 4 biểu tượng hãng và trang chi tiết đa API key khi bấm chọn. */
export function AiAdminWorkspace({
  settings,
  setSettings,
  aiProviders,
  modelCatalog,
  saving,
  saveAiTutorQuota,
  testAiProvider,
  removeAiProvider,
  reload,
}: {
  settings: Settings | null;
  setSettings: (next: Settings) => void;
  aiProviders: AiProvider[];
  modelCatalog: ModelCatalog;
  saving: boolean;
  saveAiTutorQuota: () => Promise<void>;
  testAiProvider: (item: AiProvider) => Promise<void>;
  removeAiProvider: (item: AiProvider) => Promise<void>;
  reload?: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<AiWorkspaceTab>("providers");
  const [selectedProvider, setSelectedProvider] =
    useState<AiProviderType | null>(null);
  const [selectedCustomId, setSelectedCustomId] = useState<string | "NEW">(
    "NEW",
  );
  const [quotaErrors, setQuotaErrors] = useState<{
    perQuestion?: string;
    perExam?: string;
    perMaterial?: string;
    materialPerDay?: string;
    perLecture?: string;
    lecturePerDay?: string;
  }>({});

  /** Kiểm tra trực tiếp từng ô hạn mức hỏi đáp AI và hiển thị lỗi đỏ tại dòng sai trước khi lưu. */
  const handleSaveQuota = async () => {
    if (!settings) return;
    const perQuestionErr = validateIntegerRange(
      settings.aiTutorMaxPerQuestion,
      1,
      20,
      "Hạn mức hỏi AI mỗi câu",
    );
    const perExamErr =
      validateIntegerRange(settings.aiTutorMaxPerExam, 1, 200, "Hạn mức hỏi AI mỗi đề") ||
      (settings.aiTutorMaxPerExam < settings.aiTutorMaxPerQuestion
        ? "Hạn mức hỏi AI mỗi đề không được nhỏ hơn hạn mức mỗi câu."
        : "");
    const perMaterialErr = validateIntegerRange(
      settings.aiMaterialQaMaxPerMaterial,
      1,
      100,
      "Hạn mức mỗi tài liệu",
    );
    const materialPerDayErr =
      validateIntegerRange(settings.aiMaterialQaMaxPerDay, 1, 500, "Hạn mức tài liệu mỗi ngày") ||
      (settings.aiMaterialQaMaxPerDay < settings.aiMaterialQaMaxPerMaterial
        ? "Hạn mức tài liệu mỗi ngày không được nhỏ hơn hạn mức mỗi tài liệu."
        : "");
    const perLectureErr = validateIntegerRange(
      settings.aiLectureQaMaxPerLecture,
      1,
      100,
      "Hạn mức mỗi bài giảng",
    );
    const lecturePerDayErr =
      validateIntegerRange(settings.aiLectureQaMaxPerDay, 1, 500, "Hạn mức bài giảng mỗi ngày") ||
      (settings.aiLectureQaMaxPerDay < settings.aiLectureQaMaxPerLecture
        ? "Hạn mức bài giảng mỗi ngày không được nhỏ hơn hạn mức mỗi bài giảng."
        : "");
    const nextErrors = {
      perQuestion: perQuestionErr || undefined,
      perExam: perExamErr || undefined,
      perMaterial: perMaterialErr || undefined,
      materialPerDay: materialPerDayErr || undefined,
      perLecture: perLectureErr || undefined,
      lecturePerDay: lecturePerDayErr || undefined,
    };
    setQuotaErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    await saveAiTutorQuota();
  };

  const customProviders = useMemo(
    () => aiProviders.filter((item) => item.provider === "CUSTOM"),
    [aiProviders],
  );

  const activeTargetProvider = useMemo<AiProvider | null>(() => {
    if (!selectedProvider) return null;
    if (selectedProvider === "CUSTOM") {
      if (selectedCustomId === "NEW") return null;
      return (
        customProviders.find((item) => item.id === selectedCustomId) ??
        customProviders[0] ??
        null
      );
    }
    return (
      aiProviders.find((item) => item.provider === selectedProvider) ?? null
    );
  }, [aiProviders, customProviders, selectedCustomId, selectedProvider]);

  /** Chọn một trong 4 loại nhà cung cấp để mở giao diện cấu hình chi tiết của hãng đó. */
  const handleSelectProviderTile = (type: AiProviderType) => {
    setSelectedProvider(type);
    if (type === "CUSTOM") {
      setSelectedCustomId(customProviders[0]?.id ?? "NEW");
    }
  };

  return (
    <div className="space-y-5">
      <Tabs<AiWorkspaceTab>
        label="Phân khu quản trị AI và quét đề"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            value: "providers",
            label: "Nhà cung cấp & Model",
          },
          {
            value: "routing",
            label: "Phân công tác vụ & Quét đề",
            count: 9,
          },
          {
            value: "quota",
            label: "Hạn mức hỏi đáp AI",
          },
        ]}
      />

      {activeTab === "providers" ? (
        selectedProvider === null ? (
          <div className="py-4 space-y-5 max-w-3xl mx-auto">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {TOP_ROW_PROVIDERS.map(({ type, title }) => {
                const record = aiProviders.find(
                  (item) => item.provider === type,
                );
                const keyCount =
                  record?.apiKeyCount ?? (record?.hasApiKey ? 1 : 0);
                const isReady = Boolean(record?.enabled && record?.hasApiKey);

                return (
                  <button
                    key={type}
                    type="button"
                    aria-label={title}
                    onClick={() => handleSelectProviderTile(type)}
                    className="group relative flex flex-col items-center justify-center gap-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-6 py-8 transition-all duration-150 hover:border-sky-400 dark:hover:border-sky-600 hover:-translate-y-0.5 cursor-pointer"
                  >
                    <span
                      className={`absolute right-3.5 top-3.5 size-2.5 rounded-full ${
                        isReady
                          ? "bg-emerald-500"
                          : record?.hasApiKey
                            ? "bg-amber-400"
                            : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    />
                    <div className="transition-transform duration-150 group-hover:scale-105">
                      <AiOfficialProviderLogo provider={type} pixelSize={68} />
                    </div>
                    <div className="text-center space-y-1">
                      <span className="block font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                        {title}
                      </span>
                      {keyCount > 0 ? (
                        <span className="inline-block rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          {keyCount} API key
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row justify-center gap-5">
              {SECOND_ROW_BUILTIN_PROVIDERS.map(({ type, title }) => {
                const record = aiProviders.find(
                  (item) => item.provider === type,
                );
                const keyCount =
                  record?.apiKeyCount ?? (record?.hasApiKey ? 1 : 0);
                const isReady = Boolean(record?.enabled && record?.hasApiKey);

                return (
                  <button
                    key={type}
                    type="button"
                    aria-label={title}
                    onClick={() => handleSelectProviderTile(type)}
                    className="group relative w-full sm:w-[calc((100%-2.5rem)/3)] flex flex-col items-center justify-center gap-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-6 py-8 transition-all duration-150 hover:border-sky-400 dark:hover:border-sky-600 hover:-translate-y-0.5 cursor-pointer"
                  >
                    <span
                      className={`absolute right-3.5 top-3.5 size-2.5 rounded-full ${
                        isReady
                          ? "bg-emerald-500"
                          : record?.hasApiKey
                            ? "bg-amber-400"
                            : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    />
                    <div className="transition-transform duration-150 group-hover:scale-105">
                      <AiOfficialProviderLogo provider={type} pixelSize={68} />
                    </div>
                    <div className="text-center space-y-1">
                      <span className="block font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                        {title}
                      </span>
                      {keyCount > 0 ? (
                        <span className="inline-block rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          {keyCount} API key
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}

              {(() => {
                const activeCustomCount = customProviders.filter(
                  (item) => item.enabled && item.hasApiKey,
                ).length;
                return (
                  <button
                    type="button"
                    aria-label="Custom"
                    onClick={() => handleSelectProviderTile("CUSTOM")}
                    className="group relative w-full sm:w-[calc((100%-2.5rem)/3)] flex flex-col items-center justify-center gap-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-6 py-8 transition-all duration-150 hover:border-sky-400 dark:hover:border-sky-600 hover:-translate-y-0.5 cursor-pointer"
                  >
                    <span
                      className={`absolute right-3.5 top-3.5 size-2.5 rounded-full ${
                        activeCustomCount > 0
                          ? "bg-emerald-500"
                          : customProviders.length > 0
                            ? "bg-amber-400"
                            : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    />
                    <div className="transition-transform duration-150 group-hover:scale-105">
                      <AiOfficialProviderLogo
                        provider="CUSTOM"
                        pixelSize={68}
                      />
                    </div>
                    <div className="text-center space-y-1">
                      <span className="block font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                        Custom
                      </span>
                      {customProviders.length > 0 ? (
                        <span className="inline-block rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          {customProviders.length} cấu hình
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })()}
            </div>
          </div>
        ) : (
          <ProviderDetailStudio
            key={`${selectedProvider}:${activeTargetProvider?.id ?? "new"}:${activeTargetProvider?.updatedAt ?? "0"}`}
            providerType={selectedProvider}
            target={activeTargetProvider}
            customProviders={customProviders}
            selectedCustomId={selectedCustomId}
            onSelectCustomId={setSelectedCustomId}
            catalogModels={
              selectedProvider === "CUSTOM"
                ? []
                : modelCatalog[selectedProvider] ?? []
            }
            onBack={() => setSelectedProvider(null)}
            onTest={testAiProvider}
            onRemove={async (item) => {
              await removeAiProvider(item);
              const remaining = customProviders.filter(
                (entry) => entry.id !== item.id,
              );
              setSelectedCustomId(remaining[0]?.id ?? "NEW");
            }}
            onSaved={async (savedId) => {
              await reload?.();
              if (selectedProvider === "CUSTOM" && savedId) {
                setSelectedCustomId(savedId);
              }
            }}
          />
        )
      ) : null}

      {activeTab === "routing" ? (
        <AiTaskSettings providers={aiProviders} catalog={modelCatalog} />
      ) : null}

      {activeTab === "quota" ? (
        <section className="space-y-4">
          {settings ? (
            <>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                {/* 1. Hạn mức hỏi đáp AI khi làm bài */}
                <div className="py-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                  <div className="space-y-2 min-w-0">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Hạn mức hỏi đáp AI khi làm bài
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Áp dụng cho trợ giảng Socratic trên từng câu hỏi và toàn bộ đề kiểm tra.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUOTA_PRESETS.map((preset) => {
                        const selected =
                          settings.aiTutorMaxPerQuestion === preset.perQuestion &&
                          settings.aiTutorMaxPerExam === preset.perExam;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setSettings({
                                ...settings,
                                aiTutorMaxPerQuestion: preset.perQuestion,
                                aiTutorMaxPerExam: preset.perExam,
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                              selected
                                ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-300 dark:hover:border-sky-700"
                            }`}
                          >
                            {preset.label} ({preset.perQuestion}/{preset.perExam})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:w-80 shrink-0">
                    <Field error={quotaErrors.perQuestion} label="Mỗi câu (1–20)">
                      <input
                        aria-invalid={Boolean(quotaErrors.perQuestion) || undefined}
                        aria-label="Số lượt hỏi tối đa mỗi câu"
                        className={withInputError(inputClass, quotaErrors.perQuestion)}
                        inputMode="numeric"
                        maxLength={2}
                        type="text"
                        value={settings.aiTutorMaxPerQuestion || ""}
                        onChange={(e) => {
                          const digits = sanitizeIntegerInput(e.target.value, 2);
                          const num = digits ? Number(digits) : 0;
                          setSettings({ ...settings, aiTutorMaxPerQuestion: num });
                          setQuotaErrors((prev) => ({
                            ...prev,
                            perQuestion:
                              validateIntegerRange(digits, 1, 20, "Hạn mức hỏi AI mỗi câu") ||
                              undefined,
                          }));
                        }}
                      />
                    </Field>
                    <Field error={quotaErrors.perExam} label="Mỗi đề (1–200)">
                      <input
                        aria-invalid={Boolean(quotaErrors.perExam) || undefined}
                        aria-label="Số lượt hỏi tối đa mỗi đề"
                        className={withInputError(inputClass, quotaErrors.perExam)}
                        inputMode="numeric"
                        maxLength={3}
                        type="text"
                        value={settings.aiTutorMaxPerExam || ""}
                        onChange={(e) => {
                          const digits = sanitizeIntegerInput(e.target.value, 3);
                          const num = digits ? Number(digits) : 0;
                          setSettings({ ...settings, aiTutorMaxPerExam: num });
                          setQuotaErrors((prev) => ({
                            ...prev,
                            perExam:
                              validateIntegerRange(digits, 1, 200, "Hạn mức hỏi AI mỗi đề") ||
                              undefined,
                          }));
                        }}
                      />
                    </Field>
                  </div>
                </div>

                {/* 2. Hạn mức hỏi đáp AI tài liệu */}
                <div className="py-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                  <div className="space-y-2 min-w-0">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Hạn mức hỏi đáp AI tài liệu
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Giới hạn lượt hỏi trên mỗi tài liệu (PDF, DOCX, ảnh) và tổng lượt trong ngày.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {MATERIAL_QUOTA_PRESETS.map((preset) => {
                        const selected =
                          settings.aiMaterialQaMaxPerMaterial === preset.perItem &&
                          settings.aiMaterialQaMaxPerDay === preset.perDay;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setSettings({
                                ...settings,
                                aiMaterialQaMaxPerMaterial: preset.perItem,
                                aiMaterialQaMaxPerDay: preset.perDay,
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                              selected
                                ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-300 dark:hover:border-sky-700"
                            }`}
                          >
                            {preset.label} ({preset.perItem}/{preset.perDay})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:w-80 shrink-0">
                    <Field error={quotaErrors.perMaterial} label="Mỗi tài liệu (1–100)">
                      <input
                        aria-invalid={Boolean(quotaErrors.perMaterial) || undefined}
                        aria-label="Số lượt hỏi tối đa mỗi tài liệu"
                        className={withInputError(inputClass, quotaErrors.perMaterial)}
                        inputMode="numeric"
                        maxLength={3}
                        type="text"
                        value={settings.aiMaterialQaMaxPerMaterial || ""}
                        onChange={(e) => {
                          const digits = sanitizeIntegerInput(e.target.value, 3);
                          const num = digits ? Number(digits) : 0;
                          setSettings({ ...settings, aiMaterialQaMaxPerMaterial: num });
                          setQuotaErrors((prev) => ({
                            ...prev,
                            perMaterial:
                              validateIntegerRange(digits, 1, 100, "Hạn mức mỗi tài liệu") ||
                              undefined,
                          }));
                        }}
                      />
                    </Field>
                    <Field error={quotaErrors.materialPerDay} label="Mỗi ngày (1–500)">
                      <input
                        aria-invalid={Boolean(quotaErrors.materialPerDay) || undefined}
                        aria-label="Số lượt hỏi tài liệu tối đa mỗi ngày"
                        className={withInputError(inputClass, quotaErrors.materialPerDay)}
                        inputMode="numeric"
                        maxLength={3}
                        type="text"
                        value={settings.aiMaterialQaMaxPerDay || ""}
                        onChange={(e) => {
                          const digits = sanitizeIntegerInput(e.target.value, 3);
                          const num = digits ? Number(digits) : 0;
                          setSettings({ ...settings, aiMaterialQaMaxPerDay: num });
                          setQuotaErrors((prev) => ({
                            ...prev,
                            materialPerDay:
                              validateIntegerRange(digits, 1, 500, "Hạn mức tài liệu mỗi ngày") ||
                              undefined,
                          }));
                        }}
                      />
                    </Field>
                  </div>
                </div>

                {/* 3. Hạn mức hỏi đáp AI bài giảng */}
                <div className="py-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                  <div className="space-y-2 min-w-0">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Hạn mức hỏi đáp AI bài giảng
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Giới hạn lượt hỏi trên mỗi bài giảng (YouTube, slide, video) và tổng lượt trong ngày.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {LECTURE_QUOTA_PRESETS.map((preset) => {
                        const selected =
                          settings.aiLectureQaMaxPerLecture === preset.perItem &&
                          settings.aiLectureQaMaxPerDay === preset.perDay;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setSettings({
                                ...settings,
                                aiLectureQaMaxPerLecture: preset.perItem,
                                aiLectureQaMaxPerDay: preset.perDay,
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                              selected
                                ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-300 dark:hover:border-sky-700"
                            }`}
                          >
                            {preset.label} ({preset.perItem}/{preset.perDay})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:w-80 shrink-0">
                    <Field error={quotaErrors.perLecture} label="Mỗi bài giảng (1–100)">
                      <input
                        aria-invalid={Boolean(quotaErrors.perLecture) || undefined}
                        aria-label="Số lượt hỏi tối đa mỗi bài giảng"
                        className={withInputError(inputClass, quotaErrors.perLecture)}
                        inputMode="numeric"
                        maxLength={3}
                        type="text"
                        value={settings.aiLectureQaMaxPerLecture || ""}
                        onChange={(e) => {
                          const digits = sanitizeIntegerInput(e.target.value, 3);
                          const num = digits ? Number(digits) : 0;
                          setSettings({ ...settings, aiLectureQaMaxPerLecture: num });
                          setQuotaErrors((prev) => ({
                            ...prev,
                            perLecture:
                              validateIntegerRange(digits, 1, 100, "Hạn mức mỗi bài giảng") ||
                              undefined,
                          }));
                        }}
                      />
                    </Field>
                    <Field error={quotaErrors.lecturePerDay} label="Mỗi ngày (1–500)">
                      <input
                        aria-invalid={Boolean(quotaErrors.lecturePerDay) || undefined}
                        aria-label="Số lượt hỏi bài giảng tối đa mỗi ngày"
                        className={withInputError(inputClass, quotaErrors.lecturePerDay)}
                        inputMode="numeric"
                        maxLength={3}
                        type="text"
                        value={settings.aiLectureQaMaxPerDay || ""}
                        onChange={(e) => {
                          const digits = sanitizeIntegerInput(e.target.value, 3);
                          const num = digits ? Number(digits) : 0;
                          setSettings({ ...settings, aiLectureQaMaxPerDay: num });
                          setQuotaErrors((prev) => ({
                            ...prev,
                            lecturePerDay:
                              validateIntegerRange(digits, 1, 500, "Hạn mức bài giảng mỗi ngày") ||
                              undefined,
                          }));
                        }}
                      />
                    </Field>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hạn mức được áp dụng đồng thời ở giao diện người học và xác thực tại máy chủ.
                </p>
                <Button
                  disabled={saving}
                  loading={saving}
                  onClick={() => void handleSaveQuota()}
                  type="button"
                >
                  <Save aria-hidden="true" size={14} />
                  Lưu hạn mức hỏi đáp
                </Button>
              </div>
            </>
          ) : (
            <div className="h-32 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          )}
        </section>
      ) : null}
    </div>
  );
}

/** Màn hình chi tiết của từng nhà cung cấp: quản lý nhiều API key, chọn model có icon và kiểm tra kết nối. */
function ProviderDetailStudio({
  providerType,
  target,
  customProviders,
  selectedCustomId,
  onSelectCustomId,
  catalogModels,
  onBack,
  onTest,
  onRemove,
  onSaved,
}: {
  providerType: AiProviderType;
  target: AiProvider | null;
  customProviders: AiProvider[];
  selectedCustomId: string | "NEW";
  onSelectCustomId: (id: string | "NEW") => void;
  catalogModels: ModelOption[];
  onBack: () => void;
  onTest: (item: AiProvider) => Promise<void>;
  onRemove: (item: AiProvider) => Promise<void>;
  onSaved: (savedId?: string) => Promise<void>;
}) {
  const { session, notify } = useApp();
  const providerMeta = resolveAiProviderVisual(providerType);

  const [name, setName] = useState(
    providerType === "CUSTOM" ? target?.name ?? "" : providerMeta.shortLabel,
  );
  const [baseUrl, setBaseUrl] = useState(target?.baseUrl ?? "");
  const [model, setModel] = useState(
    target?.model ?? DEFAULT_MODEL_BY_PROVIDER[providerType],
  );
  const [enabled, setEnabled] = useState(
    target?.hasApiKey ? target.enabled : true,
  );
  const [isDefault, setIsDefault] = useState(target?.isDefault ?? false);
  const [keyDrafts, setKeyDrafts] = useState<ApiKeyDraftRow[]>(() =>
    buildInitialKeyDrafts(target),
  );
  const [discoveredModels, setDiscoveredModels] = useState<ModelOption[]>([]);
  const [modelMode, setModelMode] = useState<"catalog" | "manual">(
    providerType === "CUSTOM" ? "manual" : "catalog",
  );
  const [loadingModels, setLoadingModels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [providerErrors, setProviderErrors] = useState<{
    name?: string;
    baseUrl?: string;
    model?: string;
    apiKeys?: string;
  }>({});

  const hasUnsavedChanges = useMemo(() => {
    if (!target?.hasApiKey) return true;
    if (model.trim() !== (target.model ?? "")) return true;
    if (providerType === "CUSTOM") {
      if (name.trim() !== (target.name ?? "")) return true;
      if (baseUrl.trim() !== (target.baseUrl ?? "")) return true;
    }
    if (enabled !== target.enabled || isDefault !== target.isDefault) return true;
    const savedSlots = target.apiKeySlots ?? [];
    if (keyDrafts.some((row) => row.apiKey.trim().length > 0)) return true;
    if (savedSlots.length > 0 && keyDrafts.length !== savedSlots.length) return true;
    return savedSlots.some(
      (slot, idx) =>
        keyDrafts[idx]?.slotId !== slot.id ||
        (keyDrafts[idx]?.label.trim() || `Key ${idx + 1}`) !== slot.label,
    );
  }, [baseUrl, enabled, isDefault, keyDrafts, model, name, providerType, target]);

  const availableModels = useMemo(() => {
    const base = discoveredModels.length ? discoveredModels : catalogModels;
    if (!model || base.some((entry) => entry.value === model)) return base;
    return [
      {
        value: model,
        label: model,
        description: "Model đang được cấu hình.",
      },
      ...base,
    ];
  }, [catalogModels, discoveredModels, model]);

  /** Thêm một dòng nhập API key mới vào danh sách khóa của nhà cung cấp hiện tại. */
  const addKeyRow = () => {
    if (keyDrafts.length >= 20) {
      notify("Mỗi nhà cung cấp hỗ trợ tối đa 20 API key.", "info");
      return;
    }
    setKeyDrafts((prev) => [
      ...prev,
      {
        rowKey: `new-${Date.now()}-${prev.length}`,
        label: `Key ${prev.length + 1}`,
        apiKey: "",
      },
    ]);
  };

  /** Xóa một dòng API key khỏi danh sách hoặc làm trắng nếu chỉ còn một dòng duy nhất. */
  const removeKeyRow = (rowKey: string) => {
    setKeyDrafts((prev) => {
      if (prev.length <= 1) {
        return [{ rowKey: `new-${Date.now()}`, label: "Key 1", apiKey: "" }];
      }
      return prev.filter((item) => item.rowKey !== rowKey);
    });
  };

  /** Tải danh sách model khả dụng trực tiếp từ tài khoản nhà cung cấp bằng API key đã lưu. */
  const handleDiscoverModels = async () => {
    if (!target?.id || !target.hasApiKey) {
      notify("Hãy lưu ít nhất một API key trước khi tải danh sách model.", "info");
      return;
    }
    setLoadingModels(true);
    try {
      const list = await apiRequest<ModelOption[]>(
        `/system/ai-providers/${target.id}/models`,
        { roleCode: session.roleCode },
      );
      setDiscoveredModels(list);
      setModelMode("catalog");
      notify(`Đã tải ${list.length} model từ ${target.name}.`);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Không tải được danh sách model từ nhà cung cấp.",
        "error",
      );
    } finally {
      setLoadingModels(false);
    }
  };

  /** Kiểm tra hợp lệ và gửi danh sách nhiều API key cùng model lên máy chủ để mã hóa lưu trữ. */
  const persistProviderConfig = async (options?: {
    silentToast?: boolean;
  }): Promise<AiProvider | null> => {
    const nextErrors: {
      name?: string;
      baseUrl?: string;
      model?: string;
      apiKeys?: string;
    } = {};
    if (providerType === "CUSTOM") {
      nextErrors.name = validateTextLength(name, 2, 100, "Tên hiển thị") || undefined;
      nextErrors.baseUrl =
        validateUrl(baseUrl, {
          required: true,
          allowHttpLocal: true,
          fieldLabel: "Endpoint Chat Completions",
        }) || undefined;
    }
    if (!model.trim()) {
      nextErrors.model = "Vui lòng chọn hoặc nhập tên model mặc định.";
    }
    const preparedKeys = keyDrafts
      .map((row, idx) => ({
        id: row.slotId,
        label: row.label.trim() || `Key ${idx + 1}`,
        apiKey: row.apiKey.trim() || undefined,
        hasStored: Boolean(row.slotId && row.maskedKey),
      }))
      .filter((row) => Boolean(row.apiKey) || row.hasStored);

    if (preparedKeys.length === 0) {
      nextErrors.apiKeys = "Cần nhập ít nhất một API key cho nhà cung cấp này.";
    } else if (
      preparedKeys.some((row) => row.apiKey !== undefined && row.apiKey.length < 8)
    ) {
      nextErrors.apiKeys = "Mỗi API key mới phải có tối thiểu 8 ký tự.";
    }
    setProviderErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      return null;
    }

    setSaving(true);
    try {
      const saved = await apiRequest<AiProvider>("/system/ai-providers", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          id: target?.id && target.hasApiKey ? target.id : undefined,
          provider: providerType,
          name: providerType === "CUSTOM" ? name.trim() : undefined,
          baseUrl: providerType === "CUSTOM" ? baseUrl.trim() : undefined,
          model: model.trim(),
          enabled,
          isDefault,
          apiKeys: preparedKeys.map(({ id, label, apiKey }) => ({
            id,
            label,
            apiKey,
          })),
        }),
      });
      if (!options?.silentToast) {
        notify(
          `Đã lưu ${saved.name} (${saved.apiKeyCount ?? preparedKeys.length} API key đã mã hóa).`,
        );
      }
      setKeyDrafts(buildInitialKeyDrafts(saved));
      await onSaved(saved.id);
      return saved;
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không lưu được cấu hình AI.",
        "error",
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  /** Lưu cấu hình khi quản trị viên bấm nút Lưu cấu hình. */
  const handleSaveProvider = async (event: React.FormEvent) => {
    event.preventDefault();
    await persistProviderConfig();
  };

  /** Tự động lưu các API key vừa điền (nếu chưa lưu) rồi chạy kiểm tra kết nối có xoay vòng dự phòng. */
  const handleTestConnection = async () => {
    setTesting(true);
    try {
      let providerToTest = target;
      if (hasUnsavedChanges || !providerToTest?.hasApiKey) {
        providerToTest = await persistProviderConfig({ silentToast: true });
        if (!providerToTest) return;
      }
      await onTest(providerToTest);
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 md:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label="Quay lại danh sách nhà cung cấp"
            onClick={onBack}
            className="inline-grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 transition-colors hover:border-sky-300 dark:hover:border-sky-700 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
          >
            <ArrowLeft aria-hidden="true" size={18} />
          </button>
          <AiOfficialProviderLogo provider={providerType} pixelSize={38} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {providerType === "CUSTOM"
                  ? target?.name || "Custom Endpoint"
                  : providerMeta.shortLabel}
              </h3>
              {target?.isDefault ? <StatusBadge status="DEFAULT" /> : null}
              {target?.hasApiKey ? (
                <StatusBadge status={target.healthStatus} />
              ) : null}
            </div>
            {target?.lastCheckedAt ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                Kiểm tra lúc{" "}
                {new Date(target.lastCheckedAt).toLocaleString(activeLocale())}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {target?.hasApiKey || keyDrafts.some((row) => row.apiKey.trim().length >= 8) ? (
            <Button
              type="button"
              variant="secondary"
              loading={testing}
              disabled={saving || testing}
              onClick={() => void handleTestConnection()}
            >
              <Zap aria-hidden="true" size={15} />
              Kiểm tra kết nối
            </Button>
          ) : null}
          {providerType === "CUSTOM" && target?.hasApiKey ? (
            <Button
              type="button"
              variant="ghost"
              aria-label={`Xóa ${target.name}`}
              onClick={() => void onRemove(target)}
            >
              <Trash2 aria-hidden="true" size={16} />
            </Button>
          ) : null}
        </div>
      </div>

      {providerType === "CUSTOM" ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 px-5 py-3 md:px-6">
          {customProviders.map((entry) => {
            const active = target?.id === entry.id && selectedCustomId !== "NEW";
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelectCustomId(entry.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-sky-500 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-sky-300"
                }`}
              >
                <span>{entry.name}</span>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  ({entry.apiKeyCount ?? (entry.hasApiKey ? 1 : 0)} key)
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSelectCustomId("NEW")}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              selectedCustomId === "NEW"
                ? "border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-300"
                : "border-slate-300 dark:border-slate-700 text-sky-700 dark:text-sky-400 hover:border-sky-400"
            }`}
          >
            <Plus aria-hidden="true" size={14} />
            Thêm endpoint Custom
          </button>
        </div>
      ) : null}

      <form
        noValidate
        onSubmit={(event) => void handleSaveProvider(event)}
        className="p-5 md:p-6 space-y-6"
      >
        {providerType === "CUSTOM" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field error={providerErrors.name} label="Tên hiển thị">
              <input
                aria-invalid={Boolean(providerErrors.name) || undefined}
                className={withInputError(inputClass, providerErrors.name)}
                maxLength={100}
                placeholder="VD: vLLM Nội bộ / OpenRouter"
                required
                value={name}
                onChange={(event) => {
                  const cleaned = sanitizeSingleLineInput(event.target.value, 100);
                  setName(cleaned);
                  if (providerErrors.name) {
                    setProviderErrors((prev) => ({
                      ...prev,
                      name: validateTextLength(cleaned, 2, 100, "Tên hiển thị") || undefined,
                    }));
                  }
                }}
              />
            </Field>
            <Field error={providerErrors.baseUrl} label="Endpoint Chat Completions">
              <input
                aria-invalid={Boolean(providerErrors.baseUrl) || undefined}
                className={withInputError(inputClass, providerErrors.baseUrl)}
                type="url"
                maxLength={1000}
                placeholder="https://ai.example.com/v1/chat/completions"
                required
                value={baseUrl}
                onChange={(event) => {
                  const cleaned = sanitizeUrlInput(event.target.value, 1000);
                  setBaseUrl(cleaned);
                  if (providerErrors.baseUrl) {
                    setProviderErrors((prev) => ({
                      ...prev,
                      baseUrl:
                        validateUrl(cleaned, {
                          required: true,
                          allowHttpLocal: true,
                          fieldLabel: "Endpoint Chat Completions",
                        }) || undefined,
                    }));
                  }
                }}
              />
            </Field>
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Model mặc định
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {availableModels.length > 0 || modelMode === "manual" ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-8 px-2.5 text-xs"
                  onClick={() =>
                    setModelMode((prev) =>
                      prev === "catalog" ? "manual" : "catalog",
                    )
                  }
                >
                  {modelMode === "catalog"
                    ? "Nhập thủ công"
                    : "Chọn từ danh sách"}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="min-h-8 px-3 text-xs"
                disabled={!target?.hasApiKey}
                loading={loadingModels}
                onClick={() => void handleDiscoverModels()}
              >
                <RefreshCw aria-hidden="true" size={13} />
                {discoveredModels.length
                  ? "Tải lại model"
                  : "Tải model từ tài khoản"}
              </Button>
            </div>
          </div>

          {modelMode === "catalog" && availableModels.length > 0 ? (
            <SearchableSelect
              aria-label={`Tìm model ${providerType}`}
              value={model}
              onChange={setModel}
              placeholder="Gõ tên model để tìm…"
              options={availableModels.map((entry) => {
                const modelMeta = resolveAiModelVisual(
                  entry.value,
                  providerType,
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
                      provider={providerType}
                      size="xs"
                    />
                  ),
                };
              })}
            />
          ) : (
            <div className="space-y-2">
              <input
                aria-invalid={Boolean(providerErrors.model) || undefined}
                aria-label={`Nhập model ${providerType}`}
                className={withInputError(inputClass, providerErrors.model)}
                maxLength={200}
                placeholder="org/model-name"
                required
                value={model}
                onChange={(event) => {
                  const cleaned = sanitizeUrlInput(event.target.value, 200);
                  setModel(cleaned);
                  if (providerErrors.model && cleaned.trim()) {
                    setProviderErrors((prev) => ({ ...prev, model: undefined }));
                  }
                }}
              />
              <FieldError message={providerErrors.model} />
              {model.trim() ? (
                <AiModelIdentityBadge model={model} provider={providerType} />
              ) : null}
            </div>
          )}

          {catalogModels.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {catalogModels.slice(0, 6).map((item) => {
                const active = model === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setModel(item.value)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      active
                        ? "border-sky-400 bg-sky-50/90 text-sky-900 dark:border-sky-600 dark:bg-sky-950/60 dark:text-sky-200 font-bold"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:border-sky-300 dark:hover:border-sky-700 hover:bg-slate-100/80 dark:hover:bg-slate-800"
                    }`}
                  >
                    <AiModelGlyph
                      model={item.value}
                      provider={providerType}
                      size="xs"
                    />
                    <span>{item.label}</span>
                    {active ? (
                      <CheckCircle2
                        aria-hidden="true"
                        size={13}
                        className="text-sky-600 dark:text-sky-400"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Danh sách API key ({keyDrafts.length})
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Điền nhiều API key để tự động xoay vòng phân tải và chuyển dự phòng khi một key hết hạn mức (429).
              </span>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 text-xs"
              onClick={addKeyRow}
            >
              <Plus aria-hidden="true" size={14} />
              Thêm API key
            </Button>
          </div>

          <div className="space-y-2.5">
            {keyDrafts.map((row, index) => (
              <div
                key={row.rowKey}
                className="grid gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3 sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-center"
              >
                <input
                  type="text"
                  aria-label={`Nhãn API key ${index + 1}`}
                  maxLength={80}
                  value={row.label}
                  onChange={(event) =>
                    setKeyDrafts((prev) =>
                      prev.map((entry) =>
                        entry.rowKey === row.rowKey
                          ? { ...entry, label: event.target.value }
                          : entry,
                      ),
                    )
                  }
                  placeholder={`Key ${index + 1}`}
                  className={inputClass}
                />

                <div className="relative min-w-0">
                  <KeyRound
                    aria-hidden="true"
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    aria-label={`Giá trị API key ${index + 1}`}
                    value={row.apiKey}
                    onChange={(event) => {
                      const cleaned = sanitizeUrlInput(event.target.value, 1000);
                      setKeyDrafts((prev) =>
                        prev.map((entry) =>
                          entry.rowKey === row.rowKey
                            ? { ...entry, apiKey: cleaned }
                            : entry,
                        ),
                      );
                      if (providerErrors.apiKeys) {
                        setProviderErrors((prev) => ({ ...prev, apiKeys: undefined }));
                      }
                    }}
                    placeholder={
                      row.maskedKey
                        ? `Đang lưu ${row.maskedKey} (để trống nếu giữ nguyên)`
                        : "Nhập khóa bí mật (tối thiểu 8 ký tự)"
                    }
                    className={withInputError(`${inputClass} pl-9`, providerErrors.apiKeys)}
                  />
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Xóa dòng API key ${index + 1}`}
                  onClick={() => removeKeyRow(row.rowKey)}
                  className="justify-self-end"
                >
                  <Trash2 aria-hidden="true" size={15} />
                </Button>
              </div>
            ))}
          </div>
          <FieldError message={providerErrors.apiKeys} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 border-t border-slate-100 dark:border-slate-800 pt-5">
          <label className="flex min-h-11 items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="size-4 accent-sky-600"
            />
            <span>Bật cấu hình này</span>
          </label>
          <label className="flex min-h-11 items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(event) => setIsDefault(event.target.checked)}
              className="size-4 accent-sky-600"
            />
            <span>Dùng mặc định khi quét</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <Button type="button" variant="secondary" onClick={onBack}>
            Đóng chi tiết
          </Button>
          <Button type="submit" loading={saving}>
            <Save aria-hidden="true" size={16} />
            Lưu cấu hình
          </Button>
        </div>
      </form>
    </section>
  );
}
