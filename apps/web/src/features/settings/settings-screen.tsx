"use client";
import { useState } from "react";
import { AccessDenied } from "@/shared/auth/access-denied";
import { AiAdminWorkspace } from "@/roles/admin/ai-admin-workspace";
import { PageHeader } from "@/shared/ui/page-header";
import { Button, Field, inputClass, Modal, StatusBadge, withInputError } from "@/shared/ui/ui";
import {
  sanitizeIntegerInput,
  sanitizeSingleLineInput,
  sanitizeUrlInput,
  validateIntegerRange,
  validateTextLength,
  validateUrl,
} from "@wind-of-fall/contracts";
import { activeLocale } from "@/i18n/runtime";
import { formatFileSize } from "@/lib/materials";
import {
  Activity,
  ArrowLeft,
  ChevronRight,
  CloudCog,
  DatabaseBackup,
  HardDrive,
  Save,
  ShieldCheck,
} from "lucide-react";
import { SettingsSection, settingsSections } from "./settings.shared";
import { useSettingsModel } from "./use-settings-model";

/** Lắp ghép màn hình cấu hình hệ thống từ trạng thái, hành động và các thành phần nghiệp vụ. */
export default function SettingsScreen() {
  const model = useSettingsModel();
  const {
    router,
    searchParams,
    canConfigure,
    settings,
    setSettings,
    integrations,
    backups,
    health,
    storage,
    aiProviders,
    modelCatalog,
    saving,
    configuring,
    setConfiguring,
    integrationForm,
    setIntegrationForm,
    save,
    toggle,
    configure,
    testIntegration,
    setDefault,
    testMeeting,
    backup,
    saveLearnerEmailNotifications,
    saveAiTutorQuota,
    testAiProvider,
    removeAiProvider,
    reload,
  } = model;
  const [settingsErrors, setSettingsErrors] = useState<{
    centerName?: string;
    maxFileSizeMb?: string;
    storageQuotaMb?: string;
    aiTutorMaxPerQuestion?: string;
    aiTutorMaxPerExam?: string;
    notificationSender?: string;
  }>({});
  const [integrationErrors, setIntegrationErrors] = useState<{
    credentialReference?: string;
    webhookUrl?: string;
  }>({});

  /** Kiểm tra toàn bộ trường cấu hình chung trước khi gửi lưu lên máy chủ. */
  const handleSaveGeneralSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!settings) return;
    const nextErrors = {
      centerName: validateTextLength(settings.centerName, 2, 150, "Tên trung tâm") || undefined,
      maxFileSizeMb:
        validateIntegerRange(settings.maxFileSizeMb, 1, 500, "Tệp tối đa (MB)") || undefined,
      storageQuotaMb:
        validateIntegerRange(settings.storageQuotaMb, 100, 1_000_000, "Quota tổng (MB)") ||
        undefined,
      aiTutorMaxPerQuestion:
        validateIntegerRange(settings.aiTutorMaxPerQuestion, 1, 20, "Hạn mức hỏi AI mỗi câu") ||
        undefined,
      aiTutorMaxPerExam:
        validateIntegerRange(settings.aiTutorMaxPerExam, 1, 200, "Hạn mức hỏi AI mỗi đề") ||
        (settings.aiTutorMaxPerExam < settings.aiTutorMaxPerQuestion
          ? "Hạn mức hỏi AI mỗi đề không được nhỏ hơn hạn mức mỗi câu."
          : undefined),
      notificationSender: settings.notificationSender.trim()
        ? validateTextLength(settings.notificationSender, 2, 191, "Tên người gửi thông báo") ||
          undefined
        : undefined,
    };
    setSettingsErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    await save(event);
  };

  /** Kiểm tra tham chiếu thông tin xác thực và Webhook URL trước khi lưu cấu hình tích hợp. */
  const handleSaveIntegration = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = {
      credentialReference:
        configuring?.provider !== "JITSI"
          ? validateTextLength(
              integrationForm.credentialReference,
              2,
              150,
              "Credential reference",
            ) || undefined
          : undefined,
      webhookUrl: integrationForm.webhookUrl.trim()
        ? validateUrl(integrationForm.webhookUrl, {
            required: false,
            allowHttpLocal: false,
            fieldLabel: "Webhook HTTPS",
          }) || undefined
        : undefined,
    };
    setIntegrationErrors(nextErrors);
    if (nextErrors.credentialReference || nextErrors.webhookUrl) return;
    await configure(event);
  };

  if (!canConfigure) return <AccessDenied />;
  const requestedSection = searchParams.get("section");
  const activeSection = settingsSections.some(
    (item) => item.id === requestedSection,
  )
    ? (requestedSection as SettingsSection)
    : null;
  const activeMeta = settingsSections.find((item) => item.id === activeSection);
  return (
    <div
      className="w-full space-y-4"
    >
      {activeSection ? (
        <div className="flex items-center gap-2.5 border-b border-slate-200/90 dark:border-slate-800/80 pb-3">
          <button
            aria-label="Quay lại Cấu hình"
            className="inline-grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 transition-colors hover:border-sky-300 dark:hover:border-sky-700 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
            onClick={() => router.push("/admin/settings")}
            type="button"
          >
            <ArrowLeft aria-hidden="true" size={18} />
          </button>
          <h1 className="font-heading text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {activeMeta?.title ?? "Cấu hình hệ thống"}
          </h1>
        </div>
      ) : (
        <PageHeader title="Cấu hình hệ thống" />
      )}
      {!activeSection ? (
        <div
          aria-label="Danh sách chức năng cấu hình"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 divide-y divide-slate-100 dark:divide-slate-800/70 overflow-hidden shadow-xs"
        >
          {settingsSections.map((item) => {
            const Icon = item.icon;
            const summary =
              item.id === "notifications"
                ? settings?.learnerEmailNotificationsEnabled
                  ? "Đang bật"
                  : "Đang tắt"
                : item.id === "ai-providers"
                  ? `${aiProviders.filter((entry) => entry.enabled).length} đang bật`
                  : item.id === "health"
                    ? health?.status === "healthy"
                      ? "Ổn định"
                      : "Cần kiểm tra"
                    : item.id === "storage"
                      ? `${storage?.usagePercent ?? 0}% đã dùng`
                      : item.id === "integrations"
                        ? `${integrations.filter((entry) => entry.enabled).length}/${integrations.length} đang bật`
                        : item.id === "backups"
                          ? `${backups.length} bản sao`
                          : settings
                            ? `Phiên bản ${settings.version}`
                            : "Đang tải";

            return (
              <button
                key={item.id}
                onClick={() => router.push(`/admin/settings?section=${item.id}`)}
                type="button"
                className="group w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 pr-4">
                  <span className="grid size-11 place-items-center rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-100 dark:border-sky-800/60 shrink-0 group-hover:scale-105 transition-transform">
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-heading text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate">
                      {item.title}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                    {summary}
                  </span>
                  <div className="hidden sm:flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-400">
                    <span>Thiết lập</span>
                    <ChevronRight size={15} className="transition-transform group-hover:translate-x-1" />
                  </div>
                  <ChevronRight size={18} className="text-slate-400 group-hover:text-sky-600 transition-colors sm:hidden" />
                </div>
              </button>
            );
          })}
        </div>
      ) : null}
      {activeSection === "notifications" && settings ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 md:p-7 shadow-xs">
          <div className="mx-auto max-w-3xl">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              Cấu hình việc chuyển tiếp thông báo hệ thống (nhắc lịch học, bài tập mới, kết quả chấm thi, thông báo lớp...) tới hòm thư cá nhân của học viên thông qua dịch vụ Resend.
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {[
                {
                  enabled: false,
                  title: "Tắt gửi email (Mặc định)",
                  badge: "Không gửi email",
                  description:
                    "Thông báo chỉ hiển thị nội bộ trên nền tảng web. Không gửi email qua Resend để tiết kiệm hạn ngạch và tránh gây phiền tới hòm thư cá nhân.",
                },
                {
                  enabled: true,
                  title: "Bật gửi thông báo qua email",
                  badge: "Gửi email tự động",
                  description:
                    "Tự động gửi email tới học viên cho các thông báo lớp học, lịch học trực tuyến và bài tập mới.",
                },
              ].map((option) => {
                const selected =
                  settings.learnerEmailNotificationsEnabled === option.enabled;
                return (
                  <button
                    aria-pressed={selected}
                    className={`min-h-40 rounded-2xl border p-5 text-left transition-all ${selected ? "border-sky-500 bg-sky-50/80 dark:bg-sky-950/40 shadow-xs ring-2 ring-sky-500/20" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-sky-300 dark:hover:border-sky-700"}`}
                    disabled={saving}
                    key={String(option.enabled)}
                    onClick={() =>
                      void saveLearnerEmailNotifications(option.enabled)
                    }
                    type="button"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-heading text-base font-extrabold text-slate-900 dark:text-slate-100">
                        {option.title}
                      </span>
                      <span
                        className={`grid size-6 place-items-center rounded-full border ${selected ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 dark:border-slate-700"}`}
                      >
                        {selected ? (
                          <span className="size-2 rounded-full bg-white" />
                        ) : null}
                      </span>
                    </span>
                    <span className="mt-2 block">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          option.enabled
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {option.badge}
                      </span>
                    </span>
                    <span className="mt-3 block text-xs leading-5 text-slate-500 dark:text-slate-400">
                      {option.description}
                    </span>
                    <span className="mt-4 block text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      {selected ? "Đang áp dụng" : "Chọn cấu hình này"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}
      {activeSection === "ai-providers" ? (
        <AiAdminWorkspace
          settings={settings}
          setSettings={setSettings}
          aiProviders={aiProviders}
          modelCatalog={modelCatalog}
          saving={saving}
          saveAiTutorQuota={saveAiTutorQuota}
          testAiProvider={testAiProvider}
          removeAiProvider={removeAiProvider}
          reload={reload}
        />
      ) : null}
      {activeSection === "health" && health ? (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7">
          <div
            className={`rounded-2xl border p-4 shadow-xs text-center ${
              health.status === "healthy" ? "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300" : "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
            }`}
          >
            <Activity
              className={`mx-auto ${
                health.status === "healthy"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
              size={22}
            />
            <p className="mt-2 text-sm font-extrabold">
              {health.status === "healthy"
                ? "Ổn định"
                : "Cần kiểm tra"}
            </p>
            <p className="text-[11px] opacity-75">
              DB: {health.database === "connected" ? "kết nối" : health.database}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs text-center">
            <p className="tabular text-2xl font-extrabold text-sky-700 dark:text-sky-300">
              {health.apiLatencyMs} ms
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Độ trễ API</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs text-center">
            <p className="tabular text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {health.storageUsagePercent}%
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Dung lượng lưu trữ</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs text-center">
            <p className="tabular text-2xl font-extrabold text-sky-700 dark:text-sky-300">
              {health.queueDepth}
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Tác vụ đang chờ</p>
          </div>
        </section>
      ) : null}
      <div
        className={`${["general", "integrations", "backups"].includes(activeSection ?? "") ? "grid" : "hidden"} gap-7`}
      >
        <section
          className={`${activeSection === "general" ? "block" : "hidden"} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs`}
        >
          <div className="flex items-center gap-3">
            <ShieldCheck className="text-sky-700" />
            <h2 className="font-heading text-xl font-extrabold">
              Quy định vận hành
            </h2>
          </div>
          {settings ? (
            <form className="mt-6 space-y-4" noValidate onSubmit={(e) => void handleSaveGeneralSettings(e)}>
              <Field error={settingsErrors.centerName} label="Tên trung tâm">
                <input
                  aria-invalid={Boolean(settingsErrors.centerName) || undefined}
                  className={withInputError(inputClass, settingsErrors.centerName)}
                  maxLength={150}
                  value={settings.centerName}
                  onChange={(e) => {
                    const cleaned = sanitizeSingleLineInput(e.target.value, 150);
                    setSettings({ ...settings, centerName: cleaned });
                    setSettingsErrors((prev) => ({
                      ...prev,
                      centerName: validateTextLength(cleaned, 2, 150, "Tên trung tâm") || undefined,
                    }));
                  }}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Múi giờ">
                  <input
                    className={inputClass}
                    maxLength={64}
                    value={settings.timezone}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        timezone: sanitizeSingleLineInput(e.target.value, 64),
                      })
                    }
                  />
                </Field>
                <Field label="Ngôn ngữ">
                  <input
                    className={inputClass}
                    maxLength={32}
                    value={settings.locale}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        locale: sanitizeSingleLineInput(e.target.value, 32),
                      })
                    }
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field error={settingsErrors.maxFileSizeMb} label="Tệp tối đa (MB)">
                  <input
                    aria-invalid={Boolean(settingsErrors.maxFileSizeMb) || undefined}
                    className={withInputError(inputClass, settingsErrors.maxFileSizeMb)}
                    inputMode="numeric"
                    maxLength={3}
                    type="text"
                    value={settings.maxFileSizeMb || ""}
                    onChange={(e) => {
                      const digits = sanitizeIntegerInput(e.target.value, 3);
                      const num = digits ? Number(digits) : 0;
                      setSettings({ ...settings, maxFileSizeMb: num });
                      setSettingsErrors((prev) => ({
                        ...prev,
                        maxFileSizeMb:
                          validateIntegerRange(digits, 1, 500, "Tệp tối đa (MB)") || undefined,
                      }));
                    }}
                  />
                </Field>
                <Field error={settingsErrors.storageQuotaMb} label="Quota tổng (MB)">
                  <input
                    aria-invalid={Boolean(settingsErrors.storageQuotaMb) || undefined}
                    className={withInputError(inputClass, settingsErrors.storageQuotaMb)}
                    inputMode="numeric"
                    maxLength={7}
                    type="text"
                    value={settings.storageQuotaMb || ""}
                    onChange={(e) => {
                      const digits = sanitizeIntegerInput(e.target.value, 7);
                      const num = digits ? Number(digits) : 0;
                      setSettings({ ...settings, storageQuotaMb: num });
                      setSettingsErrors((prev) => ({
                        ...prev,
                        storageQuotaMb:
                          validateIntegerRange(digits, 100, 1_000_000, "Quota tổng (MB)") ||
                          undefined,
                      }));
                    }}
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field error={settingsErrors.aiTutorMaxPerQuestion} label="Hạn mức hỏi AI mỗi câu (lượt)">
                  <input
                    aria-invalid={Boolean(settingsErrors.aiTutorMaxPerQuestion) || undefined}
                    className={withInputError(inputClass, settingsErrors.aiTutorMaxPerQuestion)}
                    inputMode="numeric"
                    maxLength={2}
                    type="text"
                    value={settings.aiTutorMaxPerQuestion || ""}
                    onChange={(e) => {
                      const digits = sanitizeIntegerInput(e.target.value, 2);
                      const num = digits ? Number(digits) : 0;
                      setSettings({ ...settings, aiTutorMaxPerQuestion: num });
                      setSettingsErrors((prev) => ({
                        ...prev,
                        aiTutorMaxPerQuestion:
                          validateIntegerRange(digits, 1, 20, "Hạn mức hỏi AI mỗi câu") ||
                          undefined,
                      }));
                    }}
                  />
                </Field>
                <Field error={settingsErrors.aiTutorMaxPerExam} label="Hạn mức hỏi AI mỗi đề (lượt)">
                  <input
                    aria-invalid={Boolean(settingsErrors.aiTutorMaxPerExam) || undefined}
                    className={withInputError(inputClass, settingsErrors.aiTutorMaxPerExam)}
                    inputMode="numeric"
                    maxLength={3}
                    type="text"
                    value={settings.aiTutorMaxPerExam || ""}
                    onChange={(e) => {
                      const digits = sanitizeIntegerInput(e.target.value, 3);
                      const num = digits ? Number(digits) : 0;
                      setSettings({ ...settings, aiTutorMaxPerExam: num });
                      setSettingsErrors((prev) => ({
                        ...prev,
                        aiTutorMaxPerExam:
                          validateIntegerRange(digits, 1, 200, "Hạn mức hỏi AI mỗi đề") ||
                          undefined,
                      }));
                    }}
                  />
                </Field>
              </div>
              <Field label="Loại MIME được phép — mỗi dòng một loại">
                <textarea
                  className={inputClass}
                  rows={4}
                  value={settings.allowedMimeTypes.join("\n")}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      allowedMimeTypes: e.target.value
                        .split("\n")
                        .map((value) => value.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </Field>
              <Field error={settingsErrors.notificationSender} label="Tên người gửi thông báo">
                <input
                  aria-invalid={Boolean(settingsErrors.notificationSender) || undefined}
                  className={withInputError(inputClass, settingsErrors.notificationSender)}
                  maxLength={191}
                  value={settings.notificationSender}
                  onChange={(e) => {
                    const cleaned = sanitizeSingleLineInput(e.target.value, 191);
                    setSettings({ ...settings, notificationSender: cleaned });
                    if (settingsErrors.notificationSender) {
                      setSettingsErrors((prev) => ({
                        ...prev,
                        notificationSender: cleaned.trim()
                          ? validateTextLength(cleaned, 2, 191, "Tên người gửi thông báo") ||
                            undefined
                          : undefined,
                      }));
                    }
                  }}
                />
              </Field>
              <label className="flex min-h-11 items-center justify-between rounded-xl bg-amber-50 p-4 text-sm font-bold text-amber-900">
                <span>Chế độ bảo trì</span>
                <input
                  checked={settings.maintenanceMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maintenanceMode: e.target.checked,
                    })
                  }
                  className="size-5 accent-sky-600"
                  type="checkbox"
                />
              </label>
              <div className="rounded-xl border border-sky-100 bg-sky-50 p-4 text-xs text-sky-900">
                <p className="font-extrabold">
                  Phiên bản hiện tại: v{settings.version}
                </p>
                <p className="mt-1">
                  Cập nhật lần cuối{" "}
                  {new Date(settings.updatedAt).toLocaleString(
                    activeLocale(),
                  )}{" "}
                  · cập nhật bởi {settings.updatedBy}
                </p>
              </div>
              <Button loading={saving} type="submit">
                <Save size={16} />
                Lưu cấu hình
              </Button>
            </form>
          ) : (
            <div className="mt-6 h-80 animate-pulse rounded-xl bg-slate-100" />
          )}
        </section>
        <div
          className={`${["integrations", "backups"].includes(activeSection ?? "") ? "block" : "hidden"} order-2 space-y-7`}
        >
          <section
            className={`${activeSection === "integrations" ? "block" : "hidden"} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs`}
          >
            <div className="flex items-center gap-3">
              <CloudCog className="text-sky-600" />
              <h2 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                Tích hợp lớp học
              </h2>
            </div>
            <div className="mt-5 space-y-3">
              {integrations.map((item) => (
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4" key={item.id}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {item.provider.replace("_", " ")}{" "}
                        {item.isDefault ? "· Mặc định" : ""}
                      </p>
                      <p className="text-xs text-slate-400">
                        {item.maskedCredential} ·{" "}
                        {item.healthStatus === "UNKNOWN"
                          ? "Chưa kiểm tra"
                          : item.healthStatus}
                      </p>
                    </div>
                    <button
                      aria-pressed={item.enabled}
                      aria-label={`Bật tắt ${item.provider}`}
                      className={`relative h-9 w-14 rounded-full transition-colors ${item.enabled ? "bg-sky-600" : "bg-slate-200 dark:bg-slate-700"}`}
                      onClick={() => void toggle(item)}
                    >
                      <span
                        className={`absolute top-1.5 size-6 rounded-full bg-white shadow-xs transition-transform ${item.enabled ? "left-7" : "left-1"}`}
                      />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      onClick={() => setConfiguring(item)}
                      variant="ghost"
                      className="h-8 text-xs"
                    >
                      Cấu hình
                    </Button>
                    <Button
                      onClick={() => void testIntegration(item)}
                      variant="ghost"
                      className="h-8 text-xs"
                    >
                      Kiểm tra kết nối
                    </Button>
                    {item.enabled && !item.isDefault ? (
                      <Button
                        onClick={() => void setDefault(item)}
                        variant="ghost"
                        className="h-8 text-xs"
                      >
                        Đặt mặc định
                      </Button>
                    ) : null}
                    {item.isDefault ? (
                      <Button
                        onClick={() => void testMeeting(item)}
                        variant="secondary"
                        className="h-8 text-xs"
                      >
                        Tạo phòng thử
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section
            className={`${activeSection === "backups" ? "block" : "hidden"} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <DatabaseBackup className="text-sky-600" />
                <h2 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">Sao lưu</h2>
              </div>
              <Button onClick={() => void backup()} variant="secondary" className="h-8 text-xs">
                Chạy ngay
              </Button>
            </div>
            <div className="mt-4 space-y-2">
              {backups.slice(0, 4).map((item) => (
                <div
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                  key={item.id}
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {item.type} · {item.sizeMb} MB
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString(activeLocale())}{" "}
                      · {item.checksum}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      {activeSection === "storage" && storage ? (
        <section className="mt-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <HardDrive className="text-sky-600" />
              <div>
                <h2 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                  Phân bổ lưu trữ
                </h2>
                <p className="text-xs text-slate-500">
                  {storage.usedBytes > 0 && storage.usedBytes < 1_000_000
                    ? formatFileSize(storage.usedBytes)
                    : `${(storage.usedBytes / 1_000_000).toFixed(1)} MB`}{" "}
                  / {(storage.quotaBytes / 1_000_000).toFixed(0)} MB đã dùng
                </p>
              </div>
            </div>
            <p className="text-2xl font-extrabold text-sky-700">
              {storage.usagePercent}%
            </p>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${storage.usagePercent >= 90 ? "bg-rose-500" : storage.usagePercent >= 75 ? "bg-amber-500" : "bg-sky-600"}`}
              style={{ width: `${storage.usagePercent}%` }}
            />
          </div>
          <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {storage.byClass.length ? (
              storage.byClass.map((item) => (
                <div className="py-4" key={item.classId}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-extrabold">
                      {item.classCode} · {item.className}
                    </p>
                    <p className="text-xs font-bold text-sky-700">
                      {item.usedBytes > 0 && item.usedBytes < 1_000_000
                        ? formatFileSize(item.usedBytes)
                        : `${(item.usedBytes / 1_000_000).toFixed(1)} MB`}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.fileCount} học liệu
                  </p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-400">
                Chưa có học liệu chiếm dung lượng.
              </p>
            )}
          </div>
        </section>
      ) : null}
      <Modal
        open={Boolean(configuring)}
        onClose={() => setConfiguring(null)}
        title={`Cấu hình ${configuring?.provider ?? "provider"}`}
        description="Chỉ lưu tham chiếu tới kho bí mật; credential gốc không được trả lại giao diện hoặc ghi audit."
      >
        <form className="space-y-4" noValidate onSubmit={(event) => void handleSaveIntegration(event)}>
          {configuring?.provider !== "JITSI" ? (
            <Field error={integrationErrors.credentialReference} label="Credential reference">
              <input
                aria-invalid={Boolean(integrationErrors.credentialReference) || undefined}
                className={withInputError(inputClass, integrationErrors.credentialReference)}
                maxLength={150}
                required
                value={integrationForm.credentialReference}
                onChange={(event) => {
                  const cleaned = sanitizeSingleLineInput(event.target.value, 150);
                  setIntegrationForm({
                    ...integrationForm,
                    credentialReference: cleaned,
                  });
                  if (integrationErrors.credentialReference) {
                    setIntegrationErrors((prev) => ({
                      ...prev,
                      credentialReference:
                        validateTextLength(cleaned, 2, 150, "Credential reference") || undefined,
                    }));
                  }
                }}
              />
            </Field>
          ) : null}
          <Field error={integrationErrors.webhookUrl} label="Webhook HTTPS">
            <input
              aria-invalid={Boolean(integrationErrors.webhookUrl) || undefined}
              className={withInputError(inputClass, integrationErrors.webhookUrl)}
              maxLength={1000}
              placeholder="https://..."
              value={integrationForm.webhookUrl}
              onChange={(event) => {
                const cleaned = sanitizeUrlInput(event.target.value, 1000);
                setIntegrationForm({
                  ...integrationForm,
                  webhookUrl: cleaned,
                });
                if (integrationErrors.webhookUrl) {
                  setIntegrationErrors((prev) => ({
                    ...prev,
                    webhookUrl: cleaned
                      ? validateUrl(cleaned, {
                          required: false,
                          allowHttpLocal: false,
                          fieldLabel: "Webhook HTTPS",
                        }) || undefined
                      : undefined,
                  }));
                }
              }}
            />
          </Field>
          <Button type="submit">Lưu cấu hình</Button>
        </form>
      </Modal>
    </div>
  );
}
