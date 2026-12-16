"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  GripVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import { AssignmentAiGrading } from "@/features/academic/assignments/assignment-ai-grading";
import { parseEssayQuestions } from "@/features/academic/assignments/assignment-question-parser";
import { DocumentRichViewer } from "@/features/academic/documents/document-rich-viewer";
import { apiRequest } from "@/lib/api-client";
import type {
  Assignment,
  AssignmentSubmission,
  DirectoryUser,
  LearningClass,
} from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { AccessDenied } from "@/shared/auth/access-denied";
import { ScoreStepperInput } from "@/shared/ui/score-stepper-input";
import { Button, Field, RichText, StatusBadge, inputClass } from "@/shared/ui/ui";
import { UserAvatar } from "@/shared/ui/user-avatar";

type ReviewLayoutMode = "FULL" | "DOCUMENT_FOCUS" | "READ_ONLY";

const DEFAULT_LEFT_WIDTH = 250;
const DEFAULT_RIGHT_WIDTH = 420;
const MIN_LEFT_WIDTH = 200;
const MAX_LEFT_WIDTH = 460;
const MIN_RIGHT_WIDTH = 340;
const MAX_RIGHT_WIDTH = 680;

// Đọc độ rộng cột đã lưu trong sessionStorage, kẹp trong khoảng hợp lệ.
function readPersistedWidth(key: string, fallback: number, min: number, max: number): number {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = Number(window.sessionStorage.getItem(key));
    if (Number.isFinite(raw) && raw >= min && raw <= max) return Math.round(raw);
  } catch {
    // Bỏ qua khi trình duyệt chặn storage.
  }
  return fallback;
}

// Lưu độ rộng cột sau khi kéo chỉnh vào sessionStorage.
function writePersistedWidth(key: string, value: number): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, String(Math.round(value)));
  } catch {
    // Bỏ qua khi trình duyệt chặn storage.
  }
}

/** Thanh kéo tăng giảm kích cỡ giữa các cột chấm bài; hỗ trợ nháy đúp để đặt lại kích cỡ mặc định. */
function ColumnResizeHandle({
  ariaLabel,
  onResizeDelta,
  onReset,
}: {
  ariaLabel: string;
  onResizeDelta: (deltaX: number) => void;
  onReset: () => void;
}) {
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    let lastX = event.clientX;
    setDragging(true);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handleMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - lastX;
      if (delta !== 0) {
        lastX = moveEvent.clientX;
        onResizeDelta(delta);
      }
    };

    const handleUp = () => {
      setDragging(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      title="Kéo để chỉnh độ rộng cột (nháy đúp để đặt lại)"
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      className={`hidden xl:flex w-3 shrink-0 cursor-col-resize items-center justify-center group select-none ${
        dragging ? "bg-sky-50/70 dark:bg-sky-950/40" : ""
      }`}
    >
      <div
        className={`h-full w-px transition-colors ${
          dragging
            ? "bg-sky-500"
            : "bg-slate-200 dark:bg-slate-800 group-hover:bg-sky-400"
        }`}
      />
      <span
        className={`absolute flex items-center justify-center rounded-full border py-1.5 px-0.5 transition-opacity ${
          dragging
            ? "opacity-100 border-sky-400 bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300"
            : "opacity-0 group-hover:opacity-100 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400"
        }`}
      >
        <GripVertical size={12} />
      </span>
    </div>
  );
}

/** Trả nhãn định dạng ngắn cho từng tệp bài nộp ở thanh chuyển tab. */
function shortFileTag(mimeType: string, fileName: string): string {
  if (mimeType.startsWith("image/") || /\.(?:png|jpe?g|webp|gif)$/i.test(fileName)) return "IMG";
  if (mimeType === "application/pdf" || /\.pdf$/i.test(fileName)) return "PDF";
  if (/\.docx$/i.test(fileName)) return "DOCX";
  if (/\.doc$/i.test(fileName)) return "DOC";
  if (mimeType === "text/plain" || /\.txt$/i.test(fileName)) return "TXT";
  return "FILE";
}

/** Cột hiển thị bài làm và tệp đính kèm tách memo để việc nhập điểm/nhận xét không re-render trình xem tài liệu hoặc KaTeX. */
const SubmissionContentColumn = memo(function SubmissionContentColumn({
  assignment,
  submission,
  layoutMode,
}: {
  assignment: Assignment;
  submission: AssignmentSubmission;
  layoutMode: ReviewLayoutMode;
}) {
  const { notify } = useApp();
  const { locale } = useI18n();
  const [selectedAttachmentId, setSelectedAttachmentId] = useState(
    () => submission.attachments[0]?.id ?? "",
  );
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  const activeAttachment =
    submission.attachments.find((item) => item.id === selectedAttachmentId) ??
    submission.attachments[0] ??
    null;

  // Sao chép nội dung văn bản bài làm của học sinh vào clipboard.
  const handleCopyContent = async () => {
    if (!submission.content.trim() || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(submission.content);
      setCopiedAnswer(true);
      window.setTimeout(() => setCopiedAnswer(false), 1800);
      notify("Đã sao chép nội dung văn bản bài làm.", "success");
    } catch {
      notify("Không sao chép được văn bản.", "error");
    }
  };

  const hasDirectText = submission.content.trim().length > 0;

  return (
    <div className="space-y-4 min-w-0">
      {/* Dải thông tin học sinh nộp bài phẳng gọn */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar name={submission.learnerName} className="size-9 text-xs shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {submission.learnerName}
              </h2>
              <StatusBadge status={submission.status} />
              {typeof submission.score === "number" && (
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {submission.score} / {assignment.maxScore} điểm
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              {submission.learnerEmail && <span>{submission.learnerEmail}</span>}
              <span className="inline-flex items-center gap-1">
                <Clock size={12} />
                Nộp lúc {new Date(submission.submittedAt).toLocaleString(locale)}
              </span>
              <span>#{submission.revision}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Nội dung văn bản học sinh nhập trực tiếp (ẩn khung trống nếu đã có tệp đính kèm) */}
      {(hasDirectText || submission.attachments.length === 0) && (
        <section className="space-y-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
              <FileText size={14} className="text-sky-600" />
              <span>Nội dung trả lời trực tiếp</span>
            </h3>
            {hasDirectText && (
              <button
                type="button"
                onClick={() => void handleCopyContent()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedAnswer ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                <span>{copiedAnswer ? "Đã sao chép" : "Sao chép"}</span>
              </button>
            )}
          </div>
          {hasDirectText ? (
            <div className="max-h-64 overflow-y-auto rounded-lg bg-slate-50/80 dark:bg-slate-900/50 px-4 py-3 text-sm leading-7 text-slate-800 dark:text-slate-100">
              <RichText className="prose-sm max-w-none">{submission.content}</RichText>
            </div>
          ) : (
            <p className="py-2 text-xs text-slate-500">
              Học sinh chưa nhập nội dung văn bản và chưa có tệp đính kèm.
            </p>
          )}
        </section>
      )}

      {/* Trình xem tệp đính kèm toàn diện */}
      {submission.attachments.length > 0 && (
        <section className="space-y-3" aria-label="Tệp đính kèm bài làm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
              <Paperclip size={14} className="text-sky-600" />
              <span>Tệp bài làm ({submission.attachments.length})</span>
            </h3>
            {submission.attachments.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {submission.attachments.map((file, idx) => {
                  const active = activeAttachment?.id === file.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedAttachmentId(file.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? "border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-sky-300"
                      }`}
                    >
                      <span className="rounded bg-slate-900/10 dark:bg-white/10 px-1 py-0.5 text-[10px] font-bold">
                        {shortFileTag(file.mimeType, file.originalName)}
                      </span>
                      <span className="max-w-[160px] truncate">{`${idx + 1}. ${file.originalName}`}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeAttachment && (
            <DocumentRichViewer
              key={`${submission.id}:${activeAttachment.id}`}
              kind="SUBMISSION_ATTACHMENT"
              submissionId={submission.id}
              attachment={activeAttachment}
              heightClass={layoutMode === "DOCUMENT_FOCUS" ? "h-[78dvh]" : "h-[72dvh]"}
            />
          )}
        </section>
      )}
    </div>
  );
});

/** Biểu mẫu chấm điểm rubric & nhận xét được cô lập hoàn toàn state nhập liệu khỏi cột tài liệu và khung ngoài. */
type GradingScoreRow = {
  key: string;
  criterionId: string | null;
  label: string;
  maxPoints: number;
};

// Chuẩn hóa tên tiêu chí mặc định cũ sang nhãn phần tự luận thống nhất.
function normalizeCriterionLabel(title: string): string {
  return title === "Mức độ hoàn thành" || title === "Nội dung" ? "Phần tự luận" : title;
}

// Dựng danh sách dòng cho điểm gọn gàng (ẩn các phần điểm 0 ảo để tránh nhiễu trên bài thuần tự luận).
function resolveGradingRows(rubric: Assignment["rubric"]): GradingScoreRow[] {
  const isLegacyDefault =
    rubric.length === 1 &&
    (rubric[0]!.title === "Mức độ hoàn thành" || rubric[0]!.title === "Nội dung");
  if (isLegacyDefault) {
    return [
      {
        key: rubric[0]!.id,
        criterionId: rubric[0]!.id,
        label: "Phần tự luận",
        maxPoints: rubric[0]!.maxPoints,
      },
    ];
  }

  const isStandardSectionRubric =
    rubric.length > 0 &&
    rubric.every(
      (criterion) =>
        criterion.title === "Phần trắc nghiệm" || criterion.title === "Phần tự luận",
    );
  if (isStandardSectionRubric) {
    const mc = rubric.find((criterion) => criterion.title === "Phần trắc nghiệm") ?? null;
    const essay = rubric.find((criterion) => criterion.title === "Phần tự luận") ?? null;
    const rows: GradingScoreRow[] = [];
    if (mc && mc.maxPoints > 0) {
      rows.push({ key: mc.id, criterionId: mc.id, label: "Phần trắc nghiệm", maxPoints: mc.maxPoints });
    }
    if (essay && essay.maxPoints > 0) {
      rows.push({ key: essay.id, criterionId: essay.id, label: "Phần tự luận", maxPoints: essay.maxPoints });
    }
    if (rows.length > 0) return rows;
  }

  return rubric.map((criterion) => ({
    key: criterion.id,
    criterionId: criterion.id,
    label: criterion.title,
    maxPoints: criterion.maxPoints,
  }));
}

const SubmissionGradingForm = memo(function SubmissionGradingForm({
  assignment,
  submission,
  canGrade,
  hasNextStudent,
  onSaved,
}: {
  assignment: Assignment;
  submission: AssignmentSubmission;
  canGrade: boolean;
  hasNextStudent: boolean;
  onSaved: (updated: AssignmentSubmission, advanceNext: boolean) => void;
}) {
  const { session, notify } = useApp();
  const [rubricScores, setRubricScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      assignment.rubric.map((criterion) => {
        const existing = submission.rubricScores.find(
          (entry) => entry.criterionId === criterion.id,
        );
        return [
          criterion.id,
          existing !== undefined ? String(existing.score) : "",
        ];
      }),
    ),
  );
  const [feedback, setFeedback] = useState(() => submission.feedback ?? "");
  const [saving, setSaving] = useState(false);
  const [rightTab, setRightTab] = useState<"GRADE" | "AI">("GRADE");
  const [aiMounted, setAiMounted] = useState(false);

  const gradingRows = useMemo(
    () => resolveGradingRows(assignment.rubric),
    [assignment.rubric],
  );

  const computedTotal = useMemo(
    () =>
      Math.round(
        assignment.rubric.reduce((sum, criterion) => {
          const raw = (rubricScores[criterion.id] ?? "").trim().replace(",", ".");
          const parsed = raw === "" ? 0 : Number(raw);
          return sum + (Number.isFinite(parsed) ? parsed : 0);
        }, 0) * 100,
      ) / 100,
    [assignment.rubric, rubricScores],
  );

  const hasExistingDraft = useMemo(
    () =>
      feedback.trim().length > 0 ||
      assignment.rubric.some(
        (criterion) => (rubricScores[criterion.id] ?? "").trim().length > 0,
      ),
    [assignment.rubric, feedback, rubricScores],
  );

  // Kiểm tra điểm hợp lệ, cho phép nhận xét rỗng và gửi lên API chấm bài.
  const submitGrade = async (advanceNext: boolean) => {
    if (saving || !canGrade) return;
    const trimmedFeedback = feedback.trim();
    if (trimmedFeedback.length > 5000) {
      notify("Nhận xét không được vượt quá 5.000 ký tự.", "error");
      return;
    }

    const parsedRubricScores: Array<{ criterionId: string; score: number }> = [];
    for (const criterion of assignment.rubric) {
      const displayLabel = normalizeCriterionLabel(criterion.title);
      const raw = (rubricScores[criterion.id] ?? "").trim().replace(",", ".");
      if (raw === "") {
        notify(`Vui lòng nhập điểm cho ${displayLabel}.`, "error");
        return;
      }
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > criterion.maxPoints) {
        notify(
          `Điểm ${displayLabel} phải nằm trong khoảng từ 0 đến ${criterion.maxPoints}.`,
          "error",
        );
        return;
      }
      if (Math.abs(Math.round(parsed * 100) - parsed * 100) > 1e-6) {
        notify(`Điểm ${displayLabel} hỗ trợ tối đa 2 chữ số thập phân.`, "error");
        return;
      }
      parsedRubricScores.push({
        criterionId: criterion.id,
        score: Math.round(parsed * 100) / 100,
      });
    }

    setSaving(true);
    try {
      const updated = await apiRequest<AssignmentSubmission>(
        `/instructor/assignment-submissions/${encodeURIComponent(submission.id)}/grade`,
        {
          method: "PATCH",
          roleCode: session.roleCode,
          body: JSON.stringify({
            rubricScores: parsedRubricScores,
            feedback: trimmedFeedback,
            expectedSubmissionRevision: submission.revision,
          }),
        },
      );
      notify(
        advanceNext
          ? "Đã lưu điểm và chuyển sang học sinh tiếp theo."
          : "Đã lưu điểm.",
        "success",
      );
      onSaved(updated, advanceNext);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không lưu được điểm bài làm.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="flex flex-col min-w-0 xl:sticky xl:top-2 xl:h-[calc(100dvh-112px)]">
      {/* Thanh tab chuyển đổi giữa Chấm điểm & Gợi ý AI + tổng điểm hiện tại */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 shrink-0">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setRightTab("GRADE")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition cursor-pointer ${
              rightTab === "GRADE"
                ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <BookOpenCheck size={14} />
            <span>Chấm điểm</span>
          </button>
          {canGrade && (
            <button
              type="button"
              onClick={() => {
                setAiMounted(true);
                setRightTab("AI");
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition cursor-pointer ${
                rightTab === "AI"
                  ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Sparkles size={14} />
              <span>Gợi ý AI</span>
            </button>
          )}
        </div>

        <span className="rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-2.5 py-0.5 text-xs font-black text-sky-700 dark:text-sky-300 tabular-nums shrink-0">
          {computedTotal} / {assignment.maxScore}
        </span>
      </div>

      {/* Thân cuộn độc lập của cột phải */}
      <div className="flex-1 overflow-y-auto py-3 pr-1 space-y-3 min-h-0">
        {canGrade && aiMounted && (
          <div className={rightTab === "AI" ? "block" : "hidden"}>
            <AssignmentAiGrading
              assignment={assignment}
              submission={submission}
              hasExistingDraft={hasExistingDraft}
              embedded
              onUse={(scores, nextFeedback) => {
                setRubricScores(
                  Object.fromEntries(
                    assignment.rubric.map((criterion) => [
                      criterion.id,
                      scores[criterion.id] !== undefined ? String(scores[criterion.id]) : "",
                    ]),
                  ),
                );
                setFeedback(nextFeedback);
              }}
              onApplyScores={(scores) => {
                setRubricScores(
                  Object.fromEntries(
                    assignment.rubric.map((criterion) => [
                      criterion.id,
                      scores[criterion.id] !== undefined ? String(scores[criterion.id]) : "",
                    ]),
                  ),
                );
              }}
              onApplyFeedback={(nextFeedback) => {
                setFeedback(nextFeedback);
              }}
              onApplyCriterion={(criterionId, score) => {
                setRubricScores((prev) => ({
                  ...prev,
                  [criterionId]: String(score),
                }));
              }}
            />
          </div>
        )}

        <form
          id={`grading-form-${submission.id}`}
          noValidate
          className={rightTab === "GRADE" ? "space-y-4" : "hidden"}
          onSubmit={(event) => {
            event.preventDefault();
            void submitGrade(false);
          }}
        >
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800">
            {gradingRows.map((row) => {
              const isVirtualZero = !row.criterionId || row.maxPoints <= 0;
              const rawValue = row.criterionId ? (rubricScores[row.criterionId] ?? "") : "0";
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <label
                    htmlFor={`rubric-score-${row.key}`}
                    className="text-[13px] font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {row.label}
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    <ScoreStepperInput
                      id={`rubric-score-${row.key}`}
                      ariaLabel={`Điểm ${row.label}`}
                      stepTargetLabel={row.label}
                      max={row.maxPoints}
                      min={0}
                      placeholder="?"
                      disabled={!canGrade || saving || isVirtualZero}
                      value={rawValue}
                      onChange={(_val, rawText) => {
                        if (!row.criterionId) return;
                        setRubricScores((prev) => ({
                          ...prev,
                          [row.criterionId!]: rawText,
                        }));
                      }}
                    />
                    <span className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 tabular-nums min-w-[2.75rem]">
                      / {row.maxPoints}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <Field label="Nhận xét chi tiết cho học sinh">
            <textarea
              aria-label="Nhận xét chi tiết"
              className={inputClass}
              maxLength={5000}
              placeholder="Ghi nhận ưu điểm, lỗi cần khắc phục hoặc gợi ý sửa bài..."
              rows={5}
              disabled={!canGrade || saving}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
            />
          </Field>

          {!hasNextStudent && canGrade && submissionsDoneBadge(submission)}
        </form>

        {!canGrade && (
          <p className="text-xs text-slate-500">
            Bạn đang ở chế độ chỉ xem; chỉ giảng viên phân công mới có quyền chấm điểm.
          </p>
        )}
      </div>

      {/* Thanh Lưu điểm cố định dưới đáy để lưu ngay từ cả 2 tab Chấm điểm & Gợi ý AI */}
      {canGrade && (
        <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 pt-2.5 pb-1 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            disabled={saving}
            onClick={() => void submitGrade(false)}
            className="flex-1 justify-center"
          >
            <Send size={14} />
            <span>{saving ? "Đang lưu điểm..." : "Lưu điểm"}</span>
          </Button>
          {hasNextStudent && (
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => void submitGrade(true)}
              className="flex-1 justify-center"
            >
              <CheckCircle2 size={14} />
              <span>Lưu & tiếp theo</span>
            </Button>
          )}
        </div>
      )}
    </aside>
  );
});

/** Khung nội dung chi tiết cho một bài nộp tự luận, tách cột tài liệu và biểu mẫu chấm điểm độc lập có thanh kéo chỉnh kích cỡ. */
const SubmissionWorkAndGradingPane = memo(function SubmissionWorkAndGradingPane({
  assignment,
  submission,
  canGrade,
  layoutMode,
  hasNextStudent,
  rightWidth,
  onResizeRight,
  onResetRightWidth,
  onSaved,
  onNextStudent,
}: {
  assignment: Assignment;
  submission: AssignmentSubmission;
  canGrade: boolean;
  layoutMode: ReviewLayoutMode;
  hasNextStudent: boolean;
  rightWidth: number;
  onResizeRight: (deltaX: number) => void;
  onResetRightWidth: () => void;
  onSaved: (updated: AssignmentSubmission, advanceNext: boolean) => void;
  onNextStudent: () => void;
}) {
  const showGradingPanel = layoutMode !== "READ_ONLY";

  return (
    <div
      className={
        showGradingPanel
          ? "flex flex-col xl:flex-row items-stretch gap-5 xl:gap-0 min-w-0"
          : "space-y-5 min-w-0"
      }
    >
      <div className="flex-1 min-w-0 xl:pr-3">
        <SubmissionContentColumn
          assignment={assignment}
          submission={submission}
          layoutMode={layoutMode}
        />
      </div>

      {showGradingPanel && (
        <>
          <ColumnResizeHandle
            ariaLabel="Thay đổi kích cỡ cột chấm điểm và gợi ý AI"
            onResizeDelta={(delta) => onResizeRight(-delta)}
            onReset={onResetRightWidth}
          />
          <div
            className="w-full xl:shrink-0 xl:pl-3 min-w-0"
            style={{ flexBasis: `${rightWidth}px`, maxWidth: "100%" }}
          >
            <SubmissionGradingForm
              assignment={assignment}
              submission={submission}
              canGrade={canGrade}
              hasNextStudent={hasNextStudent}
              onSaved={onSaved}
            />
          </div>
        </>
      )}
      {!showGradingPanel && hasNextStudent && (
        <div className="flex justify-end">
          <Button type="button" variant="secondary" onClick={onNextStudent}>
            <span>Sang học sinh tiếp theo</span>
            <ArrowRight size={14} />
          </Button>
        </div>
      )}
    </div>
  );
});

/** Hiển thị thông báo phụ gọn khi đã hoàn tất bài cuối cùng trong danh sách. */
function submissionsDoneBadge(submission: AssignmentSubmission) {
  if (submission.status !== "GRADED") return null;
  return (
    <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 text-center">
      Bài làm này đã được chấm điểm và lưu vào bảng điểm lớp.
    </p>
  );
}

/** Trang mới toàn màn hình để giảng viên đối chiếu câu hỏi, xem Ảnh/PDF/DOC/DOCX và chấm bài tự luận học sinh. */
export function AssignmentSubmissionReviewScreen({
  classId,
  assignmentId,
  initialSubmissionId,
  returnTab,
  initialMode,
}: {
  classId: string;
  assignmentId: string;
  initialSubmissionId?: string | null;
  returnTab?: string | null;
  initialMode?: string | null;
}) {
  const router = useRouter();
  const { session, notify } = useApp();
  const backTab = returnTab === "gradebook" ? "gradebook" : "assignments";
  const canAccess = ["INSTRUCTOR", "CENTER_MANAGER", "SYSTEM_ADMIN"].includes(session.roleCode);
  const canGrade =
    session.roleCode === "INSTRUCTOR" && session.permissions.includes("exam:manage");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [classItem, setClassItem] = useState<LearningClass | null>(null);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [learners, setLearners] = useState<DirectoryUser[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(
    () => initialSubmissionId ?? "",
  );
  const [layoutMode, setLayoutMode] = useState<ReviewLayoutMode>(
    () => (initialMode === "view" ? "READ_ONLY" : "FULL"),
  );
  const [pendingOnly, setPendingOnly] = useState(false);
  const [showPromptSidebar, setShowPromptSidebar] = useState(true);
  const [showSourceMaterialViewer, setShowSourceMaterialViewer] = useState(false);
  const [leftWidth, setLeftWidth] = useState(() =>
    readPersistedWidth("wind-edu:grading-left-width", DEFAULT_LEFT_WIDTH, MIN_LEFT_WIDTH, MAX_LEFT_WIDTH),
  );
  const [rightWidth, setRightWidth] = useState(() =>
    readPersistedWidth("wind-edu:grading-right-width", DEFAULT_RIGHT_WIDTH, MIN_RIGHT_WIDTH, MAX_RIGHT_WIDTH),
  );
  const loadSeqRef = useRef(0);

  const handleResizeLeft = useCallback((deltaX: number) => {
    setLeftWidth((prev) => {
      const next = Math.max(MIN_LEFT_WIDTH, Math.min(MAX_LEFT_WIDTH, prev + deltaX));
      writePersistedWidth("wind-edu:grading-left-width", next);
      return next;
    });
  }, []);

  const handleResizeRight = useCallback((deltaX: number) => {
    setRightWidth((prev) => {
      const next = Math.max(MIN_RIGHT_WIDTH, Math.min(MAX_RIGHT_WIDTH, prev + deltaX));
      writePersistedWidth("wind-edu:grading-right-width", next);
      return next;
    });
  }, []);

  const handleResetColumnWidths = useCallback(() => {
    setLeftWidth(DEFAULT_LEFT_WIDTH);
    setRightWidth(DEFAULT_RIGHT_WIDTH);
    writePersistedWidth("wind-edu:grading-left-width", DEFAULT_LEFT_WIDTH);
    writePersistedWidth("wind-edu:grading-right-width", DEFAULT_RIGHT_WIDTH);
  }, []);

  const hasCustomWidths = leftWidth !== DEFAULT_LEFT_WIDTH || rightWidth !== DEFAULT_RIGHT_WIDTH;

  // Tải thông tin lớp, bài tập tự luận, học viên và danh sách bài nộp ban đầu.
  const loadWorkspace = useCallback(async () => {
    if (!canAccess || !classId || !assignmentId) return;
    const seq = ++loadSeqRef.current;
    try {
      const [classesResult, assignmentsResult, submissionsResult, learnersResult] =
        await Promise.all([
          apiRequest<LearningClass[]>("/classes", { roleCode: session.roleCode }),
          apiRequest<Assignment[]>(`/academic/assignments?classId=${encodeURIComponent(classId)}`, {
            roleCode: session.roleCode,
          }),
          apiRequest<AssignmentSubmission[]>(
            `/instructor/assignments/${encodeURIComponent(assignmentId)}/submissions`,
            { roleCode: session.roleCode },
          ),
          session.roleCode === "INSTRUCTOR"
            ? apiRequest<DirectoryUser[]>(`/instructor/classes/${encodeURIComponent(classId)}/learners`, {
                roleCode: session.roleCode,
              }).catch(() => [] as DirectoryUser[])
            : Promise.resolve([] as DirectoryUser[]),
        ]);
      if (seq !== loadSeqRef.current) return;
      const foundClass = classesResult.find((item) => item.id === classId) ?? null;
      const foundAssignment = assignmentsResult.find((item) => item.id === assignmentId) ?? null;
      if (!foundAssignment) {
        setError("Không tìm thấy bài tập tự luận trong lớp học này.");
      } else {
        setError("");
      }
      setClassItem(foundClass);
      setAssignment(foundAssignment);
      setLearners(Array.isArray(learnersResult) ? learnersResult : []);
      const list = Array.isArray(submissionsResult) ? submissionsResult : [];
      setSubmissions(list);
      setSelectedSubmissionId((current) => {
        if (current && list.some((item) => item.id === current)) return current;
        if (initialSubmissionId && list.some((item) => item.id === initialSubmissionId)) {
          return initialSubmissionId;
        }
        return list.find((item) => item.status === "SUBMITTED")?.id ?? list[0]?.id ?? "";
      });
    } catch (cause) {
      if (seq !== loadSeqRef.current) return;
      const message =
        cause instanceof Error ? cause.message : "Không tải được danh sách bài nộp tự luận.";
      setError(message);
      notify(message, "error");
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [assignmentId, canAccess, classId, initialSubmissionId, notify, session.roleCode]);

  useEffect(() => {
    void loadWorkspace();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadWorkspace]);

  const parsedQuestions = useMemo(
    () =>
      assignment ? parseEssayQuestions(assignment.instructions, assignment.description) : [],
    [assignment],
  );

  const gradedCount = submissions.filter((item) => item.status === "GRADED").length;
  const pendingCount = submissions.length - gradedCount;
  const visibleSubmissions = useMemo(() => {
    if (!pendingOnly) return submissions;
    const pendingList = submissions.filter((item) => item.status !== "GRADED");
    if (!pendingList.length) return submissions;
    if (
      selectedSubmissionId &&
      !pendingList.some((item) => item.id === selectedSubmissionId)
    ) {
      const current = submissions.find((item) => item.id === selectedSubmissionId);
      return current ? [current, ...pendingList] : pendingList;
    }
    return pendingList;
  }, [pendingOnly, selectedSubmissionId, submissions]);

  const selectedIndex = visibleSubmissions.findIndex((item) => item.id === selectedSubmissionId);
  const activeSubmission =
    (selectedIndex >= 0 ? visibleSubmissions[selectedIndex] : visibleSubmissions[0]) ?? null;
  const notSubmittedLearners = learners.filter(
    (learner) => !submissions.some((item) => item.learnerId === learner.id),
  );

  // Chọn bài nộp theo chỉ số mảng hiển thị và đồng bộ submissionId lên query string URL.
  const selectSubmissionById = (targetId: string) => {
    if (!targetId) return;
    setSelectedSubmissionId(targetId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("submissionId", targetId);
      window.history.replaceState({}, "", url.toString());
    }
  };

  // Chọn bài nộp theo chỉ số mảng hiện hành.
  const selectByIndex = (nextIndex: number) => {
    const target = visibleSubmissions[nextIndex];
    if (!target) return;
    selectSubmissionById(target.id);
  };

  // Chuyển giữa toàn bộ bài nộp và chỉ bài đang chờ chấm; tự chuyển sang bài chờ chấm đầu tiên khi bật lọc.
  const togglePendingFilter = (nextPendingOnly: boolean) => {
    setPendingOnly(nextPendingOnly);
    if (nextPendingOnly) {
      const firstPending = submissions.find((item) => item.status !== "GRADED");
      if (firstPending && activeSubmission?.status === "GRADED") {
        selectSubmissionById(firstPending.id);
      }
    }
  };

  if (!canAccess) return <AccessDenied />;

  return (
    <div className="w-full max-w-[1840px] mx-auto px-4 py-2.5 sm:px-5 space-y-3">
      {/* Thanh điều hướng gọn 1 dòng: Quay lại + Tên bài + Chọn học sinh/lọc/chuyển bài + Đóng/mở cột đề bài */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => router.push(`/courses/classes/${encodeURIComponent(classId)}?tab=${backTab}`)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft size={13} />
            <span>Quay lại</span>
          </button>
          {classItem && (
            <span className="rounded bg-sky-50 dark:bg-sky-950/60 px-1.5 py-0.5 text-[11px] font-mono font-bold text-sky-700 dark:text-sky-300 shrink-0">
              {classItem.code}
            </span>
          )}
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-[240px]">
            {assignment?.title ?? "Chi tiết chấm bài tự luận"}
          </h1>
          {assignment && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              · {gradedCount}/{submissions.length}
              {learners.length > 0 && notSubmittedLearners.length > 0
                ? ` (${notSubmittedLearners.length} học viên chưa nộp)`
                : ""}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {submissions.length > 0 && (
            <>
              <select
                id="submission-learner-select"
                aria-label="Chọn học sinh"
                value={activeSubmission?.id ?? ""}
                onChange={(event) => {
                  const idx = visibleSubmissions.findIndex((item) => item.id === event.target.value);
                  if (idx >= 0) selectByIndex(idx);
                }}
                className="min-w-[190px] max-w-[260px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                {visibleSubmissions.map((item, idx) => (
                  <option key={item.id} value={item.id}>
                    {`${idx + 1}. ${item.learnerName} — ${
                      item.status === "GRADED"
                        ? `Đã chấm (${item.score ?? 0}/${assignment?.maxScore ?? 10})`
                        : "Chờ chấm"
                    }`}
                  </option>
                ))}
              </select>

              <div
                role="group"
                aria-label="Lọc danh sách bài nộp"
                className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold"
              >
                <button
                  type="button"
                  aria-pressed={!pendingOnly}
                  onClick={() => togglePendingFilter(false)}
                  className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                    !pendingOnly
                      ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Tất cả ({submissions.length})
                </button>
                <button
                  type="button"
                  aria-pressed={pendingOnly}
                  disabled={pendingCount === 0}
                  onClick={() => togglePendingFilter(true)}
                  className={`rounded-md px-2 py-0.5 transition cursor-pointer disabled:opacity-45 ${
                    pendingOnly
                      ? "bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Chờ chấm ({pendingCount})
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Học sinh trước"
                  disabled={selectedIndex <= 0}
                  onClick={() => selectByIndex(selectedIndex - 1)}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Học sinh trước"
                >
                  <ArrowLeft size={13} />
                </button>
                <span className="px-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                  {selectedIndex >= 0 ? selectedIndex + 1 : 1}/{visibleSubmissions.length}
                </span>
                <button
                  type="button"
                  aria-label="Học sinh tiếp theo"
                  disabled={selectedIndex < 0 || selectedIndex >= visibleSubmissions.length - 1}
                  onClick={() => selectByIndex(selectedIndex + 1)}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Học sinh tiếp theo"
                >
                  <ArrowRight size={13} />
                </button>
              </div>
            </>
          )}

          <div className="flex items-center gap-1.5">
            {hasCustomWidths && (
              <button
                type="button"
                onClick={handleResetColumnWidths}
                title="Đặt lại độ rộng mặc định các cột"
                className="hidden xl:inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPromptSidebar((prev) => !prev)}
              aria-pressed={showPromptSidebar}
              title={showPromptSidebar ? "Thu gọn cột đề bài" : "Mở cột đề bài"}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                showPromptSidebar
                  ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {showPromptSidebar ? <PanelLeftClose size={13} /> : <PanelLeftOpen size={13} />}
              <span>Đề bài</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setLayoutMode((prev) => (prev === "READ_ONLY" ? "FULL" : "READ_ONLY"))
              }
              aria-pressed={layoutMode === "READ_ONLY"}
              title="Bật/tắt chế độ chỉ xem bài làm"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                layoutMode === "READ_ONLY"
                  ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Sparkles size={12} />
              <span>Chỉ xem</span>
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">
          Đang tải đề bài và bài làm tự luận...
        </div>
      ) : error || !assignment ? (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
            {error || "Không tìm thấy bài tập."}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.push(`/courses/classes/${encodeURIComponent(classId)}?tab=${backTab}`)}
          >
            Quay lại lớp học
          </Button>
        </div>
      ) : (
        <div
          className={
            layoutMode === "DOCUMENT_FOCUS"
              ? "space-y-4"
              : "flex flex-col xl:flex-row items-stretch gap-5 xl:gap-0 min-w-0"
          }
        >
          {/* Cột Trái (có thể thu gọn/mở rộng): Đề bài & tệp đề */}
          {showPromptSidebar && layoutMode !== "DOCUMENT_FOCUS" && (
            <>
              <section
                aria-label="Đề bài"
                style={{ flexBasis: `${leftWidth}px`, maxWidth: "100%" }}
                className="w-full xl:shrink-0 xl:pr-3 space-y-3 xl:sticky xl:top-2 xl:max-h-[calc(100dvh-112px)] xl:overflow-y-auto min-w-0"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                    <ClipboardList size={14} className="text-sky-600" />
                    <span>Đề bài</span>
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                      Thang {assignment.maxScore}đ
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPromptSidebar(false)}
                      title="Thu gọn cột đề bài"
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <PanelLeftClose size={13} />
                    </button>
                  </div>
                </div>

                {assignment.description.trim() &&
                  assignment.description.trim() !== `Bài tập tự luận: ${assignment.title.trim()}` && (
                    <div className="space-y-1 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] font-bold uppercase text-slate-400">Mô tả</p>
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {assignment.description}
                      </p>
                    </div>
                  )}

                <ol className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {parsedQuestions.map((question, idx) => (
                    <li
                      key={`${question.label}-${idx}`}
                      className="py-3 first:pt-0 space-y-1.5"
                    >
                      <span className="inline-flex items-center rounded bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                        {question.label}
                      </span>
                      <RichText className="text-[13px] leading-6 text-slate-800 dark:text-slate-100 [&>p]:my-1">
                        {question.prompt}
                      </RichText>
                    </li>
                  ))}
                </ol>

                {assignment.sourceMaterial && (
                  <div className="border-t border-slate-200/80 dark:border-slate-800 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-300">
                          Tệp đề đính kèm
                        </p>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {assignment.sourceMaterial.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSourceMaterialViewer((prev) => !prev)}
                        className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-700 shrink-0 cursor-pointer"
                      >
                        {showSourceMaterialViewer ? "Ẩn tệp đề" : "Xem tệp đề"}
                      </button>
                    </div>
                    {showSourceMaterialViewer && (
                      <DocumentRichViewer
                        key={`source:${assignment.sourceMaterial.id}`}
                        kind="MATERIAL"
                        material={assignment.sourceMaterial}
                        heightClass="h-[46dvh]"
                      />
                    )}
                  </div>
                )}

                <div className="border-t border-slate-200/80 dark:border-slate-800 pt-3 space-y-2">
                  <p className="text-[11px] font-bold uppercase text-slate-400">
                    Thang điểm ({assignment.maxScore}đ)
                  </p>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {assignment.rubric.map((criterion) => (
                      <li
                        key={criterion.id}
                        className="flex items-start justify-between gap-2 py-1.5"
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {normalizeCriterionLabel(criterion.title)}
                        </span>
                        <span className="font-bold text-sky-700 dark:text-sky-300 shrink-0 tabular-nums">
                          {criterion.maxPoints}đ
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <ColumnResizeHandle
                ariaLabel="Thay đổi kích cỡ cột đề bài"
                onResizeDelta={handleResizeLeft}
                onReset={() => {
                  setLeftWidth(DEFAULT_LEFT_WIDTH);
                  writePersistedWidth("wind-edu:grading-left-width", DEFAULT_LEFT_WIDTH);
                }}
              />
            </>
          )}

          {/* Khung xem bài nộp & chấm điểm */}
          <div className={`min-w-0 flex-1 ${showPromptSidebar && layoutMode !== "DOCUMENT_FOCUS" ? "xl:pl-3" : ""}`}>
            {!activeSubmission ? (
              <div className="py-16 text-center space-y-2">
                <FileText size={32} className="mx-auto text-slate-400" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Chưa có học viên nào nộp bài cho bài tập này.
                </p>
                <p className="text-xs text-slate-500">
                  Các câu hỏi đề bài ở cột bên trái đã sẵn sàng để đối chiếu ngay khi có bài nộp đầu tiên.
                </p>
              </div>
            ) : (
              <SubmissionWorkAndGradingPane
                key={`${activeSubmission.id}:${activeSubmission.revision}:${activeSubmission.status}`}
                assignment={assignment}
                submission={activeSubmission}
                canGrade={canGrade}
                layoutMode={layoutMode}
                hasNextStudent={selectedIndex >= 0 && selectedIndex < visibleSubmissions.length - 1}
                rightWidth={rightWidth}
                onResizeRight={handleResizeRight}
                onResetRightWidth={() => {
                  setRightWidth(DEFAULT_RIGHT_WIDTH);
                  writePersistedWidth("wind-edu:grading-right-width", DEFAULT_RIGHT_WIDTH);
                }}
                onNextStudent={() => selectByIndex(selectedIndex + 1)}
                onSaved={(updated, advanceNext) => {
                  const nextList = submissions.map((item) =>
                    item.id === updated.id ? updated : item,
                  );
                  setSubmissions(nextList);
                  const remainingPending = nextList.filter(
                    (item) => item.status !== "GRADED",
                  );
                  if (pendingOnly && remainingPending.length === 0) {
                    setPendingOnly(false);
                  }
                  if (advanceNext) {
                    if (pendingOnly) {
                      const nextPending = remainingPending.find(
                        (item) => item.id !== updated.id,
                      );
                      if (nextPending) {
                        selectSubmissionById(nextPending.id);
                      } else {
                        setPendingOnly(false);
                      }
                    } else if (selectedIndex >= 0 && selectedIndex < visibleSubmissions.length - 1) {
                      selectByIndex(selectedIndex + 1);
                    }
                  }
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
