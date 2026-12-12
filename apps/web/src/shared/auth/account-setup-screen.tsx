"use client";

import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle, MailCheck, PencilLine, RefreshCw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { clearAccountSetup, readAccountSetup, saveAccountSetup, type AccountSetupState } from "@/lib/account-setup";
import { ApiError, apiRequest } from "@/lib/api-client";
import { LanguageSwitcher } from "@/shared/layout/language-switcher";
import { BrandLogo } from "@/shared/ui/brand-logo";
import { FieldError, withInputError } from "@/shared/ui/ui";
import {
  sanitizeEmailInput,
  sanitizeOtpInput,
  sanitizeUsernameInput,
  validateConfirmPassword,
  validateEmail,
  validateOtpCode,
  validateStrongPassword,
  validateUsername,
} from "@wind-of-fall/contracts";

const fieldClass = "mt-1.5 min-h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all duration-150 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-800/50 shadow-2xs";
const alertClass = "rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300";
const primaryButtonClass = "flex min-h-10 w-full shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-lg bg-sky-600 hover:bg-sky-500 active:bg-sky-700 px-4 text-xs sm:text-sm font-semibold text-white shadow-xs focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:opacity-45 disabled:cursor-not-allowed transition-all duration-150";
const linkButtonClass = "inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-50 transition-colors";

interface OtpResult { challengeId: string; email: string; expiresInSeconds: number; resendAfterSeconds: number }

/** Nhận diện lỗi phiên xác thực hết hạn để đưa người dùng về đăng nhập lại bằng mật khẩu tạm. */
function isSetupExpired(error: unknown): boolean {
  if (!(error instanceof ApiError) || typeof error.details !== "object" || error.details === null) return false;
  return (error.details as Record<string, unknown>).code === "ACCOUNT_SETUP_EXPIRED";
}

/** Hai bước xác thực tài khoản được cấp: nhập email, rồi nhập OTP cùng tài khoản và mật khẩu mới. */
export function AccountSetupScreen() {
  const router = useRouter();
  const mounted = useRef(false);
  const requestInFlight = useRef(false);
  const [setup, setSetup] = useState<AccountSetupState | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    username?: string;
    password?: string;
    confirmPassword?: string;
    code?: string;
  }>({});
  const [notice, setNotice] = useState("");

  // Khôi phục trạng thái của thẻ hiện tại khi tải lại trang; không có trạng thái thì phải đăng nhập lại.
  useEffect(() => {
    mounted.current = true;
    window.queueMicrotask(() => {
      if (!mounted.current) return;
      const stored = readAccountSetup();
      setSetup(stored);
      setEmail(stored?.email ?? "");
      setUsername(stored?.username ?? "");
      setNow(Date.now());
      setReady(true);
    });
    return () => { mounted.current = false; };
  }, []);

  const resendAt = setup?.resendAvailableAt ?? 0;
  // Đếm ngược thời gian chờ trước khi được nhận mã OTP mới.
  useEffect(() => {
    if (resendAt <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= resendAt) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));

  /** Ghi trạng thái mới vào state và sessionStorage của thẻ hiện tại. */
  function updateSetup(next: AccountSetupState): void {
    saveAccountSetup(next);
    setSetup(next);
  }

  /** Ngăn phản hồi của phiên cũ ghi đè khi một phiên xác thực khác đã được lưu. */
  function ownsStoredSession(setupToken: string): boolean {
    const current = readAccountSetup();
    return !current || current.setupToken === setupToken;
  }

  /** Hiển thị lỗi; phiên xác thực hết hạn thì xóa trạng thái để hướng dẫn đăng nhập lại. */
  function showError(caught: unknown, fallback: string): void {
    if (isSetupExpired(caught)) {
      clearAccountSetup();
      setSetup(null);
    }
    setError(caught instanceof Error ? caught.message : fallback);
  }

  /** Gửi mã OTP tới email; dùng chung cho bước nhập email và nút nhận mã mới. */
  async function requestOtp(targetEmail: string): Promise<boolean> {
    if (!setup || requestInFlight.current) return false;
    requestInFlight.current = true;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<OtpResult>("/auth/account-setup/otp", { method: "POST", body: JSON.stringify({ setupToken: setup.setupToken, email: targetEmail }) });
      if (!mounted.current || !ownsStoredSession(setup.setupToken)) return false;
      const sentAt = Date.now();
      setNow(sentAt);
      updateSetup({ ...setup, email: result.email, challengeId: result.challengeId, resendAvailableAt: sentAt + result.resendAfterSeconds * 1000 });
      setCode("");
      return true;
    } catch (caught) {
      if (mounted.current && ownsStoredSession(setup.setupToken)) showError(caught, "Không gửi được mã OTP. Hãy thử lại.");
      return false;
    } finally {
      requestInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  /** Bước 1: xác nhận email, gửi mã OTP rồi chuyển sang bước 2. */
  async function submitEmail(event: FormEvent): Promise<void> {
    event.preventDefault();
    const emailErr = validateEmail(email);
    setFieldErrors((prev) => ({ ...prev, email: emailErr || undefined }));
    if (emailErr) return;
    await requestOtp(email.trim().toLowerCase());
  }

  /** Gửi lại mã OTP tới cùng email khi mã cũ hết hạn hoặc chưa nhận được. */
  async function resendOtp(): Promise<void> {
    if (setup?.email && await requestOtp(setup.email)) setNotice("Đã gửi mã OTP mới tới email của bạn.");
  }

  /** Quay lại bước 1 để nhập email khác; thời gian chờ gửi mã vẫn được giữ. */
  function changeEmail(): void {
    if (!setup) return;
    updateSetup({ setupToken: setup.setupToken, username: setup.username, resendAvailableAt: setup.resendAvailableAt });
    setCode("");
    setError("");
    setNotice("");
  }

  /** Bước 2: kiểm tra mật khẩu nhập lại, hoàn tất xác thực rồi về trang đăng nhập. */
  async function submitSetup(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!setup?.challengeId || !setup.email || requestInFlight.current) return;
    setError("");
    setNotice("");
    const nextErrors = {
      username: validateUsername(username) || undefined,
      password: validateStrongPassword(password) || undefined,
      confirmPassword: validateConfirmPassword(password, confirmPassword) || undefined,
      code: validateOtpCode(code) || undefined,
    };
    setFieldErrors(nextErrors);
    if (nextErrors.username || nextErrors.password || nextErrors.confirmPassword || nextErrors.code) {
      return;
    }
    requestInFlight.current = true;
    setLoading(true);
    try {
      await apiRequest("/auth/account-setup/complete", {
        method: "POST",
        body: JSON.stringify({ setupToken: setup.setupToken, challengeId: setup.challengeId, email: setup.email, code, username, newPassword: password }),
      });
      if (!ownsStoredSession(setup.setupToken)) return;
      if (readAccountSetup()?.setupToken === setup.setupToken) clearAccountSetup();
      if (mounted.current) router.replace("/login?verified=1");
    } catch (caught) {
      if (mounted.current && ownsStoredSession(setup.setupToken)) showError(caught, "Không thể hoàn tất xác thực. Hãy thử lại.");
    } finally {
      requestInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  const step = setup?.challengeId && setup.email ? 2 : 1;

  return <main className="relative grid min-h-screen place-items-center bg-[var(--canvas)] px-5 py-10 text-slate-900 dark:text-slate-100">
    <div className="absolute right-5 top-5 z-20 sm:right-10 sm:top-8"><LanguageSwitcher /></div>
    <section className="w-full max-w-[31rem] border-y border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/75 px-5 py-8 sm:px-8">
      <Link className="mb-9 inline-flex items-center gap-2 font-bold" href="/login"><BrandLogo className="rounded-lg" size={30} />Wind EDU</Link>
      {!ready ? <p aria-live="polite" className="flex items-center gap-2 text-sm font-semibold"><LoaderCircle className="animate-spin" size={18} />Đang tải…</p> : !setup ? <div aria-live="polite">
        <ShieldCheck className="text-sky-600 dark:text-sky-400" size={32} />
        <h1 className="mt-5 text-3xl font-bold tracking-[-0.03em]">Xác thực tài khoản</h1>
        {error ? <p className={`mt-5 ${alertClass}`} role="alert">{error}</p> : <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">Phiên xác thực không còn hiệu lực. Hãy đăng nhập lại bằng tài khoản và mật khẩu tạm thời để tiếp tục.</p>}
        <Link className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-700 px-5 text-sm font-bold text-white" href="/login"><ArrowLeft size={16} />Về trang đăng nhập</Link>
      </div> : <>
        {step === 1 ? <ShieldCheck className="text-sky-600 dark:text-sky-400" size={32} /> : <MailCheck className="text-sky-600 dark:text-sky-400" size={32} />}
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{step === 1 ? "Bước 1/2" : "Bước 2/2"}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em]">{step === 1 ? "Xác thực tài khoản" : "Hoàn tất xác thực"}</h1>
        {step === 1 ? <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">Tài khoản của bạn chưa được xác thực. Nhập email của bạn để nhận mã OTP.</p> : null}
        {notice ? <p className="mt-5 border-y border-[var(--success)]/30 bg-[var(--success-soft)]/55 px-4 py-3 text-sm font-semibold text-[var(--success-deep)]" role="status">{notice}</p> : null}
        {step === 1 ? <form className="mt-7 space-y-5" noValidate onSubmit={(event) => void submitEmail(event)}>
          <label className="block text-sm font-bold">Email<input aria-invalid={Boolean(fieldErrors.email) || undefined} autoComplete="email" autoFocus className={withInputError(fieldClass, fieldErrors.email)} maxLength={191} onBlur={() => setFieldErrors((prev) => ({ ...prev, email: email ? validateEmail(email) || undefined : prev.email }))} onChange={(event) => { const cleaned = sanitizeEmailInput(event.target.value); setEmail(cleaned); if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: validateEmail(cleaned) || undefined })); }} placeholder="ten@example.com" required type="email" value={email} /><FieldError message={fieldErrors.email} /></label>
          {error ? <p className={alertClass} role="alert">{error}</p> : null}
          <button className={primaryButtonClass} disabled={loading || resendSeconds > 0} type="submit">{loading ? <><LoaderCircle className="animate-spin" size={17} />Đang xử lý…</> : <>Xác nhận{resendSeconds > 0 ? ` (${resendSeconds}s)` : null}<ArrowRight size={17} /></>}</button>
        </form> : <form className="mt-7 space-y-5" noValidate onSubmit={(event) => void submitSetup(event)}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-300 dark:border-slate-700 py-3">
            <span className="text-xs leading-5 text-slate-500 dark:text-slate-400">Mã OTP đã được gửi tới<br /><strong className="text-sm text-slate-900 dark:text-slate-100">{setup.email}</strong></span>
            <button className={linkButtonClass} disabled={loading} onClick={changeEmail} type="button"><PencilLine size={14} />Đổi email</button>
          </div>
          <label className="block text-sm font-bold">Tài khoản<input aria-invalid={Boolean(fieldErrors.username) || undefined} autoCapitalize="none" autoComplete="username" className={withInputError(fieldClass, fieldErrors.username)} maxLength={32} minLength={4} onBlur={() => setFieldErrors((prev) => ({ ...prev, username: validateUsername(username) || undefined }))} onChange={(event) => { const cleaned = sanitizeUsernameInput(event.target.value); setUsername(cleaned); if (fieldErrors.username || cleaned.length > 0) setFieldErrors((prev) => ({ ...prev, username: validateUsername(cleaned) || undefined })); }} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{3,31}" required spellCheck={false} value={username} /><FieldError message={fieldErrors.username} /></label>
          <label className="block text-sm font-bold">Mật khẩu mới<span className="relative block"><input aria-invalid={Boolean(fieldErrors.password) || undefined} autoComplete="new-password" className={withInputError(`${fieldClass} pr-12`, fieldErrors.password)} maxLength={128} minLength={8} onBlur={() => setFieldErrors((prev) => ({ ...prev, password: password ? validateStrongPassword(password) || undefined : prev.password }))} onChange={(event) => { const nextVal = event.target.value; setPassword(nextVal); setFieldErrors((prev) => ({ ...prev, password: prev.password || nextVal.length > 0 ? validateStrongPassword(nextVal) || undefined : undefined, confirmPassword: confirmPassword ? validateConfirmPassword(nextVal, confirmPassword) || undefined : prev.confirmPassword })); }} required type={showPassword ? "text" : "password"} value={password} /><button aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} className="absolute right-1 top-[calc(50%+0.25rem)] grid size-11 -translate-y-1/2 place-items-center rounded-lg text-slate-600 dark:text-slate-400 hover:bg-[var(--surface-muted)]" onClick={() => setShowPassword((value) => !value)} type="button">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span><FieldError message={fieldErrors.password} /></label>
          <label className="block text-sm font-bold">Nhập lại mật khẩu mới<input aria-invalid={Boolean(fieldErrors.confirmPassword) || undefined} autoComplete="new-password" className={withInputError(fieldClass, fieldErrors.confirmPassword)} maxLength={128} minLength={8} onChange={(event) => { const nextVal = event.target.value; setConfirmPassword(nextVal); setFieldErrors((prev) => ({ ...prev, confirmPassword: prev.confirmPassword || nextVal.length > 0 ? validateConfirmPassword(password, nextVal) || undefined : undefined })); }} required type={showPassword ? "text" : "password"} value={confirmPassword} /><FieldError message={fieldErrors.confirmPassword} /></label>
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Dùng từ 8–128 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</p>
          <label className="block text-sm font-bold">Mã OTP<input aria-invalid={Boolean(fieldErrors.code) || undefined} autoComplete="one-time-code" className={withInputError(`${fieldClass} text-center font-mono text-xl font-bold tracking-[0.32em]`, fieldErrors.code)} inputMode="numeric" maxLength={6} onChange={(event) => { const cleaned = sanitizeOtpInput(event.target.value); setCode(cleaned); if (fieldErrors.code) setFieldErrors((prev) => ({ ...prev, code: validateOtpCode(cleaned) || undefined })); }} placeholder="000000" required value={code} /><FieldError message={fieldErrors.code} /></label>
          <div className="flex justify-end"><button className={linkButtonClass} disabled={loading || resendSeconds > 0} onClick={() => void resendOtp()} type="button"><RefreshCw size={14} />Nhận mã OTP mới{resendSeconds > 0 ? ` (${resendSeconds}s)` : null}</button></div>
          {error ? <p className={alertClass} role="alert">{error}</p> : null}
          <button className={primaryButtonClass} disabled={loading || !/^\d{6}$/.test(code)} type="submit">{loading ? <><LoaderCircle className="animate-spin" size={17} />Đang xử lý…</> : <>Hoàn tất xác thực<ArrowRight size={17} /></>}</button>
        </form>}
        <Link className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-400" href="/login"><ArrowLeft size={15} />Quay lại đăng nhập</Link>
      </>}
    </section>
  </main>;
}
