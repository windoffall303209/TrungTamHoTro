"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  FileWarning,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { activeLocale } from "@/i18n/runtime";
import { apiRequest } from "@/lib/api-client";
import type { Assignment, AssignmentSubmission } from "@/lib/learning-types";
import { formatFileSize as formatByteSize } from "@/lib/materials";
import { useApp } from "@/providers/app-provider";
import { Button, RichText } from "@/shared/ui/ui";

type GradingLanguage = "VI" | "EN" | "BILINGUAL";
type ApplyIntent =
  | { kind: "ALL" }
  | { kind: "SCORES" }
  | { kind: "FEEDBACK" }
  | { kind: "CRITERION"; criterionId: string; score: number };

type Suggestion = {
  insufficientEvidence: boolean;
  feedback: string;
  suggestedTotal: number | null;
  requiresHumanReview: true;
  model: string;
  submissionRevision: number;
  assignmentVersion: number;
  criteria: Array<{
    criterionId: string;
    suggestedPoints: number;
    reasoning: string;
    evidence: string[];
  }>;
  sources?: Array<{
    attachmentId: string | null;
    name: string;
    checksum: string | null;
    text: string;
  }>;
};

type Status = {
  state: "NOT_REQUESTED" | "GENERATING" | "READY" | "UNCERTAIN";
  result?: Suggestion | null;
};

type Props = {
  assignment: Assignment;
  submission: AssignmentSubmission;
  onUse: (scores: Record<string, number>, feedback: string) => void;
  onApplyScores?: (scores: Record<string, number>) => void;
  onApplyFeedback?: (feedback: string) => void;
  onApplyCriterion?: (criterionId: string, score: number) => void;
  hasExistingDraft?: boolean;
  persistOpenKey?: string;
  embedded?: boolean;
};

const OCR_TYPES: Record<string, RegExp> = {
  "application/pdf": /\.pdf$/i,
  "image/png": /\.png$/i,
  "image/jpeg": /\.jpe?g$/i,
  "image/webp": /\.webp$/i,
};
const DOCX_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_TXT_BYTES = 80_000;
const MAX_DOCUMENT_BYTES = 12 * 1024 * 1024;
const MAX_TOTAL_BYTES = 24 * 1024 * 1024;

const LANGUAGE_OPTIONS: ReadonlyArray<{ value: GradingLanguage; label: string }> = [
  { value: "VI", label: "Tiếng Việt" },
  { value: "EN", label: "English" },
  { value: "BILINGUAL", label: "Song ngữ" },
];

// Chuẩn hóa tên tiêu chí mặc định cũ sang nhãn phần tự luận thống nhất.
function formatCriterionTitle(title: string | undefined): string {
  if (!title) return "";
  return title === "Mức độ hoàn thành" || title === "Nội dung"
    ? "Phần tự luận"
    : title;
}

// Định dạng dung lượng tệp ngắn gọn để báo lỗi vượt ngưỡng dễ hiểu cho giảng viên.
function formatFileSize(bytes: number): string {
  return formatByteSize(bytes, "0 B");
}

// Kiểm tra một tệp đính kèm có nằm trong định dạng và dung lượng AI hỗ trợ hay không.
function supportedAttachment(
  file: AssignmentSubmission["attachments"][number],
): boolean {
  if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) return false;
  if (file.mimeType === "text/plain" && /\.txt$/i.test(file.originalName)) {
    return file.sizeBytes <= MAX_TXT_BYTES;
  }
  if (file.mimeType === DOCX_TYPE && /\.docx$/i.test(file.originalName)) {
    return file.sizeBytes <= MAX_DOCUMENT_BYTES;
  }
  return Boolean(
    Object.hasOwn(OCR_TYPES, file.mimeType) &&
      OCR_TYPES[file.mimeType]!.test(file.originalName) &&
      file.sizeBytes <= MAX_DOCUMENT_BYTES,
  );
}

// Trả về danh sách lý do cụ thể khi bài nộp chưa đủ điều kiện gợi ý chấm AI.
function describeUnavailableReasons(submission: AssignmentSubmission): string[] {
  const reasons: string[] = [];
  if (!submission.attachments.length && !submission.content.trim()) {
    reasons.push("Bài nộp chưa có nội dung văn bản và chưa có tệp đính kèm.");
    return reasons;
  }
  if (submission.attachments.length > 5) {
    reasons.push(
      `Bài nộp có ${submission.attachments.length} tệp đính kèm (AI hỗ trợ tối đa 5 tệp).`,
    );
  }
  const totalBytes = submission.attachments.reduce(
    (sum, file) => sum + (Number.isFinite(file.sizeBytes) ? file.sizeBytes : 0),
    0,
  );
  if (totalBytes > MAX_TOTAL_BYTES) {
    reasons.push(
      `Tổng dung lượng tệp là ${formatFileSize(totalBytes)} (vượt giới hạn 24 MB).`,
    );
  }
  for (const file of submission.attachments) {
    if (supportedAttachment(file)) continue;
    const name = file.originalName || "Tệp không tên";
    if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
      reasons.push(`${name}: tệp rỗng hoặc thiếu thông tin dung lượng.`);
    } else if (
      file.mimeType === "application/msword" ||
      /\.doc$/i.test(name)
    ) {
      reasons.push(`${name}: định dạng Word .doc cũ chưa được hỗ trợ.`);
    } else if (file.mimeType === "text/plain" && /\.txt$/i.test(name)) {
      reasons.push(
        `${name}: dung lượng ${formatFileSize(file.sizeBytes)} vượt mức tối đa 80 KB cho tệp TXT.`,
      );
    } else if (
      (file.mimeType === DOCX_TYPE && /\.docx$/i.test(name)) ||
      (Object.hasOwn(OCR_TYPES, file.mimeType) &&
        OCR_TYPES[file.mimeType]!.test(name))
    ) {
      reasons.push(
        `${name}: dung lượng ${formatFileSize(file.sizeBytes)} vượt mức tối đa 12 MB mỗi tệp.`,
      );
    } else {
      reasons.push(`${name}: định dạng hoặc phần mở rộng chưa được hỗ trợ.`);
    }
  }
  return reasons;
}

// Đọc trạng thái mở khung AI đã lưu theo phiên làm việc của giảng viên.
function readPersistedOpen(key: string | undefined): boolean {
  if (!key || typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

// Lưu trạng thái mở/đóng khung AI vào sessionStorage để giữ liền mạch khi chuyển học sinh.
function writePersistedOpen(key: string | undefined, value: boolean): void {
  if (!key || typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value ? "1" : "0");
  } catch {
    // Bỏ qua khi trình duyệt chặn storage trong chế độ riêng tư.
  }
}

// Đối chiếu danh sách nguồn từ server với bài đang xem; không chấp nhận thiếu, trùng hoặc thêm tệp lạ.
function verifiedSourceTexts(
  value: Suggestion,
  submission: AssignmentSubmission,
): string[] | null {
  if (!submission.attachments.length && value.sources === undefined) {
    return [submission.content];
  }
  const sources = value.sources;
  if (
    !Array.isArray(sources) ||
    sources.length !==
      submission.attachments.length + (submission.content.trim() ? 1 : 0) ||
    new Set(sources.map((source) => source.attachmentId)).size !==
      sources.length
  ) {
    return null;
  }
  if (
    !sources.every((source) => {
      if (
        typeof source.text !== "string" ||
        !source.text.trim() ||
        source.text.length > 20000
      ) {
        return false;
      }
      if (source.attachmentId === null) {
        return (
          Boolean(submission.content.trim()) &&
          source.text === submission.content &&
          source.checksum === null
        );
      }
      const file = submission.attachments.find(
        (item) => item.id === source.attachmentId,
      );
      return (
        file &&
        source.name === file.originalName &&
        typeof source.checksum === "string" &&
        /^sha256:[a-f0-9]{64}$/.test(source.checksum)
      );
    })
  ) {
    return null;
  }
  const texts = sources.map((source) => source.text);
  return texts.join("\n\n").length <= 20000 ? texts : null;
}

// Đối chiếu snapshot và bằng chứng trước khi cho chuyển điểm gợi ý vào biểu mẫu thủ công.
function matchesSource(
  value: Suggestion,
  assignment: Assignment,
  submission: AssignmentSubmission,
): boolean {
  if (
    value.submissionRevision !== submission.revision ||
    value.assignmentVersion !== assignment.version ||
    value.requiresHumanReview !== true
  ) {
    return false;
  }
  const texts = verifiedSourceTexts(value, submission);
  if (!texts) return false;
  if (value.insufficientEvidence) return true;
  if (
    !Array.isArray(value.criteria) ||
    value.criteria.length !== assignment.rubric.length ||
    new Set(value.criteria.map((item) => item.criterionId)).size !==
      assignment.rubric.length
  ) {
    return false;
  }
  return value.criteria.every((item) => {
    const criterion = assignment.rubric.find(
      (entry) => entry.id === item.criterionId,
    );
    return (
      criterion &&
      Number.isFinite(item.suggestedPoints) &&
      item.suggestedPoints >= 0 &&
      item.suggestedPoints <= criterion.maxPoints &&
      Array.isArray(item.evidence) &&
      item.evidence.length > 0 &&
      item.evidence.every(
        (quote) =>
          typeof quote === "string" &&
          quote.trim() &&
          texts.some((text) => text.includes(quote)),
      )
    );
  });
}

/** Tách vòng đời theo bài nộp/phiên bản để không mang gợi ý của bài trước sang bài tiếp theo. */
export function AssignmentAiGrading(props: Props) {
  const { session } = useApp();
  if (
    session.roleCode !== "INSTRUCTOR" ||
    !session.permissions.includes("exam:manage")
  ) {
    return null;
  }
  return (
    <GradingPanel
      key={`${session.user.id}:${props.submission.id}:${props.submission.revision}:${props.assignment.version}`}
      {...props}
    />
  );
}

/** Khung gợi ý chấm AI 1-chạm: tự kiểm tra cache khi mở, chỉ POST khi giảng viên bấm tạo và không tự lưu điểm. */
function GradingPanel({
  assignment,
  submission,
  onUse,
  onApplyScores,
  onApplyFeedback,
  onApplyCriterion,
  hasExistingDraft = false,
  persistOpenKey,
  embedded = false,
}: Props) {
  const { session } = useApp();
  const [open, setOpen] = useState(() => embedded || readPersistedOpen(persistOpenKey));
  const [language, setLanguage] = useState<GradingLanguage>(() =>
    activeLocale() === "en-US" ? "EN" : "VI",
  );
  const [status, setStatus] = useState<Status | null>(null);
  const [busyMode, setBusyMode] = useState<"IDLE" | "CHECK" | "GENERATE">(
    "IDLE",
  );
  const [error, setError] = useState("");
  const [pendingOverwrite, setPendingOverwrite] = useState<ApplyIntent | null>(
    null,
  );
  const [appliedNotice, setAppliedNotice] = useState("");
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const requestRef = useRef<AbortController | null>(null);
  const busy = busyMode !== "IDLE";

  const unavailableReasons = useMemo(
    () => describeUnavailableReasons(submission),
    [submission],
  );
  const unavailable = unavailableReasons.length > 0;
  const hasOcrSource = submission.attachments.some((file) =>
    Object.hasOwn(OCR_TYPES, file.mimeType),
  );
  const hasDocxSource = submission.attachments.some(
    (file) => file.mimeType === DOCX_TYPE,
  );

  // Hủy yêu cầu đang bay nếu người dùng chuyển sang bài nộp khác hoặc unmount.
  useEffect(
    () => () => {
      requestRef.current?.abort();
      requestRef.current = null;
    },
    [],
  );

  // GET đối soát cache hoặc POST tạo gợi ý mới (chỉ từ NOT_REQUESTED); timeout luôn đưa về chế độ đọc lại.
  const load = useCallback(
    async (
      generate: boolean,
      targetLanguage: GradingLanguage = language,
    ): Promise<void> => {
      if (unavailable) return;
      if (generate) {
        if (requestRef.current || status?.state !== "NOT_REQUESTED") return;
      } else if (requestRef.current) {
        if (busyMode === "CHECK" && targetLanguage === language) return;
        requestRef.current.abort();
        requestRef.current = null;
      }

      const controller = new AbortController();
      requestRef.current = controller;
      setBusyMode(generate ? "GENERATE" : "CHECK");
      setError("");
      setStatus(null);
      setPendingOverwrite(null);
      setAppliedNotice("");

      const timeout = window.setTimeout(
        () => controller.abort(),
        generate ? 120_000 : 30_000,
      );
      try {
        const path = `/instructor/assignment-submissions/${encodeURIComponent(submission.id)}/ai-suggestion`;
        const response: Status = generate
          ? {
              state: "READY",
              result: await apiRequest<Suggestion>(path, {
                method: "POST",
                roleCode: session.roleCode,
                signal: controller.signal,
                body: JSON.stringify({
                  expectedSubmissionRevision: submission.revision,
                  language: targetLanguage,
                }),
              }),
            }
          : await apiRequest<Status>(
              `${path}?expectedSubmissionRevision=${submission.revision}&language=${targetLanguage}`,
              { roleCode: session.roleCode, signal: controller.signal },
            );
        if (requestRef.current !== controller) return;
        if (
          response.state === "READY" &&
          (!response.result ||
            !matchesSource(response.result, assignment, submission))
        ) {
          throw new Error(
            "Gợi ý không khớp bài làm hoặc rubric đang xem. Hãy đóng và mở lại bài nộp.",
          );
        }
        setStatus(response);
      } catch (cause) {
        if (requestRef.current === controller) {
          setError(
            controller.signal.aborted
              ? "Đã hết thời gian chờ. Máy chủ có thể vẫn đang xử lý; hãy bấm Kiểm tra trạng thái, không gửi lại yêu cầu tạo."
              : cause instanceof Error
                ? cause.message
                : "Không đọc được gợi ý chấm. Hãy kiểm tra lại trạng thái.",
          );
        }
      } finally {
        window.clearTimeout(timeout);
        if (requestRef.current === controller) {
          requestRef.current = null;
          setBusyMode("IDLE");
        }
      }
    },
    [
      assignment,
      busyMode,
      language,
      session.roleCode,
      status?.state,
      submission,
      unavailable,
    ],
  );

  // Tự động kiểm tra cache (chỉ GET, không tốn phí AI) ngay khi mở khung AI hoặc chuyển bài lúc đang mở.
  useEffect(() => {
    if (!open || unavailable || status !== null || error || busy) return;
    void load(false, language);
  }, [busy, error, language, load, open, status, unavailable]);

  // Đóng/mở khung AI và lưu trạng thái để giữ xuyên suốt khi chấm liên tiếp nhiều học sinh.
  function toggleOpen(): void {
    setOpen((prev) => {
      const next = !prev;
      writePersistedOpen(persistOpenKey, next);
      return next;
    });
  }

  // Đổi ngôn ngữ gợi ý; hiệu ứng tự động kiểm tra cache sẽ chạy lại cho ngôn ngữ mới khi khung đang mở.
  function handleLanguageChange(nextLanguage: GradingLanguage): void {
    if (nextLanguage === language || busyMode === "GENERATE") return;
    requestRef.current?.abort();
    requestRef.current = null;
    setLanguage(nextLanguage);
    setStatus(null);
    setError("");
    setPendingOverwrite(null);
    setAppliedNotice("");
    setBusyMode("IDLE");
  }

  // Thực thi điền gợi ý vào biểu mẫu thủ công (toàn bộ, chỉ điểm, chỉ nhận xét hoặc từng tiêu chí).
  function commitApply(intent: ApplyIntent): void {
    const currentResult = status?.state === "READY" ? status.result : null;
    if (
      busy ||
      !currentResult ||
      currentResult.insufficientEvidence ||
      !matchesSource(currentResult, assignment, submission)
    ) {
      return;
    }

    const scoreMap = Object.fromEntries(
      currentResult.criteria.map((item) => [
        item.criterionId,
        item.suggestedPoints,
      ]),
    );

    if (intent.kind === "ALL") {
      if (currentResult.feedback.trim().length < 3) return;
      onUse(scoreMap, currentResult.feedback);
      setAppliedNotice(
        "Đã điền điểm & nhận xét vào biểu mẫu (chưa lưu điểm). Kiểm tra lại rồi bấm Lưu điểm.",
      );
    } else if (intent.kind === "SCORES") {
      if (onApplyScores) {
        onApplyScores(scoreMap);
      } else {
        onUse(scoreMap, currentResult.feedback);
      }
      setAppliedNotice(
        "Đã điền điểm các tiêu chí vào biểu mẫu (chưa lưu điểm).",
      );
    } else if (intent.kind === "FEEDBACK") {
      if (currentResult.feedback.trim().length < 3) return;
      if (onApplyFeedback) {
        onApplyFeedback(currentResult.feedback);
      } else {
        onUse(scoreMap, currentResult.feedback);
      }
      setAppliedNotice("Đã điền nhận xét đề xuất vào biểu mẫu (chưa lưu điểm).");
    } else if (intent.kind === "CRITERION" && onApplyCriterion) {
      onApplyCriterion(intent.criterionId, intent.score);
      const matched = assignment.rubric.find(
        (entry) => entry.id === intent.criterionId,
      );
      setAppliedNotice(
        `Đã điền ${intent.score}đ cho ${formatCriterionTitle(matched?.title) || "tiêu chí"} (chưa lưu điểm).`,
      );
    }
    setPendingOverwrite(null);
  }

  // Bảo vệ chống ghi đè nhầm khi biểu mẫu đã có dữ liệu nhập tay; bỏ qua xác nhận nếu biểu mẫu đang trống.
  function requestApply(intent: ApplyIntent): void {
    if (intent.kind === "CRITERION") {
      commitApply(intent);
      return;
    }
    if (hasExistingDraft) {
      setPendingOverwrite(intent);
      return;
    }
    commitApply(intent);
  }

  // Sao chép nhanh nhận xét đề xuất của AI vào clipboard để giảng viên dán hoặc biên tập linh hoạt.
  async function handleCopyFeedback(text: string): Promise<void> {
    if (
      !text.trim() ||
      typeof navigator === "undefined" ||
      !navigator.clipboard
    ) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 1800);
    } catch {
      // Bỏ qua nếu môi trường không cấp quyền clipboard.
    }
  }

  const result = status?.state === "READY" ? status.result : null;
  const canApplyFeedback = Boolean(
    result && !result.insufficientEvidence && result.feedback.trim().length >= 3,
  );

  return (
    <section
      aria-label="Gợi ý chấm AI"
      className={
        embedded
          ? "space-y-3"
          : "rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40"
      }
    >
      {!embedded && (
        <button
          type="button"
          aria-expanded={open}
          onClick={toggleOpen}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 rounded-lg transition cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Sparkles
              size={15}
              className="text-sky-600 dark:text-sky-400 shrink-0"
            />
            <span className="truncate">Gợi ý chấm AI</span>
            {busy ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 dark:bg-sky-950/70 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                <Loader2 size={10} className="animate-spin" />
                <span>{busyMode === "GENERATE" ? "Đang chấm" : "Đang kiểm tra"}</span>
              </span>
            ) : result && !result.insufficientEvidence && result.suggestedTotal !== null ? (
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {result.suggestedTotal}/{assignment.maxScore}đ
              </span>
            ) : status?.state === "GENERATING" || status?.state === "UNCERTAIN" ? (
              <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                Đang xử lý
              </span>
            ) : null}
          </span>
          <ChevronDown
            size={15}
            className={`text-slate-400 transition-transform duration-150 shrink-0 ${open ? "rotate-180" : ""}`}
          />
        </button>
      )}

      {open ? (
        <div
          className={
            embedded
              ? "space-y-4"
              : "space-y-3 border-t border-slate-200 dark:border-slate-800 px-3.5 py-3"
          }
        >
          {unavailable ? (
            <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1.5 text-xs leading-5 text-amber-950 dark:text-amber-200">
              <p className="font-bold inline-flex items-center gap-1.5">
                <FileWarning size={14} className="shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Bài nộp cần chấm thủ công</span>
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                {unavailableReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80">
                AI hỗ trợ tối đa 5 tệp TXT (≤ 80 KB), DOCX/PDF/PNG/JPEG/WebP (≤ 12 MB mỗi tệp, tổng ≤ 24 MB).
              </p>
            </div>
          ) : (
            <>
              {/* Thanh điều khiển gọn: chọn ngôn ngữ dạng pill + nút làm mới trạng thái */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Ngôn ngữ gợi ý"
                  className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
                >
                  {LANGUAGE_OPTIONS.map((option) => {
                    const active = language === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        disabled={busyMode === "GENERATE"}
                        onClick={() => handleLanguageChange(option.value)}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                          active
                            ? "bg-sky-600 text-white"
                            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                {status !== null || error ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void load(false, language)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      size={12}
                      className={busyMode === "CHECK" ? "animate-spin" : ""}
                    />
                    <span>Kiểm tra trạng thái</span>
                  </button>
                ) : null}
              </div>

              {/* Trạng thái đang tải / tạo gợi ý */}
              {busy ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3 text-xs leading-5 text-sky-900 dark:text-sky-200"
                >
                  <Loader2
                    size={15}
                    className="mt-0.5 shrink-0 animate-spin text-sky-600 dark:text-sky-400"
                  />
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {busyMode === "GENERATE"
                        ? hasOcrSource
                          ? "Đang đọc OCR tệp bài làm và phân tích theo rubric..."
                          : "Đang phân tích bài làm và đối chiếu rubric..."
                        : "Đang kiểm tra gợi ý đã lưu..."}
                    </p>
                    <p className="text-[11px] text-sky-800/80 dark:text-sky-300/80">
                      Đóng cửa sổ không hủy tác vụ trên máy chủ.
                    </p>
                  </div>
                </div>
              ) : null}

              {/* Chưa có gợi ý lưu sẵn -> nút 1-chạm Tạo gợi ý chấm AI */}
              {!busy && status?.state === "NOT_REQUESTED" ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 p-3 space-y-2.5">
                  <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
                    Chưa có gợi ý AI cho bài làm này ({LANGUAGE_OPTIONS.find((item) => item.value === language)?.label}).
                    {hasOcrSource
                      ? " Hệ thống sẽ trích xuất văn bản PDF/ảnh trước khi đối chiếu rubric."
                      : ""}
                  </p>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void load(true, language)}
                  >
                    <Sparkles size={14} />
                    <span>Tạo gợi ý chấm AI</span>
                  </Button>
                </div>
              ) : null}

              {/* Đang chạy dở hoặc chưa rõ kết quả -> chỉ cho làm mới trạng thái, cấm gọi trùng */}
              {!busy &&
              (status?.state === "GENERATING" ||
                status?.state === "UNCERTAIN") ? (
                <div
                  role="status"
                  className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2 text-xs leading-5 text-amber-950 dark:text-amber-200"
                >
                  <p>
                    Yêu cầu đang xử lý hoặc chưa rõ kết quả. Hệ thống không tự gọi lại AI để tránh trùng chi phí; hãy kiểm tra lại trạng thái sau hoặc liên hệ quản trị viên.
                  </p>
                </div>
              ) : null}

              {/* Báo lỗi rõ ràng kèm đường khôi phục */}
              {!busy && error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 p-3 text-xs leading-5 text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              {/* Kết quả gợi ý: Tổng điểm + Nút áp dụng ở trên, chi tiết tiêu chí & nhận xét cuộn gọn, nguồn OCR thu gọn ở cuối */}
              {result ? (
                <div className="space-y-3" aria-live="polite">
                  {result.insufficientEvidence ? (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1.5">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        Chưa đủ bằng chứng để gợi ý điểm
                      </p>
                      <div translate="no" className="text-xs leading-5">
                        <RichText className="prose-xs max-w-none [&>p]:my-1">
                          {result.feedback}
                        </RichText>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Thanh tổng điểm + hành động áp dụng 1-chạm */}
                      <div className="border-t border-b border-slate-200/80 dark:border-slate-800 py-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Tổng điểm đề xuất
                          </span>
                          <span className="text-base font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
                            {result.suggestedTotal} / {assignment.maxScore} điểm
                          </span>
                        </div>

                        {canApplyFeedback ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                type="button"
                                disabled={busy}
                                onClick={() => requestApply({ kind: "ALL" })}
                              >
                                <Check size={14} />
                                <span>Áp dụng điểm & nhận xét</span>
                              </Button>
                              {onApplyScores ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() =>
                                    requestApply({ kind: "SCORES" })
                                  }
                                >
                                  Chỉ điểm
                                </Button>
                              ) : null}
                              {onApplyFeedback ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() =>
                                    requestApply({ kind: "FEEDBACK" })
                                  }
                                >
                                  Chỉ nhận xét
                                </Button>
                              ) : null}
                            </div>

                            {pendingOverwrite ? (
                              <div
                                role="alert"
                                className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-2.5 space-y-2 text-xs text-amber-950 dark:text-amber-200"
                              >
                                <p className="font-semibold">
                                  Biểu mẫu đang có dữ liệu đã nhập. Xác nhận thay bằng gợi ý AI?
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  <Button
                                    type="button"
                                    onClick={() =>
                                      commitApply(pendingOverwrite)
                                    }
                                  >
                                    Xác nhận ghi đè
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setPendingOverwrite(null)}
                                  >
                                    Hủy
                                  </Button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {appliedNotice ? (
                          <p
                            role="status"
                            className="text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {appliedNotice}
                          </p>
                        ) : null}
                      </div>

                      {/* Chi tiết phân tích từng tiêu chí & nhận xét */}
                      <div className={embedded ? "space-y-4" : "max-h-[380px] overflow-y-auto space-y-3 pr-1"}>
                        <ol className="divide-y divide-slate-200/80 dark:divide-slate-800">
                          {result.criteria.map((item) => {
                            const matched = assignment.rubric.find(
                              (entry) => entry.id === item.criterionId,
                            );
                            const title = formatCriterionTitle(matched?.title);
                            return (
                              <li
                                key={item.criterionId}
                                className="space-y-2 py-3 first:pt-0"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span
                                    translate="no"
                                    className="text-[13px] font-bold text-slate-900 dark:text-slate-100"
                                  >
                                    {title}
                                  </span>
                                  <div className="inline-flex items-center gap-1.5 shrink-0">
                                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
                                      {item.suggestedPoints} / {matched?.maxPoints}
                                    </span>
                                    {onApplyCriterion ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          requestApply({
                                            kind: "CRITERION",
                                            criterionId: item.criterionId,
                                            score: item.suggestedPoints,
                                          })
                                        }
                                        className="rounded-md border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer"
                                      >
                                        Áp điểm
                                      </button>
                                    ) : null}
                                  </div>
                                </div>

                                <div
                                  translate="no"
                                  className="text-[13px] leading-6 text-slate-700 dark:text-slate-200"
                                >
                                  <RichText className="prose-sm max-w-none [&>p]:my-1">
                                    {item.reasoning}
                                  </RichText>
                                </div>

                                <details className="pt-0.5">
                                  <summary className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">
                                    Đối chiếu trích dẫn bài làm ({item.evidence.length})
                                  </summary>
                                  <div className="mt-2 space-y-2">
                                    {item.evidence.map((quote, index) => {
                                      const matchedSource = result.sources?.find(
                                        (source) => source.text.includes(quote),
                                      );
                                      return (
                                        <div
                                          key={index}
                                          className="border-l-2 border-sky-300 dark:border-sky-700 bg-slate-50/80 dark:bg-slate-900/50 pl-3 pr-2 py-2 space-y-1"
                                        >
                                          {result.sources ? (
                                            <p className="break-words text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                              <span>Nguồn trích dẫn</span>:{" "}
                                              {matchedSource?.attachmentId ? (
                                                <span translate="no">
                                                  {matchedSource.name}
                                                </span>
                                              ) : (
                                                <span>
                                                  Nội dung nhập trực tiếp
                                                </span>
                                              )}
                                            </p>
                                          ) : null}
                                          <blockquote
                                            translate="no"
                                            className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-600 dark:text-slate-300"
                                          >
                                            {quote}
                                          </blockquote>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </details>
                              </li>
                            );
                          })}
                        </ol>

                        {/* Phản hồi đề xuất kèm hỗ trợ RichText và nút sao chép */}
                        <div className="border-t border-slate-200/80 dark:border-slate-800 pt-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-[13px] font-bold text-slate-900 dark:text-slate-100">
                              Phản hồi đề xuất
                            </h4>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyFeedback(result.feedback)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {copiedFeedback ? (
                                <Check size={11} className="text-emerald-600" />
                              ) : (
                                <Copy size={11} />
                              )}
                              <span>
                                {copiedFeedback ? "Đã chép" : "Sao chép"}
                              </span>
                            </button>
                          </div>
                          <div
                            translate="no"
                            className="text-[13px] leading-6 text-slate-700 dark:text-slate-200"
                          >
                            <RichText className="prose-sm max-w-none [&>p]:my-1">
                              {result.feedback}
                            </RichText>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Nguồn dùng để chấm thu gọn gọn gàng ở cuối, giữ nguyên cảnh báo minh bạch OCR/DOCX */}
                  {result.sources?.length ? (
                    <details className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Nguồn dùng để chấm ({result.sources.length})
                      </summary>
                      <div className="mt-2 space-y-2 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                        <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                          {hasOcrSource
                            ? "Bytes và checksum đã được máy chủ đối chiếu với tệp lưu trữ. Văn bản PDF/ảnh vẫn là kết quả OCR chưa được xác minh độc lập; mở từng nguồn để kiểm tra trước khi dùng gợi ý."
                            : hasDocxSource
                              ? "Bytes và checksum đã được máy chủ đối chiếu với tệp lưu trữ. Văn bản DOCX là bản trích xuất cục bộ chưa giữ nguyên mọi định dạng; mở từng nguồn để kiểm tra trước khi dùng gợi ý."
                              : "Bản văn bản đã được máy chủ đối chiếu với tệp lưu trữ. Mở từng nguồn để kiểm tra nội dung trước khi dùng gợi ý."}
                        </p>
                        {result.sources.map((source) => (
                          <details
                            key={source.attachmentId ?? "inline"}
                            className="border-t border-slate-200/60 dark:border-slate-800 py-1.5"
                          >
                            <summary className="cursor-pointer break-words py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                              {source.attachmentId ? (
                                <span translate="no">{source.name}</span>
                              ) : (
                                <span>Nội dung nhập trực tiếp</span>
                              )}
                            </summary>
                            <p
                              translate="no"
                              className="max-h-48 overflow-auto whitespace-pre-wrap break-words py-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300"
                              tabIndex={0}
                            >
                              {source.text}
                            </p>
                          </details>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
