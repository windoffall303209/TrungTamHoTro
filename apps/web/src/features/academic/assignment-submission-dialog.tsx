"use client";
import { useEffect, useState, type FormEvent } from "react";
import { SubmissionFile } from "@/features/academic/submission-file";
import { formatFileSize } from "@/lib/materials";
import { Button, Field, inputClass, Modal } from "@/shared/ui/ui";
import {
  FileText,
  Paperclip,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { useAcademicModel } from "./use-academic-model";

/** Nhập bài làm, quản lý tệp đính kèm và nộp bài tập. */
export function AssignmentSubmissionDialog({
  model,
}: {
  model: Pick<
    ReturnType<typeof useAcademicModel>,
    | "submitting"
    | "closeSubmissionDialog"
    | "submissionContent"
    | "setSubmissionContent"
    | "submissionFiles"
    | "setSubmissionFiles"
    | "removedStoredIds"
    | "submissionError"
    | "setSubmissionError"
    | "submissionBusy"
    | "submitAssignment"
    | "chooseSubmissionFiles"
    | "removeStoredAttachment"
    | "restoreStoredAttachment"
  >;
}) {
  const {
    submitting,
    closeSubmissionDialog,
    submissionContent,
    setSubmissionContent,
    submissionFiles,
    setSubmissionFiles,
    removedStoredIds,
    submissionError,
    setSubmissionError,
    submissionBusy,
    submitAssignment,
    chooseSubmissionFiles,
    removeStoredAttachment,
    restoreStoredAttachment,
  } = model;
  const storedAttachments = submitting?.submission?.attachments ?? [];
  const keptStoredAttachments = storedAttachments.filter(
    (file) => !removedStoredIds.includes(file.id),
  );
  const removedStoredAttachments = storedAttachments.filter((file) =>
    removedStoredIds.includes(file.id),
  );
  const canEditSubmission = submitting?.submission?.status !== "GRADED";
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  useEffect(() => {
    setConfirmSubmitOpen(false);
  }, [submitting?.id]);

  /** Kiểm tra dữ liệu hợp lệ rồi mở hộp thoại xác nhận trước khi nộp bài tập. */
  function handleRequestSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!submitting || submissionBusy || !canEditSubmission) return;
    if (
      !submissionContent.trim() &&
      !keptStoredAttachments.length &&
      !submissionFiles.length
    ) {
      setSubmissionError("Cần nhập nội dung hoặc đính kèm ít nhất một tệp.");
      return;
    }
    setSubmissionError("");
    setConfirmSubmitOpen(true);
  }

  /** Xác nhận và gửi bài làm sau khi học viên đồng ý nộp bài. */
  async function handleConfirmSubmit(): Promise<void> {
    await submitAssignment({ preventDefault: () => undefined } as FormEvent);
    setConfirmSubmitOpen(false);
  }

  const totalAttachmentCount = keptStoredAttachments.length + submissionFiles.length;
  return (
    <>
    <Modal
      open={Boolean(submitting)}
      onClose={() => {
        if (!submissionBusy) {
          setConfirmSubmitOpen(false);
          closeSubmissionDialog();
        }
      }}
      title={submitting?.title ?? "Nộp bài"}
      description={submitting?.instructions}
    >
      <form
        className="space-y-5"
        onSubmit={handleRequestSubmit}
      >
        <Field label="Nội dung bài làm (không bắt buộc khi có tệp)">
          <textarea
            className={inputClass}
            disabled={!canEditSubmission || submissionBusy}
            maxLength={20_000}
            rows={7}
            value={submissionContent}
            onChange={(event) => {
              setSubmissionContent(event.target.value);
              setSubmissionError("");
            }}
          />
        </Field>
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Tệp bài làm</p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Tối đa 5 tệp, 20 MB/tệp · JPG, PNG, WebP, PDF, DOC, DOCX hoặc TXT.
          </p>
          <label className="mt-3 flex min-h-24 cursor-pointer items-center justify-center gap-2 border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-5 text-sm font-bold text-slate-900 dark:text-slate-100 transition-colors hover:border-[var(--accent)] hover:text-sky-700 dark:text-sky-300 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]">
            <Paperclip size={18} />
            Chọn tệp từ máy
            <input
              accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.txt"
              className="sr-only"
              disabled={
                submissionBusy ||
                !canEditSubmission ||
                keptStoredAttachments.length + submissionFiles.length >= 5
              }
              multiple
              onChange={(event) => {
                chooseSubmissionFiles(event.target.files);
                event.target.value = "";
              }}
              type="file"
            />
          </label>
        </div>
        {keptStoredAttachments.length ||
        removedStoredAttachments.length ||
        submissionFiles.length ? (
          <div className="divide-y divide-[var(--rule)] border-y border-slate-200 dark:border-slate-800">
            {keptStoredAttachments.map((file) => (
                  <SubmissionFile key={file.id} submissionId={submitting!.submission!.id} file={file}>
{canEditSubmission ? (
                  <button
                    aria-label={`Xóa ${file.originalName}`}
                    className="rounded-lg p-2 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:bg-sky-950/50"
                    disabled={submissionBusy}
                    onClick={() => removeStoredAttachment(file.id)}
                    type="button"
                  >
                    <Trash2 size={17} />
                  </button>
                ) : null}
                  </SubmissionFile>
                ))}
            {removedStoredAttachments.map((file) => (
              <div
                className="flex min-w-0 items-center gap-3 py-3 opacity-75"
                key={file.id}
              >
                <FileText
                  className="shrink-0 text-slate-500 dark:text-slate-400"
                  size={18}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold line-through text-slate-500 dark:text-slate-400">
                    {file.originalName}
                  </p>
                  <p className="text-xs text-sky-700 dark:text-sky-300">
                    Sẽ xóa khi lưu bài nộp mới
                  </p>
                </div>
                {canEditSubmission ? (
                  <button
                    aria-label={`Khôi phục ${file.originalName}`}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[var(--accent-deep)] hover:bg-[var(--surface-muted)]"
                    disabled={submissionBusy}
                    onClick={() => restoreStoredAttachment(file.id)}
                    type="button"
                  >
                    <RotateCcw size={14} />
                    Khôi phục
                  </button>
                ) : null}
              </div>
            ))}
            {submissionFiles.map((file, index) => (
              <div
                className="flex min-w-0 items-center gap-3 py-3"
                key={`${file.name}-${file.lastModified}-${index}`}
              >
                <FileText className="shrink-0 text-sky-600 dark:text-sky-400" size={18} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{file.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatFileSize(file.size)} · Chờ tải lên
                  </p>
                </div>
                <button
                  aria-label={`Bỏ ${file.name}`}
                  className="rounded-lg p-2 text-slate-600 dark:text-slate-400 hover:bg-[var(--surface-muted)]"
                  disabled={submissionBusy}
                  onClick={() =>
                    setSubmissionFiles((current) =>
                      current.filter((_, fileIndex) => fileIndex !== index),
                    )
                  }
                  type="button"
                >
                  <X size={17} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        {submissionError ? (
          <p
            aria-live="polite"
            className="text-sm font-semibold text-sky-700 dark:text-sky-300"
          >
            {submissionError}
          </p>
        ) : null}
        <Button
          disabled={
            submissionBusy ||
            !canEditSubmission ||
            (!submissionContent.trim() &&
              !keptStoredAttachments.length &&
              !submissionFiles.length)
          }
          type="submit"
        >
          <Send size={15} />
          {submissionBusy
            ? "Đang lưu…"
            : submitting?.submission
              ? "Lưu thay đổi"
              : "Nộp bài"}
        </Button>
      </form>
    </Modal>
    <Modal
      open={confirmSubmitOpen && Boolean(submitting)}
      onClose={() => {
        if (!submissionBusy) setConfirmSubmitOpen(false);
      }}
      title="Xác nhận nộp bài"
      description={submitting?.title}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {submitting?.submission
            ? "Bạn có chắc chắn muốn lưu và nộp lại bài làm này không?"
            : "Bạn có chắc chắn muốn nộp bài tập này không?"}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nội dung: {submissionContent.trim() ? `${submissionContent.trim().length} ký tự` : "Không nhập chữ"} · Tệp đính kèm: {totalAttachmentCount} tệp.
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button
            disabled={submissionBusy}
            onClick={() => setConfirmSubmitOpen(false)}
            type="button"
            variant="secondary"
          >
            Kiểm tra lại
          </Button>
          <Button
            disabled={submissionBusy}
            loading={submissionBusy}
            onClick={() => void handleConfirmSubmit()}
            type="button"
          >
            <Send size={15} />
            Xác nhận nộp bài
          </Button>
        </div>
      </div>
    </Modal>
    </>
  );
}
