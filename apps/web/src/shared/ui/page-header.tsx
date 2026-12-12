"use client";

import { useI18n } from "@/providers/i18n-provider";

// Hiển thị tiêu đề trang phẳng, phân cấp trực tiếp không bọc badge thừa và hỗ trợ song ngữ.
export function PageHeader({
  eyebrow: _eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();
  void _eyebrow;

  return (
    <div className="mb-5 flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-3xl min-w-0">
        <h1 className="text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-100">
          {t(title)}
        </h1>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t(description)}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
