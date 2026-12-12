"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, Database } from "lucide-react";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";

const learningTabs = [
  {
    href: "/exams",
    label: "Đề thi & Kết quả",
    icon: BookOpenCheck,
    exact: true,
  },
  {
    href: "/materials",
    label: "Kho học liệu",
    icon: Database,
    exact: false,
  },
] as const;

/** Khung Khảo thí phẳng toàn chiều rộng với thanh chuyển mục ngang gọn nhẹ thay cho sidebar card 256px. */
export function ExaminationLayout({ children }: { children: React.ReactNode }) {
  const { session } = useApp();
  const pathname = usePathname();
  const { t } = useI18n();

  if (session.roleCode === "LEARNER") {
    return <>{children}</>;
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5">
      <nav
        aria-label={t("Menu chức năng khảo thí")}
        className="mb-5 flex items-center gap-1 border-b border-slate-200 dark:border-slate-800"
      >
        {learningTabs.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? "text-sky-700 dark:text-sky-300 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-sky-600 dark:after:bg-sky-400"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Icon size={15} className={active ? "text-sky-600 dark:text-sky-400" : "text-slate-500 dark:text-slate-400"} />
              <span>{t(label)}</span>
            </Link>
          );
        })}
      </nav>
      <div className="min-w-0 w-full">{children}</div>
    </div>
  );
}
