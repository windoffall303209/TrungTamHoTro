"use client";
import { useState } from "react";
import { SubmissionFile } from "@/features/academic/submission-file";
import { AssignmentAiGrading } from "@/features/academic/assignment-ai-grading";
import { Button, Field, inputClass, Modal, withInputError } from "@/shared/ui/ui";
import {
  sanitizeDecimalInput,
  sanitizeMultilineInput,
  validateDecimalRange,
} from "@wind-of-fall/contracts";
import type { useAcademicModel } from "./use-academic-model";

/** Chấm bài tập theo tiêu chí rubric và phản hồi giảng viên. */
export function AssignmentGradingDialog({
  model,
}: {
  model: Pick<
    ReturnType<typeof useAcademicModel>,
    | "reviewing"
    | "grading"
    | "setGrading"
    | "rubricScores"
    | "setRubricScores"
    | "feedback"
    | "setFeedback"
    | "canTeach"
    | "grade"
  >;
}) {
  const {
    reviewing,
    grading,
    setGrading,
    rubricScores,
    setRubricScores,
    feedback,
    setFeedback,
    canTeach,
    grade,
  } = model;
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [scoreErrors, setScoreErrors] = useState<Record<string, string>>({});

  /** Kiểm tra điểm từng tiêu chí nằm trong [0, maxPoints] trước khi gửi lưu điểm. */
  const handleGradeSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    for (const criterion of reviewing?.rubric ?? []) {
      const value = scoreDrafts[criterion.id] ?? String(rubricScores[criterion.id] ?? 0);
      const err = validateDecimalRange(value, 0, criterion.maxPoints, criterion.title);
      if (err) nextErrors[criterion.id] = err;
    }
    setScoreErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    await grade(event);
  };

  return (
    <Modal
      open={Boolean(grading)}
      onClose={() => {
        setGrading(null);
        setScoreDrafts({});
        setScoreErrors({});
      }}
      title={`Chấm bài · ${grading?.learnerName ?? ""}`}
    >
      <form noValidate className="space-y-4" onSubmit={(event) => void handleGradeSubmit(event)}>
        <div className="max-h-40 overflow-auto border-y border-slate-200 dark:border-slate-800 p-3 text-sm leading-6 whitespace-pre-wrap">
          {grading?.content || "Bài nộp chỉ có tệp đính kèm."}
        </div>
        {grading?.attachments.length ? (
          <div>
            <p className="mb-2 text-sm font-bold">Tệp bài làm</p>
            <div className="flex flex-wrap gap-2">
              {grading.attachments.map((file) => (
                  <SubmissionFile key={file.id} submissionId={grading.id} file={file} showImage />
                ))}
            </div>
          </div>
        ) : null}
        {canTeach && grading && reviewing ? (
          <AssignmentAiGrading
            assignment={reviewing}
            submission={grading}
            hasExistingDraft={
              feedback.trim().length > 0 ||
              Object.values(rubricScores).some((score) => Number(score) > 0)
            }
            onUse={(scores, nextFeedback) => {
              setRubricScores(scores);
              setFeedback(nextFeedback);
            }}
            onApplyScores={(scores) => {
              setRubricScores(scores);
            }}
            onApplyFeedback={(nextFeedback) => {
              setFeedback(nextFeedback);
            }}
            onApplyCriterion={(criterionId, score) => {
              setRubricScores({
                ...rubricScores,
                [criterionId]: score,
              });
            }}
          />
        ) : null}
        {reviewing?.rubric.map((criterion) => (
          <Field
            error={scoreErrors[criterion.id]}
            key={criterion.id}
            label={`${criterion.title} — tối đa ${criterion.maxPoints}`}
          >
            <input
              aria-invalid={Boolean(scoreErrors[criterion.id]) || undefined}
              className={withInputError(inputClass, scoreErrors[criterion.id])}
              inputMode="decimal"
              required
              type="text"
              value={scoreDrafts[criterion.id] ?? String(rubricScores[criterion.id] ?? 0)}
              onBlur={() =>
                setScoreDrafts((prev) => {
                  const next = { ...prev };
                  delete next[criterion.id];
                  return next;
                })
              }
              onChange={(event) => {
                const cleaned = sanitizeDecimalInput(event.target.value, 2, 7);
                setScoreDrafts((prev) => ({ ...prev, [criterion.id]: cleaned }));
                const parsed = cleaned && cleaned !== "." ? Number(cleaned) : 0;
                setRubricScores({
                  ...rubricScores,
                  [criterion.id]: Number.isFinite(parsed) ? parsed : 0,
                });
                const err = validateDecimalRange(cleaned, 0, criterion.maxPoints, criterion.title);
                setScoreErrors((prev) => {
                  const next = { ...prev };
                  if (err) next[criterion.id] = err;
                  else delete next[criterion.id];
                  return next;
                });
              }}
            />
          </Field>
        ))}
        <Field label="Nhận xét chi tiết cho học sinh">
          <textarea
            className={inputClass}
            maxLength={5000}
            placeholder="Ghi nhận ưu điểm, lỗi cần khắc phục hoặc gợi ý sửa bài..."
            rows={4}
            value={feedback}
            onChange={(event) => setFeedback(sanitizeMultilineInput(event.target.value, 5000))}
          />
        </Field>
        <Button type="submit">Lưu điểm</Button>
      </form>
    </Modal>
  );
}
