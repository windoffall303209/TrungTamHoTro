"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowUp,
  Check,
  ChevronRight,
  LoaderCircle,
  Sparkles,
  Zap,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type {
  AiTutorPresetKey,
  AiTutorPresetPrompt,
  ExamAttemptTutorState,
  ExamTutorAskResult,
  ExamTutorTurn,
} from "@/lib/learning-types";
import { useI18n } from "@/providers/i18n-provider";
import { RichText } from "@/shared/ui/ui";

const PREVIEW_PRESETS: readonly AiTutorPresetPrompt[] = [
  {
    key: "CONCEPT_HINT",
    label: "Kiến thức & công thức cần dùng",
    prompt: "Câu hỏi này cần vận dụng khái niệm, định lý hay công thức trọng tâm nào?",
  },
  {
    key: "FIRST_STEP",
    label: "Gợi ý bước đầu tiên",
    prompt: "Em chưa biết bắt đầu từ đâu, hãy gợi ý cho em bước phân tích đầu tiên để làm câu này.",
  },
  {
    key: "KEY_CLUES",
    label: "Dữ kiện quan trọng & bẫy dễ nhầm",
    prompt: "Trong đề bài này có những dữ kiện mấu chốt hay lỗi sai thường gặp nào em cần lưu ý?",
  },
  {
    key: "APPROACH_STRATEGY",
    label: "Chiến lược suy luận & tự kiểm tra",
    prompt: "Hướng dẫn em cách lập luận từng bước và tự kiểm tra tính hợp lý mà không nói đáp án.",
  },
];

export interface QuestionAiTutorPanelProps {
  examId?: string;
  attemptId: string | null;
  questionId: string;
  questionNumber: number;
  enabled: boolean;
  isInstructorPreview?: boolean;
  draftAnswer?: string;
  tutorState: ExamAttemptTutorState | null;
  loadingState?: boolean;
  loadStateError?: string | null;
  onRetryLoadState?: () => void;
  onTurnCompleted: (result: ExamTutorAskResult) => void;
}

/** Khung chat gia sư AI Socratic độc lập cho từng câu hỏi, hỗ trợ cả học viên làm bài thật và giảng viên làm thử. */
export function QuestionAiTutorPanel({
  examId,
  attemptId,
  questionId,
  questionNumber,
  enabled,
  isInstructorPreview = false,
  draftAnswer,
  tutorState,
  loadingState = false,
  loadStateError = null,
  onRetryLoadState,
  onTurnCompleted,
}: QuestionAiTutorPanelProps) {
  const { locale } = useI18n();
  const [draftByQuestion, setDraftByQuestion] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const [pendingPresetKey, setPendingPresetKey] = useState<AiTutorPresetKey | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const turns = tutorState?.threads[questionId] ?? [];
  const lastTurnId = turns[turns.length - 1]?.id ?? null;
  const presets = tutorState?.presets.length ? tutorState.presets : PREVIEW_PRESETS;
  const maxPerQuestion = tutorState?.quota.maxPerQuestion ?? 3;
  const maxPerExam = tutorState?.quota.maxPerExam ?? 15;
  const questionUsed = tutorState?.quota.questionUsedById[questionId] ?? turns.length;
  const examUsed = tutorState?.quota.examUsed ?? 0;
  const questionRemaining = Math.max(0, maxPerQuestion - questionUsed);
  const examRemaining = tutorState ? tutorState.quota.examRemaining : Math.max(0, maxPerExam - examUsed);
  const effectiveRemaining = Math.min(questionRemaining, examRemaining);
  const currentInput = draftByQuestion[questionId] ?? "";
  const apiLanguage = locale.startsWith("en") ? "EN" : "VI";

  // Xóa thông báo lỗi tạm thời khi người dùng chuyển sang câu hỏi khác.
  useEffect(() => {
    setAskError(null);
  }, [questionId]);

  // Tự động cuộn khung hội thoại xuống lượt hướng dẫn và cụm gợi ý nối tiếp mới nhất của câu hiện tại.
  useEffect(() => {
    const node = scrollContainerRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [questionId, turns.length, lastTurnId, asking]);

  if (!enabled) return null;

  // Cập nhật nội dung nháp riêng của câu hỏi đang mở mà không làm ảnh hưởng câu khác.
  const updateQuestionInput = (value: string) => {
    setDraftByQuestion((prev) => ({ ...prev, [questionId]: value }));
    if (askError) setAskError(null);
  };

  // Gửi câu hỏi gợi ý mẫu hoặc câu hỏi tự gõ lên API gia sư AI (tự chọn nhánh học viên hoặc làm thử giảng viên).
  const sendInquiry = async (options: { presetKey?: AiTutorPresetKey; message?: string }) => {
    if (asking) return;
    if (isInstructorPreview ? !examId : !attemptId) return;

    if (!options.presetKey) {
      const trimmed = (options.message ?? "").trim();
      if (trimmed.length < 2) {
        setAskError("Vui lòng nhập câu hỏi ít nhất 2 ký tự hoặc bấm chọn một gợi ý mẫu.");
        return;
      }
      if (trimmed.length > 1000) {
        setAskError("Câu hỏi gửi trợ lý AI tối đa 1.000 ký tự.");
        return;
      }
    }

    if (isInstructorPreview && options.presetKey) {
      const existingPresetTurn = turns.find((item) => item.presetKey === options.presetKey);
      if (existingPresetTurn && tutorState) {
        onTurnCompleted({ turn: existingPresetTurn, quota: tutorState.quota });
        return;
      }
    }

    if (effectiveRemaining <= 0) {
      setAskError(
        questionRemaining <= 0
          ? "Bạn đã sử dụng hết số lượt hỏi AI cho câu hỏi này."
          : "Bạn đã sử dụng hết tổng số lượt hỏi AI cho bài làm này.",
      );
      return;
    }

    setAsking(true);
    setPendingPresetKey(options.presetKey ?? null);
    setAskError(null);
    try {
      if (isInstructorPreview && examId) {
        const previewResult = await apiRequest<{
          turn: ExamTutorTurn;
          maxPerQuestion: number;
          maxPerExam: number;
        }>(
          `/instructor/exams/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}/ai-tutor`,
          {
            method: "POST",
            roleCode: "INSTRUCTOR",
            body: JSON.stringify({
              ...(options.presetKey
                ? { presetKey: options.presetKey }
                : { message: options.message?.trim() }),
              ...(draftAnswer?.trim() ? { draftAnswer: draftAnswer.trim().slice(0, 1000) } : {}),
              priorTurns: turns.slice(-6).map((turn) => ({
                userPrompt: turn.userPrompt,
                aiReply: turn.aiReply,
              })),
              language: apiLanguage,
            }),
          },
        );

        const nextQuestionUsedById: Record<string, number> = {
          ...(tutorState?.quota.questionUsedById ?? {}),
          [questionId]: questionUsed + 1,
        };
        const nextExamUsed = Object.values(nextQuestionUsedById).reduce((sum, n) => sum + n, 0);

        if (!options.presetKey) {
          setDraftByQuestion((prev) => ({ ...prev, [questionId]: "" }));
        }
        onTurnCompleted({
          turn: previewResult.turn,
          quota: {
            maxPerQuestion: previewResult.maxPerQuestion,
            maxPerExam: previewResult.maxPerExam,
            examUsed: nextExamUsed,
            examRemaining: Math.max(0, previewResult.maxPerExam - nextExamUsed),
            questionUsedById: nextQuestionUsedById,
          },
        });
        return;
      }

      const result = await apiRequest<ExamTutorAskResult>(
        `/learner/exam-attempts/${encodeURIComponent(attemptId!)}/questions/${encodeURIComponent(questionId)}/ai-tutor`,
        {
          method: "POST",
          roleCode: "LEARNER",
          body: JSON.stringify({
            ...(options.presetKey ? { presetKey: options.presetKey } : { message: options.message?.trim() }),
            ...(draftAnswer?.trim() ? { draftAnswer: draftAnswer.trim().slice(0, 1000) } : {}),
            language: apiLanguage,
          }),
        },
      );
      if (!options.presetKey) {
        setDraftByQuestion((prev) => ({ ...prev, [questionId]: "" }));
      }
      onTurnCompleted(result);
    } catch (error) {
      setAskError(
        error instanceof Error
          ? error.message
          : "Không thể kết nối trợ lý AI lúc này. Lượt hỏi của bạn chưa bị trừ.",
      );
    } finally {
      setAsking(false);
      setPendingPresetKey(null);
    }
  };

  // Xử lý sự kiện submit biểu mẫu hỏi đáp tự do.
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (effectiveRemaining <= 0 || asking) return;
    void sendInquiry({ message: currentInput });
  };

  // Hỗ trợ nhấn Enter để gửi nhanh và Shift+Enter để xuống dòng trong ô nhập.
  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (effectiveRemaining > 0 && !asking && currentInput.trim().length >= 2) {
        void sendInquiry({ message: currentInput });
      }
    }
  };

  return (
    <section
      aria-label={`Gia sư AI dẫn dắt câu ${questionNumber}`}
      className="flex flex-1 min-h-[380px] flex-col overflow-hidden border-t border-slate-200 pt-3 dark:border-slate-800"
    >
      {/* Thanh tiêu đề tối giản và bộ đếm quota */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles size={15} className="shrink-0 text-sky-600 dark:text-sky-400" />
          <h4 className="truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">
            Gia sư AI dẫn dắt · Câu {questionNumber}
          </h4>
          {isInstructorPreview && (
            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              Làm thử
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-medium tabular-nums">
          <span
            className={
              questionRemaining > 0
                ? "text-slate-600 dark:text-slate-300"
                : "text-rose-600 dark:text-rose-400"
            }
          >
            Câu này: {questionRemaining}/{maxPerQuestion}
          </span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span
            className={
              examRemaining > 0
                ? "text-slate-500 dark:text-slate-400"
                : "text-rose-600 dark:text-rose-400"
            }
          >
            Toàn đề: {examRemaining}/{maxPerExam}
          </span>
        </div>
      </div>

      {/* Thân khung hỏi đáp theo từng câu */}
      {loadingState ? (
        <div className="flex flex-1 items-center justify-center gap-2 p-6 text-xs font-medium text-slate-500">
          <LoaderCircle size={16} className="animate-spin text-sky-600 dark:text-sky-400" />
          <span>Đang tải khung gia sư AI...</span>
        </div>
      ) : loadStateError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center text-xs">
          <p className="text-rose-600 dark:text-rose-400 font-medium">{loadStateError}</p>
          {onRetryLoadState && (
            <button
              type="button"
              onClick={onRetryLoadState}
              className="rounded-lg bg-sky-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              Thử tải lại
            </button>
          )}
        </div>
      ) : (
        <>
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto py-4 pr-1 space-y-6">
            {turns.length === 0 && !asking ? (
              <div className="flex min-h-full flex-col justify-center px-1 py-3 space-y-4">
                <div className="space-y-1.5 text-center">
                  <span className="mx-auto grid size-9 place-items-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                    <Sparkles size={16} />
                  </span>
                  <h5 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Cần gợi ý cho Câu {questionNumber}?
                  </h5>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Gợi mở cách tư duy từng bước, không tiết lộ trực tiếp đáp án.
                  </p>
                </div>

                {presets.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {presets.map((preset) => {
                      const isPendingThis = asking && pendingPresetKey === preset.key;
                      const disabled = asking || effectiveRemaining <= 0;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          disabled={disabled}
                          onClick={() => void sendInquiry({ presetKey: preset.key })}
                          className="group flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left text-[13px] font-medium text-slate-700 transition-colors hover:border-sky-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-sky-700/80 dark:hover:bg-slate-800/70 cursor-pointer"
                        >
                          <span className="min-w-0 leading-snug">{preset.label}</span>
                          {isPendingThis ? (
                            <LoaderCircle size={14} className="shrink-0 animate-spin text-sky-600" />
                          ) : (
                            <ChevronRight size={14} className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {turns.map((turn, turnIndex) => {
                  const followUps = turn.followUpPresets ?? [];
                  const isLatestTurn = turnIndex === turns.length - 1;
                  return (
                    <div key={turn.id} className="space-y-4">
                      {/* Tin nhắn người dùng */}
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-slate-100 px-4 py-2.5 text-[13.5px] leading-relaxed text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                          <p className="whitespace-pre-wrap">{turn.userPrompt}</p>
                        </div>
                      </div>

                      {/* Phản hồi AI biên tập phẳng, dễ đọc */}
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                          <Sparkles size={14} />
                        </span>
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <RichText className="text-[14px] leading-7 text-slate-800 dark:text-slate-200 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0">
                            {turn.aiReply}
                          </RichText>

                          {turn.fromCache && (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              <Zap size={11} className="text-amber-500" />
                              <span>Gợi ý tức thì</span>
                            </div>
                          )}

                          {followUps.length > 0 && (
                            <div
                              aria-label="Gợi ý hỏi tiếp theo ngữ cảnh"
                              className="flex flex-wrap gap-1.5 pt-1"
                            >
                              {followUps.map((followUp) => {
                                const alreadyUsed = turns.some((item) => item.presetKey === followUp.key);
                                const isPendingThis = asking && pendingPresetKey === followUp.key;
                                const disabled = asking || alreadyUsed || effectiveRemaining <= 0;
                                return (
                                  <button
                                    key={followUp.key}
                                    type="button"
                                    title={followUp.prompt}
                                    disabled={disabled}
                                    onClick={() => void sendInquiry({ presetKey: followUp.key })}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                                      alreadyUsed
                                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                                        : disabled
                                          ? "border-slate-200 bg-slate-50 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900"
                                          : isLatestTurn
                                            ? "border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:bg-slate-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-600 dark:hover:text-sky-300 cursor-pointer"
                                            : "border-slate-200/80 bg-transparent text-slate-600 hover:border-sky-300 hover:text-sky-700 dark:border-slate-800 dark:text-slate-400 dark:hover:border-sky-700 cursor-pointer"
                                    }`}
                                  >
                                    {isPendingThis ? (
                                      <LoaderCircle size={12} className="animate-spin shrink-0 text-sky-600" />
                                    ) : alreadyUsed ? (
                                      <Check size={12} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    ) : null}
                                    <span>{followUp.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {asking && (
                  <div className="flex items-center gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                      <LoaderCircle size={14} className="animate-spin" />
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Đang phân tích hướng dẫn cho bạn...
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {askError && (
            <div
              role="alert"
              className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {askError}
            </div>
          )}

          {/* Vùng nhập câu hỏi kiểu Gemini / ChatGPT / Claude */}
          <div className="pt-2">
            {questionRemaining <= 0 ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                Bạn đã dùng hết {maxPerQuestion} lượt hỏi AI cho Câu {questionNumber}. Hãy dựa vào các gợi ý trên để tự hoàn thành câu trả lời.
              </p>
            ) : examRemaining <= 0 ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                Bạn đã dùng hết tổng cộng {maxPerExam} lượt hỏi AI của bài làm này.
              </p>
            ) : (
              <>
                {turns.length > 0 && presets.some((p) => !turns.some((t) => t.presetKey === p.key)) && (
                  <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                    {presets
                      .filter((p) => !turns.some((t) => t.presetKey === p.key))
                      .map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          disabled={asking || effectiveRemaining <= 0}
                          onClick={() => void sendInquiry({ presetKey: preset.key })}
                          className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-300 hover:text-sky-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-600 cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                  </div>
                )}

                <form
                  onSubmit={handleFormSubmit}
                  className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 transition-colors focus-within:border-sky-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-900/80 dark:focus-within:border-sky-500 dark:focus-within:bg-slate-950"
                >
                  <textarea
                    aria-label={`Nhập câu hỏi cho gia sư AI ở câu ${questionNumber}`}
                    rows={2}
                    maxLength={1000}
                    disabled={asking}
                    value={currentInput}
                    onChange={(event) => updateQuestionInput(event.target.value)}
                    onKeyDown={handleInputKeyDown}
                    placeholder="Hỏi cách suy luận hoặc nêu bước làm của bạn..."
                    className="min-w-0 flex-1 resize-none border-0 bg-transparent p-0 text-[13.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:ring-0 disabled:opacity-60 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    aria-label="Gửi câu hỏi tới gia sư AI"
                    disabled={asking || currentInput.trim().length < 2}
                    className="grid size-8 shrink-0 place-items-center rounded-full bg-sky-600 text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp size={16} />
                  </button>
                </form>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
