"use client";
import { AccessDenied } from "@/shared/auth/access-denied";
import { AiAdminWorkspace } from "@/features/settings/ai/ai-admin-workspace";
import { AiGradingOperations } from "@/features/settings/ai/ai-grading-operations";
import { Tabs } from "@/shared/ui/ui";
import { SettingsSection, settingsSections } from "./settings.shared";
import { useSettingsModel } from "./use-settings-model";

/** Lắp ghép màn hình cấu hình hệ thống với thanh tab phẳng trực tiếp cho AI và Thông báo. */
export default function SettingsScreen() {
  const model = useSettingsModel();
  const {
    router,
    searchParams,
    canConfigure,
    settings,
    setSettings,
    aiProviders,
    modelCatalog,
    saving,
    saveLearnerEmailNotifications,
    saveAiTutorQuota,
    testAiProvider,
    removeAiProvider,
    reload,
  } = model;

  if (!canConfigure) return <AccessDenied />;

  const requestedSection = searchParams.get("section");
  const activeSection: SettingsSection = settingsSections.some(
    (item) => item.id === requestedSection,
  )
    ? (requestedSection as SettingsSection)
    : "ai-providers";

  const tabItems = settingsSections.map((item) => ({
    value: item.id,
    label: item.title,
  }));

  const handleSelectSection = (next: SettingsSection) => {
    router.push(`/admin/settings?section=${next}`);
  };

  return (
    <div className="w-full space-y-5">
      <Tabs<SettingsSection>
        items={tabItems}
        label="Danh mục cấu hình hệ thống"
        onChange={handleSelectSection}
        value={activeSection}
      />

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

      {activeSection === "ai-reconciliation" ? <AiGradingOperations /> : null}

      {activeSection === "notifications" && settings ? (
        <section className="max-w-3xl divide-y divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Gửi thông báo qua email tới học viên (Resend)
              </h2>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Khi bật, hệ thống tự động gửi email cho học viên khi có lịch học trực tuyến, bài tập mới hoặc điểm thi.
              </p>
            </div>
            <button
              aria-pressed={settings.learnerEmailNotificationsEnabled}
              aria-label="Bật tắt gửi thông báo qua email"
              disabled={saving}
              onClick={() =>
                void saveLearnerEmailNotifications(
                  !settings.learnerEmailNotificationsEnabled,
                )
              }
              type="button"
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                settings.learnerEmailNotificationsEnabled
                  ? "bg-sky-600"
                  : "bg-slate-200 dark:bg-slate-700"
              }`}
            >
              <span
                className={`absolute top-1 size-5 rounded-full bg-white transition-transform ${
                  settings.learnerEmailNotificationsEnabled ? "left-6" : "left-1"
                }`}
              />
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
