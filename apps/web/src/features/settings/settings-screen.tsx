"use client";
import { AccessDenied } from "@/shared/auth/access-denied";
import { AiAdminWorkspace } from "@/roles/admin/ai-admin-workspace";
import { Tabs } from "@/shared/ui/ui";
import { formatFileSize } from "@/lib/materials";
import { SettingsSection, settingsSections } from "./settings.shared";
import { useSettingsModel } from "./use-settings-model";

/** Lắp ghép màn hình cấu hình hệ thống với thanh tab phẳng trực tiếp và bố cục tối giản. */
export default function SettingsScreen() {
  const model = useSettingsModel();
  const {
    router,
    searchParams,
    canConfigure,
    settings,
    setSettings,
    health,
    storage,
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

      {activeSection === "storage" && storage ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              Đã dùng{" "}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {storage.usedBytes > 0 && storage.usedBytes < 1_000_000
                  ? formatFileSize(storage.usedBytes)
                  : `${(storage.usedBytes / 1_000_000).toFixed(1)} MB`}
              </strong>{" "}
              / {(storage.quotaBytes / 1_000_000).toFixed(0)} MB
            </p>
            <span className="text-lg font-bold text-sky-700 dark:text-sky-400 tabular-nums">
              {storage.usagePercent}%
            </span>
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                storage.usagePercent >= 90
                  ? "bg-rose-500"
                  : storage.usagePercent >= 75
                    ? "bg-amber-500"
                    : "bg-sky-600"
              }`}
              style={{ width: `${Math.min(100, storage.usagePercent)}%` }}
            />
          </div>

          {storage.byClass.length ? (
            <div className="overflow-x-auto border-y border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Lớp học</th>
                    <th className="py-2.5 px-4 text-right">Số học liệu</th>
                    <th className="py-2.5 pl-4 text-right">Dung lượng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {storage.byClass.map((item) => (
                    <tr
                      key={item.classId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 pr-4">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.className}
                        </span>
                        <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {item.classCode}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400 tabular-nums">
                        {item.fileCount}
                      </td>
                      <td className="py-3 pl-4 text-right font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                        {item.usedBytes > 0 && item.usedBytes < 1_000_000
                          ? formatFileSize(item.usedBytes)
                          : `${(item.usedBytes / 1_000_000).toFixed(1)} MB`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
              Chưa có học liệu chiếm dung lượng.
            </p>
          )}
        </section>
      ) : null}

      {activeSection === "health" && health ? (
        <section className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
          <div className="py-4 sm:px-5 first:sm:pl-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Trạng thái hệ thống
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={`size-2 rounded-full ${
                  health.status === "healthy" ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              <span
                className={`text-base font-bold ${
                  health.status === "healthy"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {health.status === "healthy" ? "Ổn định" : "Cần kiểm tra"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              DB: {health.database === "connected" ? "kết nối" : health.database}
            </p>
          </div>
          <div className="py-4 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Độ trễ API
            </p>
            <p className="mt-1.5 text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
              {health.apiLatencyMs} ms
            </p>
          </div>
          <div className="py-4 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dung lượng lưu trữ
            </p>
            <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {health.storageUsagePercent}%
            </p>
          </div>
          <div className="py-4 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tác vụ đang chờ
            </p>
            <p className="mt-1.5 text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
              {health.queueDepth}
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
