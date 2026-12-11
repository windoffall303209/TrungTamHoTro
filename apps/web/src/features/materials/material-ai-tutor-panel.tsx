"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronRight,
  FileText,
  Lightbulb,
  LoaderCircle,
  Send,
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
        className="flex flex-col items-center justify-center gap-3 rounded-xl border border-amber-200/80 bg-amber-50/50 p-5 text-center dark:border-amber-900/60 dark:bg-amber-950/20"
      >
        <span className="grid size-10 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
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
      className="flex h-[76dvh] min-h-[620px] flex-col overflow-hidden rounded-xl border border-indigo-200/90 bg-white dark:border-indigo-900/60 dark:bg-[#131520]"
    >
      {/* Tiêu đề khung hỏi đáp tài liệu / bài giảng */}
      <div className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-blue-50/60 to-white px-3.5 py-2.5 dark:border-indigo-950/80 dark:from-indigo-950/50 dark:via-slate-900 dark:to-[#131520]">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white shadow-2xs">
              <Sparkles size={14} />
            </span>
            <div className="min-w-0">
              <h4 className="truncate text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {isLecture ? "Trợ lý AI bài giảng" : "Trợ lý AI học liệu"}
              </h4>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {isLecture
                  ? "Tóm tắt & giải đáp bám sát nội dung bài giảng"
                  : "Trả lời bám sát tài liệu & kèm trích dẫn trang"}
              </p>
            </div>
          </div>
          {quota ? (
            <span
              title={`Hôm nay còn ${quota.remainingToday}/${quota.maxPerDay} lượt`}
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                isQuotaExhausted
                  ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
                  : isQuotaLow
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300"
                    : "border-indigo-200/80 bg-white/90 text-indigo-700 dark:border-indigo-900/70 dark:bg-slate-900/80 dark:text-indigo-300"
              }`}
            >
              {`Còn ${quota.remainingInItem}/${quota.maxPerItem} lượt`}
            </span>
          ) : null}
        </div>
      </div>

      {loadingState ? (
        <div className="flex flex-1 items-center justify-center gap-2 p-6 text-xs font-semibold text-slate-500">
          <LoaderCircle size={16} className="animate-spin text-indigo-600" />
          <span>
            {isLecture ? "Đang tải khung hỏi đáp bài giảng..." : "Đang tải khung hỏi đáp tài liệu..."}
          </span>
        </div>
      ) : loadError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-5 text-center text-xs">
          <p className="font-semibold text-rose-600 dark:text-rose-400">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadState()}
            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 font-bold text-white hover:bg-indigo-700 cursor-pointer"
          >
            Thử tải lại
          </button>
        </div>
      ) : (
        <>
          <div ref={scrollContainerRef} className="flex-1 space-y-3 overflow-y-auto p-3">
            {/* Bộ câu hỏi mẫu khởi đầu */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {isLecture
                  ? "Chọn nhanh câu hỏi mẫu cho bài giảng:"
                  : "Chọn nhanh câu hỏi mẫu cho tài liệu:"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((preset) => {
                  const alreadyUsed = turns.some((turn) => turn.presetKey === preset.key);
                  const isPendingThis = asking && pendingPresetKey === preset.key;
                  const disabled = asking || alreadyUsed || isQuotaExhausted;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      title={preset.prompt}
                      disabled={disabled}
                      onClick={() => void sendQuestion({ presetKey: preset.key })}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-semibold transition-all ${
                        alreadyUsed
                          ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                          : disabled
                            ? "border-slate-200 bg-slate-50 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900"
                            : "border-indigo-200 bg-indigo-50/60 text-indigo-800 hover:border-indigo-400 hover:bg-indigo-100/70 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:border-indigo-700 cursor-pointer"
                      }`}
                    >
                      {isPendingThis ? (
                        <LoaderCircle size={12} className="animate-spin shrink-0 text-indigo-600" />
                      ) : alreadyUsed ? (
                        <Check size={12} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Lightbulb size={12} className="shrink-0 text-amber-500" />
                      )}
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lịch sử trao đổi trên tài liệu / bài giảng */}
            {turns.length === 0 && !asking ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3.5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                {isLecture
                  ? "Chưa có câu hỏi nào cho bài giảng này. Hãy chọn một câu hỏi mẫu phía trên để xem tóm tắt nhanh hoặc đặt câu hỏi riêng bên dưới."
                  : "Chưa có câu hỏi nào cho tài liệu này. Hãy chọn một câu hỏi mẫu phía trên để xem tóm tắt nhanh hoặc đặt câu hỏi riêng bên dưới."}
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {turns.map((turn, turnIndex) => {
                  const followUps = turn.followUpPresets ?? [];
                  const isLatestTurn = turnIndex === turns.length - 1;
                  return (
                    <div key={turn.id} className="space-y-2">
                      <div className="flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-indigo-600 px-3 py-2 text-xs text-white shadow-2xs">
                          <p className="whitespace-pre-wrap leading-relaxed">{turn.userPrompt}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
                          <Bot size={13} />
                        </span>
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50/90 px-3 py-2.5 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                {isLecture ? "Trợ lý bài giảng" : "Trợ lý tài liệu"}
                              </span>
                              {turn.fromCache && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  <Zap size={10} />
                                  <span>Gợi ý tức thì</span>
                                </span>
                              )}
                            </div>

                            <RichText className="text-xs leading-relaxed [&>p:first-child]:mt-0 [&>p:last-child]:mb-0">
                              {turn.aiReply}
                            </RichText>

                            {turn.citations.length > 0 && (
                              <div className="mt-2.5 space-y-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-800">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                    <FileText size={10} />
                                    <span>Nguồn trích dẫn:</span>
                                  </span>
                                  {turn.citations.map((cite) => {
                                    const citeKey = `${turn.id}:${cite.id}`;
                                    const isOpen = Boolean(expandedCitations[citeKey]);
                                    return (
                                      <button
                                        key={cite.id}
                                        type="button"
                                        onClick={() => toggleCitationExcerpt(turn.id, cite.id)}
                                        className="inline-flex items-center gap-0.5 rounded-md border border-blue-200 bg-blue-50/80 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-900/70 dark:bg-blue-950/50 dark:text-blue-300 cursor-pointer"
                                      >
                                        <span>
                                          {isMediaSource
                                            ? `Phân đoạn ${cite.page}`
                                            : isSlideSource
                                              ? `Slide ${cite.page}`
                                              : `Trang ${cite.page}`}
                                        </span>
                                        <ChevronRight
                                          size={10}
                                          className={`transition-transform ${isOpen ? "-rotate-90" : "rotate-90"}`}
                                        />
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
                                      className="rounded-lg border-l-2 border-blue-500 bg-white px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950 dark:text-slate-300"
                                    >
                                      <p className="mb-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-400">
                                        {isMediaSource
                                          ? `Trích đoạn Phân đoạn ${cite.page}:`
                                          : isSlideSource
                                            ? `Trích đoạn Slide ${cite.page}:`
                                            : `Trích đoạn Trang ${cite.page}:`}
                                      </p>
                                      <p className="line-clamp-5 whitespace-pre-wrap">{cite.text}</p>
                                    </blockquote>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {followUps.length > 0 && (
                            <div
                              aria-label="Gợi ý hỏi tiếp theo ngữ cảnh"
                              className="rounded-xl border border-indigo-100/90 bg-indigo-50/35 px-2.5 py-2 dark:border-indigo-950/80 dark:bg-indigo-950/20"
                            >
                              <p className="mb-1.5 flex items-center gap-1 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300">
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.25"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="size-3 shrink-0"
                                >
                                  <polyline points="15 10 20 15 15 20" />
                                  <path d="M4 4v7a4 4 0 0 0 4 4h12" />
                                </svg>
                                <span>Gợi ý hỏi tiếp theo ngữ cảnh:</span>
                              </p>
                              <div className="flex flex-wrap gap-1.5">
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
                                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-semibold transition-all ${
                                        alreadyUsed
                                          ? "border-emerald-200 bg-emerald-50/80 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                                          : disabled
                                            ? "border-slate-200 bg-slate-50 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900"
                                            : isLatestTurn
                                              ? "border-indigo-200 bg-white text-indigo-800 shadow-2xs hover:border-indigo-400 hover:bg-indigo-50 dark:border-indigo-800/80 dark:bg-slate-900 dark:text-indigo-200 dark:hover:border-indigo-600 cursor-pointer"
                                              : "border-slate-200 bg-white/80 text-slate-700 hover:border-indigo-300 hover:text-indigo-800 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-indigo-700 cursor-pointer"
                                      }`}
                                    >
                                      {isPendingThis ? (
                                        <LoaderCircle size={11} className="animate-spin shrink-0 text-indigo-600" />
                                      ) : alreadyUsed ? (
                                        <Check size={11} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                                      ) : (
                                        <Sparkles size={11} className="shrink-0 text-indigo-500 dark:text-indigo-400" />
                                      )}
                                      <span>{followUp.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {asking && (
                  <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300">
                    <LoaderCircle size={14} className="animate-spin shrink-0" />
                    <span>
                      {isLecture
                        ? "Trợ lý AI đang phân tích nội dung bài giảng..."
                        : "Trợ lý AI đang đối chiếu nội dung tài liệu..."}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {isQuotaExhausted && !askError ? (
            <div
              role="status"
              className="mx-3 mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300"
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
              className="mx-3 mb-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {askError}
            </div>
          )}

          {/* Ô nhập câu hỏi riêng về tài liệu */}
          <div className="border-t border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
            <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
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
                    ? "Đặt câu hỏi riêng về nội dung bài giảng này..."
                    : "Đặt câu hỏi riêng về nội dung trong tài liệu này..."
                }
                className="min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                aria-label={isLecture ? "Gửi câu hỏi về bài giảng" : "Gửi câu hỏi về tài liệu"}
                disabled={asking || isQuotaExhausted || inputText.trim().length < 2}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <Send size={13} />
                <span>Hỏi</span>
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
