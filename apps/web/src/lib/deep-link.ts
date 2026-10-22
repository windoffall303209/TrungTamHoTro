"use client";

import { useEffect } from "react";

const HIGHLIGHT_CLASSES = ["ring-2", "ring-[var(--accent)]", "ring-offset-2"];

/** Cuộn tới mục được mở từ liên kết sâu (thông báo) và làm nổi bật trong chốc lát. */
export function useScrollToLinked(
  elementId: string | undefined,
  ready: boolean,
): void {
  useEffect(() => {
    if (!elementId || !ready) return;
    let clearTimer = 0;
    const timer = window.setTimeout(() => {
      const node = document.getElementById(elementId);
      if (!node) return;
      node.scrollIntoView({ behavior: "smooth", block: "center" });
      node.classList.add(...HIGHLIGHT_CLASSES);
      clearTimer = window.setTimeout(
        () => node.classList.remove(...HIGHLIGHT_CLASSES),
        2500,
      );
    }, 120);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [elementId, ready]);
}
