"use client";

import { useCallback, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Share2 } from "lucide-react";
import { ClassAvatar } from "@/shared/ui/class-avatar";
import { Sticker } from "@/shared/ui/sticker";

/** Khôi phục tab từ URL rồi đến phiên của từng lớp và vai trò, mặc định mở bảng tin. */
export function useClassWorkspaceTab<T extends string>(
  role: "instructor" | "learner",
  classId: string,
  validTabs: readonly [T, ...T[]],
) {
  const storageKey = `class_tab_${role}_${classId}`;
  const [activeTab, setActiveTab] = useState<T>(() => {
    const [fallback] = validTabs;
    if (typeof window === "undefined") return fallback;

    const requested = new URLSearchParams(window.location.search).get("tab");
    const fromUrl = validTabs.find((tab) => tab === requested);
    if (fromUrl) return fromUrl;

    const stored = sessionStorage.getItem(storageKey);
    return validTabs.find((tab) => tab === stored) ?? fallback;
  });

  /** Ghi tab đang chọn vào phiên và URL mà không thêm mục mới vào lịch sử duyệt. */
  const handleSelectTab = useCallback((tab: T) => {
    setActiveTab(tab);
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(storageKey, tab);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    } catch (error) {
      console.error("Lỗi cập nhật query param tab:", error);
    }
  }, [storageKey]);

  return { activeTab, handleSelectTab };
}

export interface ClassWorkspaceNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface ClassWorkspaceShellProps<T extends string> {
  classNameTitle: string;
  classCode: string;
  avatarUrl?: string | null;
  metaText?: string;
  statusNode?: React.ReactNode;
  backLabel?: string;
  onBack: () => void;
  onCopyLink?: () => void;
  copyLinkLabel?: string;
  headerActions?: React.ReactNode;
  navItems: ReadonlyArray<ClassWorkspaceNavItem<T>>;
  footerNavItem?: ClassWorkspaceNavItem<T>;
  activeTab: T;
  onSelectTab: (tab: T) => void;
  sidebarExtra?: React.ReactNode;
  children: React.ReactNode;
}

/** Khung lớp học phẳng dùng chung cho cả 3 vai trò (Học viên, Giáo viên, Quản lý), bỏ hoàn toàn card sidebar thừa. */
export function ClassWorkspaceShell<T extends string>({
  classNameTitle,
  classCode,
  avatarUrl,
  statusNode,
  backLabel = "Danh sách lớp",
  onBack,
  onCopyLink,
  copyLinkLabel = "Sao chép link",
  headerActions,
  navItems,
  footerNavItem,
  activeTab,
  onSelectTab,
  sidebarExtra,
  children,
}: ClassWorkspaceShellProps<T>) {
  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
      {/* Thanh tiêu đề lớp học: dải gradient nhẹ kèm sticker trang trí, thống nhất giữa 3 vai trò */}
      <div className="relative mb-5 flex flex-col gap-2.5 overflow-hidden rounded-2xl border border-sky-100 dark:border-slate-800 bg-gradient-to-r from-sky-50 via-white to-indigo-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 px-3 py-2.5 sm:px-4 sm:flex-row sm:items-center sm:justify-between shadow-[0_1px_2px_rgb(30_41_59/0.04),0_10px_28px_-20px_rgb(21_128_61/0.35)] dark:shadow-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-2/5 bg-[radial-gradient(color-mix(in_srgb,var(--brand-600)_16%,transparent)_1px,transparent_1.5px)] bg-[length:14px_14px] [mask-image:linear-gradient(to_left,#000,transparent)] dark:opacity-40"
        />
        <div className="relative flex items-center gap-2.5 flex-wrap min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>{backLabel}</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
          <ClassAvatar
            avatarUrl={avatarUrl}
            name={classNameTitle}
            sizeClass="size-8"
            iconSize={15}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1
                className="text-base sm:text-lg font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-100 truncate max-w-md"
                title={classNameTitle}
              >
                {classNameTitle}
              </h1>
              <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 uppercase">
                {classCode}
              </span>
              {statusNode}
            </div>
          </div>
        </div>

        {/* Cụm sticker nhỏ: mũ tốt nghiệp, ngôi sao, tia lấp lánh */}
        <div aria-hidden="true" className="relative hidden xl:flex items-center gap-1 ml-auto mr-3 shrink-0">
          <span className="size-5 -rotate-12">
            <Sticker className="wind-float size-full [animation-delay:-2.5s]" name="sparkle" />
          </span>
          <span className="size-10 -rotate-6">
            <Sticker className="wind-float size-full" name="cap" />
          </span>
          <span className="size-7 rotate-12 -translate-y-1.5">
            <Sticker className="wind-float size-full [animation-delay:-4s]" name="star" />
          </span>
        </div>

        {(onCopyLink || headerActions) ? (
          <div className="relative flex items-center gap-2 shrink-0 flex-wrap">
            {onCopyLink ? (
              <button
                type="button"
                onClick={onCopyLink}
                title={copyLinkLabel}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Share2 size={13} />
                <span>{copyLinkLabel}</span>
              </button>
            ) : null}
            {headerActions}
          </div>
        ) : null}
      </div>

      {/* Bố cục 2 cột phẳng: rail điều hướng trái (border-r) + vùng nội dung chính */}
      <div className="flex flex-col lg:flex-row items-start gap-6">
        <aside className="w-full lg:w-52 shrink-0 lg:sticky lg:top-[72px]">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
            <nav aria-label="Danh mục lớp học" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
              {navItems.map(({ id, label, icon: Icon, count }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelectTab(id)}
                    className={`flex shrink-0 lg:w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs sm:text-[13px] font-semibold transition-colors text-left cursor-pointer ${
                      active
                        ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        size={15}
                        className={
                          active
                            ? "text-sky-600 dark:text-sky-400 shrink-0"
                            : "text-slate-500 dark:text-slate-400 shrink-0"
                        }
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    {typeof count === "number" ? (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          active
                            ? "bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-300"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {footerNavItem ? (
              <div className="mt-2 border-t border-slate-200 dark:border-slate-800 pt-2">
                {(() => {
                  const FooterIcon = footerNavItem.icon;
                  const active = activeTab === footerNavItem.id;
                  return (
                    <button
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => onSelectTab(footerNavItem.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs sm:text-[13px] font-semibold transition-colors text-left cursor-pointer ${
                        active
                          ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      <FooterIcon
                        size={15}
                        className={
                          active
                            ? "text-sky-600 dark:text-sky-400 shrink-0"
                            : "text-slate-500 dark:text-slate-400 shrink-0"
                        }
                      />
                      <span className="truncate">{footerNavItem.label}</span>
                    </button>
                  );
                })()}
              </div>
            ) : null}

            {sidebarExtra ? <div className="mt-3">{sidebarExtra}</div> : null}
          </div>
        </aside>

        <div className="flex-1 min-w-0 w-full space-y-4">{children}</div>
      </div>
    </div>
  );
}
