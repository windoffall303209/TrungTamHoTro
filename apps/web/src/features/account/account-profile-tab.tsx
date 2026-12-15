"use client";

import type { Dispatch, FormEvent, RefObject, SetStateAction } from "react";
import { Camera, MailCheck, Pencil, Save, Trash2, Upload } from "lucide-react";
import {
  sanitizeFullNameInput,
  sanitizePhoneInput,
  validateFullName,
  validatePhone,
} from "@wind-of-fall/contracts";
import type { AccountProfile } from "@/lib/app-types";
import { Button, Field, inputClass, withInputError } from "@/shared/ui/ui";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { Sticker } from "@/shared/ui/sticker";

export interface AccountProfileErrors {
  displayName?: string;
  phone?: string;
}

export interface AccountProfileTabProps {
  profile: AccountProfile;
  setProfile: Dispatch<SetStateAction<AccountProfile>>;
  profileErrors: AccountProfileErrors;
  setProfileErrors: Dispatch<SetStateAction<AccountProfileErrors>>;
  loading: boolean;
  saving: boolean;
  avatarPreview: string;
  avatarFile: File | null;
  avatarSaving: boolean;
  mfaNeedsEmailNotice: boolean;
  emailSectionRef: RefObject<HTMLDivElement | null>;
  emailInputId: string;
  formatDateTime: (value: string) => string;
  onSelectAvatar: (file: File | null) => void;
  onSaveAvatar: () => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  onOpenEmailModal: () => void;
  onSaveProfile: (event: FormEvent) => Promise<void>;
}

/** Hiển thị tab Thông tin cá nhân gồm ảnh đại diện, họ tên, tài khoản, email xác minh và số điện thoại. */
export function AccountProfileTab({
  profile,
  setProfile,
  profileErrors,
  setProfileErrors,
  loading,
  saving,
  avatarPreview,
  avatarFile,
  avatarSaving,
  mfaNeedsEmailNotice,
  emailSectionRef,
  emailInputId,
  formatDateTime,
  onSelectAvatar,
  onSaveAvatar,
  onRemoveAvatar,
  onOpenEmailModal,
  onSaveProfile,
}: AccountProfileTabProps) {
  return (
    <form
      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 space-y-6"
      noValidate
      onSubmit={(event) => void onSaveProfile(event)}
    >
      <div className="relative overflow-hidden flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-gradient-to-r from-sky-50 via-white to-indigo-50 dark:from-slate-800/50 dark:via-slate-800/50 dark:to-slate-800/50 border border-sky-100 dark:border-slate-700/60">
        {/* Sticker trang trí góc phải */}
        <div aria-hidden="true" className="pointer-events-none absolute right-4 top-3 hidden sm:flex items-start gap-1">
          <span className="size-6 -rotate-12 translate-y-6">
            <Sticker className="wind-float size-full [animation-delay:-2s]" name="sparkle" />
          </span>
          <span className="size-12 rotate-6">
            <Sticker className="wind-float size-full" name="leaf" />
          </span>
          <span className="size-8 rotate-12 translate-y-8">
            <Sticker className="wind-float size-full [animation-delay:-3.5s]" name="star" />
          </span>
        </div>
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
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-colors">
              <Camera size={15} />
              <span>{profile.avatarUrl ? "Chọn ảnh khác" : "Tải ảnh lên"}</span>
              <input
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => onSelectAvatar(event.target.files?.[0] ?? null)}
                type="file"
              />
            </label>

            {avatarFile && (
              <Button loading={avatarSaving} onClick={() => void onSaveAvatar()} type="button">
                <Upload size={15} />
                Lưu ảnh
              </Button>
            )}

            {profile.avatarUrl && (
              <Button
                disabled={avatarSaving}
                onClick={() => void onRemoveAvatar()}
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

      <div className="grid gap-5 sm:grid-cols-2">
        <Field error={profileErrors.displayName} label="Họ và tên">
          <input
            aria-invalid={Boolean(profileErrors.displayName) || undefined}
            className={withInputError(inputClass, profileErrors.displayName)}
            disabled={loading}
            maxLength={150}
            onBlur={() =>
              setProfileErrors((prev) => ({
                ...prev,
                displayName: validateFullName(profile.displayName) || undefined,
              }))
            }
            onChange={(event) => {
              const cleaned = sanitizeFullNameInput(event.target.value);
              setProfile({ ...profile, displayName: cleaned });
              setProfileErrors((prev) => ({
                ...prev,
                displayName:
                  prev.displayName || cleaned.trim().length > 0
                    ? validateFullName(cleaned) || undefined
                    : undefined,
              }));
            }}
            placeholder="Ví dụ: Nguyễn Văn An"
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
              ? "rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/30 p-3 -m-3 transition-colors"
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
              onClick={onOpenEmailModal}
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

        <Field error={profileErrors.phone} label="Số điện thoại">
          <input
            aria-invalid={Boolean(profileErrors.phone) || undefined}
            className={withInputError(inputClass, profileErrors.phone)}
            disabled={loading}
            inputMode="tel"
            maxLength={16}
            onBlur={() =>
              setProfileErrors((prev) => ({
                ...prev,
                phone: validatePhone(profile.phone) || undefined,
              }))
            }
            onChange={(event) => {
              const cleaned = sanitizePhoneInput(event.target.value);
              setProfile({ ...profile, phone: cleaned });
              setProfileErrors((prev) => ({
                ...prev,
                phone:
                  prev.phone || cleaned.length > 0
                    ? validatePhone(cleaned) || undefined
                    : undefined,
              }));
            }}
            placeholder="Ví dụ: 0901234567"
            value={profile.phone}
          />
        </Field>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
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
  );
}
