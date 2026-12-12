"use client";
import { AccessDenied } from "@/shared/auth/access-denied";
import { AiAdminWorkspace } from "@/roles/admin/ai-admin-workspace";
import { PageHeader } from "@/shared/ui/page-header";
import { formatFileSize } from "@/lib/materials";
import {
  Activity,
  ArrowLeft,
  ChevronRight,
  HardDrive,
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
            className="inline-grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 transition-colors hover:border-sky-300 dark:hover:border-sky-700 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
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
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 divide-y divide-slate-100 dark:divide-slate-800/70 overflow-hidden"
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
                  <span className="grid size-11 place-items-center rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-100 dark:border-sky-800/60 shrink-0 group-hover:scale-105 transition-transform">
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
        <section className="max-w-3xl divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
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
              onClick={() => void saveLearnerEmailNotifications(!settings.learnerEmailNotificationsEnabled)}
              type="button"
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                settings.learnerEmailNotificationsEnabled ? "bg-sky-600" : "bg-slate-200 dark:bg-slate-700"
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
      {activeSection === "health" && health ? (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7">
          <div
            className={`rounded-lg border p-4 text-center ${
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
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 text-center">
            <p className="tabular text-2xl font-extrabold text-sky-700 dark:text-sky-300">
              {health.apiLatencyMs} ms
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Độ trễ API</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 text-center">
            <p className="tabular text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {health.storageUsagePercent}%
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Dung lượng lưu trữ</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 text-center">
            <p className="tabular text-2xl font-extrabold text-sky-700 dark:text-sky-300">
              {health.queueDepth}
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Tác vụ đang chờ</p>
          </div>
        </section>
      ) : null}
      {activeSection === "storage" && storage ? (
        <section className="mt-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6">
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
    </div>
  );
}
