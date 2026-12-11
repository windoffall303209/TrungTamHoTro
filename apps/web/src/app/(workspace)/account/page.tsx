"use client";

import { FormEvent, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader } from "@/shared/ui/page-header";
import { Button } from "@/shared/ui/ui";
import { ApiError, apiRequest } from "@/lib/api-client";
import type { AccountProfile, AccountSession } from "@/lib/app-types";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import {
  normalizeFullName,
  normalizePhone,
  sanitizeEmailInput,
  validateConfirmPassword,
  validateFullName,
  validatePhone,
  validateStrongPassword,
} from "@wind-of-fall/contracts";
import { AccountProfileTab, type AccountProfileErrors } from "@/features/account/account-profile-tab";
import { AccountSecurityTab, type PasswordFieldErrors } from "@/features/account/account-security-tab";
import { AccountEmailModal } from "@/features/account/account-email-modal";

const emptyProfile: AccountProfile = {
  id: "",
  username: "",
  displayName: "",
  email: null,
  phone: "",
  timezone: "Asia/Bangkok",
  locale: "vi-VN",
  avatarUrl: null,
  status: "ACTIVE",
  emailVerifiedAt: null,
  mfaEnabled: false,
  mfaRecoveryCodesRemaining: 0,
  hasPassword: true,
  createdAt: "",
};

/** Chuẩn hóa và kiểm tra định dạng cơ bản của địa chỉ email trước khi gửi yêu cầu OTP. */
function parseValidEmail(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/** Nội dung chính của trang tài khoản, hỗ trợ tách riêng 2 tab: Thông tin cá nhân và Bảo mật. */
function AccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "security" ? "security" : "profile";
  const [activeTab, setActiveTab] = useState<"profile" | "security">(initialTab);
  const [mfaNeedsEmailNotice, setMfaNeedsEmailNotice] = useState(false);

  const { notify, refreshSession } = useApp();
  const { t, formatDateTime } = useI18n();

  const [profile, setProfile] = useState<AccountProfile>(emptyProfile);
  const [profileErrors, setProfileErrors] = useState<AccountProfileErrors>({});
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Hộp thoại đổi email theo 3 bước: Mật khẩu hiện tại -> Email mới -> Mã xác thực.
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailModalStep, setEmailModalStep] = useState<"password" | "email" | "otp">("password");
  const [emailDraft, setEmailDraft] = useState("");
  const [emailOtp, setEmailOtp] = useState<{ challengeId: string; email: string } | null>(null);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailVerifyingPassword, setEmailVerifyingPassword] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailConfirming, setEmailConfirming] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailResendAt, setEmailResendAt] = useState(0);
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [emailMfaCode, setEmailMfaCode] = useState("");
  const emailPasswordInputId = useId();
  const emailMfaInputId = useId();
  const emailInputId = useId();
  const newEmailInputId = useId();
  const emailOtpInputId = useId();
  const emailPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const emailDraftInputRef = useRef<HTMLInputElement | null>(null);
  const emailOtpInputRef = useRef<HTMLInputElement | null>(null);
  const emailSectionRef = useRef<HTMLDivElement | null>(null);
  const loadRequestId = useRef(0);

  // Trạng thái ảnh đại diện.
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");

  // Trạng thái đổi mật khẩu trực tiếp (không cần OTP email).
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordCurrent, setPasswordCurrent] = useState("");
  const [passwords, setPasswords] = useState({ newPassword: "", confirmPassword: "" });
  const [passwordError, setPasswordError] = useState("");
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<PasswordFieldErrors>({});
  const [showPasswordFields, setShowPasswordFields] = useState({ current: false, next: false, confirm: false });
  const passwordCurrentInputId = useId();
  const passwordNewInputId = useId();
  const passwordConfirmInputId = useId();

  // Trạng thái bật/tắt 2FA và mã khôi phục.
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaQrCode, setMfaQrCode] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaManualMode, setMfaManualMode] = useState(false);
  const [mfaSecretCopied, setMfaSecretCopied] = useState(false);
  const [mfaStarting, setMfaStarting] = useState(false);
  const [mfaConfirming, setMfaConfirming] = useState(false);
  const [mfaError, setMfaError] = useState("");
  const mfaCodeInputId = useId();
  const mfaCopiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mfaManualToggleRef = useRef<HTMLButtonElement | null>(null);
  const mfaQrToggleRef = useRef<HTMLButtonElement | null>(null);

  // Hộp thoại nổi tắt 2FA từng bước: Mật khẩu hiện tại -> Xác nhận bằng 2FA / mã khôi phục / OTP email.
  const [mfaDisableOpen, setMfaDisableOpen] = useState(false);
  const [mfaDisableStep, setMfaDisableStep] = useState<"password" | "verify">("password");
  const [mfaDisableMethod, setMfaDisableMethod] = useState<"totp" | "recovery" | "email">("totp");
  const [mfaDisablePassword, setMfaDisablePassword] = useState("");
  const [mfaDisableChallenge, setMfaDisableChallenge] = useState("");
  const [mfaDisableCode, setMfaDisableCode] = useState("");
  const [mfaDisableEmailOtp, setMfaDisableEmailOtp] = useState<{ challengeId: string; email: string } | null>(null);
  const [mfaDisableResendAt, setMfaDisableResendAt] = useState(0);
  const [mfaDisableSubmitting, setMfaDisableSubmitting] = useState(false);
  const [mfaDisableSendingEmail, setMfaDisableSendingEmail] = useState(false);
  const [mfaDisableError, setMfaDisableError] = useState("");
  const mfaDisablePasswordInputId = useId();
  const mfaDisableCodeInputId = useId();
  const mfaDisablePasswordRef = useRef<HTMLInputElement | null>(null);
  const mfaDisableCodeRef = useRef<HTMLInputElement | null>(null);

  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [recoveryFormOpen, setRecoveryFormOpen] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [recoveryMfaCode, setRecoveryMfaCode] = useState("");
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [clock, setClock] = useState(0);

  // Đồng bộ tab từ URL param khi URL thay đổi.
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "security") {
      setActiveTab("security");
    } else if (tabParam === "profile") {
      setActiveTab("profile");
    }
  }, [searchParams]);

  /** Nạp song song hồ sơ và phiên đăng nhập để đồng bộ toàn bộ màn hình tài khoản. */
  const load = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    try {
      const [profileData, sessionData] = await Promise.all([
        apiRequest<AccountProfile>("/account/profile"),
        apiRequest<AccountSession[]>("/account/sessions"),
      ]);
      if (requestId !== loadRequestId.current) return;
      setProfile(profileData);
      setSessions(sessionData);
      setEmailModalOpen(false);
      setEmailModalStep(profileData.hasPassword ? "password" : "email");
      setEmailDraft("");
      setEmailOtp(null);
      setEmailOtpCode("");
      setEmailError("");
      setEmailCurrentPassword("");
      setEmailMfaCode("");
    } catch (error) {
      if (requestId === loadRequestId.current) notify(error instanceof Error ? error.message : "Không thể tải thông tin tài khoản.", "error");
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    window.queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; loadRequestId.current += 1; };
  }, [load]);

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => () => {
    if (mfaCopiedTimer.current !== null) clearTimeout(mfaCopiedTimer.current);
  }, []);

  useEffect(() => {
    if (!mfaSetup) return;
    let active = true;
    QRCode.toDataURL(mfaSetup.otpauthUri, {
      width: 232,
      margin: 1,
      color: { dark: "#111827", light: "#ffffff" },
      errorCorrectionLevel: "M",
    })
      .then((value) => {
        if (active) setMfaQrCode(value);
      })
      .catch(() => {
        if (active) notify("Không thể tạo mã QR. Bạn vẫn có thể nhập khóa thiết lập thủ công.", "error");
      });
    return () => {
      active = false;
    };
  }, [mfaSetup, notify]);

  useEffect(() => {
    const target = Math.max(emailResendAt, mfaDisableResendAt);
    if (target <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setClock(current);
      if (current >= target) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailResendAt, mfaDisableResendAt]);

  const emailResendSeconds = Math.max(0, Math.ceil((emailResendAt - clock) / 1000));
  const mfaDisableResendSeconds = Math.max(0, Math.ceil((mfaDisableResendAt - clock) / 1000));

  /** Chuyển tab hiển thị và đồng bộ tham số URL để trạng thái tab luôn nhất quán. */
  function switchTab(nextTab: "profile" | "security") {
    setActiveTab(nextTab);
    router.replace(`/account?tab=${nextTab}`, { scroll: false });
  }

  /** Thông báo yêu cầu xác minh email và chuyển người dùng sang tab Thông tin cá nhân để tự xác minh. */
  function redirectToEmailVerificationForMfa() {
    setMfaNeedsEmailNotice(true);
    notify("Vui lòng xác minh email trong phần Thông tin cá nhân trước khi bật xác thực hai bước.", "error");
    switchTab("profile");
    window.requestAnimationFrame(() => {
      emailSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    });
  }

  /** Mở hộp thoại nổi đổi email từ bước xác nhận mật khẩu hiện tại (hoặc bước nhập email nếu không có mật khẩu). */
  function openEmailModal() {
    const firstStep = profile.hasPassword ? "password" : "email";
    setEmailModalStep(firstStep);
    setEmailDraft(profile.email && !profile.emailVerifiedAt ? profile.email : "");
    setEmailOtp(null);
    setEmailOtpCode("");
    setEmailError("");
    setEmailCurrentPassword("");
    setEmailMfaCode("");
    setEmailModalOpen(true);
    window.requestAnimationFrame(() => {
      if (firstStep === "password") emailPasswordInputRef.current?.focus();
      else emailDraftInputRef.current?.focus();
    });
  }

  /** Đóng hộp thoại đổi email và xóa toàn bộ dữ liệu nhập tạm thời bên trong. */
  function closeEmailModal() {
    if (emailVerifyingPassword || emailSending || emailConfirming) return;
    setEmailModalOpen(false);
    setEmailModalStep(profile.hasPassword ? "password" : "email");
    setEmailDraft("");
    setEmailOtp(null);
    setEmailOtpCode("");
    setEmailError("");
    setEmailCurrentPassword("");
    setEmailMfaCode("");
  }

  /** Cập nhật email đang nhập trong hộp thoại, tự lọc ký tự không hợp lệ và xóa thông báo lỗi nếu người dùng sửa lại. */
  function handleEmailDraftChange(nextValue: string) {
    setEmailDraft(sanitizeEmailInput(nextValue));
    if (emailError) setEmailError("");
  }

  /** Quay lại bước nhập email mới từ màn hình xác minh mã OTP để chỉnh sửa địa chỉ nhận mã. */
  function backToEmailStep() {
    if (emailSending || emailConfirming) return;
    if (emailOtp?.email) setEmailDraft(emailOtp.email);
    setEmailOtp(null);
    setEmailOtpCode("");
    setEmailError("");
    setEmailModalStep("email");
    window.requestAnimationFrame(() => {
      emailDraftInputRef.current?.focus();
    });
  }

  /** Kiểm tra mật khẩu hiện tại ở bước 1 hộp thoại đổi email trước khi mở giao diện nhập email mới. */
  async function verifyEmailPasswordStep() {
    if (!emailCurrentPassword) {
      setEmailError("Vui lòng nhập mật khẩu hiện tại.");
      emailPasswordInputRef.current?.focus();
      return;
    }
    if (emailVerifyingPassword) return;
    setEmailError("");
    setEmailVerifyingPassword(true);
    try {
      await apiRequest<{ verified: true }>("/account/email/verify-password", {
        method: "POST",
        preserveSessionOnUnauthorized: true,
        body: JSON.stringify({ currentPassword: emailCurrentPassword }),
      });
      setEmailModalStep("email");
      window.requestAnimationFrame(() => {
        emailDraftInputRef.current?.focus();
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Mật khẩu hiện tại không chính xác.";
      setEmailError(message);
      notify(message, "error");
      window.requestAnimationFrame(() => {
        emailPasswordInputRef.current?.focus();
      });
    } finally {
      setEmailVerifyingPassword(false);
    }
  }

  /** Gửi hoặc gửi lại mã OTP 6 chữ số tới địa chỉ email mới người dùng đã chọn. */
  async function requestEmailChangeOtp() {
    const normalized = parseValidEmail(emailOtp?.email ?? emailDraft);
    if (!normalized) {
      setEmailError("Email mới không đúng định dạng.");
      emailDraftInputRef.current?.focus();
      return;
    }
    if (profile.email && profile.emailVerifiedAt && normalized === profile.email.toLowerCase()) {
      setEmailError("Email mới phải khác email hiện tại của tài khoản.");
      emailDraftInputRef.current?.focus();
      return;
    }
    if (profile.hasPassword && !emailCurrentPassword) {
      setEmailError("Vui lòng nhập mật khẩu hiện tại.");
      setEmailModalStep("password");
      return;
    }
    if (emailSending || emailConfirming || emailResendSeconds > 0) return;

    setEmailError("");
    setEmailSending(true);
    try {
      const challenge = await apiRequest<{ challengeId: string; email: string; resendAfterSeconds?: number }>(
        "/account/email/otp",
        {
          method: "POST",
          preserveSessionOnUnauthorized: true,
          body: JSON.stringify({ email: normalized, currentPassword: emailCurrentPassword || undefined }),
        },
      );
      const now = Date.now();
      setClock(now);
      setEmailDraft(challenge.email);
      setEmailOtp({ challengeId: challenge.challengeId, email: challenge.email });
      setEmailOtpCode("");
      setEmailModalStep("otp");
      setEmailResendAt(now + (challenge.resendAfterSeconds ?? 60) * 1000);
      notify("Mã xác minh OTP đã được gửi đến email mới của bạn.");
      window.requestAnimationFrame(() => {
        emailOtpInputRef.current?.focus();
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể gửi mã xác minh.";
      setEmailError(message);
      notify(message, "error");
    } finally {
      setEmailSending(false);
    }
  }

  /** Điều phối nút tiếp tục/xác nhận theo từng bước của hộp thoại đổi email: Mật khẩu -> Email mới -> Mã xác thực. */
  async function submitEmailModalForm(event: FormEvent) {
    event.preventDefault();
    if (emailModalStep === "password") {
      await verifyEmailPasswordStep();
      return;
    }
    if (emailModalStep === "email") {
      await requestEmailChangeOtp();
      return;
    }
    if (!emailOtp) {
      await requestEmailChangeOtp();
      return;
    }
    if (!/^\d{6}$/.test(emailOtpCode) || (profile.mfaEnabled && !/^\d{6}$/.test(emailMfaCode))) {
      setEmailError("Vui lòng nhập đủ 6 chữ số xác minh.");
      emailOtpInputRef.current?.focus();
      return;
    }

    setEmailError("");
    setEmailConfirming(true);
    try {
      const updated = await apiRequest<AccountProfile>("/account/email", {
        method: "PATCH",
        preserveSessionOnUnauthorized: true,
        body: JSON.stringify({
          challengeId: emailOtp.challengeId,
          email: emailOtp.email,
          code: emailOtpCode,
          currentPassword: emailCurrentPassword || undefined,
          mfaCode: profile.mfaEnabled ? emailMfaCode : undefined,
        }),
      });
      setProfile(updated);
      setMfaNeedsEmailNotice(false);
      setEmailResendAt(0);
      setEmailModalOpen(false);
      setEmailModalStep(updated.hasPassword ? "password" : "email");
      setEmailDraft("");
      setEmailOtp(null);
      setEmailOtpCode("");
      setEmailCurrentPassword("");
      setEmailMfaCode("");
      await refreshSession();
      notify("Đã xác minh và cập nhật địa chỉ email mới.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể xác minh địa chỉ email mới.";
      setEmailError(message);
      notify(message, "error");
    } finally {
      setEmailConfirming(false);
    }
  }

  /** Kiểm tra và lưu thông tin hồ sơ cá nhân cơ bản (họ tên và số điện thoại). */
  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    const cleanedName = normalizeFullName(profile.displayName);
    const cleanedPhone = normalizePhone(profile.phone);
    const nextErrors: AccountProfileErrors = {
      displayName: validateFullName(cleanedName) || undefined,
      phone: validatePhone(cleanedPhone) || undefined,
    };
    setProfileErrors(nextErrors);
    if (nextErrors.displayName || nextErrors.phone) {
      return;
    }

    setSaving(true);
    try {
      const updated = await apiRequest<AccountProfile>("/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          displayName: cleanedName,
          phone: cleanedPhone,
        }),
      });
      setProfile(updated);
      setProfileErrors({});
      await refreshSession();
      notify("Đã cập nhật thông tin cá nhân thành công.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể cập nhật hồ sơ.", "error");
    } finally {
      setSaving(false);
    }
  }

  /** Chọn ảnh từ máy tính cá nhân để chuẩn bị đổi avatar. */
  function selectAvatar(file: File | null) {
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  /** Lưu ảnh avatar mới lên hệ thống. */
  async function saveAvatar() {
    if (!avatarFile) return;
    setAvatarSaving(true);
    try {
      const formData = new FormData();
      formData.append("file", avatarFile);
      const result = await apiRequest<{ avatarUrl: string }>("/account/avatar", {
        method: "POST",
        body: formData,
      });
      setProfile((prev) => ({ ...prev, avatarUrl: result.avatarUrl }));
      setAvatarFile(null);
      setAvatarPreview("");
      await refreshSession();
      notify("Đã cập nhật ảnh đại diện mới.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể tải lên ảnh đại diện.", "error");
    } finally {
      setAvatarSaving(false);
    }
  }

  /** Xóa ảnh avatar hiện tại. */
  async function removeAvatar() {
    setAvatarSaving(true);
    try {
      await apiRequest("/account/avatar", { method: "DELETE" });
      setProfile((prev) => ({ ...prev, avatarUrl: null }));
      setAvatarFile(null);
      setAvatarPreview("");
      await refreshSession();
      notify("Đã xóa ảnh đại diện.", "info");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể xóa ảnh đại diện.", "error");
    } finally {
      setAvatarSaving(false);
    }
  }

  /** Kiểm tra mật khẩu hiện tại, mật khẩu mới và xác nhận mật khẩu rồi cập nhật trực tiếp không cần OTP email. */
  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError("");
    const fieldErrors: PasswordFieldErrors = {
      current: profile.hasPassword && !passwordCurrent ? "Vui lòng nhập mật khẩu hiện tại." : undefined,
      next: validateStrongPassword(passwords.newPassword) || undefined,
      confirm: validateConfirmPassword(passwords.newPassword, passwords.confirmPassword) || undefined,
    };
    setPasswordFieldErrors(fieldErrors);
    if (fieldErrors.current || fieldErrors.next || fieldErrors.confirm) {
      return;
    }
    setPasswordSaving(true);
    try {
      await apiRequest("/account/password", {
        method: "PATCH",
        preserveSessionOnUnauthorized: true,
        body: JSON.stringify({
          newPassword: passwords.newPassword,
          currentPassword: passwordCurrent || undefined,
        }),
      });
      setPasswords({ newPassword: "", confirmPassword: "" });
      setPasswordCurrent("");
      setPasswordError("");
      setPasswordFieldErrors({});
      setShowPasswordFields({ current: false, next: false, confirm: false });
      setSessions((prev) => prev.filter((item) => item.current));
      notify("Đổi mật khẩu thành công. Các phiên khác đã được đóng.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể đổi mật khẩu.";
      setPasswordError(message);
      notify(message, "error");
    } finally {
      setPasswordSaving(false);
    }
  }

  /** Đóng hộp thoại kết nối ứng dụng xác thực và đặt lại dữ liệu thiết lập tạm thời. */
  function closeMfaSetupModal() {
    if (mfaConfirming) return;
    if (mfaCopiedTimer.current !== null) {
      clearTimeout(mfaCopiedTimer.current);
      mfaCopiedTimer.current = null;
    }
    setMfaSetup(null);
    setMfaQrCode("");
    setMfaCode("");
    setMfaManualMode(false);
    setMfaSecretCopied(false);
    setMfaError("");
  }

  /** Bắt đầu thiết lập TOTP; nếu email chưa xác minh thì thông báo và chuyển hướng sang phần Thông tin cá nhân. */
  async function startMfa() {
    if (mfaStarting) return;
    if (!profile.email || !profile.emailVerifiedAt) {
      redirectToEmailVerificationForMfa();
      return;
    }
    setMfaStarting(true);
    setMfaError("");
    setMfaManualMode(false);
    setMfaSecretCopied(false);
    setMfaQrCode("");
    try {
      const setup = await apiRequest<{ secret: string; otpauthUri: string }>("/account/mfa/setup", { method: "POST", body: "{}" });
      setMfaSetup(setup);
      setMfaCode("");
    } catch (error) {
      if (
        error instanceof ApiError
        && typeof error.details === "object"
        && error.details !== null
        && (error.details as Record<string, unknown>).code === "EMAIL_VERIFICATION_REQUIRED"
      ) {
        redirectToEmailVerificationForMfa();
        return;
      }
      notify(error instanceof Error ? error.message : "Không thể khởi tạo MFA.", "error");
    } finally {
      setMfaStarting(false);
    }
  }

  /** Chuyển đổi giữa chế độ quét mã QR và nhập khóa bí mật thủ công. */
  function toggleMfaInputMode(manual: boolean) {
    setMfaManualMode(manual);
    window.requestAnimationFrame(() => {
      if (manual) mfaQrToggleRef.current?.focus();
      else mfaManualToggleRef.current?.focus();
    });
  }

  /** Sao chép khóa thiết lập 2FA vào clipboard và hiển thị phản hồi xác nhận. */
  async function copyMfaSecret() {
    if (!mfaSetup?.secret) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(mfaSetup.secret);
      } else {
        const helper = document.createElement("textarea");
        helper.value = mfaSetup.secret;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const copied = document.execCommand("copy");
        helper.remove();
        if (!copied) throw new Error("Copy command rejected");
      }
      setMfaSecretCopied(true);
      if (mfaCopiedTimer.current !== null) clearTimeout(mfaCopiedTimer.current);
      mfaCopiedTimer.current = setTimeout(() => {
        mfaCopiedTimer.current = null;
        setMfaSecretCopied(false);
      }, 2000);
    } catch {
      notify("Không thể sao chép mã thiết lập. Vui lòng bôi đen và sao chép thủ công.", "error");
    }
  }

  /** Xác minh mã TOTP 6 chữ số và kích hoạt xác thực hai bước cho tài khoản. */
  async function confirmMfa(event?: FormEvent) {
    event?.preventDefault();
    const normalizedCode = mfaCode.replace(/\D/g, "").trim();
    if (!/^\d{6}$/.test(normalizedCode)) {
      setMfaError("Mã xác thực phải gồm đúng 6 chữ số.");
      return;
    }
    if (mfaConfirming) return;
    setMfaConfirming(true);
    setMfaError("");
    try {
      const enabled = await apiRequest<{ enabled: true; recoveryCodes?: string[] }>("/account/mfa/confirm", {
        method: "POST",
        preserveSessionOnUnauthorized: true,
        body: JSON.stringify({ code: normalizedCode }),
      });
      if (enabled.recoveryCodes?.length) setRecoveryCodes(enabled.recoveryCodes);
      if (mfaCopiedTimer.current !== null) {
        clearTimeout(mfaCopiedTimer.current);
        mfaCopiedTimer.current = null;
      }
      setMfaSetup(null);
      setMfaQrCode("");
      setMfaCode("");
      setMfaManualMode(false);
      setMfaSecretCopied(false);
      await load();
      notify("Đã bật xác thực hai bước.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể bật MFA.";
      setMfaError(message);
      notify(message, "error");
    } finally {
      setMfaConfirming(false);
    }
  }

  /** Mở hộp thoại nổi tắt 2FA theo từng bước (bắt đầu từ bước nhập mật khẩu hiện tại). */
  function openDisableMfaModal() {
    setMfaDisablePassword("");
    setMfaDisableChallenge("");
    setMfaDisableCode("");
    setMfaDisableEmailOtp(null);
    setMfaDisableMethod("totp");
    setMfaDisableError("");
    setMfaDisableResendAt(0);
    if (!profile.hasPassword) {
      setMfaDisableStep("verify");
      setMfaDisableOpen(true);
      void startDisableMfaWithoutPassword();
      return;
    }
    setMfaDisableStep("password");
    setMfaDisableOpen(true);
    window.requestAnimationFrame(() => {
      mfaDisablePasswordRef.current?.focus();
    });
  }

  /** Khởi tạo phiên tắt 2FA ngay cho tài khoản chưa đặt mật khẩu cục bộ. */
  async function startDisableMfaWithoutPassword() {
    setMfaDisableSubmitting(true);
    try {
      const result = await apiRequest<{ challengeToken: string; expiresInSeconds: number }>(
        "/account/mfa/disable-challenge",
        { method: "POST", preserveSessionOnUnauthorized: true, body: JSON.stringify({}) },
      );
      setMfaDisableChallenge(result.challengeToken);
      window.requestAnimationFrame(() => {
        mfaDisableCodeRef.current?.focus();
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể xác minh danh tính.";
      setMfaDisableError(message);
      notify(message, "error");
    } finally {
      setMfaDisableSubmitting(false);
    }
  }

  /** Đóng hộp thoại nổi tắt 2FA và xóa toàn bộ dữ liệu tạm thời. */
  function closeDisableMfaModal() {
    if (mfaDisableSubmitting || mfaDisableSendingEmail) return;
    setMfaDisableOpen(false);
    setMfaDisableStep("password");
    setMfaDisableMethod("totp");
    setMfaDisablePassword("");
    setMfaDisableChallenge("");
    setMfaDisableCode("");
    setMfaDisableEmailOtp(null);
    setMfaDisableError("");
    setMfaDisableResendAt(0);
  }

  /** Gửi hoặc gửi lại mã OTP 6 chữ số về email đã xác minh trong hộp thoại tắt 2FA. */
  async function requestDisableMfaEmailOtp() {
    if (!mfaDisableChallenge || mfaDisableSendingEmail || mfaDisableResendSeconds > 0) return;
    setMfaDisableError("");
    setMfaDisableSendingEmail(true);
    try {
      const challenge = await apiRequest<{ challengeId: string; email: string; resendAfterSeconds?: number }>(
        "/account/mfa/disable/email-otp",
        {
          method: "POST",
          preserveSessionOnUnauthorized: true,
          body: JSON.stringify({ challengeToken: mfaDisableChallenge }),
        },
      );
      const now = Date.now();
      setClock(now);
      setMfaDisableEmailOtp({ challengeId: challenge.challengeId, email: challenge.email });
      setMfaDisableResendAt(now + (challenge.resendAfterSeconds ?? 60) * 1000);
      setMfaDisableCode("");
      notify("Mã xác thực đã được gửi tới email của bạn.");
      window.requestAnimationFrame(() => {
        mfaDisableCodeRef.current?.focus();
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể gửi mã xác thực về email.";
      setMfaDisableError(message);
      notify(message, "error");
    } finally {
      setMfaDisableSendingEmail(false);
    }
  }

  /** Chuyển đổi phương thức xác minh ở bước 2 tắt 2FA giữa ứng dụng 2FA, mã khôi phục và OTP email. */
  function switchDisableMfaMethod(next: "totp" | "recovery" | "email") {
    setMfaDisableMethod(next);
    setMfaDisableCode("");
    setMfaDisableError("");
    if (next === "email" && !mfaDisableEmailOtp) {
      void requestDisableMfaEmailOtp();
    } else {
      window.requestAnimationFrame(() => {
        mfaDisableCodeRef.current?.focus();
      });
    }
  }

  /** Xác minh mật khẩu hiện tại ở bước 1 của hộp thoại tắt 2FA để lấy challengeToken bước 2. */
  async function startDisableMfa() {
    if (!mfaDisablePassword) {
      setMfaDisableError("Vui lòng nhập mật khẩu hiện tại.");
      mfaDisablePasswordRef.current?.focus();
      return;
    }
    if (mfaDisableSubmitting) return;
    setMfaDisableError("");
    setMfaDisableSubmitting(true);
    try {
      const result = await apiRequest<{ challengeToken: string; expiresInSeconds: number }>(
        "/account/mfa/disable-challenge",
        {
          method: "POST",
          preserveSessionOnUnauthorized: true,
          body: JSON.stringify({ password: mfaDisablePassword }),
        },
      );
      setMfaDisableChallenge(result.challengeToken);
      setMfaDisablePassword("");
      setMfaDisableCode("");
      setMfaDisableEmailOtp(null);
      setMfaDisableMethod("totp");
      setMfaDisableStep("verify");
      window.requestAnimationFrame(() => {
        mfaDisableCodeRef.current?.focus();
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể xác minh danh tính.";
      setMfaDisableError(message);
      notify(message, "error");
      window.requestAnimationFrame(() => {
        mfaDisablePasswordRef.current?.focus();
      });
    } finally {
      setMfaDisableSubmitting(false);
    }
  }

  /** Gửi bước hiện tại trong hộp thoại tắt 2FA: kiểm tra mật khẩu hoặc xác nhận tắt 2FA. */
  async function submitDisableMfaForm(event: FormEvent) {
    event.preventDefault();
    if (mfaDisableStep === "password") {
      await startDisableMfa();
      return;
    }
    if (mfaDisableMethod === "email" && !mfaDisableEmailOtp) {
      await requestDisableMfaEmailOtp();
      return;
    }
    if (mfaDisableSubmitting) return;

    const payload = mfaDisableMethod === "recovery"
      ? { challengeToken: mfaDisableChallenge, recoveryCode: mfaDisableCode.trim() }
      : mfaDisableMethod === "email"
        ? { challengeToken: mfaDisableChallenge, challengeId: mfaDisableEmailOtp?.challengeId, code: mfaDisableCode }
        : { challengeToken: mfaDisableChallenge, code: mfaDisableCode };

    setMfaDisableError("");
    setMfaDisableSubmitting(true);
    try {
      await apiRequest("/account/mfa", {
        method: "DELETE",
        preserveSessionOnUnauthorized: true,
        body: JSON.stringify(payload),
      });
      setMfaDisableOpen(false);
      setMfaDisableStep("password");
      setMfaDisableMethod("totp");
      setMfaDisableChallenge("");
      setMfaDisableCode("");
      setMfaDisableEmailOtp(null);
      setMfaDisableResendAt(0);
      await load();
      notify("Đã tắt xác thực hai bước.", "info");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể tắt MFA.";
      setMfaDisableError(message);
      notify(message, "error");
      window.requestAnimationFrame(() => {
        mfaDisableCodeRef.current?.focus();
      });
    } finally {
      setMfaDisableSubmitting(false);
    }
  }

  /** Xác thực lại bằng mật khẩu và TOTP để thay toàn bộ mã khôi phục cũ bằng bộ mã mới. */
  async function regenerateRecoveryCodes(event: FormEvent) {
    event.preventDefault();
    if (recoverySaving) return;
    setRecoveryError("");
    setRecoverySaving(true);
    try {
      const result = await apiRequest<{ recoveryCodes: string[] }>("/account/mfa/recovery-codes", {
        method: "POST",
        preserveSessionOnUnauthorized: true,
        body: JSON.stringify({ currentPassword: recoveryPassword || undefined, mfaCode: recoveryMfaCode }),
      });
      setRecoveryCodes(result.recoveryCodes);
      setRecoveryFormOpen(false);
      setRecoveryPassword("");
      setRecoveryMfaCode("");
      await load();
      notify("Đã tạo bộ mã khôi phục mới.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể tạo lại mã khôi phục.";
      setRecoveryError(message);
      notify(message, "error");
    } finally {
      setRecoverySaving(false);
    }
  }

  /** Sao chép toàn bộ mã khôi phục vừa phát, mỗi mã một dòng, để người dùng lưu vào trình quản lý mật khẩu. */
  async function copyRecoveryCodes() {
    if (!recoveryCodes?.length) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      notify("Đã sao chép mã khôi phục.", "success");
    } catch {
      notify("Không thể sao chép mã khôi phục.", "error");
    }
  }

  const emailModalTitle =
    emailModalStep === "password"
      ? "Xác nhận mật khẩu"
      : emailModalStep === "email"
        ? "Thay đổi địa chỉ email"
        : "Xác minh địa chỉ email mới";
  const emailModalDescription =
    emailModalStep === "password"
      ? "Nhập mật khẩu hiện tại để tiếp tục thay đổi địa chỉ email"
      : emailModalStep === "email"
        ? "Nhập địa chỉ email mới để nhận mã xác minh gồm 6 chữ số"
        : "Nhập mã xác minh gồm 6 chữ số đã được gửi tới email mới";

  const mfaDisableModalTitle =
    mfaDisableStep === "password" ? "Tắt xác thực hai bước" : "Xác nhận tắt xác thực hai bước";
  const mfaDisableModalDescription =
    mfaDisableStep === "password"
      ? "Nhập mật khẩu hiện tại để tiếp tục tắt xác thực hai bước"
      : mfaDisableMethod === "recovery"
        ? "Nhập một mã khôi phục bạn đã lưu để xác nhận tắt xác thực hai bước"
        : mfaDisableMethod === "email"
          ? "Nhập mã xác thực gồm 6 chữ số đã được gửi tới email đã xác minh của bạn"
          : "Nhập mã gồm 6 chữ số từ ứng dụng xác thực để hoàn tất tắt 2FA";

  const mfaDisableConfirmDisabled =
    mfaDisableSubmitting
    || mfaDisableSendingEmail
    || !mfaDisableChallenge
    || (mfaDisableMethod === "recovery"
      ? mfaDisableCode.trim().length < 10
      : mfaDisableMethod === "email"
        ? !mfaDisableEmailOtp || !/^\d{6}$/.test(mfaDisableCode)
        : !/^\d{6}$/.test(mfaDisableCode));

  return (
    <div className="workspace-enter mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:px-8 space-y-6">
      {/* Tiêu đề trang tài khoản */}
      <PageHeader
        title={activeTab === "profile" ? "Thông tin cá nhân" : "Bảo mật tài khoản"}
        description={
          activeTab === "profile"
            ? "Quản lý ảnh đại diện, họ tên và thông tin liên hệ hiển thị trong hệ thống."
            : "Quản lý phương thức xác thực hai bước (2FA), thiết bị đăng nhập và mật khẩu."
        }
        actions={
          <Button loading={loading} onClick={() => void load()} variant="secondary">
            <RefreshCw size={15} />
            Làm mới dữ liệu
          </Button>
        }
      />

      {/* THANH CHUYỂN ĐỔI 2 PHÂN HỆ: THÔNG TIN CÁ NHÂN VÀ BẢO MẬT */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2">
        <button
          type="button"
          onClick={() => switchTab("profile")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === "profile"
              ? "border-blue-600 text-blue-600 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <UserRound size={17} />
          <span>Thông tin cá nhân</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("security")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === "security"
              ? "border-blue-600 text-blue-600 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <ShieldCheck size={17} />
          <span>Bảo mật</span>
        </button>
      </div>

      {/* ================= TAB 1: THÔNG TIN CÁ NHÂN ================= */}
      {activeTab === "profile" && (
        <AccountProfileTab
          profile={profile}
          setProfile={setProfile}
          profileErrors={profileErrors}
          setProfileErrors={setProfileErrors}
          loading={loading}
          saving={saving}
          avatarPreview={avatarPreview}
          avatarFile={avatarFile}
          avatarSaving={avatarSaving}
          mfaNeedsEmailNotice={mfaNeedsEmailNotice}
          emailSectionRef={emailSectionRef}
          emailInputId={emailInputId}
          formatDateTime={formatDateTime}
          onSelectAvatar={selectAvatar}
          onSaveAvatar={saveAvatar}
          onRemoveAvatar={removeAvatar}
          onOpenEmailModal={openEmailModal}
          onSaveProfile={saveProfile}
        />
      )}

      {/* ================= TAB 2: BẢO MẬT ================= */}
      {activeTab === "security" && (
        <AccountSecurityTab
          profile={profile}
          sessions={sessions}
          loading={loading}
          t={t}
          mfaSetup={mfaSetup}
          mfaQrCode={mfaQrCode}
          mfaCode={mfaCode}
          setMfaCode={setMfaCode}
          mfaManualMode={mfaManualMode}
          mfaSecretCopied={mfaSecretCopied}
          mfaStarting={mfaStarting}
          mfaConfirming={mfaConfirming}
          mfaError={mfaError}
          setMfaError={setMfaError}
          mfaCodeInputId={mfaCodeInputId}
          mfaManualToggleRef={mfaManualToggleRef}
          mfaQrToggleRef={mfaQrToggleRef}
          onStartMfa={startMfa}
          onCloseMfaSetupModal={closeMfaSetupModal}
          onConfirmMfa={confirmMfa}
          onCopyMfaSecret={copyMfaSecret}
          onToggleMfaInputMode={toggleMfaInputMode}
          recoveryCodes={recoveryCodes}
          setRecoveryCodes={setRecoveryCodes}
          recoveryFormOpen={recoveryFormOpen}
          setRecoveryFormOpen={setRecoveryFormOpen}
          recoveryPassword={recoveryPassword}
          setRecoveryPassword={setRecoveryPassword}
          recoveryMfaCode={recoveryMfaCode}
          setRecoveryMfaCode={setRecoveryMfaCode}
          recoverySaving={recoverySaving}
          recoveryError={recoveryError}
          setRecoveryError={setRecoveryError}
          onRegenerateRecoveryCodes={regenerateRecoveryCodes}
          onCopyRecoveryCodes={copyRecoveryCodes}
          mfaDisableOpen={mfaDisableOpen}
          mfaDisableStep={mfaDisableStep}
          mfaDisableMethod={mfaDisableMethod}
          mfaDisablePassword={mfaDisablePassword}
          setMfaDisablePassword={setMfaDisablePassword}
          mfaDisableCode={mfaDisableCode}
          setMfaDisableCode={setMfaDisableCode}
          mfaDisableEmailOtp={mfaDisableEmailOtp}
          mfaDisableResendSeconds={mfaDisableResendSeconds}
          mfaDisableSubmitting={mfaDisableSubmitting}
          mfaDisableSendingEmail={mfaDisableSendingEmail}
          mfaDisableError={mfaDisableError}
          setMfaDisableError={setMfaDisableError}
          mfaDisablePasswordInputId={mfaDisablePasswordInputId}
          mfaDisableCodeInputId={mfaDisableCodeInputId}
          mfaDisablePasswordRef={mfaDisablePasswordRef}
          mfaDisableCodeRef={mfaDisableCodeRef}
          mfaDisableModalTitle={mfaDisableModalTitle}
          mfaDisableModalDescription={mfaDisableModalDescription}
          mfaDisableConfirmDisabled={mfaDisableConfirmDisabled}
          onOpenDisableMfaModal={openDisableMfaModal}
          onCloseDisableMfaModal={closeDisableMfaModal}
          onSubmitDisableMfaForm={submitDisableMfaForm}
          onRequestDisableMfaEmailOtp={requestDisableMfaEmailOtp}
          onSwitchDisableMfaMethod={switchDisableMfaMethod}
          passwordSaving={passwordSaving}
          passwordCurrent={passwordCurrent}
          setPasswordCurrent={setPasswordCurrent}
          passwords={passwords}
          setPasswords={setPasswords}
          passwordError={passwordError}
          setPasswordError={setPasswordError}
          passwordFieldErrors={passwordFieldErrors}
          setPasswordFieldErrors={setPasswordFieldErrors}
          showPasswordFields={showPasswordFields}
          setShowPasswordFields={setShowPasswordFields}
          passwordCurrentInputId={passwordCurrentInputId}
          passwordNewInputId={passwordNewInputId}
          passwordConfirmInputId={passwordConfirmInputId}
          onChangePassword={changePassword}
        />
      )}

      <AccountEmailModal
        profile={profile}
        open={emailModalOpen}
        title={emailModalTitle}
        description={emailModalDescription}
        step={emailModalStep}
        emailDraft={emailDraft}
        emailOtp={emailOtp}
        emailOtpCode={emailOtpCode}
        setEmailOtpCode={setEmailOtpCode}
        emailCurrentPassword={emailCurrentPassword}
        setEmailCurrentPassword={setEmailCurrentPassword}
        emailMfaCode={emailMfaCode}
        setEmailMfaCode={setEmailMfaCode}
        emailError={emailError}
        setEmailError={setEmailError}
        emailVerifyingPassword={emailVerifyingPassword}
        emailSending={emailSending}
        emailConfirming={emailConfirming}
        emailResendSeconds={emailResendSeconds}
        emailPasswordInputId={emailPasswordInputId}
        newEmailInputId={newEmailInputId}
        emailOtpInputId={emailOtpInputId}
        emailMfaInputId={emailMfaInputId}
        emailPasswordInputRef={emailPasswordInputRef}
        emailDraftInputRef={emailDraftInputRef}
        emailOtpInputRef={emailOtpInputRef}
        onClose={closeEmailModal}
        onSubmitForm={submitEmailModalForm}
        onEmailDraftChange={handleEmailDraftChange}
        onBackToEmailStep={backToEmailStep}
        onResendOtp={requestEmailChangeOtp}
      />
    </div>
  );
}

/** Component AccountPage bọc trong Suspense để hỗ trợ Next.js useSearchParams an toàn. */
export default function AccountPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm font-semibold text-slate-500">Đang tải hồ sơ tài khoản...</div>}>
      <AccountContent />
    </Suspense>
  );
}
