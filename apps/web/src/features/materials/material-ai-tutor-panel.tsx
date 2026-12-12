"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Check,
  ChevronRight,
  FileText,
  LoaderCircle,
  Sparkles,
  Zap,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { getLectureYoutubeId } from "@/lib/lecture-links";
import type {
  MaterialAiPresetKey,
  MaterialAiPresetPrompt,
  MaterialAiTutorAskResult,
  MaterialAiTutorState,
} from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { RichText } from "@/shared/ui/ui";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const SUPPORTED_MIMES = new Set([
  "application/pdf",
  DOCX_MIME,
  PPTX_MIME,
  "text/plain",
  "text/markdown",
  "text/csv",
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
]);

const DEFAULT_MATERIAL_PRESETS: readonly MaterialAiPresetPrompt[] = [
  {
    key: "OVERVIEW_SUMMARY",
    label: "Tóm tắt nội dung cốt lõi",
    prompt: "Hãy tóm tắt các ý chính và nội dung cốt lõi nhất được trình bày trong tài liệu này.",
  },
  {
    key: "KEY_CONCEPTS",
    label: "Khái niệm & thuật ngữ trọng tâm",
    prompt: "Những khái niệm, định nghĩa, công thức hoặc quy tắc quan trọng nào cần nắm vững trong tài liệu này?",
  },
  {
    key: "PRACTICAL_TAKEAWAYS",
    label: "Điểm cần lưu ý & ứng dụng",
    prompt: "Tài liệu này nhấn mạnh những lưu ý quan trọng, ví dụ minh họa hoặc cách áp dụng thực tế nào?",
  },
  {
    key: "SELF_CHECK_QUESTIONS",
    label: "Trọng tâm tự ôn tập",
    prompt: "Dựa trên nội dung tài liệu, hãy tổng hợp các trọng tâm kiến thức người học nên tự kiểm tra để nắm chắc bài.",
  },
];

export interface MaterialAiTutorPanelProps {
  materialId: string;
  materialTitle: string;
  resolvedMimeType: string;
  sizeBytes?: number;
  resourceKind?: "material" | "lecture";
  sourceUrl?: string;
  youtubeId?: string;
}

/** Kiểm tra nhanh phía client xem định dạng học liệu hoặc nguồn bài giảng (YouTube, PPTX, MP4/MP3, PDF, DOCX...) có hỗ trợ hỏi đáp AI hay không. */
export function isMaterialAiQaSupported(
  resolvedMimeType: string,
  title?: string,
  options?: { sourceUrl?: string; youtubeId?: string },
): boolean {
  const normalizedMime = resolvedMimeType.trim().toLowerCase();
  const hasValidYoutube = Boolean(
    (options?.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(options.youtubeId.trim())) ||
      getLectureYoutubeId(options?.sourceUrl) ||
      (normalizedMime === "text/uri-list" && getLectureYoutubeId(title)),
  );
  if (hasValidYoutube) return true;
  if (normalizedMime === "text/uri-list") return false;
  if (SUPPORTED_MIMES.has(normalizedMime)) return true;
  const trimmedTitle = (title ?? "").trim();
  const dotIdx = trimmedTitle.lastIndexOf(".");
  const ext = dotIdx > 0 ? trimmedTitle.slice(dotIdx + 1).trim().toLowerCase() : "";
  return [
    "pdf",
    "docx",
    "pptx",
    "txt",
    "md",
    "csv",
    "png",
    "jpg",
    "jpeg",
    "webp",
    "mp4",
    "webm",
    "mp3",
    "wav",
    "m4a",
    "ogg",
  ].includes(ext);
}

/** Khung hỏi đáp AI đa lượt ngay bên cạnh trình xem tài liệu hoặc bài giảng, hỗ trợ cây câu hỏi mẫu có cache CSDL và trích dẫn nguồn. */
export function MaterialAiTutorPanel({
  materialId,
  materialTitle,
  resolvedMimeType,
  sizeBytes,
  resourceKind = "material",
  sourceUrl,
  youtubeId,
}: MaterialAiTutorPanelProps) {
  const { session } = useApp();
  const { locale } = useI18n();
  const [tutorState, setTutorState] = useState<MaterialAiTutorState | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [asking, setAsking] = useState(false);
  const [pendingPresetKey, setPendingPresetKey] = useState<MaterialAiPresetKey | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const normalizedMime = resolvedMimeType.trim().toLowerCase();
  const isYoutubeSource = Boolean(
    (youtubeId && /^[A-Za-z0-9_-]{11}$/.test(youtubeId.trim())) ||
      getLectureYoutubeId(sourceUrl) ||
      (normalizedMime === "text/uri-list" && getLectureYoutubeId(materialTitle)),
  );
  const trimmedTitle = materialTitle.trim();
  const dotIdx = trimmedTitle.lastIndexOf(".");
  const ext = dotIdx > 0 ? trimmedTitle.slice(dotIdx + 1).trim().toLowerCase() : "";
  const isMediaSource =
    isYoutubeSource ||
    normalizedMime.startsWith("video/") ||
    normalizedMime.startsWith("audio/") ||
    /^(mp4|webm|mp3|wav|m4a|ogg)$/.test(ext);
  const isSlideSource = normalizedMime === PPTX_MIME || ext === "pptx";
  const isLecture = resourceKind === "lecture";

  const clientFormatSupported = isMaterialAiQaSupported(resolvedMimeType, materialTitle, {
    sourceUrl,
    youtubeId,
  });
  const exceedsSizeLimit =
    !isYoutubeSource && typeof sizeBytes === "number" && sizeBytes > 12 * 1024 * 1024;
  const apiLanguage = locale.startsWith("en") ? "EN" : "VI";

  /** Nạp lịch sử hội thoại và danh sách câu hỏi mẫu của tài liệu đang xem từ máy chủ. */
  const loadState = useCallback(async () => {
    if (!clientFormatSupported || exceedsSizeLimit) return;
    setLoadingState(true);
    setLoadError(null);
    try {
      const state = await apiRequest<MaterialAiTutorState>(
        `/materials/${encodeURIComponent(materialId)}/ai-tutor`,
        { roleCode: session.roleCode },
      );
      setTutorState(state);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Không thể tải khung hỏi đáp AI cho tài liệu này.",
      );
    } finally {
      setLoadingState(false);
    }
  }, [clientFormatSupported, exceedsSizeLimit, materialId, session.roleCode]);

  // Đặt lại nháp hội thoại và tải lại trạng thái khi người dùng chuyển sang tài liệu khác.
  useEffect(() => {
    setTutorState(null);
    setInputText("");
    setAskError(null);
    setPendingPresetKey(null);
    setExpandedCitations({});
    void loadState();
  }, [loadState, materialId]);

  const turns = tutorState?.turns ?? [];
  const lastTurnId = turns[turns.length - 1]?.id ?? null;
  const presets = tutorState?.presets.length ? tutorState.presets : DEFAULT_MATERIAL_PRESETS;
  const quota = tutorState?.quota;
  const isItemQuotaExhausted = quota ? quota.remainingInItem <= 0 : false;
  const isDailyQuotaExhausted = quota ? quota.remainingToday <= 0 : false;
  const isQuotaExhausted = isItemQuotaExhausted || isDailyQuotaExhausted;
  const isQuotaLow = quota ? !isQuotaExhausted && (quota.remainingInItem <= 2 || quota.remainingToday <= 3) : false;

  // Tự động cuộn xuống câu trả lời và cụm câu hỏi mẫu nối tiếp mới nhất.
  useEffect(() => {
    const node = scrollContainerRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [materialId, turns.length, lastTurnId, asking]);

  // Đóng hoặc mở đoạn văn bản trích dẫn nguồn của một lượt trả lời cụ thể.
  const toggleCitationExcerpt = (turnId: string, citationId: string) => {
    const key = `${turnId}:${citationId}`;
    setExpandedCitations((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Gửi câu hỏi mẫu (gốc hoặc nối tiếp) hoặc câu hỏi tự nhập tới API hỏi đáp tài liệu.
  const sendQuestion = async (options: { presetKey?: MaterialAiPresetKey; message?: string }) => {
    if (asking) return;
    if (isQuotaExhausted) {
      setAskError(
        isItemQuotaExhausted
          ? isLecture
            ? "Bạn đã dùng hết hạn mức lượt hỏi đáp AI cho bài giảng này."
            : "Bạn đã dùng hết hạn mức lượt hỏi đáp AI cho tài liệu này."
          : isLecture
            ? "Bạn đã dùng hết hạn mức hỏi đáp AI bài giảng trong ngày hôm nay."
            : "Bạn đã dùng hết hạn mức hỏi đáp AI tài liệu trong ngày hôm nay.",
      );
      return;
    }
    if (!options.presetKey) {
      const trimmed = (options.message ?? "").trim();
      if (trimmed.length < 2) {
        setAskError("Vui lòng nhập câu hỏi ít nhất 2 ký tự hoặc chọn một câu hỏi mẫu.");
        return;
      }
      if (trimmed.length > 1000) {
        setAskError("Nội dung câu hỏi tối đa 1.000 ký tự.");
        return;
      }
    }

    setAsking(true);
    setPendingPresetKey(options.presetKey ?? null);
    setAskError(null);
    try {
      const response = await apiRequest<MaterialAiTutorAskResult>(
        `/materials/${encodeURIComponent(materialId)}/ai-tutor`,
        {
          method: "POST",
          roleCode: session.roleCode,
          body: JSON.stringify({
            ...(options.presetKey
              ? { presetKey: options.presetKey }
              : { message: options.message?.trim() }),
            language: apiLanguage,
          }),
        },
      );
      if (!options.presetKey) {
        setInputText("");
      }
      setTutorState((prev) => {
        const currentTurns = prev?.turns ?? [];
        const duplicated = currentTurns.some((item) => item.id === response.turn.id);
        return {
          supported: true,
          materialVersion: response.turn.sourceVersion,
          presets: prev?.presets.length ? prev.presets : [...DEFAULT_MATERIAL_PRESETS],
          turns: duplicated ? currentTurns : [...currentTurns, response.turn],
          quota: response.quota ?? prev?.quota,
        };
      });
    } catch (error) {
      setAskError(
        error instanceof Error
          ? error.message
          : "Không thể kết nối trợ lý AI tài liệu lúc này. Vui lòng thử lại sau.",
      );
    } finally {
      setAsking(false);
      setPendingPresetKey(null);
    }
  };

  // Xử lý sự kiện submit biểu mẫu câu hỏi tự nhập.
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (asking) return;
    void sendQuestion({ message: inputText });
  };

  // Hỗ trợ nhấn Enter để gửi nhanh và Shift+Enter để xuống dòng.
  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!asking && !isQuotaExhausted && inputText.trim().length >= 2) {
        void sendQuestion({ message: inputText });
      }
    }
  };

  if (!clientFormatSupported || exceedsSizeLimit || tutorState?.supported === false) {
    const isNonYoutubeExternalLink = normalizedMime === "text/uri-list" && !isYoutubeSource;
    const unsupportedMessage = exceedsSizeLimit
      ? "Tài liệu vượt quá giới hạn 12 MB cho phép trích xuất ngữ cảnh AI. Hãy chia nhỏ tệp để sử dụng."
      : tutorState?.unsupportedReason ||
        (isNonYoutubeExternalLink
          ? "Bài giảng liên kết ngoài hiện hỗ trợ hỏi đáp AI trực tiếp với video YouTube công khai; với liên kết Google Drive hoặc Facebook, hãy tải tệp bài giảng lên hệ thống để sử dụng."
          : "Hỏi đáp AI hiện hỗ trợ bài giảng YouTube, slide PowerPoint (.pptx), video/âm thanh (.mp4, .webm, .mp3, .wav, .m4a), PDF, Word (.docx), Văn bản (.txt) và Hình ảnh (PNG, JPG, WebP).");
    return (
      <section
        aria-label={isLecture ? "Trợ lý AI bài giảng" : "Trợ lý AI học liệu"}
        className="flex flex-col items-center justify-center gap-3 rounded-lg border border-amber-200/80 bg-amber-50/50 p-5 text-center dark:border-amber-900/60 dark:bg-amber-950/20"
      >
        <span className="grid size-10 place-items-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
          <AlertTriangle size={20} />
        </span>
        <div className="space-y-1">
          <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
            Định dạng chưa hỗ trợ hỏi đáp AI
          </h4>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {unsupportedMessage}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={isLecture ? "Trợ lý AI bài giảng" : "Trợ lý AI học liệu"}
      className="flex h-[calc(100dvh-160px)] min-h-[600px] flex-col overflow-hidden"
    >
      {/* Thanh tiêu đề tối giản */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles size={15} className="shrink-0 text-sky-600 dark:text-sky-400" />
          <h4 className="truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">
            {isLecture ? "Trợ lý AI bài giảng" : "Trợ lý AI học liệu"}
          </h4>
        </div>
        {quota ? (
          <span
            title={`Hôm nay còn ${quota.remainingToday}/${quota.maxPerDay} lượt`}
            className={`shrink-0 text-[11px] font-medium tabular-nums ${
              isQuotaExhausted
                ? "text-rose-600 dark:text-rose-400"
                : isQuotaLow
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {`Còn ${quota.remainingInItem}/${quota.maxPerItem} lượt`}
          </span>
        ) : null}
      </div>

      {loadingState ? (
        <div className="flex flex-1 items-center justify-center gap-2 p-6 text-xs font-medium text-slate-500">
          <LoaderCircle size={16} className="animate-spin text-sky-600 dark:text-sky-400" />
          <span>
            {isLecture ? "Đang tải khung hỏi đáp bài giảng..." : "Đang tải khung hỏi đáp tài liệu..."}
          </span>
        </div>
      ) : loadError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-xs">
          <p className="font-medium text-rose-600 dark:text-rose-400">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadState()}
            className="rounded-lg bg-sky-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-700 cursor-pointer"
          >
            Thử tải lại
          </button>
        </div>
      ) : (
        <>
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto py-4 pr-1 space-y-6">
            {turns.length === 0 && !asking ? (
              <div className="flex min-h-full flex-col justify-center px-1 py-4 space-y-5">
                <div className="space-y-2 text-center">
                  <span className="mx-auto grid size-10 place-items-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                    <Sparkles size={18} />
                  </span>
                  <h5 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {isLecture ? "Hỏi đáp về bài giảng này" : "Hỏi đáp về tài liệu này"}
                  </h5>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {isLecture
                      ? "Tóm tắt ý chính, giải thích khái niệm hoặc đặt câu hỏi theo từng phân đoạn."
                      : "Tóm tắt nội dung, giải thích thuật ngữ và trích dẫn trực tiếp theo số trang."}
                  </p>
                </div>

                {presets.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {presets.map((preset) => {
                      const isPendingThis = asking && pendingPresetKey === preset.key;
                      const disabled = asking || isQuotaExhausted;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          title={preset.prompt}
                          disabled={disabled}
                          onClick={() => void sendQuestion({ presetKey: preset.key })}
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
                      {/* Tin nhắn của người dùng - kiểu ChatGPT/Gemini gọn gàng bên phải */}
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-slate-100 px-4 py-2.5 text-[13.5px] leading-relaxed text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                          <p className="whitespace-pre-wrap">{turn.userPrompt}</p>
                        </div>
                      </div>

                      {/* Phản hồi AI - không bo khung card, chữ thoáng kiểu Claude/Gemini */}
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

                          {turn.citations.length > 0 && (
                            <div className="space-y-2 pt-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {turn.citations.map((cite) => {
                                  const citeKey = `${turn.id}:${cite.id}`;
                                  const isOpen = Boolean(expandedCitations[citeKey]);
                                  return (
                                    <button
                                      key={cite.id}
                                      type="button"
                                      onClick={() => toggleCitationExcerpt(turn.id, cite.id)}
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                        isOpen
                                          ? "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-600"
                                      }`}
                                    >
                                      <FileText size={11} className="shrink-0" />
                                      <span>
                                        {isMediaSource
                                          ? `Phân đoạn ${cite.page}`
                                          : isSlideSource
                                            ? `Slide ${cite.page}`
                                            : `Trang ${cite.page}`}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>

                              {turn.citations.map((cite) => {
                                const citeKey = `${turn.id}:${cite.id}`;
                                if (!expandedCitations[citeKey]) return null;
                                return (
                                  <blockquote
                                    key={`${cite.id}-quote`}
                                    className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
                                  >
                                    <p className="mb-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                                      {isMediaSource
                                        ? `Phân đoạn ${cite.page}`
                                        : isSlideSource
                                          ? `Slide ${cite.page}`
                                          : `Trang ${cite.page}`}
                                    </p>
                                    <p className="line-clamp-5 whitespace-pre-wrap">{cite.text}</p>
                                  </blockquote>
                                );
                              })}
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
                                const disabled = asking || alreadyUsed || isQuotaExhausted;
                                return (
                                  <button
                                    key={followUp.key}
                                    type="button"
                                    title={followUp.prompt}
                                    disabled={disabled}
                                    onClick={() => void sendQuestion({ presetKey: followUp.key })}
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
                      {isLecture
                        ? "Đang phân tích nội dung bài giảng..."
                        : "Đang đối chiếu nội dung tài liệu..."}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {isQuotaExhausted && !askError ? (
            <div
              role="status"
              className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              {isItemQuotaExhausted
                ? isLecture
                  ? "Bạn đã dùng hết hạn mức lượt hỏi đáp AI cho bài giảng này."
                  : "Bạn đã dùng hết hạn mức lượt hỏi đáp AI cho tài liệu này."
                : isLecture
                  ? "Bạn đã dùng hết hạn mức hỏi đáp AI bài giảng trong ngày hôm nay."
                  : "Bạn đã dùng hết hạn mức hỏi đáp AI tài liệu trong ngày hôm nay."}
            </div>
          ) : null}

          {askError && (
            <div
              role="alert"
              className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {askError}
            </div>
          )}

          {/* Thanh nhập kiểu Gemini / ChatGPT / Claude */}
          <div className="pt-2">
            {turns.length > 0 && presets.some((p) => !turns.some((t) => t.presetKey === p.key)) && !isQuotaExhausted && (
              <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                {presets
                  .filter((p) => !turns.some((t) => t.presetKey === p.key))
                  .map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      title={preset.prompt}
                      disabled={asking || isQuotaExhausted}
                      onClick={() => void sendQuestion({ presetKey: preset.key })}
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
                aria-label={isLecture ? "Nhập câu hỏi về bài giảng" : "Nhập câu hỏi về tài liệu"}
                rows={2}
                maxLength={1000}
                disabled={asking || isQuotaExhausted}
                value={inputText}
                onChange={(event) => {
                  setInputText(event.target.value);
                  if (askError) setAskError(null);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={
                  isLecture
                    ? "Hỏi bất kỳ điều gì về bài giảng này..."
                    : "Hỏi bất kỳ điều gì về tài liệu này..."
                }
                className="min-w-0 flex-1 resize-none border-0 bg-transparent p-0 text-[13.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:ring-0 disabled:opacity-60 dark:text-slate-100"
              />
              <button
                type="submit"
                aria-label={isLecture ? "Gửi câu hỏi về bài giảng" : "Gửi câu hỏi về tài liệu"}
                disabled={asking || isQuotaExhausted || inputText.trim().length < 2}
                className="grid size-8 shrink-0 place-items-center rounded-full bg-sky-600 text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <ArrowUp size={16} />
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
