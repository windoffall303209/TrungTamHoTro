"use client";

import { ArrowLeft, CheckCircle2, LoaderCircle, MailCheck, PencilLine, RefreshCw } from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api-client";
import { LanguageSwitcher } from "@/shared/layout/language-switcher";
import { BrandLogo } from "@/shared/ui/brand-logo";
import { FieldError, withInputError } from "@/shared/ui/ui";
import {
  sanitizeEmailInput,
  sanitizeOtpInput,
  validateConfirmPassword,
  validateEmail,
  validateOtpCode,
  validateStrongPassword,
} from "@wind-of-fall/contracts";

const fieldClass = "mt-1.5 min-h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all duration-150 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-800/50 shadow-2xs";

/** Phát trạng thái xác minh sang các tab bằng localStorage và BroadcastChannel. */
function announceVerification(verificationId: string): void {
  const message = { verificationId, verifiedAt: new Date().toISOString() };
  try {
    localStorage.setItem("wind-edu:email-verified", JSON.stringify(message));
  } catch (error) {
    console.warn("Không thể thông báo xác minh email qua localStorage.", error);
  }
  if ("BroadcastChannel" in window) {
    try {
      const channel = new BroadcastChannel("wind-edu:email-verification");
      try { channel.postMessage(message); }
      finally { channel.close(); }
    } catch (error) {
      console.warn("Không thể thông báo xác minh email qua BroadcastChannel.", error);
    }
  }
}

/** Kiểm tra dữ liệu xác minh từ tab khác trước khi cập nhật giao diện. */
function matchesVerification(value: unknown, verificationId: string): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && "verificationId" in value && value.verificationId === verificationId;
}

/** Che phần tên email nhưng giữ domain để người dùng nhận biết hộp thư. */
function maskedEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return email || "email của bạn";
  return `${name.slice(0, 2)}${"*".repeat(Math.max(2, Math.min(name.length - 2, 5)))}@${domain}`;
}

/** State machine dùng chung cho quên mật khẩu, đặt lại mật khẩu và xác minh/đổi email. */
export function AccountRecoveryScreen({ mode }: { mode: "forgot" | "reset" | "verify" }) {
  const [email, setEmail] = useState("");
  const [verificationId, setVerificationId] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [editingEmailStep, setEditingEmailStep] = useState<"idle" | "password" | "email">("idle");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [loading, setLoading] = useState(mode === "verify");
  const [done, setDone] = useState(false);
  const [linkVerified, setLinkVerified] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    newEmail?: string;
    currentPassword?: string;
    password?: string;
    confirmPassword?: string;
    verificationCode?: string;
  }>({});
  const [notice, setNotice] = useState("");

  /** Chốt giao diện xác minh và báo các tab khác dừng polling. */
  const finishVerification = useCallback((id: string, fromLink = false) => {
    announceVerification(id);
    setLinkVerified(fromLink);
    setDone(true);
    window.queueMicrotask(() => setLoading(false));
  }, []);

  // Link token được xử lý một lần; luồng mã số polling và nghe thông báo chéo tab theo best-effort.
  useEffect(() => {
    // Ngừng polling và kênh thông báo ngay khi trạng thái xác minh đã hoàn tất.
    if (mode !== "verify" || done) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token") ?? "";
    const id = params.get("verificationId") ?? "";
    const pendingEmail = params.get("email") ?? "";
    let active = true;
    window.queueMicrotask(() => {
      if (!active) return;
      setEmail(pendingEmail);
      setVerificationId(id);
      if (params.get("emailChanged") === "1") setNotice("Đã cập nhật email và gửi một mã xác minh mới.");
    });

    if (token) {
      apiRequest<{ verified: true; verificationId: string }>("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) })
        .then((result) => { if (active) finishVerification(result.verificationId, true); })
        .catch((caught: unknown) => {
          if (!active) return;
          setError(caught instanceof Error ? caught.message : "Không thể xác minh email.");
          setLoading(false);
        });
      return () => { active = false; };
    }
    if (!id) {
      window.queueMicrotask(() => {
        if (!active) return;
        setError("Phiên xác minh không hợp lệ. Hãy đăng nhập lại để tiếp tục xác minh.");
        setLoading(false);
      });
      return () => { active = false; };
    }
    window.queueMicrotask(() => { if (active) setLoading(false); });

    let checking = false;
    /** Thăm dò trạng thái challenge để tab hiện tại nhận biết xác minh hoàn tất ở tab khác. */
    const checkStatus = async () => {
      // Chỉ một request đang chạy; bỏ qua kết quả khi effect đã được dọn dẹp.
      if (!active || checking) return;
      checking = true;
      try {
        const result = await apiRequest<{ verified: boolean; expired: boolean }>(`/auth/verification-status?verificationId=${encodeURIComponent(id)}`);
        if (!active) return;
        if (result.verified) finishVerification(id);
        else if (result.expired) setError("Mã xác minh đã hết hạn. Hãy yêu cầu gửi mã mới.");
      } catch {
        // Polling is best-effort; direct code submission still reports actionable errors.
      } finally {
        checking = false;
      }
    };
    void checkStatus();
    const timer = window.setInterval(() => void checkStatus(), 3000);
    /** Nhận tín hiệu xác minh qua storage event giữa các tab cùng origin. */
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "wind-edu:email-verified" || !event.newValue) return;
      try {
        const message: unknown = JSON.parse(event.newValue);
        if (matchesVerification(message, id)) finishVerification(id);
      } catch {
        // Ignore malformed cross-tab messages.
      }
    };
    let channel: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) channel = new BroadcastChannel("wind-edu:email-verification");
    } catch (error) {
      console.warn("Không thể lắng nghe xác minh email qua BroadcastChannel.", error);
    }
    if (channel) channel.onmessage = (event: MessageEvent<unknown>) => {
      if (matchesVerification(event.data, id)) finishVerification(id);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      channel?.close();
    };
  }, [done, finishVerification, mode]);

  /** Điều phối submit theo mode và thay URL khi đổi sang phiên xác minh email mới. */
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError("");
    setNotice("");
    if (mode === "forgot") {
      const emailErr = validateEmail(email);
      setFieldErrors({ email: emailErr || undefined });
      if (emailErr) return;
    } else if (mode === "reset") {
      const pwdErr = validateStrongPassword(password);
      const confirmErr = validateConfirmPassword(password, confirmPassword);
      setFieldErrors({ password: pwdErr || undefined, confirmPassword: confirmErr || undefined });
      if (pwdErr || confirmErr) return;
    } else if (editingEmailStep === "password") {
      if (!currentPassword) {
        setFieldErrors({ currentPassword: "Vui lòng nhập mật khẩu hiện tại." });
        return;
      }
      setFieldErrors({});
    } else if (editingEmailStep === "email") {
      const newEmailErr = validateEmail(newEmail);
      setFieldErrors({ newEmail: newEmailErr || undefined });
      if (newEmailErr) return;
    } else {
      const codeErr = validateOtpCode(verificationCode);
      setFieldErrors({ verificationCode: codeErr || undefined });
      if (codeErr) return;
    }
    setLoading(true);
    try {
      if (mode === "forgot") {
        await apiRequest("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
        setDone(true);
      } else if (mode === "reset") {
        const token = new URLSearchParams(window.location.search).get("token") ?? "";
        await apiRequest("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: password }) });
        setDone(true);
      } else if (editingEmailStep === "password") {
        await apiRequest<{ verified: true }>("/auth/verification-email/verify-password", {
          method: "POST",
          body: JSON.stringify({ verificationId, password: currentPassword }),
        });
        setNewEmail("");
        setEditingEmailStep("email");
        return;
      } else if (editingEmailStep === "email") {
        const result = await apiRequest<{ verificationRequired: true; verificationId: string; email: string; verificationEmailSent: boolean }>("/auth/verification-email/change", {
          method: "POST",
          body: JSON.stringify({ verificationId, newEmail, password: currentPassword }),
        });
        const url = new URL(window.location.href);
        url.searchParams.delete("token");
        url.searchParams.set("verificationId", result.verificationId);
        url.searchParams.set("email", result.email);
        url.searchParams.set("emailChanged", "1");
        window.location.replace(url.toString());
        return;
      } else {
        const result = await apiRequest<{ verified: true; verificationId: string }>("/auth/verify-email/code", {
          method: "POST",
          body: JSON.stringify({ verificationId, code: verificationCode }),
        });
        finishVerification(result.verificationId);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể xử lý yêu cầu.");
    } finally {
      setLoading(false);
    }
  }

  /** Gửi lại mã; nếu server xoay verificationId thì thay URL để state/polling dùng id mới. */
  async function resendCode(): Promise<void> {
    if (!email || !verificationId) return;
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest<{ accepted: true; verificationId?: string }>("/auth/verification-email/resend", {
        method: "POST",
        body: JSON.stringify({ identifier: email, verificationId }),
      });
      if (result.verificationId) {
        const url = new URL(window.location.href);
        url.searchParams.set("verificationId", result.verificationId);
        window.location.replace(url.toString());
        return;
      }
      setVerificationCode("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể gửi lại mã xác minh.");
    } finally {
      setLoading(false);
    }
  }

  const title = mode === "forgot" ? "Khôi phục tài khoản" : mode === "reset" ? "Đặt mật khẩu mới" : "Xác minh email";
  const description = mode === "forgot"
    ? "Nhập email đã liên kết với tài khoản. Hệ thống sẽ gửi liên kết có hiệu lực trong 30 phút."
    : mode === "reset"
      ? "Mật khẩu mới sẽ đóng toàn bộ phiên đăng nhập cũ."
      : verificationId
        ? "Nhập mã 6 số hoặc mở liên kết xác minh trong email. Trang này tự cập nhật khi liên kết được mở ở thẻ khác."
        : "Hệ thống đang kiểm tra liên kết xác minh một lần.";

  const submitDisabled = loading || (mode === "verify" && (editingEmailStep === "password"
    ? !currentPassword
    : editingEmailStep === "email"
      ? !newEmail.trim()
      : !/^\d{6}$/.test(verificationCode)));

  return <main className="relative grid min-h-screen place-items-center bg-[var(--canvas)] px-5 py-10 text-slate-900 dark:text-slate-100">
    <div className="absolute right-5 top-5 z-20 sm:right-10 sm:top-8"><LanguageSwitcher /></div>
    <section className="w-full max-w-[31rem] border-y border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/75 px-5 py-8 sm:px-8">
      <Link className="mb-9 inline-flex items-center gap-2 font-bold" href="/login"><BrandLogo className="rounded-lg" size={30} />Wind EDU</Link>
      {done ? <div aria-live="polite">
        <CheckCircle2 className="text-[var(--success)]" size={34} />
        <h1 className="mt-5 text-3xl font-bold tracking-[-0.03em]">{mode === "forgot" ? "Hãy kiểm tra hộp thư" : mode === "reset" ? "Đã đổi mật khẩu" : "Email đã được xác minh"}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{mode === "forgot"
          ? "Nếu tài khoản tồn tại, email hướng dẫn đã được gửi. Thông báo này không tiết lộ email có trong hệ thống hay không."
          : mode === "verify" && linkVerified
            ? "Trang xác minh ban đầu sẽ tự cập nhật. Bạn có thể đóng trang này và quay lại để đăng nhập."
            : "Bạn có thể quay lại đăng nhập và tiếp tục sử dụng Wind EDU."}</p>
        <Link className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-700 px-5 text-sm font-bold text-white" href="/login"><ArrowLeft size={16} />Về trang đăng nhập</Link>
      </div> : <>
        <MailCheck className="text-sky-600 dark:text-sky-400" size={32} />
        <h1 className="mt-5 text-3xl font-bold tracking-[-0.03em]">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
        {notice ? <p className="mt-5 border-y border-[var(--success)]/30 bg-[var(--success-soft)]/55 px-4 py-3 text-sm font-semibold text-[var(--success-deep)]" role="status">{notice}</p> : null}
        {mode !== "verify" || verificationId ? <form className="mt-7 space-y-5" noValidate onSubmit={(event) => void submit(event)}>
          {mode === "forgot" ? <label className="block text-sm font-bold">Email tài khoản<input aria-invalid={Boolean(fieldErrors.email) || undefined} autoComplete="email" className={withInputError(fieldClass, fieldErrors.email)} maxLength={191} onBlur={() => setFieldErrors((prev) => ({ ...prev, email: email ? validateEmail(email) || undefined : prev.email }))} onChange={(event) => { const cleaned = sanitizeEmailInput(event.target.value); setEmail(cleaned); if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: validateEmail(cleaned) || undefined })); }} required type="email" value={email} /><FieldError message={fieldErrors.email} /></label> : null}
          {mode === "reset" ? <>
            <label className="block text-sm font-bold">Mật khẩu mới<input aria-invalid={Boolean(fieldErrors.password) || undefined} autoComplete="new-password" className={withInputError(fieldClass, fieldErrors.password)} maxLength={128} minLength={8} onBlur={() => setFieldErrors((prev) => ({ ...prev, password: password ? validateStrongPassword(password) || undefined : prev.password }))} onChange={(event) => { const nextVal = event.target.value; setPassword(nextVal); setFieldErrors((prev) => ({ ...prev, password: prev.password || nextVal.length > 0 ? validateStrongPassword(nextVal) || undefined : undefined, confirmPassword: confirmPassword ? validateConfirmPassword(nextVal, confirmPassword) || undefined : prev.confirmPassword })); }} required type="password" value={password} /><FieldError message={fieldErrors.password} /></label>
            <label className="block text-sm font-bold">Nhập lại mật khẩu<input aria-invalid={Boolean(fieldErrors.confirmPassword) || undefined} autoComplete="new-password" className={withInputError(fieldClass, fieldErrors.confirmPassword)} maxLength={128} minLength={8} onChange={(event) => { const nextVal = event.target.value; setConfirmPassword(nextVal); setFieldErrors((prev) => ({ ...prev, confirmPassword: prev.confirmPassword || nextVal.length > 0 ? validateConfirmPassword(password, nextVal) || undefined : undefined })); }} required type="password" value={confirmPassword} /><FieldError message={fieldErrors.confirmPassword} /></label>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Dùng từ 8–128 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</p>
          </> : null}
          {mode === "verify" ? editingEmailStep === "password" ? <>
            <div className="border-y border-slate-300 dark:border-slate-700 bg-[var(--canvas)]/70 px-4 py-4">
              <p className="text-sm font-bold">Xác nhận mật khẩu hiện tại</p>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Nhập mật khẩu hiện tại để bảo vệ tài khoản trước khi đổi sang địa chỉ email mới.</p>
            </div>
            <label className="block text-sm font-bold">Mật khẩu hiện tại<input aria-invalid={Boolean(fieldErrors.currentPassword) || undefined} autoComplete="current-password" autoFocus className={withInputError(fieldClass, fieldErrors.currentPassword)} maxLength={128} onChange={(event) => { setCurrentPassword(event.target.value); if (error) setError(""); if (fieldErrors.currentPassword) setFieldErrors((prev) => ({ ...prev, currentPassword: undefined })); }} required type="password" value={currentPassword} /><FieldError message={fieldErrors.currentPassword} /></label>
          </> : editingEmailStep === "email" ? <>
            <div className="border-y border-slate-300 dark:border-slate-700 bg-[var(--canvas)]/70 px-4 py-4">
              <p className="text-sm font-bold">Nhập email mới</p>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Mã và liên kết xác minh mới sẽ được gửi tới email này. Mã cũ sẽ ngừng hoạt động.</p>
            </div>
            <label className="block text-sm font-bold">Email mới<input aria-invalid={Boolean(fieldErrors.newEmail) || undefined} autoComplete="email" autoFocus className={withInputError(fieldClass, fieldErrors.newEmail)} maxLength={191} onBlur={() => setFieldErrors((prev) => ({ ...prev, newEmail: newEmail ? validateEmail(newEmail) || undefined : prev.newEmail }))} onChange={(event) => { const cleaned = sanitizeEmailInput(event.target.value); setNewEmail(cleaned); if (error) setError(""); if (fieldErrors.newEmail) setFieldErrors((prev) => ({ ...prev, newEmail: validateEmail(cleaned) || undefined })); }} placeholder="email-moi@example.com" required type="email" value={newEmail} /><FieldError message={fieldErrors.newEmail} /></label>
          </> : <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-300 dark:border-slate-700 py-3">
              <span className="text-xs leading-5 text-slate-500 dark:text-slate-400">Mã được gửi tới<br /><strong className="text-sm text-slate-900 dark:text-slate-100">{maskedEmail(email)}</strong></span>
              <button className="inline-flex min-h-10 items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100 underline decoration-[var(--accent)] underline-offset-4 cursor-pointer" onClick={() => { setEditingEmailStep("password"); setNewEmail(""); setCurrentPassword(""); setVerificationCode(""); setError(""); setFieldErrors({}); setNotice(""); }} type="button"><PencilLine size={14} />Đổi email xác thực</button>
            </div>
            <label className="block text-sm font-bold">Mã xác minh 6 số<input aria-invalid={Boolean(fieldErrors.verificationCode) || undefined} autoComplete="one-time-code" autoFocus className={withInputError(`${fieldClass} text-center font-mono text-xl font-bold tracking-[0.32em]`, fieldErrors.verificationCode)} inputMode="numeric" maxLength={6} onChange={(event) => { const cleaned = sanitizeOtpInput(event.target.value); setVerificationCode(cleaned); if (fieldErrors.verificationCode) setFieldErrors((prev) => ({ ...prev, verificationCode: validateOtpCode(cleaned) || undefined })); }} placeholder="000000" required value={verificationCode} /><FieldError message={fieldErrors.verificationCode} /></label>
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs leading-5 text-slate-500 dark:text-slate-400"><span>Không nhận được mã?</span><button className="inline-flex min-h-10 items-center gap-2 font-bold text-slate-900 dark:text-slate-100 underline decoration-[var(--accent)] underline-offset-4 disabled:opacity-50" disabled={loading || !email} onClick={() => void resendCode()} type="button"><RefreshCw size={14} />Gửi mã mới</button></div>
          </> : null}
          {error ? <p className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300" role="alert">{error}</p> : null}
          <button className="flex min-h-10 w-full shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-lg bg-sky-600 hover:bg-sky-500 active:bg-sky-700 px-4 text-xs sm:text-sm font-semibold text-white shadow-xs focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:opacity-45 disabled:cursor-not-allowed transition-all duration-150" disabled={submitDisabled} type="submit">{loading ? <><LoaderCircle className="animate-spin" size={17} />Đang xử lý…</> : mode === "forgot" ? "Gửi liên kết khôi phục" : mode === "reset" ? "Lưu mật khẩu mới" : editingEmailStep === "password" ? "Tiếp tục" : editingEmailStep === "email" ? "Lưu và gửi mã mới" : "Xác minh email"}</button>
          {mode === "verify" && editingEmailStep !== "idle" ? <button className="mx-auto flex min-h-9 items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer" onClick={() => { setEditingEmailStep("idle"); setCurrentPassword(""); setNewEmail(""); setError(""); }} type="button"><ArrowLeft size={15} />Hủy đổi email</button> : null}
        </form> : <div className="mt-7" aria-live="polite">{loading ? <p className="flex items-center gap-2 text-sm font-semibold text-sky-600"><LoaderCircle className="animate-spin" size={18} />Đang xác minh…</p> : error ? <p className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300" role="alert">{error}</p> : null}</div>}
        <Link className="mt-7 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition-colors" href="/login"><ArrowLeft size={15} />Quay lại đăng nhập</Link>
      </>}
    </section>
  </main>;
}
