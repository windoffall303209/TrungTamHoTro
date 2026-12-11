"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import type { Assignment } from "@/lib/learning-types";
import { formatFileSize } from "@/lib/materials";

/** Modal làm thử bài tập tự luận giống học sinh, trả kết quả mô phỏng nhưng không lưu lịch sử vào hệ thống. */
export function ClassAssignmentTrialModal({
  assignment,
  locale,
  onClose,
  onPreviewMaterial,
  onDownloadMaterial,
}: {
  assignment: Assignment | null;
  locale: string;
  onClose: () => void;
  onPreviewMaterial: (materialId: string) => void;
  onDownloadMaterial: (materialId: string) => void;
}) {
  const [content, setContent] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [submittedPreview, setSubmittedPreview] = useState<{
    content: string;
    fileNames: string[];
    submittedAt: string;
  } | null>(null);

  useEffect(() => {
    setContent("");
    setFiles([]);
    setError("");
    setSubmittedPreview(null);
  }, [assignment?.id]);

  if (!assignment) return null;

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  // Xử lý nộp thử bài tập tự luận của giảng viên mà không ghi dữ liệu vào hệ thống.
  const handleTrialSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!content.trim() && files.length === 0) {
      setError("Nhập nội dung bài làm hoặc đính kèm ít nhất một tệp để nộp thử.");
      return;
    }
    setError("");
    setSubmittedPreview({
      content: content.trim(),
      fileNames: files.map((file) => `${file.name} (${formatFileSize(file.size)})`),
      submittedAt: new Date().toLocaleString(locale),
    });
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col w-screen h-dvh bg-slate-50 dark:bg-slate-950 overflow-hidden" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="essay-trial-title"
        className="flex flex-col w-full h-full bg-white dark:bg-slate-900 overflow-hidden"
      >
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Làm thử bài tập
            </span>
            <h2 id="essay-trial-title" className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white break-words">
              {assignment.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Hạn nộp: {new Date(assignment.dueAt).toLocaleString(locale)} · Điểm tối đa: {assignment.maxScore}
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng làm thử tự luận"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X size={19} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto w-full max-w-6xl">
            {submittedPreview ? (
              <div className="mx-auto max-w-3xl space-y-5">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-800 dark:bg-emerald-950/30 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-extrabold text-sm">
                    <CheckCircle2 size={18} />
                    <span>Đã nộp bài thử thành công</span>
                  </div>
                  <p className="text-xs text-emerald-800 dark:text-emerald-200">
                    Thời gian nộp thử: {submittedPreview.submittedAt} · Độ dài văn bản: {wordCount} từ · Tệp đính kèm: {submittedPreview.fileNames.length}
                  </p>
                </div>

                {submittedPreview.content && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase text-slate-500">Nội dung bài làm đã nhập</h3>
                    <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                      {submittedPreview.content}
                    </p>
                  </div>
                )}

                {submittedPreview.fileNames.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase text-slate-500">Tệp đã chọn</h3>
                    <ul className="list-disc pl-5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                      {submittedPreview.fileNames.map((name, idx) => (
                        <li key={`${name}-${idx}`}>{name}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {assignment.rubric.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase text-slate-500">
                      Thang điểm chấm đối chiếu ({assignment.maxScore} điểm)
                    </h3>
                    {assignment.rubric.map((criterion) => (
                      <div key={criterion.id} className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{criterion.title}</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">{criterion.maxPoints} điểm</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <form id="essay-trial-form" onSubmit={handleTrialSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-4">
                  {assignment.instructions && (
                    <div className="rounded-2xl bg-slate-50 p-5 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                      <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">Đề bài</h3>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {assignment.instructions}
                      </p>
                    </div>
                  )}

                  {assignment.sourceMaterial && (
                    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 dark:border-sky-900 dark:bg-sky-950/30">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">Tệp đề bài</h3>
                      <p className="mt-1 break-all text-xs text-slate-700 dark:text-slate-300">
                        {assignment.sourceMaterial.name}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onPreviewMaterial(assignment.sourceMaterial!.id)}
                          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                        >
                          Xem đề
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadMaterial(assignment.sourceMaterial!.id)}
                          className="rounded-lg border border-sky-300 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:text-sky-200 cursor-pointer"
                        >
                          Tải đề về
                        </button>
                      </div>
                    </div>
                  )}

                  {assignment.rubric.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-2">
                      <h3 className="text-xs font-bold text-slate-500 uppercase">
                        Thang điểm chấm đối chiếu ({assignment.maxScore} điểm)
                      </h3>
                      {assignment.rubric.map((criterion) => (
                        <div key={criterion.id} className="flex items-center justify-between text-xs pt-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{criterion.title}</span>
                          <span className="font-bold text-blue-600 dark:text-blue-400">{criterion.maxPoints} điểm</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <label htmlFor="essay-trial-content" className="mb-1.5 block text-xs font-bold text-slate-800 dark:text-slate-100">
                      Nội dung bài làm
                    </label>
                    <textarea
                      id="essay-trial-content"
                      value={content}
                      onChange={(event) => setContent(event.target.value)}
                      rows={14}
                      placeholder="Nhập nội dung bài làm thử của bạn..."
                      className="w-full resize-y rounded-2xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4">
                    <span className="mb-2 block text-xs font-bold text-slate-800 dark:text-slate-100">
                      Tệp đính kèm
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        htmlFor="essay-trial-files"
                        className="inline-flex items-center gap-2 rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-200 dark:bg-sky-950/60 dark:text-sky-200 cursor-pointer"
                      >
                        <span>Chọn tệp</span>
                        <input
                          id="essay-trial-files"
                          type="file"
                          multiple
                          accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.txt"
                          onChange={(event) => {
                            const picked = Array.from(event.target.files ?? []);
                            if (picked.length) setFiles((prev) => [...prev, ...picked].slice(0, 5));
                            event.target.value = "";
                          }}
                          className="sr-only"
                        />
                      </label>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {files.length === 0 ? "Chưa có tệp nào được chọn" : `Đã chọn ${files.length} tệp`}
                      </span>
                    </div>
                    {files.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== index))}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Bỏ tệp
                        </button>
                      </div>
                    ))}
                  </div>

                  {error && (
                    <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {error}
                    </p>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap justify-end gap-2.5 border-t border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
          {submittedPreview ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSubmittedPreview(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Làm thử lại
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                Đóng
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                form="essay-trial-form"
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Nộp bài thử
              </button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}
