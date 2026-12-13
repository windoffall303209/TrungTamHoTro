"use client";

import { Inbox } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

// Chuẩn hóa ba trạng thái loading, empty và nội dung theo bố cục phẳng, không lạm dụng card.
export function SectionState({
  loading,
  empty,
  children,
  emptyTitle = "Chưa có dữ liệu phù hợp",
  emptyDescription = "Dữ liệu sẽ xuất hiện tại đây khi có nội dung phù hợp.",
  emptyAction,
}: {
  loading: boolean;
  empty: boolean;
  children: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}) {
  const { t } = useI18n();

  if (loading) {
    return (
      <div
        aria-label={t("Đang đồng bộ dữ liệu")}
        className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 py-2"
        role="status"
      >
        <div aria-hidden="true" className="animate-pulse space-y-3 py-4">
          <div className="h-4 w-44 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          <div className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          <div className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        </div>
        <span className="sr-only">{t("Đang đồng bộ dữ liệu…")}</span>
      </div>
    );
  }

  if (empty) {
    return (
      <div className="grid min-h-40 place-items-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-4 py-8 text-center">
        <div>
          <Inbox aria-hidden="true" className="mx-auto text-slate-300 dark:text-slate-400" size={28} />
          <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t(emptyTitle)}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t(emptyDescription)}
          </p>
          {emptyAction ? <div className="mt-3.5">{emptyAction}</div> : null}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
