"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit2,
  Eye,
  EyeOff,
  LoaderCircle,
  Play,
  X,
} from "lucide-react";
import { QuestionImage } from "@/features/questions/question-image";
import { apiRequest } from "@/lib/api-client";
import type { RoleCode } from "@/lib/app-types";
import type { Assignment, Exam, Question } from "@/lib/learning-types";
import { RichText } from "@/shared/ui/ui";
import { QUESTION_TYPE_LABELS, isOptionMarkedCorrect } from "./class-work-modals.shared";

/** Modal xem đề bài tập trắc nghiệm ngay trong màn hình lớp học. */
export function ClassExamPreviewModal({
  exam,
  classNameLabel,
  roleCode,
  onClose,
  onTryExam,
  onEditExam,
}: {
  exam: Exam | null;
  classNameLabel: string;
  roleCode: RoleCode;
  onClose: () => void;
  onTryExam: (exam: Exam) => void;
  onEditExam: (exam: Exam) => void;
}) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!exam) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setQuestions([]);
    void apiRequest<Question[]>(`/instructor/exams/${encodeURIComponent(exam.id)}/preview`, {
      roleCode,
      signal: controller.signal,
    })
      .then((rows) => {
        if (!controller.signal.aborted) setQuestions(Array.isArray(rows) ? rows : []);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Không thể tải nội dung đề bài.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [exam, roleCode]);

  if (!exam) return null;

  const equalSplit = Math.round((exam.totalScore / Math.max(1, questions.length || exam.questionIds.length)) * 100) / 100;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-exam-preview-title"
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                Xem đề trắc nghiệm
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  exam.hidden
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {exam.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                <span>{exam.hidden ? "Đã ẩn với học sinh" : "Đang hiển thị"}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  exam.aiTutorEnabled
                    ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                <span>{exam.aiTutorEnabled ? "Hỏi đáp AI: Đang bật" : "Hỏi đáp AI: Đang tắt"}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  exam.showAnswersAfterSubmit
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                <span>{exam.showAnswersAfterSubmit ? "Xem đáp án: Cho phép" : "Xem đáp án: Đang tắt"}</span>
              </span>
            </div>
            <h2 id="class-exam-preview-title" className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
              {exam.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {classNameLabel} · Hiển thị theo thứ tự câu gốc khi tạo đề
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng xem đề"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={19} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-center">
              <p className="text-[11px] font-medium text-slate-500">Số câu hỏi</p>
              <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {questions.length || exam.questionIds.length} câu
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-center">
              <p className="text-[11px] font-medium text-slate-500">Thời lượng</p>
              <p className="mt-0.5 text-sm font-extrabold text-blue-600 dark:text-blue-400">
                {exam.durationMinutes} phút
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-center">
              <p className="text-[11px] font-medium text-slate-500">Tổng điểm</p>
              <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {exam.totalScore} điểm
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-center">
              <p className="text-[11px] font-medium text-slate-500">Thứ tự học viên</p>
              <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {exam.shuffleQuestions ? "Có xáo trộn" : "Theo thứ tự gốc"}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-slate-500">
              <LoaderCircle size={18} className="animate-spin text-blue-600" />
              <span>Đang tải danh sách câu hỏi...</span>
            </div>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
              {error}
            </div>
          ) : questions.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">Đề này chưa có câu hỏi nào.</p>
          ) : (
            <ol className="space-y-4">
              {questions.map((question, index) => (
                <li
                  key={question.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      Câu {index + 1} · {exam.questionScores?.[question.id] ?? equalSplit} điểm
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {QUESTION_TYPE_LABELS[question.type] ?? question.type}
                    </span>
                  </div>

                  {question.issues?.length ? (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 space-y-1">
                      {question.issues.map((issue) => (
                        <p key={issue} className="flex items-center gap-1.5">
                          <AlertTriangle size={13} />
                          <span>{issue}</span>
                        </p>
                      ))}
                    </div>
                  ) : null}

                  <RichText className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {question.content}
                  </RichText>

                  <QuestionImage imageUrl={question.imageUrl} />

                  {question.options.length > 0 ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, optIdx) => {
                        const correct = isOptionMarkedCorrect(option, optIdx, question.correctAnswers);
                        return (
                          <div
                            key={`${question.id}-${optIdx}`}
                            className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs sm:text-sm ${
                              correct
                                ? "border-emerald-400 bg-emerald-50/70 text-emerald-900 font-semibold dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                                : "border-slate-200 bg-slate-50/60 text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300"
                            }`}
                          >
                            <span className="grid size-6 shrink-0 place-items-center rounded-md border border-current text-[11px] font-bold">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <RichText className="min-w-0 flex-1 [&>p]:my-0">{option}</RichText>
                            {correct && (
                              <CheckCircle2
                                aria-label="Đáp án đúng"
                                size={16}
                                className="shrink-0 text-emerald-600 dark:text-emerald-400"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : question.correctAnswers.length > 0 ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/30">
                      <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        Đáp án / Ý tham khảo:
                      </p>
                      <div className="mt-1 space-y-1 text-xs text-emerald-900 dark:text-emerald-200">
                        {question.correctAnswers.map((ans) => (
                          <RichText key={ans}>{ans}</RichText>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={() => {
              onClose();
              onTryExam(exam);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Play size={14} />
            <span>Làm thử</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditExam(exam);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Edit2 size={14} />
            <span>Chỉnh sửa</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 cursor-pointer"
          >
            Đóng
          </button>
        </footer>
      </section>
    </div>
  );
}

/** Modal xem đề bài tập tự luận ngay trong màn hình lớp học. */
export function ClassAssignmentPreviewModal({
  assignment,
  locale,
  onClose,
  onPreviewMaterial,
  onDownloadMaterial,
  onTryAssignment,
  onEditAssignment,
}: {
  assignment: Assignment | null;
  locale: string;
  onClose: () => void;
  onPreviewMaterial: (materialId: string) => void;
  onDownloadMaterial: (materialId: string) => void;
  onTryAssignment: (assignment: Assignment) => void;
  onEditAssignment: (assignment: Assignment) => void;
}) {
  if (!assignment) return null;
  const hasDistinctDescription =
    Boolean(assignment.description?.trim()) &&
    assignment.description.trim() !== `Bài tập tự luận: ${assignment.title.trim()}`;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="assignment-preview-title"
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                Xem đề bài tự luận
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  assignment.hidden
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {assignment.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                <span>{assignment.hidden ? "Đã ẩn với học sinh" : "Đang hiển thị"}</span>
              </span>
            </div>
            <h2 id="assignment-preview-title" className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
              {assignment.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Hạn nộp: {new Date(assignment.dueAt).toLocaleString(locale)} · Thang điểm: {assignment.maxScore} điểm
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng xem đề bài tự luận"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={19} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {hasDistinctDescription && (
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">
              {assignment.description}
            </p>
          )}

          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Đề bài & Hướng dẫn
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800 dark:text-slate-200">
              {assignment.instructions}
            </p>
          </div>

          {assignment.sourceMaterial && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/30">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                Tệp đề đính kèm
              </h3>
              <p className="mt-1 break-all text-sm font-semibold text-slate-800 dark:text-slate-200">
                {assignment.sourceMaterial.name}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewMaterial(assignment.sourceMaterial!.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
                >
                  <Eye size={14} />
                  <span>Xem tệp</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadMaterial(assignment.sourceMaterial!.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:text-sky-200 dark:hover:bg-sky-950 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Tải tệp về</span>
                </button>
              </div>
            </div>
          )}

          {assignment.rubric.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Tiêu chí đánh giá ({assignment.rubric.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {assignment.rubric.map((criterion) => (
                  <div key={criterion.id} className="flex items-center justify-between gap-4 py-2 text-xs">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {criterion.title === "Mức độ hoàn thành" || criterion.title === "Nội dung"
                          ? "Phần tự luận"
                          : criterion.title}
                      </p>
                      {criterion.description && (
                        <p className="text-slate-500 dark:text-slate-400">{criterion.description}</p>
                      )}
                    </div>
                    <span className="shrink-0 font-extrabold text-blue-600 dark:text-blue-400">
                      {criterion.maxPoints} điểm
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={() => {
              onClose();
              onTryAssignment(assignment);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Play size={14} />
            <span>Làm thử</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditAssignment(assignment);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Edit2 size={14} />
            <span>Chỉnh sửa</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 cursor-pointer"
          >
            Đóng
          </button>
        </footer>
      </section>
    </div>
  );
}
