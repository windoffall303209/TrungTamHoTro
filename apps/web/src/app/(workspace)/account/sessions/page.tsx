"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Laptop, LogOut, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { PageHeader } from "@/shared/ui/page-header";
import { Button } from "@/shared/ui/ui";
import { apiRequest } from "@/lib/api-client";
import type { AccountSession } from "@/lib/app-types";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";

/** Rút gọn user-agent thành tên trình duyệt, nền tảng và loại thiết bị dễ đọc. */
function deviceName(
  userAgent: string,
  translate: (value: string) => string = (value) => value,
): { label: string; mobile: boolean } {
  if (userAgent === "Thiết bị không xác định") return { label: translate(userAgent), mobile: false };
  const mobile = /Android|iPhone|iPad/i.test(userAgent);
  const browser = /Edg/i.test(userAgent)
    ? "Microsoft Edge"
    : /Chrome/i.test(userAgent)
      ? "Google Chrome"
      : /Firefox/i.test(userAgent)
        ? "Firefox"
        : /Safari/i.test(userAgent)
          ? "Safari"
          : translate("Trình duyệt khác");
  const platform = /Windows/i.test(userAgent)
    ? "Windows"
    : /Android/i.test(userAgent)
      ? "Android"
      : /iPhone|iPad/i.test(userAgent)
        ? "iOS/iPadOS"
        : /Mac OS/i.test(userAgent)
          ? "macOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : translate("Thiết bị khác");
  return { label: `${browser} · ${platform}`, mobile };
}

/** Trang chuyên biệt hiển thị toàn bộ danh sách thiết bị đang đăng nhập và cho phép thu hồi từng phiên hoặc tất cả phiên khác. */
export default function AccountSessionsPage() {
  const { notify } = useApp();
  const { t, formatDateTime } = useI18n();

  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const loadRequestId = useRef(0);

  /** Tải danh sách phiên đăng nhập hiện có của tài khoản hiện hành. */
  const loadSessions = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<AccountSession[]>("/account/sessions");
      if (requestId !== loadRequestId.current) return;
      setSessions(data);
    } catch (caught) {
      if (requestId !== loadRequestId.current) return;
      const message = caught instanceof Error ? caught.message : "Không thể tải danh sách thiết bị đăng nhập.";
      setError(message);
      notify(message, "error");
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    window.queueMicrotask(() => { if (active) void loadSessions(); });
    return () => { active = false; loadRequestId.current += 1; };
  }, [loadSessions]);

  /** Thu hồi một phiên đăng nhập cụ thể trên thiết bị khác. */
  async function revoke(sessionId: string) {
    if (revokingId || revokingAll) return;
    setRevokingId(sessionId);
    try {
      await apiRequest(`/account/sessions/${sessionId}`, { method: "DELETE" });
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      notify("Đã thu hồi phiên đăng nhập thành công.");
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "Không thể thu hồi phiên.", "error");
    } finally {
      setRevokingId(null);
    }
  }

  /** Đăng xuất khỏi toàn bộ thiết bị khác nhưng giữ nguyên phiên đang thao tác. */
  async function revokeOthers() {
    if (revokingAll || revokingId) return;
    setRevokingAll(true);
    try {
      await apiRequest("/account/sessions/revoke-others", { method: "POST", body: "{}" });
      setSessions((prev) => prev.filter((item) => item.current));
      notify("Đã đăng xuất khỏi mọi thiết bị khác.");
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "Không thể đóng các phiên khác.", "error");
    } finally {
      setRevokingAll(false);
    }
  }

  const otherSessions = useMemo(() => sessions.filter((item) => !item.current), [sessions]);

  return (
    <div className="workspace-enter mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:px-8 space-y-6">
      <div>
        <Link
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
          href="/account?tab=security"
        >
          <ArrowLeft size={16} />
          <span>Quay lại bảo mật tài khoản</span>
        </Link>
      </div>

      <PageHeader
        title={`${t("Thiết bị đăng nhập")} (${sessions.length})`}
        description="Kiểm tra và quản lý các thiết bị đang đăng nhập vào tài khoản của bạn."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button loading={loading} onClick={() => void loadSessions()} variant="secondary">
              <RefreshCw size={15} />
              Làm mới dữ liệu
            </Button>
            {otherSessions.length > 0 && (
              <Button
                disabled={Boolean(revokingId)}
                loading={revokingAll}
                onClick={() => void revokeOthers()}
                variant="danger"
              >
                <LogOut size={15} />
                Đăng xuất tất cả
              </Button>
            )}
          </div>
        }
      />

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs">
        {loading && sessions.length === 0 ? (
          <div className="py-12 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
            Đang tải danh sách thiết bị đăng nhập...
          </div>
        ) : error && sessions.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </p>
            <Button onClick={() => void loadSessions()} variant="secondary">
              <RefreshCw size={15} />
              Thử lại
            </Button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có thiết bị nào đang đăng nhập.
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map((item) => {
              const device = deviceName(item.userAgent, t);
              const Icon = device.mobile ? Smartphone : Laptop;
              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60 gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="size-10 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 grid place-items-center text-slate-600 dark:text-slate-200 shrink-0">
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {device.label}
                        </strong>
                        {item.current && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold border border-emerald-300 dark:border-emerald-800">
                            Phiên hiện tại
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        IP: {item.ipAddress} · Hoạt động gần nhất: {formatDateTime(item.lastSeenAt)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Đăng nhập lúc: {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  {!item.current && (
                    <Button
                      disabled={revokingAll || (Boolean(revokingId) && revokingId !== item.id)}
                      loading={revokingId === item.id}
                      onClick={() => void revoke(item.id)}
                      variant="ghost"
                    >
                      <Trash2 size={14} className="text-rose-500" />
                      Đăng xuất phiên này
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
