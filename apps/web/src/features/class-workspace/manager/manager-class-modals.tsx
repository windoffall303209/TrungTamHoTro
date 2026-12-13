"use client";

import React, { useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import {
  sanitizeIntegerInput,
  sanitizeSingleLineInput,
  validateIntegerRange,
  validateTextLength,
} from "@wind-of-fall/contracts";
import type { RemoveTarget } from "@/features/class-workspace/shared/class-detail.shared";
import type {
  ClassClosureReadiness,
  EnrollmentImportResult,
  InstructorRole,
  LearningClass,
} from "@/lib/learning-types";
import { ClassAvatar } from "@/shared/ui/class-avatar";
import { Button, Field, Modal, inputClass, withInputError } from "@/shared/ui/ui";
import { UserPicker } from "@/shared/ui/user-picker";

export interface ManagerClassSettingsForm {
  name: string;
  capacity: number;
  description: string;
  allowPeerGradeViewing: boolean;
  allowLearnerFeedPosting: boolean;
}

export interface ManagerClassModalsProps {
  item: LearningClass;
  currentClass: LearningClass;
  saving: boolean;
  settingsModalOpen: boolean;
  onCloseSettingsModal: () => void;
  settingsForm: ManagerClassSettingsForm;
  setSettingsForm: React.Dispatch<React.SetStateAction<ManagerClassSettingsForm>>;
  savingSettings: boolean;
  uploadingAvatar: boolean;
  avatarInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectClassAvatar: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onRemoveClassAvatar: () => Promise<void>;
  onSaveSettings: (event: React.FormEvent) => Promise<void>;
  confirmActivateOpen: boolean;
  onCloseConfirmActivate: () => void;
  onConfirmActivate: () => Promise<void>;
  confirmCloseOpen: boolean;
  onDismissCloseConfirmation: () => void;
  closeReadiness: ClassClosureReadiness | null;
  closeReadinessLoading: boolean;
  closeReadinessError: string;
  closingClass: boolean;
  onConfirmCloseClass: () => Promise<void>;
  assignModalOpen: boolean;
  onCloseAssignModal: () => void;
  instructorForm: { userId: string; role: InstructorRole };
  setInstructorForm: React.Dispatch<React.SetStateAction<{ userId: string; role: InstructorRole }>>;
  onAssignInstructor: (event: React.FormEvent) => Promise<void>;
  enrollModalOpen: boolean;
  onCloseEnrollModal: () => void;
  learnerId: string;
  setLearnerId: React.Dispatch<React.SetStateAction<string>>;
  onEnrollLearner: (event: React.FormEvent) => Promise<void>;
  bulkModalOpen: boolean;
  onCloseBulkModal: () => void;
  bulkLearners: string;
  setBulkLearners: React.Dispatch<React.SetStateAction<string>>;
  importResults: EnrollmentImportResult[];
  onImportEnrollments: (event: React.FormEvent) => Promise<void>;
  transferTarget: { id: string; name: string } | null;
  onCloseTransferTarget: () => void;
  onTransferPrimary: (event: React.FormEvent) => Promise<void>;
  removeTarget: RemoveTarget | null;
  onCloseRemoveTarget: () => void;
  onRemoveMember: (event: React.FormEvent) => Promise<void>;
}

/** Tập hợp toàn bộ hộp thoại quản trị cài đặt, vòng đời lớp, phân công giảng viên và ghi danh học viên. */
export function ManagerClassModals({
  item,
  currentClass,
  saving,
  settingsModalOpen,
  onCloseSettingsModal,
  settingsForm,
  setSettingsForm,
  savingSettings,
  uploadingAvatar,
  avatarInputRef,
  onSelectClassAvatar,
  onRemoveClassAvatar,
  onSaveSettings,
  confirmActivateOpen,
  onCloseConfirmActivate,
  onConfirmActivate,
  confirmCloseOpen,
  onDismissCloseConfirmation,
  closeReadiness,
  closeReadinessLoading,
  closeReadinessError,
  closingClass,
  onConfirmCloseClass,
  assignModalOpen,
  onCloseAssignModal,
  instructorForm,
  setInstructorForm,
  onAssignInstructor,
  enrollModalOpen,
  onCloseEnrollModal,
  learnerId,
  setLearnerId,
  onEnrollLearner,
  bulkModalOpen,
  onCloseBulkModal,
  bulkLearners,
  setBulkLearners,
  importResults,
  onImportEnrollments,
  transferTarget,
  onCloseTransferTarget,
  onTransferPrimary,
  removeTarget,
  onCloseRemoveTarget,
  onRemoveMember,
}: ManagerClassModalsProps) {
  const [settingsErrors, setSettingsErrors] = useState<{ name?: string; capacity?: string }>({});

  /** Kiểm tra tên lớp và sức chứa trước khi lưu cài đặt lớp học. */
  const handleSubmitSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = {
      name: validateTextLength(settingsForm.name, 2, 200, "Tên lớp học") || undefined,
      capacity:
        validateIntegerRange(settingsForm.capacity, 1, 1000, "Sức chứa tối đa") || undefined,
    };
    setSettingsErrors(nextErrors);
    if (nextErrors.name || nextErrors.capacity) return;
    await onSaveSettings(event);
  };

  return (
    <>
      <Modal
        open={settingsModalOpen}
        onClose={onCloseSettingsModal}
        title="Cài đặt lớp học"
        description="Chỉnh sửa các thông số vận hành và thiết lập của lớp học này."
      >
        <form noValidate onSubmit={(e) => void handleSubmitSettings(e)} className="space-y-4">
          <Field label="Ảnh đại diện lớp học">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
              <ClassAvatar
                avatarUrl={currentClass.avatarUrl}
                name={currentClass.name}
                sizeClass="size-12"
                iconSize={22}
              />
              <div className="flex-1 min-w-44 space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chọn ảnh PNG, JPEG hoặc WebP (tối đa 3 MB) để thay icon mặc định.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Chọn ảnh đại diện lớp học"
                    className="hidden"
                    onChange={(event) => void onSelectClassAvatar(event)}
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <ImagePlus size={13} />
                    <span>Chọn ảnh đại diện</span>
                  </button>
                  {currentClass.avatarUrl && (
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => void onRemoveClassAvatar()}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Dùng icon mặc định</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Field>

          <Field error={settingsErrors.name} label="Tên lớp học">
            <input
              aria-invalid={Boolean(settingsErrors.name) || undefined}
              className={withInputError(inputClass, settingsErrors.name)}
              required
              minLength={2}
              maxLength={200}
              value={settingsForm.name}
              onChange={(e) => {
                const cleaned = sanitizeSingleLineInput(e.target.value, 200);
                setSettingsForm({ ...settingsForm, name: cleaned });
                if (settingsErrors.name || cleaned.trim().length > 0) {
                  setSettingsErrors((prev) => ({
                    ...prev,
                    name: validateTextLength(cleaned, 2, 200, "Tên lớp học") || undefined,
                  }));
                }
              }}
            />
          </Field>

          <Field error={settingsErrors.capacity} label="Sức chứa tối đa (học viên)">
            <input
              aria-invalid={Boolean(settingsErrors.capacity) || undefined}
              type="text"
              inputMode="numeric"
              maxLength={4}
              className={withInputError(inputClass, settingsErrors.capacity)}
              required
              value={settingsForm.capacity || ""}
              onChange={(e) => {
                const digits = sanitizeIntegerInput(e.target.value, 4);
                const num = digits ? Number(digits) : 0;
                setSettingsForm({ ...settingsForm, capacity: num });
                setSettingsErrors((prev) => ({
                  ...prev,
                  capacity: validateIntegerRange(digits, 1, 1000, "Sức chứa tối đa") || undefined,
                }));
              }}
            />
          </Field>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-sky-600"
              checked={settingsForm.allowPeerGradeViewing}
              onChange={(event) =>
                setSettingsForm((current) => ({
                  ...current,
                  allowPeerGradeViewing: event.target.checked,
                }))
              }
            />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cho phép học sinh xem bảng điểm
              </span>
              <span className="block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Học sinh trong lớp có thể xem bảng điểm ở chế độ chỉ xem, không có thao tác chấm bài hay xem chi tiết bài làm.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-sky-600"
              checked={settingsForm.allowLearnerFeedPosting}
              onChange={(event) =>
                setSettingsForm((current) => ({
                  ...current,
                  allowLearnerFeedPosting: event.target.checked,
                }))
              }
            />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cho phép học sinh đăng bài trên bảng tin
              </span>
              <span className="block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Khi bật, học sinh được đăng bài mới trên bảng tin lớp; khi tắt chỉ giảng viên và quản lý được đăng bài.
              </span>
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseSettingsModal} type="button">
              Hủy
            </Button>
            <Button loading={savingSettings} type="submit">
              Lưu cài đặt
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirmActivateOpen}
        onClose={onCloseConfirmActivate}
        title="Xác nhận kích hoạt lớp học"
        description={`Bạn có chắc chắn muốn kích hoạt lớp học "${currentClass.name}"? Sau khi kích hoạt, học viên và giảng viên có thể truy cập đầy đủ các phân hệ học tập.`}
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Lớp học sẽ chuyển sang trạng thái hoạt động chính thức (ACTIVE).
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseConfirmActivate} type="button">
              Hủy
            </Button>
            <Button
              loading={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => void onConfirmActivate()}
            >
              Xác nhận kích hoạt
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmCloseOpen}
        onClose={onDismissCloseConfirmation}
        title="Xác nhận đóng lớp học"
        description={`Bạn có chắc chắn muốn đóng lớp học "${currentClass.name}"?`}
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Sau khi đóng, lớp học sẽ chuyển sang trạng thái lưu trữ (CLOSED). Học viên sẽ không thể nộp bài tập mới hoặc thực hiện các hoạt động tính điểm.
          </p>
          {closeReadinessLoading ? (
            <p role="status" className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Đang kiểm tra bài thi, bài tập, buổi học còn mở...
            </p>
          ) : closeReadiness?.eligible ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              Lớp đã đủ điều kiện đóng và lưu trữ.
            </p>
          ) : closeReadiness && closeReadiness.blockers.length > 0 ? (
            <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">Cần xử lý trước khi đóng lớp:</p>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-800 dark:text-amber-300">
                {closeReadiness.blockers.map((blocker) => (
                  <li key={blocker}>{blocker}</li>
                ))}
              </ul>
              <a
                href={`/class-lifecycle?classId=${encodeURIComponent(item.id)}`}
                className="mt-3 inline-block text-xs font-semibold text-amber-900 underline underline-offset-2 dark:text-amber-200"
              >
                Xem chi tiết và xử lý điều kiện đóng lớp
              </a>
            </div>
          ) : null}
          {closeReadinessError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              Không kiểm tra được điều kiện: {closeReadinessError}. Hệ thống vẫn sẽ kiểm tra lại khi xác nhận.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onDismissCloseConfirmation} type="button" disabled={closingClass}>
              Hủy
            </Button>
            <Button
              disabled={closeReadinessLoading || (closeReadiness !== null && !closeReadiness.eligible)}
              loading={closingClass}
              className="bg-rose-600 hover:bg-rose-700 text-white"
              onClick={() => void onConfirmCloseClass()}
            >
              Xác nhận đóng lớp
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={assignModalOpen}
        onClose={onCloseAssignModal}
        title="Phân công giảng viên"
        description="Gán giảng viên phụ trách vào lớp học."
      >
        <form
          onSubmit={(e) => {
            void onAssignInstructor(e);
            onCloseAssignModal();
          }}
          className="space-y-4"
        >
          <Field label="Chọn giảng viên">
            <UserPicker
              label="Tìm kiếm giảng viên"
              role="INSTRUCTOR"
              value={instructorForm.userId}
              onChange={(userId) => setInstructorForm({ ...instructorForm, userId })}
            />
          </Field>
          <Field label="Vai trò phụ trách">
            <select
              className={inputClass}
              value={instructorForm.role}
              onChange={(e) =>
                setInstructorForm({ ...instructorForm, role: e.target.value as InstructorRole })
              }
            >
              <option value="PRIMARY">Giảng viên chính</option>
              <option value="CO_INSTRUCTOR">Đồng giảng viên</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseAssignModal} type="button">
              Hủy
            </Button>
            <Button loading={saving} disabled={!instructorForm.userId} type="submit">
              Xác nhận phân công
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={enrollModalOpen}
        onClose={onCloseEnrollModal}
        title="Thêm học viên vào lớp"
        description="Ghi danh học viên mới từ hệ thống."
      >
        <form
          onSubmit={(e) => {
            void onEnrollLearner(e);
            onCloseEnrollModal();
          }}
          className="space-y-4"
        >
          <Field label="Chọn tài khoản học viên">
            <UserPicker label="Tìm kiếm học viên" role="LEARNER" value={learnerId} onChange={setLearnerId} />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseEnrollModal} type="button">
              Hủy
            </Button>
            <Button loading={saving} disabled={!learnerId} type="submit">
              Ghi danh ngay
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={bulkModalOpen}
        onClose={onCloseBulkModal}
        title="Ghi danh hàng loạt học viên"
        description="Nhập danh sách mã tài khoản học viên (phân cách bằng dấu phẩy hoặc xuống dòng)."
      >
        <form
          onSubmit={(e) => {
            void onImportEnrollments(e);
          }}
          className="space-y-4"
        >
          <Field label="Danh sách mã học viên">
            <textarea
              className={inputClass}
              rows={5}
              placeholder="usr-learner-1, usr-learner-2..."
              value={bulkLearners}
              onChange={(e) => setBulkLearners(e.target.value)}
              required
            />
          </Field>

          {importResults.length > 0 && (
            <div className="max-h-40 overflow-y-auto space-y-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
              {importResults.map((res, i) => (
                <div key={i} className="flex justify-between py-0.5">
                  <span className="font-mono">{res.userId}</span>
                  <span className={res.status === "ENROLLED" ? "text-emerald-600 font-bold" : "text-amber-600"}>
                    {res.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseBulkModal} type="button">
              Đóng
            </Button>
            <Button loading={saving} disabled={!bulkLearners.trim()} type="submit">
              Xử lý ghi danh
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(transferTarget)}
        onClose={onCloseTransferTarget}
        title="Chuyển giao vai trò Giảng viên chính"
        description={`Bổ nhiệm ${transferTarget?.name} làm Giảng viên chính mới.`}
      >
        <form
          onSubmit={(e) => {
            void onTransferPrimary(e);
          }}
          className="space-y-4"
        >
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseTransferTarget} type="button">
              Hủy
            </Button>
            <Button loading={saving} type="submit">
              Xác nhận chuyển giao
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        onClose={onCloseRemoveTarget}
        title={
          removeTarget?.kind === "instructors"
            ? "Gỡ phân công giảng viên"
            : "Gỡ học viên khỏi lớp"
        }
        description={`Xác nhận gỡ ${removeTarget?.name} khỏi lớp học.`}
      >
        <form
          onSubmit={(e) => {
            void onRemoveMember(e);
          }}
          className="space-y-4"
        >
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={onCloseRemoveTarget} type="button">
              Hủy
            </Button>
            <Button
              loading={saving}
              className="bg-rose-600 hover:bg-rose-700 text-white"
              type="submit"
            >
              Xác nhận gỡ
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
