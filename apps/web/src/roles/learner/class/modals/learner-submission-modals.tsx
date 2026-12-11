"use client";

import { SubmissionFile } from "@/features/academic/submission-file";
import type { Assignment } from "@/lib/learning-types";
import { RichText } from "@/shared/ui/ui";
import { X } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { getScoreTheme, type AttemptRecord } from "../learner-class-workspace.types";

export interface LearnerEssaySubmissionModalProps {
  assignment: Assignment | null;
  locale: string;
  essayContent: string;
  essayFiles: File[];
  removedEssayAttachmentIds: string[];
  essaySubmitting: boolean;
  essayError: string | null;
  confirmEssaySubmitOpen: boolean;
  onSetEssayContent: (content: string) => void;
  onSetEssayFiles: Dispatch<SetStateAction<File[]>>;
  onSetRemovedEssayAttachmentIds: Dispatch<SetStateAction<string[]>>;
  onSetEssayError: (error: string | null) => void;
  onSetConfirmEssaySubmitOpen: (open: boolean) => void;
  onChooseEssayFiles: (files: FileList | null) => void;
  onClose: () => void;
  onSubmitForm: (event: FormEvent<HTMLFormElement>) => void;
  onConfirmSubmit: () => void;
  onPreviewMaterial: (materialId: string, name: string) => void;
  onDownloadMaterial: (materialId: string) => void;
}

/** Hộp thoại làm bài tự luận toàn màn hình kèm xác nhận nộp bài trước khi gửi. */
export function LearnerEssaySubmissionModal({
  assignment,
  locale,
  essayContent,
  essayFiles,
  removedEssayAttachmentIds,
  essaySubmitting,
  essayError,
  confirmEssaySubmitOpen,
  onSetEssayContent,
  onSetEssayFiles,
  onSetRemovedEssayAttachmentIds,
  onSetEssayError,
  onSetConfirmEssaySubmitOpen,
  onChooseEssayFiles,
  onClose,
  onSubmitForm,
  onConfirmSubmit,
  onPreviewMaterial,
  onDownloadMaterial,
}: LearnerEssaySubmissionModalProps) {
  if (!assignment) return null;

  const editable =
    assignment.status === "PUBLISHED" &&
    assignment.submission?.status !== "GRADED" &&
    new Date(assignment.dueAt).getTime() >= Date.now();
  const storedAttachments = assignment.submission?.attachments ?? [];
  const keptAttachments = storedAttachments.filter((file) => !removedEssayAttachmentIds.includes(file.id));
  const removedAttachments = storedAttachments.filter((file) => removedEssayAttachmentIds.includes(file.id));

  return (
    <div className="fixed inset-0 z-[100] flex flex-col w-screen h-dvh bg-slate-50 dark:bg-slate-950 overflow-hidden" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="essay-submission-title"
        className="flex flex-col w-full h-full bg-white dark:bg-slate-900 overflow-hidden"
      >
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
          <div className="min-w-0">
            <h2 id="essay-submission-title" className="text-xl font-bold text-slate-900 dark:text-white break-words">
              {assignment.title}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Hạn nộp: {new Date(assignment.dueAt).toLocaleString(locale)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng bài tập"
            disabled={essaySubmitting}
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:hover:bg-slate-800 shrink-0"
          >
            <X size={20} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-4">
              {assignment.description &&
                assignment.description.trim() !== `Bài tập tự luận: ${assignment.title.trim()}` && (
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-300">
                    {assignment.description}
                  </p>
                )}
              {assignment.instructions && (
                <div className="rounded-2xl bg-slate-50 p-5 border border-slate-200/80 dark:border-slate-700 dark:bg-slate-800/70">
                  <h3 className="mb-1.5 font-semibold text-slate-900 dark:text-white">Hướng dẫn</h3>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {assignment.instructions}
                  </p>
                </div>
              )}
              {assignment.sourceMaterial && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 dark:border-sky-900 dark:bg-sky-950/30">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Tệp đề bài</h3>
                  <p className="mt-1 break-all text-sm text-slate-700 dark:text-slate-300">
                    {assignment.sourceMaterial.name}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onPreviewMaterial(assignment.sourceMaterial!.id, assignment.sourceMaterial!.name)}
                      className="rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-sky-500"
                    >
                      Xem đề
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadMaterial(assignment.sourceMaterial!.id)}
                      className="rounded-lg border border-sky-300 px-3 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-sky-700 dark:text-sky-200 dark:hover:bg-sky-950"
                    >
                      Tải đề về
                    </button>
                  </div>
                </div>
              )}
            </div>
            <form id="essay-submission-form" onSubmit={onSubmitForm} className="lg:col-span-7 space-y-4">
              <div>
                <label htmlFor="essay-submission-content" className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Nội dung bài làm
                </label>
                <textarea
                  id="essay-submission-content"
                  value={essayContent}
                  onChange={(event) => onSetEssayContent(event.target.value)}
                  disabled={!editable || essaySubmitting}
                  rows={14}
                  className="w-full resize-y rounded-2xl border border-slate-300 bg-white p-4 text-base leading-relaxed text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  placeholder="Nhập nội dung bài làm của bạn…"
                />
              </div>
              {storedAttachments.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Tệp đã nộp</p>
                  {keptAttachments.map((file) => (
                    <SubmissionFile key={file.id} submissionId={assignment.submission!.id} file={file}>
                      {editable && (
                        <button
                          type="button"
                          disabled={essaySubmitting}
                          onClick={() => {
                            onSetRemovedEssayAttachmentIds((current) =>
                              current.includes(file.id) ? current : [...current, file.id],
                            );
                            onSetEssayError(null);
                          }}
                          className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Bỏ tệp
                        </button>
                      )}
                    </SubmissionFile>
                  ))}
                  {removedAttachments.map((file) => (
                    <div
                      key={file.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 opacity-75 dark:border-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-all line-through text-slate-400">{file.originalName}</p>
                        <p className="text-xs text-rose-600 dark:text-rose-400">Sẽ xóa khi lưu bài nộp mới</p>
                      </div>
                      {editable && (
                        <button
                          type="button"
                          disabled={essaySubmitting}
                          onClick={() => {
                            if (keptAttachments.length + 1 + essayFiles.length > 5) {
                              onSetEssayError("Mỗi bài nộp được đính kèm tối đa 5 tệp.");
                              return;
                            }
                            onSetRemovedEssayAttachmentIds((current) => current.filter((id) => id !== file.id));
                            onSetEssayError(null);
                          }}
                          className="rounded-lg border border-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/40"
                        >
                          Khôi phục
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {editable && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4">
                  <span className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Tệp đính kèm (tối đa 5 tệp, 20 MB/tệp)
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="essay-submission-files"
                      className={`inline-flex items-center gap-2 rounded-lg bg-sky-100 px-3.5 py-2 text-sm font-semibold text-sky-800 transition hover:bg-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:hover:bg-sky-900/60 ${
                        essaySubmitting || keptAttachments.length + essayFiles.length >= 5
                          ? "pointer-events-none opacity-50"
                          : "cursor-pointer"
                      }`}
                    >
                      <span>Chọn tệp</span>
                      <input
                        id="essay-submission-files"
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.txt"
                        disabled={essaySubmitting || keptAttachments.length + essayFiles.length >= 5}
                        onChange={(event) => {
                          onChooseEssayFiles(event.target.files);
                          event.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {essayFiles.length === 0 ? "Chưa có tệp nào được chọn" : `Đã chọn ${essayFiles.length} tệp`}
                    </span>
                  </div>
                  {essayFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="mt-2 flex items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300"
                    >
                      <span className="min-w-0 truncate">{file.name}</span>
                      <button
                        type="button"
                        disabled={essaySubmitting}
                        onClick={() => onSetEssayFiles((current) => current.filter((_, position) => position !== index))}
                        className="shrink-0 text-rose-600 hover:underline"
                      >
                        Bỏ tệp
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {!editable && (
                <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  Bài tập đã đóng hoặc đã chấm điểm. Bạn chỉ có thể xem lại nội dung.
                </p>
              )}
              {essayError && (
                <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  {essayError}
                </p>
              )}
            </form>
          </div>
        </div>
        <footer className="flex flex-wrap justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
          <button
            type="button"
            disabled={essaySubmitting}
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Đóng
          </button>
          {editable && (
            <button
              type="submit"
              form="essay-submission-form"
              disabled={essaySubmitting}
              className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60"
            >
              {essaySubmitting ? "Đang lưu bài…" : assignment.submission ? "Lưu bài nộp" : "Nộp bài"}
            </button>
          )}
        </footer>
        {confirmEssaySubmitOpen && (
          <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-essay-submit-title"
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl space-y-4 dark:border-slate-800 dark:bg-[#1a1b22]"
            >
              <h3 id="confirm-essay-submit-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Xác nhận nộp bài tự luận
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {assignment.submission
                  ? "Bạn có chắc chắn muốn lưu và nộp lại bài làm này không?"
                  : "Bạn có chắc chắn muốn nộp bài tập này không?"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nội dung: {essayContent.trim() ? `${essayContent.trim().length} ký tự` : "Không nhập chữ"} · Tệp đính kèm:{" "}
                {keptAttachments.length + essayFiles.length} tệp.
              </p>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={essaySubmitting}
                  onClick={onConfirmSubmit}
                  className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {essaySubmitting ? "Đang lưu bài…" : "Xác nhận nộp bài"}
                </button>
                <button
                  type="button"
                  disabled={essaySubmitting}
                  onClick={() => onSetConfirmEssaySubmitOpen(false)}
                  className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs sm:text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Kiểm tra lại
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export interface ReviewAttemptModalProps {
  open: boolean;
  onClose: () => void;
  data: {
    examTitle: string;
    showAnswersAfterSubmit?: boolean;
    attempt: AttemptRecord;
  } | null;
}

/** Hiển thị toàn bộ nội dung và kết quả chấm điểm của một lượt làm bài kiểm tra. */
export function ReviewAttemptModal({ open, onClose, data }: ReviewAttemptModalProps) {
  if (!open || !data) return null;
  const { examTitle, showAnswersAfterSubmit, attempt } = data;
  const theme = getScoreTheme(attempt.score);
  const canShowBreakdown =
    Boolean(showAnswersAfterSubmit) || Boolean(attempt.answers?.some((ans) => ans.awardedScore !== undefined));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Chi tiết bài làm (Lần {attempt.attemptNo})
            </h3>
            <p className="text-xs text-slate-500">{examTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 grid place-items-center cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className={`p-4 rounded-xl flex items-center justify-between ${theme.badgeBg}`}>
          <div>
            <span className="text-xs uppercase font-bold tracking-wider opacity-90 block">
              Kết quả chấm điểm
            </span>
            <span className="text-2xl font-black">
              {attempt.score !== undefined ? `${attempt.score.toFixed(1)} / ${attempt.maxScore} điểm` : "Đang chờ chấm điểm"}
            </span>
          </div>
          <div className="text-right text-xs opacity-90">
            <span>Thời gian nộp</span>
            <span className="block font-semibold">{attempt.submittedAt || "Chưa ghi nhận"}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
            Nhận xét của giáo viên
          </span>
          <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
            {attempt.feedback || "Chưa có nhận xét."}
          </p>
        </div>

        {!canShowBreakdown && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Chi tiết đúng/sai và đáp án từng câu hiện được ẩn theo thiết lập của giáo viên để đảm bảo công bằng cho cả lớp.
          </div>
        )}
        {canShowBreakdown && attempt.answers && attempt.answers.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
              Chi tiết các câu hỏi ({attempt.answers.length})
            </span>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {attempt.answers.map((ans, i) => (
                <div
                  key={ans.questionId || i}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-start justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <span className="shrink-0">Câu {i + 1}:</span>
                      <RichText className="text-xs font-semibold [&>p]:my-0">{ans.questionTitle || "Chưa có nội dung câu hỏi"}</RichText>
                    </div>
                    {ans.awardedScore !== undefined && ans.maxScore !== undefined && (
                      <span className="text-[11px] text-blue-600 font-bold shrink-0">
                        {ans.awardedScore}/{ans.maxScore}đ
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px] flex flex-wrap items-baseline gap-1">
                    <span className="shrink-0">Đáp án đã nộp:</span>
                    {ans.submittedAnswers?.length ? (
                      <RichText className="font-medium text-slate-700 dark:text-slate-200 [&>p]:my-0">
                        {ans.submittedAnswers.join(", ")}
                      </RichText>
                    ) : (
                      <span className="font-medium text-slate-700 dark:text-slate-200">Chưa có dữ liệu</span>
                    )}
                  </div>
                  {showAnswersAfterSubmit && ans.correctAnswers && ans.correctAnswers.length > 0 && (
                    <div className="text-emerald-700 dark:text-emerald-300 text-[11px] flex flex-wrap items-baseline gap-1">
                      <span className="shrink-0 font-semibold">Đáp án đúng:</span>
                      <RichText className="font-bold text-emerald-800 dark:text-emerald-200 [&>p]:my-0">
                        {ans.correctAnswers.join(", ")}
                      </RichText>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
