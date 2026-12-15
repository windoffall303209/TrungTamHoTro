"use client";

import { useSyncExternalStore } from "react";
import { Sticker } from "@/shared/ui/sticker";

const noopSubscribe = () => () => {};

/** Lời chào theo giờ trong ngày; trả về chuỗi trung tính khi chưa có giờ phía client. */
function greetingFor(hour: number): string {
  if (hour < 0) return "Xin chào";
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 13) return "Chào buổi trưa";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

/** Ngày hôm nay dạng "Thứ Hai, 14 tháng 12". */
function todayLabel(): string {
  const text = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Banner chào mừng đầu trang với gradient nhẹ và cụm sticker trang trí.
 * Giờ và ngày chỉ đọc ở client để không lệch giữa server và trình duyệt.
 */
export function WelcomeBanner({ name, message }: { name?: string | null; message: string }) {
  const hour = useSyncExternalStore(noopSubscribe, () => new Date().getHours(), () => -1);
  const dateLabel = useSyncExternalStore(noopSubscribe, todayLabel, () => "");
  const greeting = greetingFor(hour);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-sky-100 dark:border-slate-800 bg-gradient-to-br from-sky-50 via-white to-indigo-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 px-5 py-5 sm:px-7 sm:py-6 shadow-[0_1px_2px_rgb(30_41_59/0.04),0_10px_30px_-18px_rgb(21_128_61/0.35)] dark:shadow-none">
      {/* Họa tiết chấm và đường lượn trang trí phía phải */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(color-mix(in_srgb,var(--brand-600)_18%,transparent)_1px,transparent_1.5px)] bg-[length:16px_16px] [mask-image:linear-gradient(to_left,#000,transparent)] dark:opacity-40"
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-3 right-[22%] hidden h-16 w-56 text-indigo-300/70 dark:text-indigo-500/30 sm:block"
        fill="none"
        viewBox="0 0 224 64"
      >
        <path
          d="M4 44 C30 14 52 60 80 34 S126 10 150 36 S198 52 220 18"
          stroke="currentColor"
          strokeDasharray="2 7"
          strokeLinecap="round"
          strokeWidth="3"
        />
      </svg>

      <div className="relative flex items-center justify-between gap-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300 min-h-4">{dateLabel}</p>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
            {greeting}
            {name ? (
              <>
                , <span className="text-sky-700 dark:text-sky-300">{name}</span>
              </>
            ) : null}
            !
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-slate-600 dark:text-slate-400">{message}</p>
        </div>

        {/* Cụm sticker: sách, bút chì, ngôi sao, tia lấp lánh */}
        <div aria-hidden="true" className="relative hidden h-24 w-52 shrink-0 sm:block">
          <span className="absolute left-2 top-4 size-16 -rotate-6">
            <Sticker className="wind-float size-full" name="book" />
          </span>
          <span className="absolute left-[4.5rem] top-0 size-14 rotate-[8deg]">
            <Sticker className="wind-float size-full [animation-delay:-2s]" name="paper" />
          </span>
          <span className="absolute right-12 top-9 size-14">
            <Sticker className="wind-float size-full [animation-delay:-3.5s]" name="pencil" />
          </span>
          <span className="absolute right-1 top-1 size-9 rotate-12">
            <Sticker className="wind-float size-full [animation-delay:-1s]" name="star" />
          </span>
          <span className="absolute right-4 bottom-0 size-5 -rotate-12">
            <Sticker className="wind-float size-full [animation-delay:-4.5s]" name="sparkle" />
          </span>
        </div>
      </div>
    </section>
  );
}
