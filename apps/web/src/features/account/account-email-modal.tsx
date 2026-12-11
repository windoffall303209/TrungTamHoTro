"use client";

import type { Dispatch, FormEvent, RefObject, SetStateAction } from "react";
import { MailCheck } from "lucide-react";
import type { AccountProfile } from "@/lib/app-types";
import { Button, Modal } from "@/shared/ui/ui";

export interface AccountEmailModalProps {
  profile: AccountProfile;
  open: boolean;
  title: string;
  description: string;
  step: "password" | "email" | "otp";
  emailDraft: string;
  emailOtp: { challengeId: string; email: string } | null;
  emailOtpCode: string;
  setEmailOtpCode: Dispatch<SetStateAction<string>>;
  emailCurrentPassword: string;
  setEmailCurrentPassword: Dispatch<SetStateAction<string>>;
  emailMfaCode: string;
  setEmailMfaCode: Dispatch<SetStateAction<string>>;
  emailError: string;
  setEmailError: Dispatch<SetStateAction<string>>;
  emailVerifyingPassword: boolean;
  emailSending: boolean;
  emailConfirming: boolean;
  emailResendSeconds: number;
  emailPasswordInputId: string;
  newEmailInputId: string;
  emailOtpInputId: string;
  emailMfaInputId: string;
  emailPasswordInputRef: RefObject<HTMLInputElement | null>;
  emailDraftInputRef: RefObject<HTMLInputElement | null>;
  emailOtpInputRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onSubmitForm: (event: FormEvent) => Promise<void>;
  onEmailDraftChange: (value: string) => void;
  onBackToEmailStep: () => void;
  onResendOtp: () => Promise<void>;
}

/** Hộp thoại nổi thay đổi và xác minh địa chỉ email mới theo 3 bước: Mật khẩu -> Email mới -> Mã OTP. */
export function AccountEmailModal({
  profile,
  open,
  title,
  description,
  step,
  emailDraft,
  emailOtp,
  emailOtpCode,
  setEmailOtpCode,
  emailCurrentPassword,
  setEmailCurrentPassword,
  emailMfaCode,
  setEmailMfaCode,
  emailError,
  setEmailError,
  emailVerifyingPassword,
  emailSending,
  emailConfirming,
  emailResendSeconds,
  emailPasswordInputId,
  newEmailInputId,
  emailOtpInputId,
  emailMfaInputId,
  emailPasswordInputRef,
  emailDraftInputRef,
  emailOtpInputRef,
  onClose,
  onSubmitForm,
  onEmailDraftChange,
  onBackToEmailStep,
  onResendOtp,
}: AccountEmailModalProps) {
  return (
    <Modal description={description} onClose={onClose} open={open} size="sm" title={title}>
      <form className="space-y-4" onSubmit={(event) => void onSubmitForm(event)}>
        {step === "password" ? (
          <>
            <div>
              <label
                className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                htmlFor={emailPasswordInputId}
              >
                Mật khẩu hiện tại
              </label>
              <input
                aria-invalid={Boolean(emailError) || undefined}
                autoComplete="current-password"
                className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25 disabled:opacity-60"
                disabled={emailVerifyingPassword}
                id={emailPasswordInputId}
                maxLength={128}
                onChange={(event) => {
                  setEmailCurrentPassword(event.target.value);
                  if (emailError) setEmailError("");
                }}
                ref={emailPasswordInputRef}
                type="password"
                value={emailCurrentPassword}
              />
              {emailError ? (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                  {emailError}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                disabled={emailVerifyingPassword}
                onClick={onClose}
                shape="pill"
                type="button"
                variant="secondary"
              >
                Huỷ
              </Button>
              <Button
                disabled={!emailCurrentPassword || emailVerifyingPassword}
                loading={emailVerifyingPassword}
                shape="pill"
                type="submit"
                variant="primary"
              >
                Tiếp tục
              </Button>
            </div>
          </>
        ) : step === "email" ? (
          <>
            {profile.email ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Email hiện tại:</span>{" "}
                <strong className="font-semibold text-slate-900 dark:text-slate-100 break-all" data-i18n-skip>
                  {profile.email}
                </strong>
              </div>
            ) : null}

            <div>
              <label
                className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                htmlFor={newEmailInputId}
              >
                Email mới
              </label>
              <input
                aria-invalid={Boolean(emailError) || undefined}
                autoComplete="email"
                className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25 disabled:opacity-60"
                disabled={emailSending}
                id={newEmailInputId}
                maxLength={191}
                onChange={(event) => onEmailDraftChange(event.target.value)}
                placeholder="name@example.com"
                ref={emailDraftInputRef}
                type="email"
                value={emailDraft}
              />
              {emailError ? (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                  {emailError}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                disabled={emailSending}
                onClick={onClose}
                shape="pill"
                type="button"
                variant="secondary"
              >
                Huỷ
              </Button>
              <Button
                disabled={!emailDraft.trim() || emailSending || emailResendSeconds > 0}
                loading={emailSending}
                shape="pill"
                type="submit"
                variant="primary"
              >
                <span>Gửi mã xác minh</span>
                {emailResendSeconds > 0 ? (
                  <span className="tabular-nums" data-i18n-skip>
                    ({emailResendSeconds}s)
                  </span>
                ) : null}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div
              className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200"
              role="status"
            >
              <MailCheck aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" size={15} />
              <div className="min-w-0 leading-5">
                <span>Mã xác minh 6 chữ số đã được gửi tới:</span>{" "}
                <strong className="break-all" data-i18n-skip>
                  {emailOtp?.email}
                </strong>
              </div>
            </div>

            <div>
              <label
                className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                htmlFor={emailOtpInputId}
              >
                Mã gồm 6 chữ số
              </label>
              <input
                aria-invalid={Boolean(emailError) || undefined}
                autoComplete="one-time-code"
                className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 font-mono text-base font-semibold tracking-[0.22em] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={emailConfirming}
                id={emailOtpInputId}
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => {
                  setEmailOtpCode(event.target.value.replace(/\D/g, ""));
                  if (emailError) setEmailError("");
                }}
                placeholder="000000"
                ref={emailOtpInputRef}
                value={emailOtpCode}
              />
              {emailError ? (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                  {emailError}
                </p>
              ) : null}
            </div>

            {profile.mfaEnabled ? (
              <div>
                <label
                  className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                  htmlFor={emailMfaInputId}
                >
                  Mã xác thực 6 số
                </label>
                <input
                  autoComplete="one-time-code"
                  className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 font-mono text-base font-semibold tracking-[0.22em] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25 disabled:opacity-60"
                  disabled={emailConfirming}
                  id={emailMfaInputId}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => {
                    setEmailMfaCode(event.target.value.replace(/\D/g, ""));
                    if (emailError) setEmailError("");
                  }}
                  placeholder="000000"
                  value={emailMfaCode}
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                className="font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded px-1 py-0.5"
                disabled={emailSending || emailConfirming}
                onClick={onBackToEmailStep}
                type="button"
              >
                Quay lại đổi email
              </button>
              <button
                className="font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors cursor-pointer disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded px-1 py-0.5"
                disabled={emailSending || emailConfirming || emailResendSeconds > 0}
                onClick={() => void onResendOtp()}
                type="button"
              >
                <span>Gửi lại mã</span>
                {emailResendSeconds > 0 ? (
                  <span className="ml-1 tabular-nums" data-i18n-skip>
                    ({emailResendSeconds}s)
                  </span>
                ) : null}
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                disabled={emailSending || emailConfirming}
                onClick={onClose}
                shape="pill"
                type="button"
                variant="secondary"
              >
                Huỷ
              </Button>
              <Button
                disabled={
                  !/^\d{6}$/.test(emailOtpCode) ||
                  (profile.mfaEnabled && !/^\d{6}$/.test(emailMfaCode)) ||
                  emailSending ||
                  emailConfirming
                }
                loading={emailConfirming}
                shape="pill"
                type="submit"
                variant="primary"
              >
                Xác minh
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
