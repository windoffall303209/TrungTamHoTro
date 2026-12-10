"use client";

import { FormEvent, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import {
  Camera,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LoaderCircle,
  MailCheck,
  Pencil,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/shared/ui/page-header";
import { Button, Field, Modal, inputClass } from "@/shared/ui/ui";
import { ApiError, apiRequest } from "@/lib/api-client";
import type { AccountProfile, AccountSession } from "@/lib/app-types";
import { useApp } from "@/providers/app-provider";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { useI18n } from "@/providers/i18n-provider";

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
  const { t, formatDateTime, locale, setLocale } = useI18n();

  const [profile, setProfile] = useState<AccountProfile>(emptyProfile);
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

  /** Cập nhật email đang nhập trong hộp thoại và xóa thông báo lỗi nếu người dùng sửa lại. */
  function handleEmailDraftChange(nextValue: string) {
    setEmailDraft(nextValue);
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

  /** Kiểm tra và lưu thông tin hồ sơ cá nhân cơ bản (họ tên, SĐT, múi giờ, ngôn ngữ). */
  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    const trimmedName = profile.displayName.trim();
    const trimmedPhone = profile.phone.trim();

    if (trimmedName.length < 2 || trimmedName.length > 150) {
      notify("Họ tên phải có từ 2 đến 150 ký tự.", "error");
      return;
    }

    setSaving(true);
    try {
      const updated = await apiRequest<AccountProfile>("/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          displayName: trimmedName,
          phone: trimmedPhone,
          timezone: profile.timezone,
          locale: profile.locale,
        }),
      });
      setProfile(updated);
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
    if (profile.hasPassword && !passwordCurrent) {
      const message = "Vui lòng nhập mật khẩu hiện tại.";
      setPasswordError(message);
      notify(message, "error");
      return;
    }
    if (
      passwords.newPassword.length < 8
      || passwords.newPassword.length > 128
      || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/.test(passwords.newPassword)
    ) {
      const message = "Mật khẩu mới cần có chữ hoa, chữ thường, số và ký tự đặc biệt.";
      setPasswordError(message);
      notify(message, "error");
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      const message = "Mật khẩu xác nhận không khớp.";
      setPasswordError(message);
      notify(message, "error");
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
        <form
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs space-y-6"
          onSubmit={saveProfile}
        >
          {/* Khối Ảnh Đại Diện Người Dùng */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60">
            <UserAvatar
              avatarUrl={avatarPreview || profile.avatarUrl}
              className="size-24 text-2xl ring-4 ring-blue-500/20"
              name={profile.displayName || "Người dùng"}
              priority
            />
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Ảnh đại diện</h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Hỗ trợ định dạng PNG, JPEG hoặc WebP; dung lượng tối đa 3 MB.
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-colors shadow-2xs">
                  <Camera size={15} />
                  <span>{profile.avatarUrl ? "Chọn ảnh khác" : "Tải ảnh lên"}</span>
                  <input
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(event) => selectAvatar(event.target.files?.[0] ?? null)}
                    type="file"
                  />
                </label>

                {avatarFile && (
                  <Button loading={avatarSaving} onClick={() => void saveAvatar()} type="button">
                    <Upload size={15} />
                    Lưu ảnh
                  </Button>
                )}

                {profile.avatarUrl && (
                  <Button
                    disabled={avatarSaving}
                    onClick={() => void removeAvatar()}
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 size={15} className="text-rose-500" />
                    Xóa ảnh
                  </Button>
                )}
              </div>
              {avatarFile && (
                <p className="mt-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  Đã chọn: {avatarFile.name}
                </p>
              )}
            </div>
          </div>

          {/* Các trường nhập liệu thông tin cá nhân */}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Họ và tên">
              <input
                className={inputClass}
                disabled={loading}
                maxLength={150}
                onChange={(event) => setProfile({ ...profile, displayName: event.target.value })}
                required
                value={profile.displayName}
              />
            </Field>

            <Field label="Tên tài khoản đăng nhập">
              <input className={inputClass} disabled readOnly value={profile.username} />
              <span className="mt-1 block text-xs text-slate-600">Tên định danh cố định không thể sửa.</span>
            </Field>

            <div
              className={
                mfaNeedsEmailNotice && (!profile.email || !profile.emailVerifiedAt)
                  ? "rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/30 p-3 -m-3 transition-colors"
                  : undefined
              }
              ref={emailSectionRef}
            >
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300" htmlFor={emailInputId}>
                Email
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  aria-label="Email"
                  autoComplete="email"
                  className={inputClass}
                  disabled
                  id={emailInputId}
                  maxLength={191}
                  placeholder="name@example.com"
                  readOnly
                  type="email"
                  value={profile.email ?? ""}
                />
                <Button
                  disabled={loading || saving}
                  onClick={openEmailModal}
                  type="button"
                  variant="secondary"
                >
                  <Pencil size={14} />
                  {profile.emailVerifiedAt ? "Sửa" : "Xác minh"}
                </Button>
              </div>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                {profile.emailVerifiedAt ? (
                  <>
                    <MailCheck size={14} className="text-emerald-700 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Đã xác minh</span>
                  </>
                ) : (
                  <span>Chưa xác minh</span>
                )}
              </span>
              {mfaNeedsEmailNotice && (!profile.email || !profile.emailVerifiedAt) ? (
                <p
                  className="mt-2 text-xs font-semibold text-amber-800 dark:text-amber-300"
                  role="status"
                >
                  Bạn cần xác minh địa chỉ email trước khi bật xác thực hai bước (2FA).
                </p>
              ) : null}
            </div>

            <Field label="Số điện thoại">
              <input
                className={inputClass}
                disabled={loading}
                inputMode="tel"
                maxLength={30}
                onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                placeholder="Ví dụ: 0901 234 567"
                value={profile.phone}
              />
            </Field>

            <Field label="Múi giờ">
              <select
                className={inputClass}
                disabled={loading}
                onChange={(event) => setProfile({ ...profile, timezone: event.target.value })}
                value={profile.timezone}
              >
                <option value="Asia/Bangkok">Hồ Chí Minh, Bangkok (UTC+7)</option>
                <option value="UTC">Giờ Quốc tế (UTC)</option>
              </select>
            </Field>

            <Field label="Ngôn ngữ hiển thị">
              <select
                className={inputClass}
                disabled={loading}
                onChange={(event) => {
                  const nextLocale = event.target.value === "en-US" ? "en-US" : "vi-VN";
                  setProfile({ ...profile, locale: nextLocale });
                  setLocale(nextLocale);
                }}
                value={profile.locale || locale}
              >
                <option value="vi-VN">Tiếng Việt</option>
                <option value="en-US">English</option>
              </select>
            </Field>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-600">
                Tham gia hệ thống từ:{" "}
                <strong className="text-slate-700 dark:text-slate-300">
                  {profile.createdAt ? formatDateTime(profile.createdAt) : "—"}
                </strong>
              </p>
            </div>
            <Button loading={saving} type="submit">
              <Save size={16} />
              Lưu thay đổi
            </Button>
          </div>
        </form>
      )}

      {/* ================= TAB 2: BẢO MẬT ================= */}
      {activeTab === "security" && (
        <div className="space-y-6">
          {/* Phân vùng 1: Xác thực hai bước (2FA) */}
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
                <Button onClick={openDisableMfaModal} type="button" variant="danger">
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
                <Button disabled={loading} loading={mfaStarting} onClick={() => void startMfa()} variant="secondary">
                  <KeyRound size={15} />
                  Kích hoạt xác thực 2 bước ngay
                </Button>
              </div>
            )}

            {/* Hộp thoại nổi kết nối ứng dụng xác thực 2FA */}
            <Modal
              description="Dùng ứng dụng xác thực để quét mã QR, rồi nhập mã gồm 6 chữ số từ ứng dụng"
              onClose={closeMfaSetupModal}
              open={Boolean(mfaSetup)}
              size="sm"
              title="Kết nối ứng dụng xác thực"
            >
              {mfaSetup && (
                <form className="space-y-5" onSubmit={(event) => void confirmMfa(event)}>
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
                          onClick={() => void copyMfaSecret()}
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
                        onClick={() => toggleMfaInputMode(false)}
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
                          onClick={() => toggleMfaInputMode(true)}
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
                      onClick={closeMfaSetupModal}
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
                  <Button onClick={() => { setRecoveryFormOpen(true); setRecoveryError(""); }} variant="secondary">
                    <RefreshCw size={15} />
                    Tạo lại mã khôi phục
                  </Button>
                ) : (
                  <form className="max-w-md space-y-4" onSubmit={(e) => void regenerateRecoveryCodes(e)}>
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

            {/* Hộp thoại hiển thị một lần bộ mã khôi phục vừa phát */}
            <Modal
              description="Mỗi mã chỉ dùng được một lần để đăng nhập khi bạn mất thiết bị xác thực. Hãy lưu ở nơi an toàn vì mã sẽ không hiển thị lại."
              onClose={() => setRecoveryCodes(null)}
              open={Boolean(recoveryCodes)}
              size="sm"
              title="Mã khôi phục xác thực hai bước"
            >
              {recoveryCodes ? (
                <div className="space-y-4">
                  <ul className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100" data-i18n-skip>
                    {recoveryCodes.map((code) => (
                      <li className="text-center tracking-wider" key={code}>{code}</li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-end gap-2.5">
                    <Button onClick={() => void copyRecoveryCodes()} shape="pill" type="button" variant="secondary">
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

            {/* Hộp thoại nổi tắt xác thực hai bước (2FA) theo từng bước */}
            <Modal
              description={mfaDisableModalDescription}
              onClose={closeDisableMfaModal}
              open={mfaDisableOpen}
              size="sm"
              title={mfaDisableModalTitle}
            >
              <form className="space-y-4" onSubmit={(event) => void submitDisableMfaForm(event)}>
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
                        onClick={closeDisableMfaModal}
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
                        <div className="flex items-center gap-2 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200" role="status">
                          <LoaderCircle className="animate-spin shrink-0" size={15} />
                          <span>Đang gửi mã xác thực tới email của bạn…</span>
                        </div>
                      ) : mfaDisableEmailOtp ? (
                        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200" role="status">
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
                          setMfaDisableCode(mfaDisableMethod === "recovery" ? raw.toUpperCase() : raw.replace(/\D/g, ""));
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
                          onClick={() => void requestDisableMfaEmailOtp()}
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
                            onClick={() => switchDisableMfaMethod("totp")}
                            type="button"
                          >
                            Dùng ứng dụng xác thực
                          </button>
                          <button
                            className="font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                            disabled={mfaDisableSubmitting || mfaDisableSendingEmail}
                            onClick={() => switchDisableMfaMethod("recovery")}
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
                          onClick={() => switchDisableMfaMethod(mfaDisableMethod === "recovery" ? "totp" : "recovery")}
                          type="button"
                        >
                          {mfaDisableMethod === "recovery" ? "Dùng mã từ ứng dụng xác thực" : "Dùng mã khôi phục"}
                        </button>
                        <button
                          className="font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:underline cursor-pointer"
                          disabled={mfaDisableSubmitting || mfaDisableSendingEmail}
                          onClick={() => switchDisableMfaMethod("email")}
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
                        onClick={closeDisableMfaModal}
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

          {/* Phân vùng 2: Thiết bị đăng nhập — hiển thị gọn và chuyển sang trang danh sách thiết bị */}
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

          {/* Phân vùng 3 (cuối trang): Đổi mật khẩu trực tiếp bằng mật khẩu hiện tại */}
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

            <form className="mt-5 space-y-4 max-w-xl" onSubmit={(e) => void changePassword(e)}>
              {profile.hasPassword ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300" htmlFor={passwordCurrentInputId}>
                    Mật khẩu hiện tại
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      autoComplete="current-password"
                      className={`${inputClass} pr-10`}
                      id={passwordCurrentInputId}
                      maxLength={128}
                      onChange={(e) => {
                        setPasswordCurrent(e.target.value);
                        if (passwordError) setPasswordError("");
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
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300" htmlFor={passwordNewInputId}>
                  Mật khẩu mới
                </label>
                <div className="relative mt-1.5">
                  <input
                    autoComplete="new-password"
                    className={`${inputClass} pr-10`}
                    id={passwordNewInputId}
                    maxLength={128}
                    minLength={8}
                    onChange={(e) => {
                      setPasswords({ ...passwords, newPassword: e.target.value });
                      if (passwordError) setPasswordError("");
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
                    autoComplete="new-password"
                    className={`${inputClass} pr-10`}
                    id={passwordConfirmInputId}
                    maxLength={128}
                    minLength={8}
                    onChange={(e) => {
                      setPasswords({ ...passwords, confirmPassword: e.target.value });
                      if (passwordError) setPasswordError("");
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
              </div>

              {passwordError ? (
                <p className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-400" role="alert">
                  {passwordError}
                </p>
              ) : null}

              <div className="pt-1">
                <Button
                  disabled={
                    passwordSaving
                    || (profile.hasPassword && !passwordCurrent)
                    || !passwords.newPassword
                    || !passwords.confirmPassword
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
      )}

      {/* Hộp thoại nổi thay đổi và xác minh địa chỉ email mới theo từng bước: Mật khẩu -> Email mới -> Mã xác thực */}
      <Modal
        description={emailModalDescription}
        onClose={closeEmailModal}
        open={emailModalOpen}
        size="sm"
        title={emailModalTitle}
      >
        <form className="space-y-4" onSubmit={(event) => void submitEmailModalForm(event)}>
          {emailModalStep === "password" ? (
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
                  onClick={closeEmailModal}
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
          ) : emailModalStep === "email" ? (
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
                  onChange={(event) => handleEmailDraftChange(event.target.value)}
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
                  onClick={closeEmailModal}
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
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200" role="status">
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
                  onClick={backToEmailStep}
                  type="button"
                >
                  Quay lại đổi email
                </button>
                <button
                  className="font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors cursor-pointer disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded px-1 py-0.5"
                  disabled={emailSending || emailConfirming || emailResendSeconds > 0}
                  onClick={() => void requestEmailChangeOtp()}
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
                  onClick={closeEmailModal}
                  shape="pill"
                  type="button"
                  variant="secondary"
                >
                  Huỷ
                </Button>
                <Button
                  disabled={!/^\d{6}$/.test(emailOtpCode) || (profile.mfaEnabled && !/^\d{6}$/.test(emailMfaCode)) || emailSending || emailConfirming}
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
