"use client";

import type { Dispatch, FormEvent, RefObject, SetStateAction } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LoaderCircle,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { AccountProfile, AccountSession } from "@/lib/app-types";
import {
  sanitizeOtpInput,
  sanitizeRecoveryCodeInput,
  validateConfirmPassword,
  validateStrongPassword,
} from "@wind-of-fall/contracts";
import { Button, Field, FieldError, Modal, inputClass, withInputError } from "@/shared/ui/ui";

export interface PasswordFieldErrors {
  current?: string;
  next?: string;
  confirm?: string;
}

export interface AccountSecurityTabProps {
  profile: AccountProfile;
  sessions: AccountSession[];
  loading: boolean;
  t: (text: string) => string;
  mfaSetup: { secret: string; otpauthUri: string } | null;
  mfaQrCode: string;
  mfaCode: string;
  setMfaCode: Dispatch<SetStateAction<string>>;
  mfaManualMode: boolean;
  mfaSecretCopied: boolean;
  mfaStarting: boolean;
  mfaConfirming: boolean;
  mfaError: string;
  setMfaError: Dispatch<SetStateAction<string>>;
  mfaCodeInputId: string;
  mfaManualToggleRef: RefObject<HTMLButtonElement | null>;
  mfaQrToggleRef: RefObject<HTMLButtonElement | null>;
  onStartMfa: () => Promise<void>;
  onCloseMfaSetupModal: () => void;
  onConfirmMfa: (event: FormEvent) => Promise<void>;
  onCopyMfaSecret: () => Promise<void>;
  onToggleMfaInputMode: (manual: boolean) => void;
  recoveryCodes: string[] | null;
  setRecoveryCodes: Dispatch<SetStateAction<string[] | null>>;
  recoveryFormOpen: boolean;
  setRecoveryFormOpen: Dispatch<SetStateAction<boolean>>;
  recoveryPassword: string;
  setRecoveryPassword: Dispatch<SetStateAction<string>>;
  recoveryMfaCode: string;
  setRecoveryMfaCode: Dispatch<SetStateAction<string>>;
  recoverySaving: boolean;
  recoveryError: string;
  setRecoveryError: Dispatch<SetStateAction<string>>;
  onRegenerateRecoveryCodes: (event: FormEvent) => Promise<void>;
  onCopyRecoveryCodes: () => Promise<void>;
  mfaDisableOpen: boolean;
  mfaDisableStep: "password" | "verify";
  mfaDisableMethod: "totp" | "recovery" | "email";
  mfaDisablePassword: string;
  setMfaDisablePassword: Dispatch<SetStateAction<string>>;
  mfaDisableCode: string;
  setMfaDisableCode: Dispatch<SetStateAction<string>>;
  mfaDisableEmailOtp: { challengeId: string; email: string } | null;
  mfaDisableResendSeconds: number;
  mfaDisableSubmitting: boolean;
  mfaDisableSendingEmail: boolean;
  mfaDisableError: string;
  setMfaDisableError: Dispatch<SetStateAction<string>>;
  mfaDisablePasswordInputId: string;
  mfaDisableCodeInputId: string;
  mfaDisablePasswordRef: RefObject<HTMLInputElement | null>;
  mfaDisableCodeRef: RefObject<HTMLInputElement | null>;
  mfaDisableModalTitle: string;
  mfaDisableModalDescription: string;
  mfaDisableConfirmDisabled: boolean;
  onOpenDisableMfaModal: () => void;
  onCloseDisableMfaModal: () => void;
  onSubmitDisableMfaForm: (event: FormEvent) => Promise<void>;
  onRequestDisableMfaEmailOtp: () => Promise<void>;
  onSwitchDisableMfaMethod: (next: "totp" | "recovery" | "email") => void;
  passwordSaving: boolean;
  passwordCurrent: string;
  setPasswordCurrent: Dispatch<SetStateAction<string>>;
  passwords: { newPassword: string; confirmPassword: string };
  setPasswords: Dispatch<SetStateAction<{ newPassword: string; confirmPassword: string }>>;
  passwordError: string;
  setPasswordError: Dispatch<SetStateAction<string>>;
  passwordFieldErrors: PasswordFieldErrors;
  setPasswordFieldErrors: Dispatch<SetStateAction<PasswordFieldErrors>>;
  showPasswordFields: { current: boolean; next: boolean; confirm: boolean };
  setShowPasswordFields: Dispatch<
    SetStateAction<{ current: boolean; next: boolean; confirm: boolean }>
  >;
  passwordCurrentInputId: string;
  passwordNewInputId: string;
  passwordConfirmInputId: string;
  onChangePassword: (event: FormEvent) => Promise<void>;
}

/** Hiển thị tab Bảo mật tài khoản gồm xác thực 2FA, mã khôi phục, thiết bị đăng nhập và đổi mật khẩu. */
export function AccountSecurityTab({
  profile,
  sessions,
  loading,
  t,
  mfaSetup,
  mfaQrCode,
  mfaCode,
  setMfaCode,
  mfaManualMode,
  mfaSecretCopied,
  mfaStarting,
  mfaConfirming,
  mfaError,
  setMfaError,
  mfaCodeInputId,
  mfaManualToggleRef,
  mfaQrToggleRef,
  onStartMfa,
  onCloseMfaSetupModal,
  onConfirmMfa,
  onCopyMfaSecret,
  onToggleMfaInputMode,
  recoveryCodes,
  setRecoveryCodes,
  recoveryFormOpen,
  setRecoveryFormOpen,
  recoveryPassword,
  setRecoveryPassword,
  recoveryMfaCode,
  setRecoveryMfaCode,
  recoverySaving,
  recoveryError,
  setRecoveryError,
  onRegenerateRecoveryCodes,
  onCopyRecoveryCodes,
  mfaDisableOpen,
  mfaDisableStep,
  mfaDisableMethod,
  mfaDisablePassword,
  setMfaDisablePassword,
  mfaDisableCode,
  setMfaDisableCode,
  mfaDisableEmailOtp,
  mfaDisableResendSeconds,
  mfaDisableSubmitting,
  mfaDisableSendingEmail,
  mfaDisableError,
  setMfaDisableError,
  mfaDisablePasswordInputId,
  mfaDisableCodeInputId,
  mfaDisablePasswordRef,
  mfaDisableCodeRef,
  mfaDisableModalTitle,
  mfaDisableModalDescription,
  mfaDisableConfirmDisabled,
  onOpenDisableMfaModal,
  onCloseDisableMfaModal,
  onSubmitDisableMfaForm,
  onRequestDisableMfaEmailOtp,
  onSwitchDisableMfaMethod,
  passwordSaving,
  passwordCurrent,
  setPasswordCurrent,
  passwords,
  setPasswords,
  passwordError,
  setPasswordError,
  passwordFieldErrors,
  setPasswordFieldErrors,
  showPasswordFields,
  setShowPasswordFields,
  passwordCurrentInputId,
  passwordNewInputId,
  passwordConfirmInputId,
  onChangePassword,
}: AccountSecurityTabProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="size-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 grid place-items-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Xác thực hai bước (2FA)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Bảo vệ tài khoản bằng mã bảo mật 6 số từ Google Authenticator hoặc ứng dụng TOTP.
              </p>
            </div>
          </div>

          {profile.mfaEnabled && (
            <Button onClick={onOpenDisableMfaModal} type="button" variant="danger">
              Tắt xác thực hai bước
            </Button>
          )}
        </div>

        {!profile.mfaEnabled && (
          <div className="mt-5 flex flex-col items-start gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.emailVerifiedAt && profile.email
                ? "Sau khi bật, bạn sẽ nhận 10 mã khôi phục dùng khi mất quyền truy cập ứng dụng xác thực."
                : "Hãy xác minh email trong phần tài khoản trước khi bật xác thực hai bước."}
            </p>
            <Button disabled={loading} loading={mfaStarting} onClick={() => void onStartMfa()} variant="secondary">
              <KeyRound size={15} />
              Kích hoạt xác thực 2 bước ngay
            </Button>
          </div>
        )}

        <Modal
          description="Dùng ứng dụng xác thực để quét mã QR, rồi nhập mã gồm 6 chữ số từ ứng dụng"
          onClose={onCloseMfaSetupModal}
          open={Boolean(mfaSetup)}
          size="sm"
          title="Kết nối ứng dụng xác thực"
        >
          {mfaSetup && (
            <form className="space-y-5" onSubmit={(event) => void onConfirmMfa(event)}>
              {mfaManualMode ? (
                <div className="space-y-3 pt-1">
                  <p
                    className="py-1.5 text-center font-mono text-sm sm:text-[15px] font-bold tracking-[0.06em] text-slate-900 dark:text-slate-100 select-all break-all"
                    data-i18n-skip
                  >
                    {mfaSetup.secret}
                  </p>

                  <div className="flex justify-center">
                    <button
                      className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      onClick={() => void onCopyMfaSecret()}
                      type="button"
                    >
                      {mfaSecretCopied ? (
                        <Check aria-hidden="true" className="text-emerald-600 dark:text-emerald-400" size={15} />
                      ) : (
                        <Copy aria-hidden="true" size={15} />
                      )}
                      <span>{mfaSecretCopied ? "Đã sao chép code" : "Sao chép code"}</span>
                    </button>
                  </div>

                  <button
                    className="w-full rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2.5 text-left text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer focus:outline-none focus-visible:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-500/35"
                    onClick={() => onToggleMfaInputMode(false)}
                    ref={mfaQrToggleRef}
                    type="button"
                  >
                    Hiện mã QR
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex justify-center pt-1">
                    <div className="size-48 sm:size-52 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white p-2.5 shadow-xs grid place-items-center">
                      {mfaQrCode ? (
                        <Image
                          alt="Mã QR TOTP"
                          className="size-full object-contain"
                          height={188}
                          src={mfaQrCode}
                          unoptimized
                          width={188}
                        />
                      ) : (
                        <RefreshCw className="animate-spin text-slate-500" size={24} />
                      )}
                    </div>
                  </div>

                  <div>
                    <button
                      className="inline-flex items-center rounded-md px-1 py-0.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      onClick={() => onToggleMfaInputMode(true)}
                      ref={mfaManualToggleRef}
                      type="button"
                    >
                      Không thể quét? Hãy nhập mã theo cách thủ công
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label
                  className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                  htmlFor={mfaCodeInputId}
                >
                  Mã gồm 6 chữ số
                </label>
                <input
                  aria-invalid={Boolean(mfaError) || undefined}
                  autoComplete="one-time-code"
                  className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 font-mono text-base font-semibold tracking-[0.22em] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25"
                  id={mfaCodeInputId}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => {
                    setMfaCode(event.target.value.replace(/\D/g, ""));
                    if (mfaError) setMfaError("");
                  }}
                  value={mfaCode}
                />
                {mfaError ? (
                  <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                    {mfaError}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <Button
                  disabled={mfaConfirming}
                  onClick={onCloseMfaSetupModal}
                  shape="pill"
                  type="button"
                  variant="secondary"
                >
                  Huỷ
                </Button>
                <Button
                  disabled={!/^\d{6}$/.test(mfaCode) || mfaConfirming}
                  loading={mfaConfirming}
                  shape="pill"
                  type="submit"
                  variant="primary"
                >
                  Xác minh
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {profile.mfaEnabled && (
          <div className="mt-5 space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              <span>Mã khôi phục còn lại:</span>{" "}
              <strong className="tabular-nums text-slate-900 dark:text-slate-100" data-i18n-skip>
                {profile.mfaRecoveryCodesRemaining}/10
              </strong>
            </p>
            {!recoveryFormOpen ? (
              <Button
                onClick={() => {
                  setRecoveryFormOpen(true);
                  setRecoveryError("");
                }}
                variant="secondary"
              >
                <RefreshCw size={15} />
                Tạo lại mã khôi phục
              </Button>
            ) : (
              <form className="max-w-md space-y-4" onSubmit={(e) => void onRegenerateRecoveryCodes(e)}>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nhập mật khẩu hiện tại và mã 6 số từ ứng dụng xác thực để tạo bộ mã khôi phục mới. Các mã cũ sẽ bị vô hiệu hóa.
                </p>
                {profile.hasPassword ? (
                  <Field label="Mật khẩu hiện tại">
                    <input
                      autoComplete="current-password"
                      className={inputClass}
                      maxLength={128}
                      onChange={(e) => {
                        setRecoveryPassword(e.target.value);
                        if (recoveryError) setRecoveryError("");
                      }}
                      required
                      type="password"
                      value={recoveryPassword}
                    />
                  </Field>
                ) : null}
                <Field label="Mã xác thực 6 số">
                  <input
                    autoComplete="one-time-code"
                    className={`${inputClass} text-center font-mono text-lg font-bold tracking-[0.3em]`}
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(e) => {
                      setRecoveryMfaCode(e.target.value.replace(/\D/g, ""));
                      if (recoveryError) setRecoveryError("");
                    }}
                    value={recoveryMfaCode}
                  />
                </Field>
                {recoveryError ? (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                    {recoveryError}
                  </p>
                ) : null}
                <div className="flex gap-2">
                  <Button disabled={!/^\d{6}$/.test(recoveryMfaCode)} loading={recoverySaving} type="submit">
                    Tạo mã mới
                  </Button>
                  <Button
                    onClick={() => {
                      setRecoveryFormOpen(false);
                      setRecoveryPassword("");
                      setRecoveryMfaCode("");
                      setRecoveryError("");
                    }}
                    type="button"
                    variant="ghost"
                  >
                    Hủy
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}

        <Modal
          description="Mỗi mã chỉ dùng được một lần để đăng nhập khi bạn mất thiết bị xác thực. Hãy lưu ở nơi an toàn vì mã sẽ không hiển thị lại."
          onClose={() => setRecoveryCodes(null)}
          open={Boolean(recoveryCodes)}
          size="sm"
          title="Mã khôi phục xác thực hai bước"
        >
          {recoveryCodes ? (
            <div className="space-y-4">
              <ul
                className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100"
                data-i18n-skip
              >
                {recoveryCodes.map((code) => (
                  <li className="text-center tracking-wider" key={code}>
                    {code}
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-end gap-2.5">
                <Button onClick={() => void onCopyRecoveryCodes()} shape="pill" type="button" variant="secondary">
                  <Copy size={15} />
                  Sao chép tất cả
                </Button>
                <Button onClick={() => setRecoveryCodes(null)} shape="pill" type="button" variant="primary">
                  Tôi đã lưu mã
                </Button>
              </div>
            </div>
          ) : null}
        </Modal>

        <Modal
          description={mfaDisableModalDescription}
          onClose={onCloseDisableMfaModal}
          open={mfaDisableOpen}
          size="sm"
          title={mfaDisableModalTitle}
        >
          <form className="space-y-4" onSubmit={(event) => void onSubmitDisableMfaForm(event)}>
            {mfaDisableStep === "password" ? (
              <>
                <div>
                  <label
                    className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                    htmlFor={mfaDisablePasswordInputId}
                  >
                    Mật khẩu hiện tại
                  </label>
                  <input
                    aria-invalid={Boolean(mfaDisableError) || undefined}
                    autoComplete="current-password"
                    className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25 disabled:opacity-60"
                    disabled={mfaDisableSubmitting}
                    id={mfaDisablePasswordInputId}
                    maxLength={128}
                    onChange={(event) => {
                      setMfaDisablePassword(event.target.value);
                      if (mfaDisableError) setMfaDisableError("");
                    }}
                    ref={mfaDisablePasswordRef}
                    type="password"
                    value={mfaDisablePassword}
                  />
                  {mfaDisableError ? (
                    <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                      {mfaDisableError}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <Button
                    disabled={mfaDisableSubmitting}
                    onClick={onCloseDisableMfaModal}
                    shape="pill"
                    type="button"
                    variant="secondary"
                  >
                    Huỷ
                  </Button>
                  <Button
                    disabled={!mfaDisablePassword || mfaDisableSubmitting}
                    loading={mfaDisableSubmitting}
                    shape="pill"
                    type="submit"
                    variant="primary"
                  >
                    Tiếp tục
                  </Button>
                </div>
              </>
            ) : (
              <>
                {mfaDisableMethod === "email" ? (
                  mfaDisableSendingEmail && !mfaDisableEmailOtp ? (
                    <div
                      className="flex items-center gap-2 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200"
                      role="status"
                    >
                      <LoaderCircle className="animate-spin shrink-0" size={15} />
                      <span>Đang gửi mã xác thực tới email của bạn…</span>
                    </div>
                  ) : mfaDisableEmailOtp ? (
                    <div
                      className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200"
                      role="status"
                    >
                      <MailCheck aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" size={15} />
                      <div className="min-w-0 leading-5">
                        <span>Mã xác minh 6 chữ số đã được gửi tới:</span>{" "}
                        <strong className="break-all" data-i18n-skip>
                          {mfaDisableEmailOtp.email}
                        </strong>
                      </div>
                    </div>
                  ) : null
                ) : null}

                <div>
                  <label
                    className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
                    htmlFor={mfaDisableCodeInputId}
                  >
                    {mfaDisableMethod === "recovery"
                      ? "Mã khôi phục"
                      : mfaDisableMethod === "email"
                        ? "Mã xác thực qua email"
                        : "Mã gồm 6 chữ số"}
                  </label>
                  <input
                    aria-invalid={Boolean(mfaDisableError) || undefined}
                    autoComplete={mfaDisableMethod === "recovery" ? "off" : "one-time-code"}
                    className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 font-mono text-base font-semibold tracking-[0.22em] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all focus:border-sky-500 focus:ring-2 focus:ring-sky-500/25 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={mfaDisableSubmitting || (mfaDisableMethod === "email" && !mfaDisableEmailOtp)}
                    id={mfaDisableCodeInputId}
                    inputMode={mfaDisableMethod === "recovery" ? "text" : "numeric"}
                    key={mfaDisableMethod}
                    maxLength={mfaDisableMethod === "recovery" ? 24 : 6}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setMfaDisableCode(
                        mfaDisableMethod === "recovery"
                          ? sanitizeRecoveryCodeInput(raw)
                          : sanitizeOtpInput(raw),
                      );
                      if (mfaDisableError) setMfaDisableError("");
                    }}
                    placeholder={mfaDisableMethod === "recovery" ? "XXXXX-XXXXX" : "000000"}
                    ref={mfaDisableCodeRef}
                    value={mfaDisableCode}
                  />
                  {mfaDisableError ? (
                    <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                      {mfaDisableError}
                    </p>
                  ) : null}
                </div>

                {mfaDisableMethod === "email" ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:text-slate-400 dark:disabled:text-slate-600 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                      disabled={mfaDisableSubmitting || mfaDisableSendingEmail || mfaDisableResendSeconds > 0}
                      onClick={() => void onRequestDisableMfaEmailOtp()}
                      type="button"
                    >
                      <span>{mfaDisableEmailOtp ? "Gửi lại mã" : "Gửi mã về email"}</span>
                      {mfaDisableResendSeconds > 0 ? (
                        <span className="ml-1 tabular-nums" data-i18n-skip>
                          ({mfaDisableResendSeconds}s)
                        </span>
                      ) : null}
                    </button>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        className="font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                        disabled={mfaDisableSubmitting || mfaDisableSendingEmail}
                        onClick={() => onSwitchDisableMfaMethod("totp")}
                        type="button"
                      >
                        Dùng ứng dụng xác thực
                      </button>
                      <button
                        className="font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                        disabled={mfaDisableSubmitting || mfaDisableSendingEmail}
                        onClick={() => onSwitchDisableMfaMethod("recovery")}
                        type="button"
                      >
                        Dùng mã khôi phục
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-start gap-1.5 text-xs">
                    <button
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      disabled={mfaDisableSubmitting}
                      onClick={() =>
                        onSwitchDisableMfaMethod(mfaDisableMethod === "recovery" ? "totp" : "recovery")
                      }
                      type="button"
                    >
                      {mfaDisableMethod === "recovery" ? "Dùng mã từ ứng dụng xác thực" : "Dùng mã khôi phục"}
                    </button>
                    <button
                      className="font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:underline cursor-pointer"
                      disabled={mfaDisableSubmitting || mfaDisableSendingEmail}
                      onClick={() => onSwitchDisableMfaMethod("email")}
                      type="button"
                    >
                      {mfaDisableMethod === "recovery"
                        ? "Quên cả mã khôi phục? Gửi mã về email"
                        : "Quên 2FA và mã khôi phục? Gửi mã về email"}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <Button
                    disabled={mfaDisableSubmitting || mfaDisableSendingEmail}
                    onClick={onCloseDisableMfaModal}
                    shape="pill"
                    type="button"
                    variant="secondary"
                  >
                    Huỷ
                  </Button>
                  <Button
                    disabled={mfaDisableConfirmDisabled}
                    loading={mfaDisableSubmitting}
                    shape="pill"
                    type="submit"
                    variant="danger"
                  >
                    Xác nhận tắt 2FA
                  </Button>
                </div>
              </>
            )}
          </form>
        </Modal>
      </section>

      <Link
        aria-label={`${t("Thiết bị đăng nhập")} (${sessions.length})`}
        className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs transition-colors hover:border-sky-300 dark:hover:border-sky-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        href="/account/sessions"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="size-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 grid place-items-center shrink-0">
            <Laptop size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t("Thiết bị đăng nhập")} ({sessions.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Kiểm tra và quản lý các thiết bị đang đăng nhập vào tài khoản của bạn.
            </p>
          </div>
        </div>

        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl text-slate-400 transition-all group-hover:translate-x-0.5 group-hover:bg-slate-100 dark:group-hover:bg-slate-800 group-hover:text-sky-600 dark:group-hover:text-sky-400"
        >
          <ChevronRight size={20} />
        </span>
      </Link>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs">
        <div className="flex items-start gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="size-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 grid place-items-center shrink-0">
            <KeyRound size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Đổi mật khẩu</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Sau khi đổi mật khẩu, các phiên đăng nhập khác sẽ được đóng để bảo vệ tài khoản.
            </p>
          </div>
        </div>

        <form className="mt-5 space-y-4 max-w-xl" noValidate onSubmit={(e) => void onChangePassword(e)}>
          {profile.hasPassword ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300" htmlFor={passwordCurrentInputId}>
                Mật khẩu hiện tại
              </label>
              <div className="relative mt-1.5">
                <input
                  aria-invalid={Boolean(passwordFieldErrors.current) || undefined}
                  autoComplete="current-password"
                  className={withInputError(`${inputClass} pr-10`, passwordFieldErrors.current)}
                  id={passwordCurrentInputId}
                  maxLength={128}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPasswordCurrent(nextVal);
                    if (passwordError) setPasswordError("");
                    setPasswordFieldErrors((prev) => ({
                      ...prev,
                      current: nextVal ? undefined : prev.current,
                    }));
                  }}
                  required
                  type={showPasswordFields.current ? "text" : "password"}
                  value={passwordCurrent}
                />
                <button
                  aria-label={t(showPasswordFields.current ? "Ẩn mật khẩu hiện tại" : "Hiện mật khẩu hiện tại")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 grid size-7 place-items-center rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  onClick={() => setShowPasswordFields((prev) => ({ ...prev, current: !prev.current }))}
                  type="button"
                >
                  {showPasswordFields.current ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <FieldError message={passwordFieldErrors.current} />
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300" htmlFor={passwordNewInputId}>
              Mật khẩu mới
            </label>
            <div className="relative mt-1.5">
              <input
                aria-invalid={Boolean(passwordFieldErrors.next) || undefined}
                autoComplete="new-password"
                className={withInputError(`${inputClass} pr-10`, passwordFieldErrors.next)}
                id={passwordNewInputId}
                maxLength={128}
                minLength={8}
                onBlur={() =>
                  setPasswordFieldErrors((prev) => ({
                    ...prev,
                    next: passwords.newPassword
                      ? validateStrongPassword(passwords.newPassword) || undefined
                      : undefined,
                  }))
                }
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setPasswords({ ...passwords, newPassword: nextVal });
                  if (passwordError) setPasswordError("");
                  setPasswordFieldErrors((prev) => ({
                    ...prev,
                    next:
                      prev.next || nextVal.length > 0
                        ? validateStrongPassword(nextVal) || undefined
                        : undefined,
                    confirm: passwords.confirmPassword
                      ? validateConfirmPassword(nextVal, passwords.confirmPassword) || undefined
                      : prev.confirm,
                  }));
                }}
                required
                type={showPasswordFields.next ? "text" : "password"}
                value={passwords.newPassword}
              />
              <button
                aria-label={t(showPasswordFields.next ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới")}
                className="absolute right-2 top-1/2 -translate-y-1/2 grid size-7 place-items-center rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                onClick={() => setShowPasswordFields((prev) => ({ ...prev, next: !prev.next }))}
                type="button"
              >
                {showPasswordFields.next ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <FieldError message={passwordFieldErrors.next} />
            <span className="mt-1 block text-[11px] text-slate-600 dark:text-slate-400">
              Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300" htmlFor={passwordConfirmInputId}>
              Nhập lại mật khẩu mới
            </label>
            <div className="relative mt-1.5">
              <input
                aria-invalid={Boolean(passwordFieldErrors.confirm) || undefined}
                autoComplete="new-password"
                className={withInputError(`${inputClass} pr-10`, passwordFieldErrors.confirm)}
                id={passwordConfirmInputId}
                maxLength={128}
                minLength={8}
                onBlur={() =>
                  setPasswordFieldErrors((prev) => ({
                    ...prev,
                    confirm: passwords.confirmPassword
                      ? validateConfirmPassword(passwords.newPassword, passwords.confirmPassword) || undefined
                      : undefined,
                  }))
                }
                onChange={(e) => {
                  const nextConfirm = e.target.value;
                  setPasswords({ ...passwords, confirmPassword: nextConfirm });
                  if (passwordError) setPasswordError("");
                  setPasswordFieldErrors((prev) => ({
                    ...prev,
                    confirm:
                      prev.confirm || nextConfirm.length > 0
                        ? validateConfirmPassword(passwords.newPassword, nextConfirm) || undefined
                        : undefined,
                  }));
                }}
                required
                type={showPasswordFields.confirm ? "text" : "password"}
                value={passwords.confirmPassword}
              />
              <button
                aria-label={t(showPasswordFields.confirm ? "Ẩn mật khẩu xác nhận" : "Hiện mật khẩu xác nhận")}
                className="absolute right-2 top-1/2 -translate-y-1/2 grid size-7 place-items-center rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                onClick={() => setShowPasswordFields((prev) => ({ ...prev, confirm: !prev.confirm }))}
                type="button"
              >
                {showPasswordFields.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <FieldError message={passwordFieldErrors.confirm} />
          </div>

          {passwordError ? (
            <p
              className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-400"
              role="alert"
            >
              {passwordError}
            </p>
          ) : null}

          <div className="pt-1">
            <Button
              disabled={
                passwordSaving ||
                (profile.hasPassword && !passwordCurrent) ||
                !passwords.newPassword ||
                !passwords.confirmPassword
              }
              loading={passwordSaving}
              type="submit"
            >
              <ShieldCheck size={16} />
              Xác nhận đổi mật khẩu
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
