"use client";

import type { Dispatch, FormEvent, RefObject, SetStateAction } from "react";
import { Camera, MailCheck, Pencil, Save, Trash2, Upload } from "lucide-react";
import type { AccountProfile } from "@/lib/app-types";
import { Button, Field, inputClass } from "@/shared/ui/ui";
import { UserAvatar } from "@/shared/ui/user-avatar";

export interface AccountProfileTabProps {
  profile: AccountProfile;
  setProfile: Dispatch<SetStateAction<AccountProfile>>;
  loading: boolean;
  saving: boolean;
  avatarPreview: string;
  avatarFile: File | null;
  avatarSaving: boolean;
  mfaNeedsEmailNotice: boolean;
  emailSectionRef: RefObject<HTMLDivElement | null>;
  emailInputId: string;
  locale: string;
  setLocale: (next: "vi-VN" | "en-US") => void;
  formatDateTime: (value: string) => string;
  onSelectAvatar: (file: File | null) => void;
  onSaveAvatar: () => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  onOpenEmailModal: () => void;
  onSaveProfile: (event: FormEvent) => Promise<void>;
}

/** Hiển thị tab Thông tin cá nhân gồm ảnh đại diện, hồ sơ liên hệ, email xác minh và ngôn ngữ. */
export function AccountProfileTab({
  profile,
  setProfile,
  loading,
  saving,
  avatarPreview,
  avatarFile,
  avatarSaving,
  mfaNeedsEmailNotice,
  emailSectionRef,
  emailInputId,
  locale,
  setLocale,
  formatDateTime,
  onSelectAvatar,
  onSaveAvatar,
  onRemoveAvatar,
  onOpenEmailModal,
  onSaveProfile,
}: AccountProfileTabProps) {
  return (
    <form
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs space-y-6"
      onSubmit={(event) => void onSaveProfile(event)}
    >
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
  );
}
