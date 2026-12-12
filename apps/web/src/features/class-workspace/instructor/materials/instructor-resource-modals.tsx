"use client";

import { SubmissionFile } from "@/features/academic/assignments/submission-file";
import { formatFileSize } from "@/lib/materials";
import type {
  Assignment,
  AssignmentSubmission,
} from "@/lib/learning-types";
import { UploadCloud, X } from "lucide-react";
import type { ChangeEvent } from "react";
import { sanitizeSingleLineInput } from "@wind-of-fall/contracts";
import {
  getScoreColorClass,
  type MaterialDisplayItem,
} from "@/features/class-workspace/instructor/instructor-class-workspace.helpers";

export interface AssignmentStatsModalProps {
  open: boolean;
  locale: string;
  selectedAssignment: Assignment | null;
  selectedSubmissions: AssignmentSubmission[];
  selectedStudentAttempt: AssignmentSubmission | null;
  onSelectStudentAttempt: (attempt: AssignmentSubmission | null) => void;
  onClose: () => void;
}

/** Hộp thoại thống kê lượt nộp và xem chi tiết bài làm của từng học sinh. */
export function AssignmentStatsModal({
  open,
  locale,
  selectedAssignment,
  selectedSubmissions,
  selectedStudentAttempt,
  onSelectStudentAttempt,
  onClose,
}: AssignmentStatsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-extrabold">
              Thống kê bài nộp: {selectedAssignment?.title}
            </h3>
            <p className="text-xs text-slate-500">
              Danh sách toàn bộ học sinh, số lần làm, điểm số và chi tiết bài làm
            </p>
          </div>
          <button type="button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {selectedStudentAttempt ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => onSelectStudentAttempt(null)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:underline"
              >
                ← Quay lại bảng thống kê
              </button>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800 space-y-2">
                <strong className="text-sm font-bold block">{selectedStudentAttempt.learnerName}</strong>
                <div className="text-xs text-slate-500">{selectedStudentAttempt.learnerEmail}</div>
                <div className="text-xs">
                  Trạng thái: {selectedStudentAttempt.status === "GRADED" ? "Đã chấm" : "Chờ chấm"} ·
                  Lần nộp {selectedStudentAttempt.revision} ·
                  Nộp lúc {new Date(selectedStudentAttempt.submittedAt).toLocaleString(locale)}
                </div>
                {typeof selectedStudentAttempt.score === "number" && (
                  <span
                    className={`inline-flex px-3 py-1 rounded-full text-xs font-extrabold border ${getScoreColorClass(
                      selectedStudentAttempt.score,
                      selectedAssignment?.maxScore ?? 10,
                    )}`}
                  >
                    Điểm: {selectedStudentAttempt.score} / {selectedAssignment?.maxScore ?? "—"}
                  </span>
                )}
              </div>
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-extrabold uppercase text-slate-500">Nội dung bài nộp</h4>
                <p className="text-sm whitespace-pre-wrap wrap-break-word">
                  {selectedStudentAttempt.content || "Không có nội dung văn bản."}
                </p>
              </div>
              {selectedStudentAttempt.attachments.length > 0 && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase text-slate-500">Tệp đính kèm</h4>
                  {selectedStudentAttempt.attachments.map((file) => (
                    <SubmissionFile key={file.id} submissionId={selectedStudentAttempt.id} file={file} showImage />
                  ))}
                </div>
              )}
              {selectedStudentAttempt.rubricScores.length > 0 && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase text-slate-500">Điểm tiêu chí</h4>
                  {selectedStudentAttempt.rubricScores.map((criterion) => (
                    <div key={criterion.criterionId} className="text-xs">
                      {selectedAssignment?.rubric.find((entry) => entry.id === criterion.criterionId)?.title ??
                        criterion.criterionId}
                      : {criterion.score}
                    </div>
                  ))}
                </div>
              )}
              {selectedStudentAttempt.feedback && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase text-slate-500">Nhận xét</h4>
                  <p className="text-sm whitespace-pre-wrap">{selectedStudentAttempt.feedback}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-extrabold text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Học sinh</th>
                    <th className="px-4 py-3 text-center">Lần nộp</th>
                    <th className="px-4 py-3 text-center">Trạng thái / Điểm</th>
                    <th className="px-4 py-3">Thời gian nộp</th>
                    <th className="px-4 py-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedSubmissions.map((submission) => (
                    <tr key={submission.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold">{submission.learnerName}</td>
                      <td className="px-4 py-3 text-center">{submission.revision}</td>
                      <td className="px-4 py-3 text-center">
                        {typeof submission.score === "number"
                          ? `${submission.score} / ${selectedAssignment?.maxScore ?? "—"}`
                          : "Chờ chấm"}
                      </td>
                      <td className="px-4 py-3">{new Date(submission.submittedAt).toLocaleString(locale)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectStudentAttempt(submission)}
                          className="font-bold text-sky-600 hover:underline"
                        >
                          Xem bài làm
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {selectedSubmissions.length === 0 && (
                <p className="text-center text-xs text-slate-500 py-6">Chưa có bài nộp.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface AddMaterialModalProps {
  open: boolean;
  materialSaving: boolean;
  materialFormTitle: string;
  materialUploadFile: File | null;
  materialFormVisibility: "PUBLISHED" | "HIDDEN";
  onClose: () => void;
  onSetMaterialFormTitle: (title: string) => void;
  onSetMaterialUploadFile: (file: File | null) => void;
  onSetMaterialFormVisibility: (visibility: "PUBLISHED" | "HIDDEN") => void;
  onSave: () => void;
}

/** Hộp thoại tải lên tài liệu mới cho lớp học. */
export function AddMaterialModal({
  open,
  materialSaving,
  materialFormTitle,
  materialUploadFile,
  materialFormVisibility,
  onClose,
  onSetMaterialFormTitle,
  onSetMaterialUploadFile,
  onSetMaterialFormVisibility,
  onSave,
}: AddMaterialModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Tải lên tài liệu mới
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={materialSaving}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tên tài liệu:
            </label>
            <input
              type="text"
              maxLength={255}
              placeholder="Ví dụ: Đề cương ôn tập Toán học 12.pdf"
              value={materialFormTitle}
              onChange={(e) => onSetMaterialFormTitle(sanitizeSingleLineInput(e.target.value, 255))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tệp tài liệu <span className="text-rose-500">*</span>:
            </label>
            <input
              type="file"
              disabled={materialSaving}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                onSetMaterialUploadFile(file);
                if (file && !materialFormTitle.trim()) onSetMaterialFormTitle(file.name);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
            {materialUploadFile && (
              <p className="mt-1 text-slate-500">
                {materialUploadFile.name} · {formatFileSize(materialUploadFile.size)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Trạng thái hiển thị:
            </label>
            <select
              value={materialFormVisibility}
              onChange={(e) => onSetMaterialFormVisibility(e.target.value as "PUBLISHED" | "HIDDEN")}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="PUBLISHED">Hiển thị với học sinh</option>
              <option value="HIDDEN">Ẩn với học sinh</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={materialSaving}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={materialSaving}
            className="px-5 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
          >
            {materialSaving ? "Đang tải lên..." : "Tải lên & Lưu"}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface EditMaterialModalProps {
  open: boolean;
  editingMaterial: MaterialDisplayItem | null;
  materialSaving: boolean;
  editMaterialFileObj: File | null;
  editMaterialFormTitle: string;
  editMaterialFormVisibility: "PUBLISHED" | "HIDDEN";
  onClose: () => void;
  onFileSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onSetTitle: (title: string) => void;
  onSetVisibility: (visibility: "PUBLISHED" | "HIDDEN") => void;
  onSave: () => void;
}

/** Hộp thoại chỉnh sửa tài liệu và cho phép thay thế tệp đính kèm mới. */
export function EditMaterialModal({
  open,
  editingMaterial,
  materialSaving,
  editMaterialFileObj,
  editMaterialFormTitle,
  editMaterialFormVisibility,
  onClose,
  onFileSelect,
  onSetTitle,
  onSetVisibility,
  onSave,
}: EditMaterialModalProps) {
  if (!open || !editingMaterial) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Chỉnh sửa tài liệu: {editingMaterial.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={materialSaving}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Thay đổi tệp đính kèm từ máy tính (tùy chọn):
            </label>
            <label className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-lg p-3.5 block text-center cursor-pointer hover:border-blue-500 transition bg-slate-50/50 dark:bg-slate-800/40">
              <input type="file" onChange={onFileSelect} disabled={materialSaving} className="hidden" />
              <UploadCloud size={22} className="mx-auto text-blue-500 mb-1" />
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                {editMaterialFileObj ? `Đã chọn: ${editMaterialFileObj.name}` : "Bấm để chọn tệp mới thay thế"}
              </span>
              <span className="block text-[10px] text-slate-400 mt-0.5">
                Hỗ trợ PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx)
              </span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tên tài liệu <span className="text-rose-500">*</span>:
            </label>
            <input
              type="text"
              value={editMaterialFormTitle}
              onChange={(e) => onSetTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Định dạng & Dung lượng:
            </label>
            <p className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <span className="uppercase">
                {editMaterialFileObj ? editMaterialFileObj.name.split(".").pop() || "file" : editingMaterial.fileType}
              </span>{" "}
              · {editMaterialFileObj ? formatFileSize(editMaterialFileObj.size) : editingMaterial.size}
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Trạng thái hiển thị:
            </label>
            <select
              value={editMaterialFormVisibility}
              onChange={(e) => onSetVisibility(e.target.value as "PUBLISHED" | "HIDDEN")}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="PUBLISHED">Hiển thị với học sinh</option>
              <option value="HIDDEN">Ẩn với học sinh</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={materialSaving}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={materialSaving}
            className="px-5 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
          >
            {materialSaving ? "Đang lưu..." : "Lưu toàn bộ thay đổi"}
          </button>
        </div>
      </div>
    </div>
  );
}
