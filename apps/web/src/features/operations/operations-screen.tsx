"use client";
import { AccessDenied } from "@/shared/auth/access-denied";
import { RequestError } from "@/shared/ui/request-error";
import {
  Button,
  Field,
  inputClass,
  Modal,
  Pagination,
  StatusBadge,
} from "@/shared/ui/ui";
import { activeLocale } from "@/i18n/runtime";
import { downloadApiFile } from "@/lib/api-client";
import {
  DatabaseBackup,
  Download,
  History,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { operationalStatusText } from "./operations.shared";
import { useOperationsModel } from "./use-operations-model";
import { useState } from "react";
import {
  OperationsNavigation,
  type OperationsView,
} from "@/features/operations/operations-navigation";
import { AiGradingOperations } from "@/features/operations/ai-grading-operations";

/** Lắp ghép màn hình vận hành & tuân thủ theo bố cục phẳng, gọn gàng không bo card thừa. */
export default function OperationsScreen() {
  const [view, setView] = useState<OperationsView>("monitoring");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const model = useOperationsModel(view);
  const {
    session,
    canConfigure,
    backups,
    exports,
    restores,
    query,
    setQuery,
    auditFilter,
    setAuditFilter,
    cleanupFailures,
    outboxStats,
    auditPagination,
    restoreOpen,
    setRestoreOpen,
    restoreForm,
    setRestoreForm,
    requestRestore,
    approveRestore,
    retryCleanup,
    exportData,
    exportAudit,
    runBackup,
  } = model;

  if (!canConfigure) return <AccessDenied />;

  const activeFilterCount = [
    auditFilter.actor,
    auditFilter.action,
    auditFilter.target,
    auditFilter.from,
    auditFilter.to,
  ].filter(Boolean).length;
  const hasAnyAuditFilter = Boolean(query.trim()) || activeFilterCount > 0;

  const resetAuditFilters = () => {
    setQuery("");
    setAuditFilter({
      actor: "",
      action: "",
      target: "",
      from: "",
      to: "",
    });
  };

  return (
    <div className="w-full space-y-5">
      <OperationsNavigation value={view} onChange={setView} />

      <RequestError
        message={model.loadError}
        retry={() => void model.reload()}
      />

      {/* Tab 1: Giám sát & Nhật ký */}
      <section hidden={view !== "monitoring"} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={15}
            />
            <input
              aria-label="Tìm nhật ký hoạt động"
              className={`${inputClass} pl-9`}
              placeholder="Tìm sự kiện, hành động, người thực hiện…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0 ${
              filtersOpen || activeFilterCount > 0
                ? "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <SlidersHorizontal aria-hidden="true" size={14} />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white tabular-nums">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          {hasAnyAuditFilter ? (
            <button
              type="button"
              onClick={resetAuditFilters}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw aria-hidden="true" size={14} />
              Đặt lại
            </button>
          ) : null}

          <Button onClick={() => void exportAudit()} variant="secondary">
            <Download aria-hidden="true" size={15} />
            Xuất nhật ký
          </Button>
        </div>

        {filtersOpen ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 border-y border-slate-200 dark:border-slate-800 py-3.5">
            <Field label="Người thực hiện">
              <input
                aria-label="Lọc người thực hiện"
                className={inputClass}
                placeholder="Tên hoặc mã"
                value={auditFilter.actor}
                onChange={(event) =>
                  setAuditFilter({
                    ...auditFilter,
                    actor: event.target.value,
                  })
                }
              />
            </Field>
            <Field label="Hành động">
              <input
                aria-label="Lọc hành động"
                className={inputClass}
                placeholder="Mã hành động"
                value={auditFilter.action}
                onChange={(event) =>
                  setAuditFilter({
                    ...auditFilter,
                    action: event.target.value,
                  })
                }
              />
            </Field>
            <Field label="Đối tượng">
              <input
                aria-label="Lọc đối tượng"
                className={inputClass}
                placeholder="Tên hoặc mã"
                value={auditFilter.target}
                onChange={(event) =>
                  setAuditFilter({
                    ...auditFilter,
                    target: event.target.value,
                  })
                }
              />
            </Field>
            <Field label="Từ ngày">
              <input
                aria-label="Audit từ ngày"
                className={inputClass}
                type="date"
                value={auditFilter.from}
                onChange={(event) =>
                  setAuditFilter({ ...auditFilter, from: event.target.value })
                }
              />
            </Field>
            <Field label="Đến ngày">
              <input
                aria-label="Audit đến ngày"
                className={inputClass}
                type="date"
                value={auditFilter.to}
                onChange={(event) =>
                  setAuditFilter({ ...auditFilter, to: event.target.value })
                }
              />
            </Field>
          </div>
        ) : null}

        <RequestError
          message={model.auditError}
          retry={() => void model.reloadAudit()}
        />

        {!model.auditError && !auditPagination.totalItems ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400 border-y border-slate-200 dark:border-slate-800">
            Không có hoạt động phù hợp với bộ lọc hiện tại.
          </p>
        ) : (
          <div className="overflow-x-auto border-y border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 whitespace-nowrap">Thời gian</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Hành động</th>
                  <th className="py-2.5 px-4">Đối tượng</th>
                  <th className="py-2.5 pl-4">Người thực hiện & chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {auditPagination.pageItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-top"
                  >
                    <td className="py-3 pr-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {new Date(item.createdAt).toLocaleString(activeLocale())}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 whitespace-nowrap">
                      {item.action}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {item.target}
                    </td>
                    <td className="py-3 pl-4 text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {item.actor}
                      </span>
                      {item.detail ? ` · ${item.detail}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          itemLabel="bản ghi audit"
          onPageChange={auditPagination.setPage}
          onPageSizeChange={auditPagination.setPageSize}
          page={auditPagination.page}
          pageSize={auditPagination.pageSize}
          totalItems={auditPagination.totalItems}
        />
      </section>

      {/* Tab 2: Sao lưu & Dữ liệu */}
      <section hidden={view !== "data"} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Hàng đợi email:
            </span>
            <span>
              Chờ{" "}
              <strong className="text-slate-900 dark:text-slate-100">
                {outboxStats.PENDING ?? 0}
              </strong>
            </span>
            <span>
              Lỗi chờ retry{" "}
              <strong
                className={
                  (outboxStats.FAILED ?? 0) > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-900 dark:text-slate-100"
                }
              >
                {outboxStats.FAILED ?? 0}
              </strong>
            </span>
            <span>
              Đã gửi{" "}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {outboxStats.DELIVERED ?? 0}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setRestoreOpen(true)} variant="secondary">
              <History aria-hidden="true" size={15} />
              Yêu cầu khôi phục
            </Button>
            <Button onClick={() => void runBackup()} variant="secondary">
              <DatabaseBackup aria-hidden="true" size={15} />
              Sao lưu toàn bộ
            </Button>
            <Button onClick={() => void exportData()}>
              <Download aria-hidden="true" size={15} />
              Xuất dữ liệu CSV
            </Button>
          </div>
        </div>

        {cleanupFailures.length > 0 ? (
          <div className="divide-y divide-rose-200/70 dark:divide-rose-900/50 border-y border-rose-200/80 dark:border-rose-900/50">
            {cleanupFailures.map((failure) => (
              <div
                className="flex items-center justify-between gap-3 border-l-2 border-l-rose-500 bg-rose-50/60 dark:bg-rose-950/30 px-3.5 py-2.5"
                key={failure.id}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                    Object cleanup chưa hoàn tất
                  </p>
                  <p className="mt-0.5 truncate text-xs text-rose-700 dark:text-rose-300 font-mono">
                    {failure.objectKey} · {failure.error}
                  </p>
                </div>
                <Button
                  onClick={() => void retryCleanup(failure)}
                  variant="secondary"
                >
                  Thử lại
                </Button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Bản sao lưu gần đây
          </h3>
          {backups.length ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {backups.slice(0, 5).map((item) => (
                <div
                  className="flex items-center justify-between gap-3 py-3"
                  key={item.id}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.type} ·{" "}
                      <span className="font-mono text-xs font-normal text-slate-600 dark:text-slate-300">
                        {item.checksum || operationalStatusText(item)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {operationalStatusText(item)} ·{" "}
                      {new Date(item.createdAt).toLocaleString(activeLocale())}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
              Chưa có bản sao lưu nào.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Tệp xuất dữ liệu
          </h3>
          {exports.length ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {exports.slice(0, 5).map((item) => (
                <div
                  className="flex items-center justify-between gap-3 py-3"
                  key={item.id}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.category}.{item.format.toLowerCase()} ·{" "}
                      <span className="tabular-nums font-normal text-slate-600 dark:text-slate-300">
                        {item.rowCount} dòng
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.status === "COMPLETED"
                        ? `Hết hạn ${new Date(item.expiresAt).toLocaleString(activeLocale())}`
                        : operationalStatusText(item)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={item.status} />
                    {item.downloadAvailable ? (
                      <Button
                        onClick={() =>
                          void downloadApiFile(
                            `/system/exports/${item.id}/download`,
                            session.roleCode,
                          )
                        }
                        variant="secondary"
                      >
                        Tải tệp
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
              Chưa có tệp xuất dữ liệu nào.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Yêu cầu khôi phục
          </h3>
          {restores.length ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {restores.slice(0, 5).map((item) => (
                <div
                  className="flex items-start justify-between gap-3 py-3"
                  key={item.id}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.mode === "DRILL"
                        ? "Phục hồi thử"
                        : "Khôi phục vận hành"}{" "}
                      · {item.status}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Yêu cầu bởi {item.requestedBy}
                      {item.approvedBy
                        ? ` · duyệt bởi ${item.approvedBy}`
                        : " · đang chờ người duyệt độc lập"}
                    </p>
                    {item.verification ? (
                      <p className="mt-1 text-xs text-sky-700 dark:text-sky-400">
                        {item.verification}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0">
                    {item.status === "PENDING" &&
                    item.requestedBy !== session.user.id ? (
                      <Button onClick={() => void approveRestore(item)}>
                        Phê duyệt
                      </Button>
                    ) : (
                      <StatusBadge status={item.status} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
              Chưa có yêu cầu khôi phục nào.
            </p>
          )}
        </div>
      </section>

      {/* Tab 3: Đối soát AI */}
      <section
        hidden={view !== "ai"}
        aria-label="Bảng đối soát và mở khóa tác vụ AI"
      >
        <AiGradingOperations />
      </section>

      <Modal
        open={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        title="Yêu cầu khôi phục dữ liệu"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => void requestRestore(event)}
        >
          <Field label="Bản sao lưu nguồn">
            <select
              className={inputClass}
              required
              value={restoreForm.backupId}
              onChange={(event) =>
                setRestoreForm({ ...restoreForm, backupId: event.target.value })
              }
            >
              <option value="">
                {backups.some((item) => item.canRestore)
                  ? "Chọn bản sao lưu đã hoàn tất"
                  : "Chưa có bản sao lưu có thể khôi phục"}
              </option>
              {backups
                .filter((item) => item.canRestore)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id} ·{" "}
                    {new Date(item.createdAt).toLocaleString(activeLocale())}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Chế độ">
            <select
              className={inputClass}
              value={restoreForm.mode}
              onChange={(event) =>
                setRestoreForm({
                  ...restoreForm,
                  mode: event.target.value as "DRILL" | "OPERATIONAL",
                })
              }
            >
              <option value="DRILL">Phục hồi thử rồi dọn database tạm</option>
              <option value="OPERATIONAL">
                Khôi phục vào database staging để cutover
              </option>
            </select>
          </Field>
          {restoreForm.mode === "OPERATIONAL" ? (
            <Field label="Database staging mới">
              <input
                className={inputClass}
                pattern="[A-Za-z0-9_]+"
                required
                value={restoreForm.targetDatabase}
                onChange={(event) =>
                  setRestoreForm({
                    ...restoreForm,
                    targetDatabase: event.target.value,
                  })
                }
              />
            </Field>
          ) : null}
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
            Người tạo yêu cầu không thể tự phê duyệt. Chế độ vận hành chỉ chạy
            khi hệ thống đang bảo trì và không ghi đè database hiện tại.
          </p>
          <Button
            disabled={
              !backups.some(
                (item) => item.canRestore && item.id === restoreForm.backupId,
              )
            }
            type="submit"
          >
            Gửi yêu cầu
          </Button>
        </form>
      </Modal>
    </div>
  );
}
