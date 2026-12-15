"use client";

import { useI18n } from "@/providers/i18n-provider";
import { Sticker } from "@/shared/ui/sticker";

// Hiển thị tiêu đề trang phẳng, chỉ giữ tiêu đề chính và thanh hành động, bỏ mô tả thừa bên dưới.
export function PageHeader({
  eyebrow: _eyebrow,
  title,
  description: _description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();
  void _eyebrow;
  void _description;

  return (
    <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-3 sm:flex-row sm:items-center sm:justify-between">
      <h1 className="flex min-w-0 items-center gap-2 text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-100">
        {/* Nét bút dạ quang cam nhạt phía dưới tiêu đề (chỉ ở giao diện sáng) */}
        <span className="truncate px-0.5 bg-[linear-gradient(transparent_62%,color-mix(in_srgb,var(--cta-300)_55%,transparent)_62%)] dark:bg-none">
          {t(title)}
        </span>
        <span aria-hidden="true" className="size-5 shrink-0 rotate-12">
          <Sticker className="wind-float size-full" name="sparkle" />
        </span>
      </h1>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
