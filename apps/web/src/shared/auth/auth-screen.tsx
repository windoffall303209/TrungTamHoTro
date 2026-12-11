"use client";

import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveAccountSetup } from "@/lib/account-setup";
import { ApiError } from "@/lib/api-client";
import { useApp } from "@/providers/app-provider";
import { LanguageSwitcher } from "@/shared/layout/language-switcher";
import { ThemeToggle } from "@/shared/layout/theme-toggle";
import { BrandLogo } from "@/shared/ui/brand-logo";
import { FieldError, withInputError } from "@/shared/ui/ui";
import { safeInternalPath } from "@/lib/safe-content";
import {
  sanitizeLoginIdentifierInput,
  sanitizeOtpInput,
  sanitizeRecoveryCodeInput,
  validateLoginIdentifier,
  validateOtpCode,
  validateRecoveryCode,
  VALIDATION_MESSAGES,
} from "@wind-of-fall/contracts";

const fieldClass =
  "mt-1.5 min-h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-3.5 text-sm text-slate-900 dark:text-slate-100 outline-none transition placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 shadow-2xs";

/** Màn hình đăng nhập phong cách Sky Blue hiện đại, tinh gọn và tối ưu trải nghiệm. */
export function AuthScreen() {
  const router = useRouter();
  const { authenticated, authLoading, completeMfa, login, requestMfaEmailOtp } = useApp();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    password?: string;
    mfaValue?: string;
  }>({});
  const [notice, setNotice] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [mfaValue, setMfaValue] = useState("");
  const [mfaMethod, setMfaMethod] = useState<"totp" | "recovery" | "email">("totp");
  const [mfaEmailOtp, setMfaEmailOtp] = useState<{ challengeId: string; email: string } | null>(null);
  const [mfaEmailSending, setMfaEmailSending] = useState(false);
  const [mfaEmailResendAt, setMfaEmailResendAt] = useState(0);
  const [clock, setClock] = useState(0);

  useEffect(() => {
    if (!authLoading && authenticated) router.replace("/dashboard");
  }, [authenticated, authLoading, router]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("verified") !== "1") return;
    window.queueMicrotask(() =>
      setNotice("Tài khoản đã được xác thực. Hãy đăng nhập lại bằng tài khoản và mật khẩu mới."),
    );
  }, []);

  useEffect(() => {
    if (mfaEmailResendAt <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setClock(current);
      if (current >= mfaEmailResendAt) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mfaEmailResendAt]);

  const mfaEmailResendSeconds = Math.max(0, Math.ceil((mfaEmailResendAt - clock) / 1000));

  /** Gửi hoặc gửi lại mã OTP 6 chữ số về email đã xác minh khi người dùng quên 2FA và mã khôi phục. */
  async function sendEmailFallbackOtp(): Promise<void> {
    if (!challengeToken || mfaEmailSending || mfaEmailResendSeconds > 0) return;
    setError("");
    setMfaEmailSending(true);
    try {
      const result = await requestMfaEmailOtp(challengeToken);
      const now = Date.now();
      setClock(now);
      setMfaEmailOtp({ challengeId: result.challengeId, email: result.email });
      setMfaEmailResendAt(now + (result.resendAfterSeconds ?? 60) * 1000);
      setMfaValue("");
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
      } else {
        setError("Không thể gửi mã xác thực về email. Hãy thử lại.");
      }
    } finally {
      setMfaEmailSending(false);
    }
  }

  /** Chuyển giữa mã TOTP, mã khôi phục và mã xác thực gửi về email; tự gửi OTP email lần đầu khi chọn nhánh email. */
  function switchMfaMethod(next: "totp" | "recovery" | "email"): void {
    setMfaMethod(next);
    setMfaValue("");
    setError("");
    if (next === "email" && !mfaEmailOtp) {
      void sendEmailFallbackOtp();
    }
  }

  /** Gửi biểu mẫu đăng nhập và điều phối các nhánh MFA hoặc thiết lập tài khoản. */
  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError("");
    if (challengeToken && mfaMethod === "email" && !mfaEmailOtp) {
      await sendEmailFallbackOtp();
      return;
    }
    if (challengeToken) {
      const mfaErr =
        mfaMethod === "recovery"
          ? validateRecoveryCode(mfaValue)
          : validateOtpCode(mfaValue);
      setFieldErrors({ mfaValue: mfaErr || undefined });
      if (mfaErr) return;
    } else {
      const usernameErr = validateLoginIdentifier(username);
      const passwordErr = !password
        ? VALIDATION_MESSAGES.passwordRequired
        : password.length < 8 || password.length > 128
          ? VALIDATION_MESSAGES.passwordLength
          : "";
      setFieldErrors({
        username: usernameErr || undefined,
        password: passwordErr || undefined,
      });
      if (usernameErr || passwordErr) return;
    }
    setSubmitting(true);
    try {
      if (challengeToken) {
        await completeMfa(
          challengeToken,
          mfaValue,
          rememberMe,
          mfaMethod,
          mfaMethod === "email" ? mfaEmailOtp?.challengeId : undefined,
        );
      } else {
        const result = await login({ username, password, rememberMe });
        if (result.requiresMfa && result.challengeToken) {
          setChallengeToken(result.challengeToken);
          setMfaMethod("totp");
          setMfaValue("");
          setMfaEmailOtp(null);
          setMfaEmailResendAt(0);
          return;
        }
        if (result.accountSetup) {
          saveAccountSetup(result.accountSetup);
          router.replace("/verify-account");
          return;
        }
      }
      const next = new URLSearchParams(window.location.search).get("next");
      // Chỉ quay về đường dẫn nội bộ cùng origin; chặn "//evil", "/\\evil" và URL tuyệt đối (open redirect).
      router.replace(safeInternalPath(next) ?? "/dashboard");
    } catch (caught) {
      if (caught instanceof ApiError) {
        const details =
          typeof caught.details === "object" && caught.details !== null
            ? (caught.details as Record<string, unknown>)
            : {};
        if (details.code === "EMAIL_VERIFICATION_REQUIRED" && typeof details.verificationId === "string") {
          const pendingEmail = typeof details.email === "string" ? details.email : "";
          router.replace(
            `/verify-email?verificationId=${encodeURIComponent(details.verificationId)}&email=${encodeURIComponent(
              pendingEmail,
            )}`,
          );
          return;
        }
        setError(caught.message);
      } else {
        setError("Không thể kết nối hệ thống. Hãy thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--canvas)] text-[var(--text-main)] lg:grid lg:grid-cols-[minmax(22rem,0.85fr)_minmax(34rem,1.15fr)]">
      {/* Cột trái: Giới thiệu thương hiệu màu xanh da trời sang trọng */}
      <section className="relative hidden overflow-hidden bg-[#070e1c] px-12 py-10 text-slate-100 lg:flex lg:flex-col lg:justify-between border-r border-slate-800">
        <div className="absolute -left-20 -top-20 size-80 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />
        <div className="absolute right-0 bottom-1/4 size-96 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

        <Link className="relative inline-flex items-center gap-3" href="/login">
          <BrandLogo className="shadow-md shadow-sky-600/30" priority size={40} />
          <span>
            <strong className="block text-lg font-bold text-white tracking-tight">Wind EDU</strong>
            <small className="text-sky-400 text-xs font-semibold">Nền tảng Giảng dạy & Học tập Số</small>
          </span>
        </Link>

        <div className="relative max-w-lg py-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-950/70 border border-sky-800/80 text-sky-300 text-xs font-semibold mb-4">
            <span className="size-1.5 rounded-full bg-sky-400 animate-pulse" />
            Hệ sinh thái Giáo dục Trực tuyến
          </div>
          <h1 className="text-3xl font-extrabold leading-snug tracking-tight text-white">
            Một tài khoản,<br />
            kết nối toàn diện dạy và học.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Kho học liệu thông minh, đề thi tự động tạo bằng AI, phòng học trực tuyến và diễn đàn thảo luận tập trung.
          </p>

          <div className="mt-8 space-y-3.5 border-t border-slate-800/80 pt-6 text-xs text-slate-300">
            <p className="flex items-center gap-2.5">
              <BookOpenCheck className="text-sky-400 shrink-0" size={16} />
              Dữ liệu học tập và đề thi AI xuyên suốt các vai trò
            </p>
            <p className="flex items-center gap-2.5">
              <ShieldCheck className="text-sky-400 shrink-0" size={16} />
              Bảo mật đa tầng với xác thực hai bước và phân quyền chặt chẽ
            </p>
          </div>
        </div>


      </section>

      {/* Cột phải: Form đăng nhập */}
      <section className="relative flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="absolute right-5 top-5 z-20 flex items-center gap-2 sm:right-8 sm:top-8">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>

        <div className="w-full max-w-[28rem]">
          <Link className="mb-8 inline-flex items-center gap-2.5 font-bold lg:hidden" href="/login">
            <BrandLogo className="rounded-lg" size={36} />
            <span className="text-lg font-bold">Wind EDU</span>
          </Link>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {challengeToken ? "Xác thực hai bước" : "Đăng nhập hệ thống"}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {challengeToken
              ? mfaMethod === "recovery"
                ? "Nhập một mã khôi phục bạn đã lưu khi bật xác thực hai bước."
                : mfaMethod === "email"
                  ? "Nhập mã xác thực 6 chữ số đã được gửi tới email đã xác minh của tài khoản."
                  : "Nhập mã từ ứng dụng xác thực để hoàn tất đăng nhập."
              : "Chào mừng bạn quay lại. Hãy nhập thông tin để truy cập không gian làm việc."}
          </p>

          {notice && !challengeToken ? (
            <p
              className="mt-5 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-300"
              role="status"
            >
              {notice}
            </p>
          ) : null}

          <form className="mt-6 space-y-4" noValidate onSubmit={(event) => void submit(event)}>
            {challengeToken ? (
              <>
                {mfaMethod === "email" ? (
                  mfaEmailSending && !mfaEmailOtp ? (
                    <div className="flex items-center gap-2 rounded-lg border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200" role="status">
                      <LoaderCircle className="animate-spin shrink-0" size={15} />
                      <span>Đang gửi mã xác thực tới email của bạn…</span>
                    </div>
                  ) : mfaEmailOtp ? (
                    <div className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200" role="status">
                      <MailCheck aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" size={15} />
                      <div className="min-w-0 leading-5">
                        <span>Mã xác thực 6 chữ số đã được gửi tới:</span>{" "}
                        <strong className="break-all" data-i18n-skip>
                          {mfaEmailOtp.email}
                        </strong>
                      </div>
                    </div>
                  ) : null
                ) : null}

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {mfaMethod === "recovery"
                    ? "Mã khôi phục"
                    : mfaMethod === "email"
                      ? "Mã xác thực qua email"
                      : "Mã xác thực"}
                  <span className="relative block">
                    <input
                      aria-invalid={Boolean(fieldErrors.mfaValue) || undefined}
                      autoComplete={mfaMethod === "recovery" ? "off" : "one-time-code"}
                      autoFocus
                      className={withInputError(`${fieldClass} pr-10 font-mono tracking-widest`, fieldErrors.mfaValue)}
                      disabled={mfaMethod === "email" && !mfaEmailOtp}
                      inputMode={mfaMethod === "recovery" ? "text" : "numeric"}
                      key={mfaMethod}
                      pattern={mfaMethod === "recovery" ? undefined : "[0-9]{6}"}
                      maxLength={mfaMethod === "recovery" ? 24 : 6}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const cleaned =
                          mfaMethod === "recovery"
                            ? sanitizeRecoveryCodeInput(raw)
                            : sanitizeOtpInput(raw);
                        setMfaValue(cleaned);
                        if (error) setError("");
                        if (fieldErrors.mfaValue) {
                          const nextErr =
                            mfaMethod === "recovery"
                              ? validateRecoveryCode(cleaned)
                              : validateOtpCode(cleaned);
                          setFieldErrors((prev) => ({ ...prev, mfaValue: nextErr || undefined }));
                        }
                      }}
                      placeholder={mfaMethod === "recovery" ? "XXXXX-XXXXX" : "000000"}
                      required={mfaMethod !== "email" || Boolean(mfaEmailOtp)}
                      value={mfaValue}
                    />
                    <KeyRound
                      className="absolute right-3.5 top-[calc(50%+0.2rem)] -translate-y-1/2 text-slate-400"
                      size={16}
                    />
                  </span>
                  <FieldError className="normal-case tracking-normal" message={fieldErrors.mfaValue} />
                </label>

                {mfaMethod === "email" ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:text-slate-400 dark:disabled:text-slate-600 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                      disabled={submitting || mfaEmailSending || mfaEmailResendSeconds > 0}
                      onClick={() => void sendEmailFallbackOtp()}
                      type="button"
                    >
                      <span>{mfaEmailOtp ? "Gửi lại mã về email" : "Gửi mã về email"}</span>
                      {mfaEmailResendSeconds > 0 ? (
                        <span className="ml-1 tabular-nums" data-i18n-skip>
                          ({mfaEmailResendSeconds}s)
                        </span>
                      ) : null}
                    </button>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        className="font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:underline cursor-pointer"
                        disabled={submitting || mfaEmailSending}
                        onClick={() => switchMfaMethod("totp")}
                        type="button"
                      >
                        Dùng ứng dụng xác thực
                      </button>
                      <button
                        className="font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:underline cursor-pointer"
                        disabled={submitting || mfaEmailSending}
                        onClick={() => switchMfaMethod("recovery")}
                        type="button"
                      >
                        Dùng mã khôi phục
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-start gap-1.5">
                    <button
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      disabled={submitting}
                      onClick={() => switchMfaMethod(mfaMethod === "recovery" ? "totp" : "recovery")}
                      type="button"
                    >
                      {mfaMethod === "recovery" ? "Dùng mã từ ứng dụng xác thực" : "Dùng mã khôi phục"}
                    </button>
                    <button
                      className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:underline cursor-pointer"
                      disabled={submitting || mfaEmailSending}
                      onClick={() => switchMfaMethod("email")}
                      type="button"
                    >
                      {mfaMethod === "recovery"
                        ? "Quên cả mã khôi phục? Gửi mã về email"
                        : "Quên 2FA và mã khôi phục? Gửi mã về email"}
                    </button>
                  </div>
                )}

              </>
            ) : (
              <>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Tài khoản
                  <input
                    aria-invalid={Boolean(fieldErrors.username) || undefined}
                    autoCapitalize="none"
                    autoComplete="username"
                    className={withInputError(fieldClass, fieldErrors.username)}
                    maxLength={191}
                    minLength={4}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        username: username ? validateLoginIdentifier(username) || undefined : prev.username,
                      }))
                    }
                    onChange={(event) => {
                      const cleaned = sanitizeLoginIdentifierInput(event.target.value).toLowerCase();
                      setUsername(cleaned);
                      if (error) setError("");
                      if (fieldErrors.username) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          username: validateLoginIdentifier(cleaned) || undefined,
                        }));
                      }
                    }}
                    placeholder="admin@wind.edu.vn"
                    required
                    spellCheck={false}
                    value={username}
                  />
                  <FieldError className="normal-case tracking-normal" message={fieldErrors.username} />
                  <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-slate-400">
                    Đăng nhập bằng tên tài khoản hoặc địa chỉ email.
                  </span>
                </label>

                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Mật khẩu
                  <span className="relative block">
                    <input
                      aria-invalid={Boolean(fieldErrors.password) || undefined}
                      autoComplete="current-password"
                      className={withInputError(`${fieldClass} pr-10`, fieldErrors.password)}
                      maxLength={128}
                      minLength={8}
                      onChange={(event) => {
                        const nextVal = event.target.value;
                        setPassword(nextVal);
                        if (error) setError("");
                        if (fieldErrors.password) {
                          const nextErr = !nextVal
                            ? VALIDATION_MESSAGES.passwordRequired
                            : nextVal.length < 8
                              ? VALIDATION_MESSAGES.passwordLength
                              : "";
                          setFieldErrors((prev) => ({ ...prev, password: nextErr || undefined }));
                        }
                      }}
                      placeholder="Tối thiểu 8 ký tự"
                      required
                      type={showPassword ? "text" : "password"}
                      value={password}
                    />
                    <button
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className="absolute right-2 top-[calc(50%+0.2rem)] -translate-y-1/2 grid size-7 place-items-center rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      onClick={() => setShowPassword((value) => !value)}
                      type="button"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                  <FieldError className="normal-case tracking-normal" message={fieldErrors.password} />
                </label>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <input
                      checked={rememberMe}
                      className="size-3.5 rounded border-slate-300 dark:border-slate-700 accent-sky-600"
                      onChange={(event) => setRememberMe(event.target.checked)}
                      type="checkbox"
                    />
                    Duy trì đăng nhập
                  </label>
                  <Link
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    href="/forgot-password"
                  >
                    Quên mật khẩu?
                  </Link>
                </div>
              </>
            )}

            {error ? (
              <div
                className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-400"
                role="alert"
              >
                <p>{error}</p>
              </div>
            ) : null}

            <button
              className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-sky-600 hover:bg-sky-500 active:bg-sky-700 px-4 text-xs sm:text-sm font-semibold text-white shadow-xs shadow-sky-600/20 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={submitting || mfaEmailSending}
              type="submit"
            >
              {submitting ? (
                <>
                  <LoaderCircle className="animate-spin" size={16} />
                  Đang xử lý…
                </>
              ) : (
                <>
                  {challengeToken
                    ? mfaMethod === "email" && !mfaEmailOtp
                      ? "Gửi mã về email"
                      : "Xác nhận mã"
                    : "Đăng nhập"}
                  <ArrowRight size={15} />
                </>
              )}
            </button>

            {challengeToken ? (
              <button
                className="mx-auto mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                onClick={() => {
                  setChallengeToken("");
                  setMfaMethod("totp");
                  setMfaValue("");
                  setMfaEmailOtp(null);
                  setMfaEmailResendAt(0);
                  setError("");
                }}
                type="button"
              >
                <ArrowLeft size={13} />
                Quay lại đăng nhập
              </button>
            ) : null}
          </form>

          {!challengeToken ? (
            <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
              Tài khoản do quản trị viên hoặc trung tâm cấp. Liên hệ quản lý nếu chưa có tài khoản.
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
