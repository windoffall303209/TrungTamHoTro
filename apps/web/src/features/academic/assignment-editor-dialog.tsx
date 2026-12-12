"use client";
import { useState } from "react";
import { SearchableSelect } from "@/shared/ui/searchable-select";
import { Button, Field, FieldError, inputClass, Modal, withInputError } from "@/shared/ui/ui";
import {
  sanitizeDecimalInput,
  sanitizeMultilineInput,
  sanitizeSingleLineInput,
  validateDecimalRange,
  validateTextLength,
} from "@wind-of-fall/contracts";
import { Plus } from "lucide-react";
import type { useAcademicModel } from "./use-academic-model";

/** Tạo hoặc sửa bài tập nháp cùng thang điểm đánh giá. */
export function AssignmentEditorDialog({
  model,
}: {
  model: Pick<
    ReturnType<typeof useAcademicModel>,
    | "classes"
    | "assignmentForm"
    | "setAssignmentForm"
    | "creatingAssignment"
    | "setCreatingAssignment"
    | "editingAssignment"
    | "setEditingAssignment"
    | "createAssignment"
  >;
}) {
  const {
    classes,
    assignmentForm,
    setAssignmentForm,
    creatingAssignment,
    setCreatingAssignment,
    editingAssignment,
    setEditingAssignment,
    createAssignment,
  } = model;
  const [errors, setErrors] = useState<{
    classId?: string;
    title?: string;
    description?: string;
    instructions?: string;
    dueAt?: string;
    maxScore?: string;
    rubric?: string;
  }>({});
  const [maxScoreDraft, setMaxScoreDraft] = useState<string | null>(null);
  const [criterionDrafts, setCriterionDrafts] = useState<Record<number, string>>({});

  /** Kiểm tra toàn bộ trường tạo/sửa bài tập và tổng điểm rubric trước khi gửi API. */
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const rubricSum = assignmentForm.rubric.reduce((sum, item) => sum + (Number(item.maxPoints) || 0), 0);
    const hasInvalidCriterion = assignmentForm.rubric.some(
      (item) =>
        item.title.trim().length < 2 ||
        item.description.trim().length < 2 ||
        !Number.isFinite(item.maxPoints) ||
        item.maxPoints < 0.25,
    );
    const nextErrors = {
      classId: !assignmentForm.classId ? "Vui lòng chọn lớp nhận bài tập." : undefined,
      title: validateTextLength(assignmentForm.title, 3, 255, "Tên bài tập") || undefined,
      description: validateTextLength(assignmentForm.description, 10, 5000, "Mô tả") || undefined,
      instructions:
        validateTextLength(assignmentForm.instructions, 5, 10_000, "Hướng dẫn nộp") || undefined,
      dueAt: !assignmentForm.dueAt ? "Vui lòng chọn hạn nộp." : undefined,
      maxScore: validateDecimalRange(assignmentForm.maxScore, 0.25, 1000, "Điểm tối đa") || undefined,
      rubric: hasInvalidCriterion
        ? "Mỗi tiêu chí cần tên (tối thiểu 2 ký tự), mô tả và điểm từ 0,25 trở lên."
        : Math.abs(rubricSum - assignmentForm.maxScore) > 0.01
          ? `Tổng điểm các tiêu chí (${Math.round(rubricSum * 100) / 100}) phải bằng điểm tối đa (${assignmentForm.maxScore}).`
          : undefined,
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    await createAssignment(event);
  };

  return (
    <Modal
      open={creatingAssignment}
      onClose={() => {
        setCreatingAssignment(false);
        setEditingAssignment(null);
        setErrors({});
        setMaxScoreDraft(null);
        setCriterionDrafts({});
      }}
      title={editingAssignment ? "Sửa bài tập nháp" : "Tạo bài tập"}
      description="Rubric là nguồn điểm chính thức; tổng điểm các tiêu chí phải bằng điểm tối đa."
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
      >
        <Field error={errors.classId} label="Lớp">
          <SearchableSelect
            aria-label="Tìm và chọn lớp nhận bài tập"
            onChange={(value) => {
              setAssignmentForm({ ...assignmentForm, classId: value });
              if (errors.classId) setErrors((prev) => ({ ...prev, classId: undefined }));
            }}
            options={classes.map((item) => ({
              value: item.id,
              label: `${item.code} — ${item.name}`,
              description: item.term,
              keywords: item.id,
            }))}
            placeholder="Gõ mã hoặc tên lớp để lọc…"
            value={assignmentForm.classId}
          />
        </Field>
        <Field error={errors.title} label="Tên bài tập">
          <input
            aria-invalid={Boolean(errors.title) || undefined}
            className={withInputError(inputClass, errors.title)}
            minLength={3}
            maxLength={255}
            required
            value={assignmentForm.title}
            onChange={(event) => {
              const cleaned = sanitizeSingleLineInput(event.target.value, 255);
              setAssignmentForm({
                ...assignmentForm,
                title: cleaned,
              });
              if (errors.title) {
                setErrors((prev) => ({
                  ...prev,
                  title: validateTextLength(cleaned, 3, 255, "Tên bài tập") || undefined,
                }));
              }
            }}
          />
        </Field>
        <Field error={errors.description} label="Mô tả">
          <textarea
            aria-invalid={Boolean(errors.description) || undefined}
            className={withInputError(inputClass, errors.description)}
            minLength={10}
            maxLength={5000}
            required
            rows={3}
            value={assignmentForm.description}
            onChange={(event) => {
              const cleaned = sanitizeMultilineInput(event.target.value, 5000);
              setAssignmentForm({
                ...assignmentForm,
                description: cleaned,
              });
              if (errors.description) {
                setErrors((prev) => ({
                  ...prev,
                  description: validateTextLength(cleaned, 10, 5000, "Mô tả") || undefined,
                }));
              }
            }}
          />
        </Field>
        <Field error={errors.instructions} label="Hướng dẫn nộp">
          <textarea
            aria-invalid={Boolean(errors.instructions) || undefined}
            className={withInputError(inputClass, errors.instructions)}
            minLength={5}
            maxLength={10_000}
            required
            rows={3}
            value={assignmentForm.instructions}
            onChange={(event) => {
              const cleaned = sanitizeMultilineInput(event.target.value, 10_000);
              setAssignmentForm({
                ...assignmentForm,
                instructions: cleaned,
              });
              if (errors.instructions) {
                setErrors((prev) => ({
                  ...prev,
                  instructions:
                    validateTextLength(cleaned, 5, 10_000, "Hướng dẫn nộp") || undefined,
                }));
              }
            }}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field error={errors.dueAt} label="Hạn nộp">
            <input
              aria-invalid={Boolean(errors.dueAt) || undefined}
              className={withInputError(inputClass, errors.dueAt)}
              required
              type="datetime-local"
              value={assignmentForm.dueAt}
              onChange={(event) => {
                setAssignmentForm({
                  ...assignmentForm,
                  dueAt: event.target.value,
                });
                if (errors.dueAt) setErrors((prev) => ({ ...prev, dueAt: undefined }));
              }}
            />
          </Field>
          <Field error={errors.maxScore} label="Điểm tối đa">
            <input
              aria-invalid={Boolean(errors.maxScore) || undefined}
              className={withInputError(inputClass, errors.maxScore)}
              inputMode="decimal"
              required
              type="text"
              value={maxScoreDraft ?? String(assignmentForm.maxScore)}
              onBlur={() => setMaxScoreDraft(null)}
              onChange={(event) => {
                const cleaned = sanitizeDecimalInput(event.target.value, 2, 7);
                setMaxScoreDraft(cleaned);
                const parsed = cleaned && cleaned !== "." ? Number(cleaned) : 0;
                setAssignmentForm({
                  ...assignmentForm,
                  maxScore: Number.isFinite(parsed) ? parsed : 0,
                });
                setErrors((prev) => ({
                  ...prev,
                  maxScore: validateDecimalRange(cleaned, 0.25, 1000, "Điểm tối đa") || undefined,
                }));
              }}
            />
          </Field>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">Tiêu chí rubric</p>
            <Button
              onClick={() =>
                setAssignmentForm({
                  ...assignmentForm,
                  rubric: [
                    ...assignmentForm.rubric,
                    { title: "", description: "", maxPoints: 0 },
                  ],
                })
              }
              type="button"
              variant="ghost"
            >
              <Plus size={14} />
              Thêm tiêu chí
            </Button>
          </div>
          <div className="mt-2 space-y-3">
            {assignmentForm.rubric.map((criterion, index) => (
              <div
                className="grid gap-2 border-y border-slate-200 dark:border-slate-800 py-3 sm:grid-cols-[1fr_100px]"
                key={index}
              >
                <input
                  aria-label={`Tên tiêu chí ${index + 1}`}
                  className={inputClass}
                  maxLength={120}
                  placeholder="Tên tiêu chí"
                  required
                  value={criterion.title}
                  onChange={(event) => {
                    const rubric = [...assignmentForm.rubric];
                    rubric[index] = {
                      ...criterion,
                      title: sanitizeSingleLineInput(event.target.value, 120),
                    };
                    setAssignmentForm({ ...assignmentForm, rubric });
                    if (errors.rubric) setErrors((prev) => ({ ...prev, rubric: undefined }));
                  }}
                />
                <input
                  aria-label={`Điểm tiêu chí ${index + 1}`}
                  className={inputClass}
                  inputMode="decimal"
                  type="text"
                  value={criterionDrafts[index] ?? String(criterion.maxPoints)}
                  onBlur={() =>
                    setCriterionDrafts((prev) => {
                      const next = { ...prev };
                      delete next[index];
                      return next;
                    })
                  }
                  onChange={(event) => {
                    const cleaned = sanitizeDecimalInput(event.target.value, 2, 7);
                    setCriterionDrafts((prev) => ({ ...prev, [index]: cleaned }));
                    const parsed = cleaned && cleaned !== "." ? Number(cleaned) : 0;
                    const rubric = [...assignmentForm.rubric];
                    rubric[index] = {
                      ...criterion,
                      maxPoints: Number.isFinite(parsed) ? parsed : 0,
                    };
                    setAssignmentForm({ ...assignmentForm, rubric });
                    if (errors.rubric) setErrors((prev) => ({ ...prev, rubric: undefined }));
                  }}
                />
                <textarea
                  aria-label={`Mô tả tiêu chí ${index + 1}`}
                  className={`${inputClass} sm:col-span-2`}
                  maxLength={500}
                  placeholder="Mô tả mức đạt yêu cầu"
                  required
                  rows={2}
                  value={criterion.description}
                  onChange={(event) => {
                    const rubric = [...assignmentForm.rubric];
                    rubric[index] = {
                      ...criterion,
                      description: sanitizeMultilineInput(event.target.value, 500),
                    };
                    setAssignmentForm({ ...assignmentForm, rubric });
                    if (errors.rubric) setErrors((prev) => ({ ...prev, rubric: undefined }));
                  }}
                />
              </div>
            ))}
          </div>
          <FieldError message={errors.rubric} />
        </div>
        <Button disabled={!assignmentForm.classId} type="submit">
          Lưu bản nháp
        </Button>
      </form>
    </Modal>
  );
}
