"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { toLocalDateTimeInput } from "@/features/academic/exams.shared";
import { apiRequest } from "@/lib/api-client";
import { parseLocalDateTimeInput } from "@/lib/date-time";
import type { RoleCode } from "@/lib/app-types";
import type { Assignment, Material } from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { ScoreStepperInput } from "@/shared/ui/score-stepper-input";
import { FieldError, withInputError } from "@/shared/ui/ui";
import {
  sanitizeMultilineInput,
  sanitizeSingleLineInput,
  validateTextLength,
} from "@wind-of-fall/contracts";
import { fieldClass } from "./class-work-modals.shared";

/** Modal chỉnh sửa bài tập tự luận hoàn chỉnh (không yêu cầu mô tả thừa, hỗ trợ sửa tệp đề đính kèm). */
export function ClassAssignmentEditModal({
  assignment,
  classId,
  classEndAt,
  roleCode,
  onClose,
  onSaved,
}: {
  assignment: Assignment | null;
  classId: string;
  classEndAt?: string;
  roleCode: RoleCode;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { notify } = useApp();
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [maxScore, setMaxScore] = useState(10);
  const [mcScoreInput, setMcScoreInput] = useState("0");
  const [essayScoreInput, setEssayScoreInput] = useState("10");
  const [usesStandardSections, setUsesStandardSections] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [rubric, setRubric] = useState<Assignment["rubric"]>([]);
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [removeSourceMaterial, setRemoveSourceMaterial] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    dueAt?: string;
    instructions?: string;
  }>({});

  useEffect(() => {
    if (!assignment) return;
    setTitle(assignment.title);
    setInstructions(assignment.instructions || "");
    setDueAt(toLocalDateTimeInput(assignment.dueAt));
    setMaxScore(assignment.maxScore);
    setHidden(Boolean(assignment.hidden));
    setRubric(assignment.rubric.map((entry) => ({ ...entry })));
    const isLegacySingle =
      assignment.rubric.length === 1 &&
      (assignment.rubric[0]!.title === "Mức độ hoàn thành" ||
        assignment.rubric[0]!.title === "Nội dung");
    const isStandard =
      assignment.rubric.length === 0 ||
      isLegacySingle ||
      assignment.rubric.every(
        (entry) =>
          entry.title === "Phần trắc nghiệm" || entry.title === "Phần tự luận",
      );
    setUsesStandardSections(isStandard);
    if (isStandard) {
      if (isLegacySingle) {
        setMcScoreInput("0");
        setEssayScoreInput(String(assignment.rubric[0]!.maxPoints));
      } else if (assignment.rubric.length === 0) {
        setMcScoreInput("0");
        setEssayScoreInput(String(assignment.maxScore || 10));
      } else {
        const mc = assignment.rubric.find((entry) => entry.title === "Phần trắc nghiệm");
        const essay = assignment.rubric.find((entry) => entry.title === "Phần tự luận");
        setMcScoreInput(String(mc?.maxPoints ?? 0));
        setEssayScoreInput(String(essay?.maxPoints ?? 0));
      }
    }
    setReplacementFile(null);
    setRemoveSourceMaterial(false);
  }, [assignment]);

  if (!assignment) return null;

  const isClosed = assignment.status === "CLOSED";

  // Tiếp nhận tệp đề bài mới được chọn để thay thế tệp đề hiện tại.
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReplacementFile(file);
    setRemoveSourceMaterial(false);
  };

  // Kiểm tra dữ liệu chỉnh sửa bài tập tự luận và gửi yêu cầu cập nhật kèm tệp đề mới nếu có.
  const handleSave = async () => {
    if (saving || isClosed) return;
    const trimmedTitle = title.trim();
    const trimmedInstructions = instructions.trim();
    const parsedDue = parseLocalDateTimeInput(dueAt);
    const classEndMs = classEndAt ? Date.parse(classEndAt) : NaN;
    const nextFieldErrors = {
      title: validateTextLength(trimmedTitle, 3, 255, "Tiêu đề bài tập") || undefined,
      instructions:
        validateTextLength(trimmedInstructions, 5, 10_000, "Nội dung đề bài / hướng dẫn") ||
        undefined,
      dueAt:
        !parsedDue || parsedDue.getTime() <= Date.now()
          ? "Hạn nộp phải nằm ở tương lai."
          : Number.isFinite(classEndMs) && parsedDue.getTime() > classEndMs
            ? "Hạn nộp không được vượt quá ngày kết thúc lớp."
            : undefined,
    };
    setFieldErrors(nextFieldErrors);
    if (nextFieldErrors.title || nextFieldErrors.instructions || nextFieldErrors.dueAt || !parsedDue) {
      return;
    }

    let resolvedMaxScore = maxScore;
    let nextRubric: Array<{ title: string; description: string; maxPoints: number }> = [];
    if (usesStandardSections) {
      const parsedMc = Number((mcScoreInput || "0").trim().replace(",", "."));
      const parsedEssay = Number((essayScoreInput || "0").trim().replace(",", "."));
      if (
        !Number.isFinite(parsedMc) ||
        !Number.isFinite(parsedEssay) ||
        parsedMc < 0 ||
        parsedEssay < 0 ||
        Math.abs(Math.round(parsedMc * 100) - parsedMc * 100) > 1e-6 ||
        Math.abs(Math.round(parsedEssay * 100) - parsedEssay * 100) > 1e-6
      ) {
        notify("Điểm các phần phải không âm và có tối đa 2 chữ số thập phân.", "error");
        return;
      }
      if ((parsedMc > 0 && parsedMc < 0.25) || (parsedEssay > 0 && parsedEssay < 0.25)) {
        notify("Mỗi phần có tính điểm cần đạt từ 0,25 điểm trở lên (hoặc để 0 nếu không có).", "error");
        return;
      }
      resolvedMaxScore = Math.round((parsedMc + parsedEssay) * 100) / 100;
      if (resolvedMaxScore < 0.25 || resolvedMaxScore > 1000) {
        notify("Điểm tối đa phải nằm trong khoảng 0,25–1000.", "error");
        return;
      }
      if (parsedMc > 0) {
        nextRubric.push({
          title: "Phần trắc nghiệm",
          description: "Điểm phần trắc nghiệm.",
          maxPoints: Math.round(parsedMc * 100) / 100,
        });
      }
      if (parsedEssay > 0) {
        nextRubric.push({
          title: "Phần tự luận",
          description: "Điểm phần tự luận.",
          maxPoints: Math.round(parsedEssay * 100) / 100,
        });
      }
    } else {
      if (
        !Number.isFinite(maxScore) ||
        maxScore < 0.25 ||
        maxScore > 1000 ||
        Math.abs(Math.round(maxScore * 100) - maxScore * 100) > 1e-8
      ) {
        notify("Điểm tối đa phải nằm trong khoảng 0,25–1000.", "error");
        return;
      }
      nextRubric = rubric.map((criterion) => ({
        title: criterion.title.trim() || "Phần tự luận",
        description: criterion.description?.trim() || "Đánh giá chất lượng bài làm.",
        maxPoints: criterion.maxPoints,
      }));
      if (!nextRubric.length) {
        nextRubric.push({
          title: "Phần tự luận",
          description: "Điểm phần tự luận.",
          maxPoints: maxScore,
        });
      } else if (nextRubric.length === 1) {
        nextRubric[0]!.maxPoints = maxScore;
      }
      const rubricSum = nextRubric.reduce((sum, entry) => sum + entry.maxPoints, 0);
      if (
        nextRubric.some((entry) => !Number.isFinite(entry.maxPoints) || entry.maxPoints < 0.25 || entry.maxPoints > 1000) ||
        Math.abs(rubricSum - maxScore) > 0.001
      ) {
        notify("Mỗi tiêu chí cần ít nhất 0,25 điểm và tổng điểm các tiêu chí phải bằng điểm tối đa.", "error");
        return;
      }
    }

    setSaving(true);
    try {
      let sourceMaterialIdPatch: string | undefined;
      if (replacementFile) {
        const form = new FormData();
        form.append("file", replacementFile);
        form.append("folder", "Bài tập tự luận");
        form.append("tags", "ESSAY,ASSIGNMENT");
        form.append("visibility", hidden ? "HIDDEN" : "PUBLISHED");
        form.append("scope", "CLASS");
        const uploaded = await apiRequest<Material>(
          `/instructor/classes/${encodeURIComponent(classId)}/material-uploads`,
          { method: "POST", roleCode, body: form },
        );
        sourceMaterialIdPatch = uploaded.id;
      } else if (removeSourceMaterial) {
        sourceMaterialIdPatch = "";
      }

      const fallbackDesc =
        assignment.description?.trim().length >= 10
          ? assignment.description.trim()
          : `Bài tập tự luận: ${trimmedTitle}`;

      await apiRequest<Assignment>(`/instructor/assignments/${encodeURIComponent(assignment.id)}`, {
        method: "PATCH",
        roleCode,
        body: JSON.stringify({
          title: trimmedTitle,
          description: fallbackDesc,
          instructions: trimmedInstructions,
          dueAt: parsedDue.toISOString(),
          maxScore: resolvedMaxScore,
          rubric: nextRubric,
          hidden,
          ...(sourceMaterialIdPatch !== undefined ? { sourceMaterialId: sourceMaterialIdPatch } : {}),
          expectedVersion: assignment.version,
        }),
      });

      await onSaved();
      notify("Đã cập nhật bài tập tự luận.", "success");
      onClose();
    } catch (error: unknown) {
      notify(error instanceof Error ? error.message : "Không thể lưu bài tập tự luận.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-assignment-edit-title"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="class-assignment-edit-title" className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Chỉnh sửa bài tập tự luận: {assignment.title}
            </h2>
            <p className="text-xs text-slate-500">Cập nhật đề bài, tệp đính kèm, hạn nộp và thang điểm.</p>
          </div>
          <button
            type="button"
            aria-label="Đóng chỉnh sửa bài tập tự luận"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {isClosed && (
            <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              Bài tập đã đóng nên không thể chỉnh sửa nội dung.
            </div>
          )}

          <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={hidden}
              disabled={isClosed}
              onChange={(event) => setHidden(event.target.checked)}
              className="size-4 accent-blue-600"
            />
            <span>Ẩn bài tập với học sinh</span>
          </label>

          <div>
            <label htmlFor="edit-assignment-title" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
              Tiêu đề bài tập <span className="text-rose-500">*</span>
            </label>
            <input
              aria-invalid={Boolean(fieldErrors.title) || undefined}
              id="edit-assignment-title"
              type="text"
              maxLength={255}
              disabled={isClosed}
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

          <div className="grid gap-3 sm:grid-cols-2">
            {!usesStandardSections && (
              <div>
                <label htmlFor="edit-assignment-score" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                  Điểm tối đa
                </label>
                <ScoreStepperInput
                  id="edit-assignment-score"
                  stepTargetLabel="điểm tối đa"
                  min={0.25}
                  max={1000}
                  disabled={isClosed}
                  value={maxScore}
                  onChange={(val) => setMaxScore(val)}
                />
              </div>
            )}

            <div className={usesStandardSections ? "sm:col-span-2" : ""}>
              <label htmlFor="edit-assignment-due" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                Hạn nộp bài
              </label>
              <input
                aria-invalid={Boolean(fieldErrors.dueAt) || undefined}
                id="edit-assignment-due"
                type="datetime-local"
                disabled={isClosed}
                value={dueAt}
                onChange={(event) => {
                  setDueAt(event.target.value);
                  if (fieldErrors.dueAt) setFieldErrors((prev) => ({ ...prev, dueAt: undefined }));
                }}
                className={withInputError(fieldClass, fieldErrors.dueAt)}
              />
              <FieldError message={fieldErrors.dueAt} />
            </div>
          </div>

          {usesStandardSections ? (
            <fieldset className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
              <legend className="px-1 font-bold text-slate-700 dark:text-slate-300">
                Thang điểm ban đầu
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-assignment-mc-score" className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Phần trắc nghiệm
                  </label>
                  <ScoreStepperInput
                    id="edit-assignment-mc-score"
                    stepTargetLabel="phần trắc nghiệm"
                    min={0}
                    max={1000}
                    disabled={isClosed}
                    value={mcScoreInput}
                    onChange={(_val, raw) => setMcScoreInput(raw)}
                  />
                </div>
                <div>
                  <label htmlFor="edit-assignment-essay-score" className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Phần tự luận
                  </label>
                  <ScoreStepperInput
                    id="edit-assignment-essay-score"
                    stepTargetLabel="phần tự luận"
                    min={0}
                    max={1000}
                    disabled={isClosed}
                    value={essayScoreInput}
                    onChange={(_val, raw) => setEssayScoreInput(raw)}
                  />
                </div>
              </div>
            </fieldset>
          ) : (
            rubric.length > 1 && (
              <fieldset className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                <legend className="px-1 font-bold text-slate-700 dark:text-slate-300">
                  Điểm theo tiêu chí (tổng phải bằng {maxScore})
                </legend>
                {rubric.map((criterion, index) => (
                  <div key={criterion.id} className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      disabled={isClosed}
                      value={criterion.title}
                      onChange={(event) =>
                        setRubric((rows) =>
                          rows.map((row, idx) => (idx === index ? { ...row, title: event.target.value } : row)),
                        )
                      }
                      className={`${fieldClass} flex-1`}
                    />
                    <ScoreStepperInput
                      ariaLabel={`Điểm tiêu chí ${index + 1}`}
                      stepTargetLabel={`tiêu chí ${index + 1}`}
                      min={0.25}
                      max={1000}
                      disabled={isClosed}
                      value={criterion.maxPoints}
                      onChange={(val) =>
                        setRubric((rows) =>
                          rows.map((row, idx) =>
                            idx === index ? { ...row, maxPoints: val } : row,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
              </fieldset>
            )
          )}

          <div>
            <label htmlFor="edit-assignment-instructions" className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
              Nội dung đề bài / Hướng dẫn làm bài <span className="text-rose-500">*</span>
            </label>
            <textarea
              aria-invalid={Boolean(fieldErrors.instructions) || undefined}
              id="edit-assignment-instructions"
              rows={5}
              maxLength={10_000}
              disabled={isClosed}
              value={instructions}
              onChange={(event) => {
                const cleaned = sanitizeMultilineInput(event.target.value, 10_000);
                setInstructions(cleaned);
                if (fieldErrors.instructions) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    instructions:
                      validateTextLength(cleaned, 5, 10_000, "Nội dung đề bài / hướng dẫn") ||
                      undefined,
                  }));
                }
              }}
              className={withInputError(`${fieldClass} resize-y`, fieldErrors.instructions)}
            />
            <FieldError message={fieldErrors.instructions} />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 bg-slate-50/50 dark:bg-slate-800/30">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <FileText size={14} className="text-blue-600" />
                <span>Tệp đề đính kèm</span>
              </span>
              {!isClosed && (assignment.sourceMaterial && !removeSourceMaterial || replacementFile) && (
                <button
                  type="button"
                  onClick={() => {
                    setReplacementFile(null);
                    setRemoveSourceMaterial(true);
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Gỡ tệp đính kèm
                </button>
              )}
            </div>

            {replacementFile ? (
              <p className="text-emerald-700 dark:text-emerald-300 font-semibold">
                Tệp mới thay thế: {replacementFile.name}
              </p>
            ) : assignment.sourceMaterial && !removeSourceMaterial ? (
              <p className="text-slate-600 dark:text-slate-300">
                Hiện tại: <strong>{assignment.sourceMaterial.name}</strong>
              </p>
            ) : (
              <p className="text-slate-400">Chưa có tệp đề đính kèm.</p>
            )}

            {!isClosed && (
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer">
                <UploadCloud size={14} />
                <span>{assignment.sourceMaterial && !removeSourceMaterial ? "Thay tệp đề mới" : "Chọn tệp đề"}</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>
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
            disabled={saving || isClosed}
            onClick={() => void handleSave()}
            className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Đang lưu..." : "Lưu bài tập"}
          </button>
        </footer>
      </section>
    </div>
  );
}
