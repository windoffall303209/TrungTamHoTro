"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { toLocalDateTimeInput } from "@/features/academic/exams.shared";
import { apiRequest } from "@/lib/api-client";
import { localDateTimeToIso, parseLocalDateTimeInput } from "@/lib/date-time";
import type { RoleCode } from "@/lib/app-types";
import type { Exam, ExamAttempt, Question } from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { ScoreStepperInput } from "@/shared/ui/score-stepper-input";
import { FieldError, withInputError } from "@/shared/ui/ui";
import {
  sanitizeIntegerInput,
  sanitizeSingleLineInput,
  validateIntegerRange,
  validateTextLength,
} from "@wind-of-fall/contracts";
import type { ClassQuestion } from "@/features/class-workspace/instructor/instructor-class-workspace.helpers";
import {
  QUESTION_TYPE_LABELS,
  fieldClass,
  type EditableExamQuestion,
} from "./class-work-modals.shared";

/** Modal chỉnh sửa bài tập trắc nghiệm trực tiếp trong màn hình lớp học. */
export function ClassExamEditModal({
  exam,
  roleCode,
  classCourseId,
  classEndAt,
  classQuestions,
  onClose,
  onSaved,
}: {
  exam: Exam | null;
  roleCode: RoleCode;
  classCourseId?: string;
  classEndAt?: string;
  classQuestions: ClassQuestion[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { notify } = useApp();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasAttempts, setHasAttempts] = useState(false);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [title, setTitle] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [openAt, setOpenAt] = useState("");
  const [closeAt, setCloseAt] = useState("");
  const [attemptLimit, setAttemptLimit] = useState(1);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [aiTutorEnabled, setAiTutorEnabled] = useState(false);
  const [showAnswersAfterSubmit, setShowAnswersAfterSubmit] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [balanceTargetScore, setBalanceTargetScore] = useState(10);
  const [questions, setQuestions] = useState<EditableExamQuestion[]>([]);
  const [selectedBankQuestionId, setSelectedBankQuestionId] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    closeAt?: string;
    durationMinutes?: string;
    attemptLimit?: string;
  }>({});

  useEffect(() => {
    if (!exam) return;
    const controller = new AbortController();
    setTitle(exam.title);
    setDurationMinutes(exam.durationMinutes);
    setOpenAt(toLocalDateTimeInput(exam.openAt));
    setCloseAt(toLocalDateTimeInput(exam.closeAt));
    setAttemptLimit(exam.attemptLimit);
    setShuffleQuestions(Boolean(exam.shuffleQuestions));
    setAiTutorEnabled(Boolean(exam.aiTutorEnabled));
    setShowAnswersAfterSubmit(Boolean(exam.showAnswersAfterSubmit));
    setHidden(Boolean(exam.hidden));
    setBalanceTargetScore(exam.totalScore >= 0.25 ? exam.totalScore : 10);
    setQuestions([]);
    setSelectedBankQuestionId("");
    setLoading(true);
    setHasAttempts(false);
    setAttemptsCount(0);

    void Promise.all([
      apiRequest<Question[]>(`/instructor/exams/${encodeURIComponent(exam.id)}/preview`, {
        roleCode,
        signal: controller.signal,
      }),
      apiRequest<ExamAttempt[]>(`/instructor/exam-attempts?examId=${encodeURIComponent(exam.id)}`, {
        roleCode,
        signal: controller.signal,
      }).catch(() => [] as ExamAttempt[]),
    ])
      .then(([previewRows, attempts]) => {
        if (controller.signal.aborted) return;
        const rows = Array.isArray(previewRows) ? previewRows : [];
        const defaultScore = Math.round((exam.totalScore / Math.max(1, rows.length)) * 100) / 100;
        setQuestions(
          rows.map((q) => ({
            id: q.id,
            originalId: q.id,
            content: q.content,
            type: q.type,
            options: [...q.options],
            correctAnswers: [...q.correctAnswers],
            score: exam.questionScores?.[q.id] ?? defaultScore,
          })),
        );
        const count = Array.isArray(attempts) ? attempts.length : 0;
        setAttemptsCount(count);
        setHasAttempts(count > 0);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          notify(error instanceof Error ? error.message : "Không tải được dữ liệu đề thi để chỉnh sửa.", "error");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [exam, roleCode, notify]);

  if (!exam) return null;

  const computedTotalScore = Math.round(questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0) * 100) / 100;
  const availableBankQuestions = classQuestions.filter(
    (q) => q.status === "PUBLISHED" && !questions.some((entry) => entry.id === q.id || entry.originalId === q.id),
  );

  // Cập nhật thuộc tính một câu hỏi đang chỉnh sửa trong modal đề thi.
  const updateQuestion = (index: number, patch: Partial<EditableExamQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch, dirtyContent: patch.dirtyContent ?? true } : q)),
    );
  };

  // Chia đều điểm tổng mục tiêu cho các câu hỏi hiện có trong đề.
  const handleBalanceScores = () => {
    if (!questions.length) return;
    const target = balanceTargetScore >= 0.25 ? balanceTargetScore : 10;
    const base = Math.floor((target / questions.length) * 100) / 100;
    const remainder = Math.round((target - base * (questions.length - 1)) * 100) / 100;
    setQuestions((prev) =>
      prev.map((q, idx) => ({ ...q, score: idx === prev.length - 1 ? remainder : base })),
    );
  };

  // Thêm nhanh một câu hỏi trắc nghiệm mới trực tiếp vào danh sách câu của đề.
  const handleAddInlineQuestion = () => {
    const newId = `new-${crypto.randomUUID()}`;
    setQuestions((prev) => [
      ...prev,
      {
        id: newId,
        content: "",
        type: "SINGLE_CHOICE",
        options: ["A. Phương án A", "B. Phương án B", "C. Phương án C", "D. Phương án D"],
        correctAnswers: ["A. Phương án A"],
        score: 1,
        isNew: true,
      },
    ]);
  };

  // Đưa câu hỏi đã chọn từ ngân hàng câu hỏi lớp vào danh sách câu của đề.
  const handleAddFromBank = () => {
    const picked = availableBankQuestions.find((q) => q.id === selectedBankQuestionId);
    if (!picked) return;
    const mappedType: Question["type"] =
      picked.type === "Tự luận" ? "ESSAY"
        : picked.type === "Nhiều đáp án" ? "MULTIPLE_CHOICE"
          : picked.type === "Đúng / Sai" ? "TRUE_FALSE"
            : picked.type === "Điền khuyết" ? "SHORT_ANSWER"
              : "SINGLE_CHOICE";
    const opts = picked.options ?? [];
    const answers = (picked.correctAnswers ?? [])
      .map((idx) => opts[idx])
      .filter((val): val is string => Boolean(val));
    setQuestions((prev) => [
      ...prev,
      {
        id: picked.id,
        originalId: picked.id,
        content: picked.content,
        type: mappedType,
        options: [...opts],
        correctAnswers: answers,
        score: 1,
      },
    ]);
    setSelectedBankQuestionId("");
  };

  // Kiểm tra hợp lệ thời gian/thang điểm và lưu cấu hình chỉnh sửa đề thi lên API.
  const handleSave = async () => {
    if (saving || loading) return;
    const trimmedTitle = title.trim();
    const parsedOpen = parseLocalDateTimeInput(openAt);
    const parsedClose = parseLocalDateTimeInput(closeAt);
    const openMs = parsedOpen ? parsedOpen.getTime() : NaN;
    const closeMs = parsedClose ? parsedClose.getTime() : NaN;
    const classEndMs = classEndAt ? Date.parse(classEndAt) : NaN;
    const nextFieldErrors = {
      title: validateTextLength(trimmedTitle, 3, 255, "Tiêu đề bài tập") || undefined,
      closeAt:
        !Number.isFinite(openMs) || !Number.isFinite(closeMs) || closeMs <= openMs
          ? "Thời gian đóng đề phải hợp lệ và muộn hơn thời gian mở."
          : Number.isFinite(classEndMs) && closeMs > classEndMs
            ? "Hạn nộp không được vượt quá ngày kết thúc lớp."
            : undefined,
      durationMinutes:
        validateIntegerRange(durationMinutes, 1, 600, "Thời lượng (phút)") || undefined,
      attemptLimit:
        validateIntegerRange(attemptLimit, 1, 10, "Số lần làm bài tối đa") || undefined,
    };
    setFieldErrors(nextFieldErrors);
    if (Object.values(nextFieldErrors).some(Boolean)) {
      return;
    }
    if (questions.length === 0) {
      notify("Đề trắc nghiệm cần ít nhất một câu hỏi.", "error");
      return;
    }
    if (!hasAttempts) {
      for (const [idx, q] of questions.entries()) {
        const cleanOptions = q.options.map((opt) => opt.trim()).filter(Boolean);
        const cleanAnswers = q.correctAnswers.map((ans) => ans.trim()).filter(Boolean);
        if (q.content.trim().length < 5) {
          notify(`Câu ${idx + 1}: nội dung cần ít nhất 5 ký tự.`, "error");
          return;
        }
        if (["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"].includes(q.type)) {
          if (cleanOptions.length < 2 || new Set(cleanOptions).size !== cleanOptions.length) {
            notify(`Câu ${idx + 1}: cần ít nhất 2 phương án không trùng nhau.`, "error");
            return;
          }
          if (!cleanAnswers.length || !cleanAnswers.every((ans) => cleanOptions.includes(ans))) {
            notify(`Câu ${idx + 1}: cần chọn ít nhất một đáp án đúng thuộc danh sách phương án.`, "error");
            return;
          }
        } else if (!cleanAnswers.length) {
          notify(`Câu ${idx + 1}: cần nhập ít nhất một đáp án hoặc ý tham khảo.`, "error");
          return;
        }
        if (!Number.isFinite(q.score) || q.score < 0.01) {
          notify(`Câu ${idx + 1}: điểm câu hỏi phải từ 0,01 trở lên.`, "error");
          return;
        }
      }
      if (computedTotalScore < 0.25) {
        notify("Tổng điểm của đề phải đạt ít nhất 0,25 điểm.", "error");
        return;
      }
    }

    setSaving(true);
    try {
      let currentVersion = exam.version;
      if (hidden !== Boolean(exam.hidden)) {
        const vis = await apiRequest<{ hidden: boolean; version: number }>(
          `/instructor/exams/${encodeURIComponent(exam.id)}/visibility`,
          {
            method: "PATCH",
            roleCode,
            body: JSON.stringify({ hidden, expectedVersion: currentVersion }),
          },
        );
        currentVersion = vis.version;
      }

      const resolvedQuestions = [...questions];
      if (!hasAttempts) {
        for (let i = 0; i < resolvedQuestions.length; i += 1) {
          const entry = resolvedQuestions[i]!;
          if (entry.isNew || !entry.dirtyContent || !entry.originalId) continue;
          const cleanOptions = entry.options.map((opt) => opt.trim()).filter(Boolean);
          const cleanAnswers = entry.correctAnswers.map((ans) => ans.trim()).filter(Boolean);
          const updatedQuestion = await apiRequest<Question>(
            `/instructor/exams/${encodeURIComponent(exam.id)}/questions/${encodeURIComponent(entry.originalId)}`,
            {
              method: "PATCH",
              roleCode,
              body: JSON.stringify({
                content: entry.content.trim(),
                options: cleanOptions,
                correctAnswers: cleanAnswers,
                expectedVersion: currentVersion,
              }),
            },
          );
          resolvedQuestions[i] = { ...entry, id: updatedQuestion.id, originalId: updatedQuestion.id };
          currentVersion += 1;
        }

        const brandNew = resolvedQuestions.filter((q) => q.isNew);
        if (brandNew.length > 0) {
          if (!classCourseId) {
            throw new Error("Lớp chưa liên kết khóa học nên không thể thêm câu hỏi mới.");
          }
          const imported = await apiRequest<Array<{ row: number; status: string; questionId?: string; message: string }>>(
            "/instructor/question-bank/questions/import",
            {
              method: "POST",
              roleCode,
              body: JSON.stringify({
                questions: brandNew.map((q) => ({
                  courseId: classCourseId,
                  type: q.type,
                  content: q.content.trim(),
                  options: q.options.map((opt) => opt.trim()).filter(Boolean),
                  correctAnswers: q.correctAnswers.map((ans) => ans.trim()).filter(Boolean),
                  difficulty: 2,
                  tags: ["Trắc nghiệm", "Chỉnh sửa trong lớp"],
                })),
              }),
            },
          );
          const createdIds = imported.map((item) => item.questionId);
          if (createdIds.some((idVal) => !idVal)) {
            throw new Error("Không thể lưu câu hỏi mới vào ngân hàng.");
          }
          let cursor = 0;
          for (let i = 0; i < resolvedQuestions.length; i += 1) {
            if (resolvedQuestions[i]!.isNew) {
              resolvedQuestions[i] = { ...resolvedQuestions[i]!, id: createdIds[cursor]!, isNew: false };
              cursor += 1;
            }
          }
        }
      }

      const finalQuestionIds = hasAttempts ? exam.questionIds : resolvedQuestions.map((q) => q.id);
      const finalTotalScore = hasAttempts ? exam.totalScore : computedTotalScore;
      const finalDuration = hasAttempts ? exam.durationMinutes : durationMinutes;
      const finalScores = hasAttempts
        ? finalQuestionIds.map((qid) => ({
            questionId: qid,
            score: exam.questionScores?.[qid] ?? Math.round((exam.totalScore / Math.max(1, finalQuestionIds.length)) * 100) / 100,
          }))
        : resolvedQuestions.map((q) => ({ questionId: q.id, score: Number(q.score) }));

      await apiRequest<Exam>(`/instructor/exams/${encodeURIComponent(exam.id)}`, {
        method: "PATCH",
        roleCode,
        body: JSON.stringify({
          classId: exam.classId,
          title: trimmedTitle,
          questionIds: finalQuestionIds,
          durationMinutes: finalDuration,
          totalScore: finalTotalScore,
          openAt: localDateTimeToIso(openAt),
          closeAt: localDateTimeToIso(closeAt),
          attemptLimit,
          shuffleQuestions,
          aiTutorEnabled,
          showAnswersAfterSubmit,
          ...(exam.randomSeed ? { randomSeed: exam.randomSeed } : {}),
          scoreAllocations: finalScores,
          expectedVersion: currentVersion,
        }),
      });

      await onSaved();
      notify("Đã cập nhật bài tập trắc nghiệm.", "success");
      onClose();
    } catch (error: unknown) {
      notify(error instanceof Error ? error.message : "Không thể cập nhật bài tập trắc nghiệm.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-exam-edit-title"
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="class-exam-edit-title" className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Chỉnh sửa bài tập trắc nghiệm: {exam.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cập nhật cấu hình, thời hạn và nội dung câu hỏi ngay trong lớp học.
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng chỉnh sửa bài tập trắc nghiệm"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
              <LoaderCircle size={18} className="animate-spin text-blue-600" />
              <span>Đang tải dữ liệu đề...</span>
            </div>
          ) : (
            <>
              {hasAttempts && (
                <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <p>
                    Đề đã có {attemptsCount} lượt làm bài của học sinh. Câu hỏi, thời lượng và thang điểm được khóa để bảo toàn điểm đã chấm; bạn vẫn có thể chỉnh tiêu đề, thời gian mở/đóng, số lượt làm, xáo trộn và trạng thái ẩn/hiện.
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="edit-exam-title" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    Tiêu đề bài tập <span className="text-rose-500">*</span>
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.title) || undefined}
                    id="edit-exam-title"
                    type="text"
                    maxLength={255}
                    value={title}
                    onChange={(event) => {
                      const cleaned = sanitizeSingleLineInput(event.target.value, 255);
                      setTitle(cleaned);
                      if (fieldErrors.title) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          title: validateTextLength(cleaned, 3, 255, "Tiêu đề bài tập") || undefined,
                        }));
                      }
                    }}
                    className={withInputError(fieldClass, fieldErrors.title)}
                  />
                  <FieldError message={fieldErrors.title} />
                </div>

                <div>
                  <label htmlFor="edit-exam-open" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    Thời gian mở
                  </label>
                  <input
                    id="edit-exam-open"
                    type="datetime-local"
                    value={openAt}
                    onChange={(event) => {
                      setOpenAt(event.target.value);
                      if (fieldErrors.closeAt) setFieldErrors((prev) => ({ ...prev, closeAt: undefined }));
                    }}
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label htmlFor="edit-exam-close" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    Hạn nộp / Đóng đề
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.closeAt) || undefined}
                    id="edit-exam-close"
                    type="datetime-local"
                    value={closeAt}
                    onChange={(event) => {
                      setCloseAt(event.target.value);
                      if (fieldErrors.closeAt) setFieldErrors((prev) => ({ ...prev, closeAt: undefined }));
                    }}
                    className={withInputError(fieldClass, fieldErrors.closeAt)}
                  />
                  <FieldError message={fieldErrors.closeAt} />
                </div>

                <div>
                  <label htmlFor="edit-exam-duration" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    Thời lượng (phút)
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.durationMinutes) || undefined}
                    id="edit-exam-duration"
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    disabled={hasAttempts}
                    value={durationMinutes || ""}
                    onChange={(event) => {
                      const digits = sanitizeIntegerInput(event.target.value, 3);
                      setDurationMinutes(digits ? Number(digits) : 0);
                      setFieldErrors((prev) => ({
                        ...prev,
                        durationMinutes:
                          validateIntegerRange(digits, 1, 600, "Thời lượng (phút)") || undefined,
                      }));
                    }}
                    className={withInputError(`${fieldClass} disabled:opacity-60`, fieldErrors.durationMinutes)}
                  />
                  <FieldError message={fieldErrors.durationMinutes} />
                </div>

                <div>
                  <label htmlFor="edit-exam-attempts" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                    Số lần làm bài tối đa
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.attemptLimit) || undefined}
                    id="edit-exam-attempts"
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    value={attemptLimit || ""}
                    onChange={(event) => {
                      const digits = sanitizeIntegerInput(event.target.value, 2);
                      setAttemptLimit(digits ? Number(digits) : 0);
                      setFieldErrors((prev) => ({
                        ...prev,
                        attemptLimit:
                          validateIntegerRange(digits, 1, 10, "Số lần làm bài tối đa") || undefined,
                      }));
                    }}
                    className={withInputError(fieldClass, fieldErrors.attemptLimit)}
                  />
                  <FieldError message={fieldErrors.attemptLimit} />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(event) => setShuffleQuestions(event.target.checked)}
                    className="size-4 accent-blue-600"
                  />
                  <span>Xáo trộn thứ tự câu hỏi</span>
                </label>

                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hidden}
                    onChange={(event) => setHidden(event.target.checked)}
                    className="size-4 accent-blue-600"
                  />
                  <span>Ẩn bài tập với học sinh</span>
                </label>

                <label className="inline-flex items-center gap-2 font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiTutorEnabled}
                    onChange={(event) => setAiTutorEnabled(event.target.checked)}
                    className="size-4 accent-indigo-600"
                  />
                  <span>Cho phép hỏi đáp AI dẫn dắt theo từng câu</span>
                </label>

                <label className="inline-flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAnswersAfterSubmit}
                    onChange={(event) => setShowAnswersAfterSubmit(event.target.checked)}
                    className="size-4 accent-emerald-600"
                  />
                  <span>Cho phép học sinh xem đáp án sau khi làm xong bài</span>
                </label>
              </div>

              <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      Câu hỏi trong đề ({questions.length} câu · Tổng {computedTotalScore} điểm)
                    </h3>
                  </div>
                  {!hasAttempts && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">Thang chia đều:</span>
                      <ScoreStepperInput
                        ariaLabel="Thang điểm chia đều đề thi"
                        stepTargetLabel="thang điểm chia đều"
                        min={0.25}
                        max={1000}
                        value={balanceTargetScore}
                        onChange={(val) => setBalanceTargetScore(val >= 0.25 ? val : 0.25)}
                      />
                      <button
                        type="button"
                        onClick={handleBalanceScores}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Chia đều điểm
                      </button>
                      <button
                        type="button"
                        onClick={handleAddInlineQuestion}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2.5 py-1.5 font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>Thêm câu hỏi</span>
                      </button>
                    </div>
                  )}
                </div>

                {!hasAttempts && availableBankQuestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3 border border-slate-200/80 dark:border-slate-800">
                    <select
                      aria-label="Chọn câu hỏi từ ngân hàng lớp"
                      value={selectedBankQuestionId}
                      onChange={(event) => setSelectedBankQuestionId(event.target.value)}
                      className={`${fieldClass} flex-1`}
                    >
                      <option value="">-- Thêm câu đã xuất bản từ ngân hàng lớp --</option>
                      {availableBankQuestions.map((bankQ) => (
                        <option key={bankQ.id} value={bankQ.id}>
                          {bankQ.content.slice(0, 90)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedBankQuestionId}
                      onClick={handleAddFromBank}
                      className="rounded-lg bg-slate-900 px-3 py-2 font-bold text-white disabled:opacity-40 dark:bg-white dark:text-slate-900 cursor-pointer"
                    >
                      Thêm vào đề
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  {questions.map((q, qIdx) => {
                    const isChoice = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"].includes(q.type);
                    return (
                      <div key={q.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900/60">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900 dark:text-slate-100">
                            Câu {qIdx + 1} · {QUESTION_TYPE_LABELS[q.type] ?? q.type}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                              <span>Điểm:</span>
                              <ScoreStepperInput
                                ariaLabel={`Điểm câu ${qIdx + 1}`}
                                stepTargetLabel={`câu ${qIdx + 1}`}
                                min={0.25}
                                max={1000}
                                disabled={hasAttempts}
                                value={q.score}
                                onChange={(val) =>
                                  updateQuestion(qIdx, { score: val, dirtyContent: q.dirtyContent })
                                }
                              />
                            </span>
                            {!hasAttempts && questions.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Xóa câu ${qIdx + 1}`}
                                onClick={() => setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        <textarea
                          aria-label={`Nội dung câu ${qIdx + 1}`}
                          rows={2}
                          disabled={hasAttempts}
                          value={q.content}
                          onChange={(event) => updateQuestion(qIdx, { content: event.target.value })}
                          className={`${fieldClass} disabled:opacity-60`}
                        />

                        {isChoice ? (
                          <div className="space-y-2">
                            {q.options.map((opt, optIdx) => {
                              const checked = q.correctAnswers.includes(opt);
                              return (
                                <div key={`${q.id}-opt-${optIdx}`} className="flex items-center gap-2">
                                  <input
                                    type={q.type === "MULTIPLE_CHOICE" ? "checkbox" : "radio"}
                                    name={`edit-q-${q.id}`}
                                    disabled={hasAttempts}
                                    checked={checked}
                                    onChange={() => {
                                      if (q.type === "MULTIPLE_CHOICE") {
                                        const nextAns = checked
                                          ? q.correctAnswers.filter((ans) => ans !== opt)
                                          : [...q.correctAnswers, opt];
                                        updateQuestion(qIdx, { correctAnswers: nextAns });
                                      } else {
                                        updateQuestion(qIdx, { correctAnswers: [opt] });
                                      }
                                    }}
                                    className="size-4 accent-emerald-600 shrink-0"
                                    title="Đánh dấu đáp án đúng"
                                  />
                                  <input
                                    type="text"
                                    disabled={hasAttempts}
                                    value={opt}
                                    onChange={(event) => {
                                      const nextText = event.target.value;
                                      const nextOptions = q.options.map((item, idx) => (idx === optIdx ? nextText : item));
                                      const nextAnswers = q.correctAnswers.map((ans) => (ans === opt ? nextText : ans));
                                      updateQuestion(qIdx, { options: nextOptions, correctAnswers: nextAnswers });
                                    }}
                                    className={`${fieldClass} flex-1 disabled:opacity-60`}
                                  />
                                  {!hasAttempts && q.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextOptions = q.options.filter((_, idx) => idx !== optIdx);
                                        const nextAnswers = q.correctAnswers.filter((ans) => ans !== opt);
                                        updateQuestion(qIdx, {
                                          options: nextOptions,
                                          correctAnswers: nextAnswers.length ? nextAnswers : [nextOptions[0]!],
                                        });
                                      }}
                                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                      title="Xóa phương án"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                            {!hasAttempts && (
                              <button
                                type="button"
                                onClick={() => {
                                  const letter = String.fromCharCode(65 + q.options.length);
                                  updateQuestion(qIdx, { options: [...q.options, `${letter}. Phương án ${letter}`] });
                                }}
                                className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                              >
                                + Thêm phương án
                              </button>
                            )}
                          </div>
                        ) : (
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-slate-500">
                              Đáp án / ý tham khảo (mỗi dòng một ý):
                            </label>
                            <textarea
                              rows={2}
                              disabled={hasAttempts}
                              value={q.correctAnswers.join("\n")}
                              onChange={(event) =>
                                updateQuestion(qIdx, {
                                  correctAnswers: event.target.value.split("\n"),
                                })
                              }
                              className={`${fieldClass} disabled:opacity-60`}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </footer>
      </section>
    </div>
  );
}
