"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

export interface WorkspaceSubNavItem {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
  exact?: boolean;
}

interface WorkspaceSubNavigationProps {
  title: string;
  ariaLabel: string;
  items: readonly WorkspaceSubNavItem[];
  asideClassName: string;
  showBadges?: boolean;
}

// Hiển thị rail điều hướng phẳng bên trái (không bọc card, không đổ bóng) với tương phản chuẩn light/dark.
export function WorkspaceSubNavigation({
  title,
  ariaLabel,
  items,
  asideClassName,
  showBadges = false,
}: WorkspaceSubNavigationProps) {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className={asideClassName}>
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4 space-y-1">
        <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t(title)}
        </div>

        <nav aria-label={t(ariaLabel)} className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {items.map(({ href, label, description, icon: Icon, badge, exact }) => {
            const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 lg:w-full items-center justify-between px-2.5 py-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors cursor-pointer ${
                  active
                    ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={16}
                    className={
                      active
                        ? "text-sky-600 dark:text-sky-400 shrink-0"
                        : "text-slate-500 dark:text-slate-400 shrink-0"
                    }
                  />
                  <div className="min-w-0 text-left">
                    {showBadges ? (
                      <div className="flex items-center gap-1.5">
                        <span className="block truncate font-semibold text-xs sm:text-[13px]">{t(label)}</span>
                        {badge && (
                          <span className="inline-flex items-center rounded bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {typeof badge === "string" ? t(badge) : badge}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="block truncate font-semibold text-xs sm:text-[13px]">{t(label)}</span>
                    )}
                    {description ? (
                      <span className="hidden lg:block truncate text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {t(description)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
