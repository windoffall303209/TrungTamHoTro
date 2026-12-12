"use client";

import React from "react";
import type { RemoveTarget } from "@/features/class-workspace/shared/class-detail.shared";
import type {
  ClassClosureReadiness,
  EnrollmentImportResult,
  InstructorRole,
  LearningClass,
} from "@/lib/learning-types";
import { Button, Field, Modal, inputClass } from "@/shared/ui/ui";
import { UserPicker } from "@/shared/ui/user-picker";

export interface ClassAdminModalsProps {
  item: LearningClass;
  saving: boolean;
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

/** Tập hợp hộp thoại quản trị vòng đời lớp, phân công giảng viên và ghi danh học viên dùng chung cho Admin/Manager. */
export function ClassAdminModals({
  item,
  saving,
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
}: ClassAdminModalsProps) {
  return (
    <>
      <Modal
        open={confirmActivateOpen}
        onClose={onCloseConfirmActivate}
        title="Xác nhận kích hoạt lớp học"
        description={`Bạn có chắc chắn muốn kích hoạt lớp học "${item.name}"? Sau khi kích hoạt, học viên và giảng viên có thể truy cập đầy đủ các phân hệ học tập.`}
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
        description={`Bạn có chắc chắn muốn đóng lớp học "${item.name}"?`}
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
