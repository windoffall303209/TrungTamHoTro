"use client";

import { toggleVisibleExamQuestions } from "@/lib/exam-question-selection";
import { ScoreStepperInput } from "@/shared/ui/score-stepper-input";
import { FieldError, RichText, withInputError } from "@/shared/ui/ui";
import {
  sanitizeIntegerInput,
  sanitizeSingleLineInput,
  validateIntegerRange,
  validateTextLength,
} from "@wind-of-fall/contracts";
import {
  ArrowLeft,
  ChevronDown,
  FileCheck2,
  Filter,
  ListChecks,
  RefreshCw,
  Search,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  BANK_DIFFICULTY_LEVELS,
  type ClassQuestion,
} from "../instructor-class-workspace.helpers";

export interface ManualExamFromBankModalProps {
  open: boolean;
  openedFromCreationHub: boolean;
  examSaving: boolean;
  bankBuilderAssignmentType: "MULTIPLE_CHOICE" | "ESSAY";
  examCreationMode: "MANUAL" | "AI_CRITERIA" | "RANDOM";
  manualExamTitle: string;
  manualExamDuration: number;
  manualExamDueAt: string;
  manualExamTargetScore: number;
  manualExamQuestionScores: Record<string, number>;
  manualExamCustomScored: boolean;
  manualExamTutorEnabled: boolean;
  manualExamShowAnswers: boolean;
  manualExamSelectedQuestions: string[];
  manualExamSearch: string;
  manualExamDifficulties: string[];
  manualDifficultyDropdownOpen: boolean;
  manualDifficultyFilterRef: RefObject<HTMLDivElement | null>;
  manualExamDifficultyCounts: Record<string, number>;
  manualExamVisibleQuestions: ClassQuestion[];
  manualExamAllVisibleSelected: boolean;
  scopedPublishedBankQuestions: ClassQuestion[];
  publishedQuestionStats: { essay: number; multipleChoice: number };
  aiCriteriaQuestionCount: number;
  aiCriteriaPreset: "STANDARD" | "BASIC" | "ADVANCED" | "CUSTOM";
  aiRatioBasic: number;
  aiRatioMedium: number;
  aiRatioHard: number;
  aiRatioVeryHard: number;
  aiCriteriaPreviewList: ClassQuestion[];
  aiCriteriaPreviewIsCurrent: boolean;
  randomQuestionCount: number;
  randomShuffle: boolean;
  buildEqualBankScoreMap: (ids: string[], totalScore: number) => Record<string, number>;
  onClose: () => void;
  onReturnToHub: () => void;
  onSetExamCreationMode: (mode: "MANUAL" | "AI_CRITERIA" | "RANDOM") => void;
  onSetTitle: (title: string) => void;
  onSetDuration: (duration: number) => void;
  onSetDueAt: (dueAt: string) => void;
  onSetTargetScore: (score: number) => void;
  onSetQuestionScores: Dispatch<SetStateAction<Record<string, number>>>;
  onSetCustomScored: (custom: boolean) => void;
  onSetTutorEnabled: (enabled: boolean) => void;
  onSetShowAnswers: (show: boolean) => void;
  onSetSelectedQuestions: (ids: string[]) => void;
  onSetSearch: (search: string) => void;
  onSetDifficulties: Dispatch<SetStateAction<string[]>>;
  onSetDifficultyDropdownOpen: Dispatch<SetStateAction<boolean>>;
  onSetAiCriteriaQuestionCount: (count: number) => void;
  onSetAiCriteriaPreset: (preset: "STANDARD" | "BASIC" | "ADVANCED" | "CUSTOM") => void;
  onSetAiRatioBasic: (val: number) => void;
  onSetAiRatioMedium: (val: number) => void;
  onSetAiRatioHard: (val: number) => void;
  onSetAiRatioVeryHard: (val: number) => void;
  onClearAiCriteriaPreview: () => void;
  onTriggerAiCriteriaSelection: () => void;
  onSetRandomQuestionCount: (count: number) => void;
  onSetRandomShuffle: (shuffle: boolean) => void;
  onCreateManual: () => void;
  onCreateAiCriteria: () => void;
  onCreateRandom: () => void;
}

/** Hộp thoại tạo đề thi hoặc bài tập từ ngân hàng câu hỏi theo 3 chế độ (Thủ công, Ma trận, Ngẫu nhiên). */
export function ManualExamFromBankModal({
  open,
  openedFromCreationHub,
  examSaving,
  bankBuilderAssignmentType,
  examCreationMode,
  manualExamTitle,
  manualExamDuration,
  manualExamDueAt,
  manualExamTargetScore,
  manualExamQuestionScores,
  manualExamCustomScored,
  manualExamTutorEnabled,
  manualExamShowAnswers,
  manualExamSelectedQuestions,
  manualExamSearch,
  manualExamDifficulties,
  manualDifficultyDropdownOpen,
  manualDifficultyFilterRef,
  manualExamDifficultyCounts,
  manualExamVisibleQuestions,
  manualExamAllVisibleSelected,
  scopedPublishedBankQuestions,
  publishedQuestionStats,
  aiCriteriaQuestionCount,
  aiCriteriaPreset,
  aiRatioBasic,
  aiRatioMedium,
  aiRatioHard,
  aiRatioVeryHard,
  aiCriteriaPreviewList,
  aiCriteriaPreviewIsCurrent,
  randomQuestionCount,
  randomShuffle,
  buildEqualBankScoreMap,
  onClose,
  onReturnToHub,
  onSetExamCreationMode,
  onSetTitle,
  onSetDuration,
  onSetDueAt,
  onSetTargetScore,
  onSetQuestionScores,
  onSetCustomScored,
  onSetTutorEnabled,
  onSetShowAnswers,
  onSetSelectedQuestions,
  onSetSearch,
  onSetDifficulties,
  onSetDifficultyDropdownOpen,
  onSetAiCriteriaQuestionCount,
  onSetAiCriteriaPreset,
  onSetAiRatioBasic,
  onSetAiRatioMedium,
  onSetAiRatioHard,
  onSetAiRatioVeryHard,
  onClearAiCriteriaPreview,
  onTriggerAiCriteriaSelection,
  onSetRandomQuestionCount,
  onSetRandomShuffle,
  onCreateManual,
  onCreateAiCriteria,
  onCreateRandom,
}: ManualExamFromBankModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200 my-auto">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-indigo-50/30 dark:bg-indigo-950/20">
          <div className="flex items-center gap-2">
            <FileCheck2 size={20} className="text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                {bankBuilderAssignmentType === "ESSAY"
                  ? "Tạo bài tập tự luận từ Ngân hàng câu hỏi"
                  : "Tạo đề trắc nghiệm từ Ngân hàng câu hỏi"}
              </h3>
              <p className="text-[11px] text-slate-500">
                {bankBuilderAssignmentType === "ESSAY"
                  ? `Ngân hàng lớp hiện có ${publishedQuestionStats.essay} câu tự luận đã xuất bản · Tổng ${manualExamTargetScore} điểm`
                  : `Ngân hàng lớp hiện có ${publishedQuestionStats.multipleChoice} câu trắc nghiệm đã xuất bản · Tổng ${manualExamTargetScore} điểm`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {openedFromCreationHub && (
              <button
                type="button"
                disabled={examSaving}
                onClick={onReturnToHub}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft size={14} />
                <span>Chọn cách tạo khác</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className={bankBuilderAssignmentType === "ESSAY" ? "sm:col-span-3" : "sm:col-span-2"}>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tiêu đề bài kiểm tra / bài tập <span className="text-rose-500">*</span>:
              </label>
              <input
                type="text"
                maxLength={255}
                placeholder={
                  bankBuilderAssignmentType === "ESSAY"
                    ? "Ví dụ: Bài tập tự luận chương 1..."
                    : "Ví dụ: Kiểm tra 15 phút Toán học số 1..."
                }
                value={manualExamTitle}
                onChange={(e) => onSetTitle(sanitizeSingleLineInput(e.target.value, 255))}
                className={withInputError(
                  "w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium",
                  manualExamTitle.trim().length > 0 &&
                    validateTextLength(manualExamTitle, 3, 255, "Tiêu đề"),
                )}
              />
              <FieldError
                message={
                  manualExamTitle.trim().length > 0
                    ? validateTextLength(manualExamTitle, 3, 255, "Tiêu đề")
                    : ""
                }
              />
            </div>

            {bankBuilderAssignmentType === "MULTIPLE_CHOICE" && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Thời lượng (phút):
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={manualExamDuration || ""}
                  onChange={(e) => {
                    const digits = sanitizeIntegerInput(e.target.value, 3);
                    onSetDuration(digits ? Number(digits) : 0);
                  }}
                  className={withInputError(
                    "w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-bold",
                    validateIntegerRange(manualExamDuration || "", 5, 180, "Thời lượng"),
                  )}
                />
                <FieldError
                  message={validateIntegerRange(manualExamDuration || "", 5, 180, "Thời lượng")}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-exam-due-at" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Hạn nộp (để trống: sau 7 ngày):
              </label>
              <input
                id="manual-exam-due-at"
                type="datetime-local"
                value={manualExamDueAt}
                onChange={(event) => onSetDueAt(event.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2">
              <label htmlFor="manual-exam-target-score" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Tổng điểm thang đề:
              </label>
              <ScoreStepperInput
                id="manual-exam-target-score"
                stepTargetLabel="tổng điểm ngân hàng"
                min={0.25}
                max={1000}
                value={manualExamTargetScore}
                onChange={(val) => {
                  const safe = val >= 0.25 ? val : 0.25;
                  onSetTargetScore(safe);
                  onSetCustomScored(false);
                  const activeIds =
                    examCreationMode === "AI_CRITERIA"
                      ? aiCriteriaPreviewList.map((q) => q.id)
                      : manualExamSelectedQuestions;
                  onSetQuestionScores(buildEqualBankScoreMap(activeIds, safe));
                }}
              />
            </div>
          </div>

          {bankBuilderAssignmentType === "MULTIPLE_CHOICE" && (
            <div className="space-y-2.5">
              <label className="flex items-start gap-2.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualExamTutorEnabled}
                  onChange={(event) => onSetTutorEnabled(event.target.checked)}
                  className="mt-0.5 size-4 accent-indigo-600"
                />
                <span>
                  <span className="block font-bold text-slate-900 dark:text-slate-100">
                    Cho phép học sinh hỏi đáp AI dẫn dắt khi làm bài
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Mỗi câu hỏi có khung chat gợi ý riêng theo hạn mức hệ thống, không tiết lộ đáp án.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualExamShowAnswers}
                  onChange={(event) => onSetShowAnswers(event.target.checked)}
                  className="mt-0.5 size-4 accent-emerald-600"
                />
                <span>
                  <span className="block font-bold text-emerald-950 dark:text-emerald-100">
                    Cho phép học sinh xem đáp án sau khi làm xong bài
                  </span>
                  <span className="block text-[11px] text-emerald-800/80 dark:text-emerald-200/80 mt-0.5">
                    Mặc định tắt để học sinh làm trước không biết và chia sẻ đáp án cho các bạn khác.
                  </span>
                </span>
              </label>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Chọn phương thức tạo đề thi:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onSetExamCreationMode("MANUAL")}
                className={`p-3 rounded-xl border-2 text-left transition cursor-pointer space-y-1 ${
                  examCreationMode === "MANUAL"
                    ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-xs"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-slate-100">
                  <ListChecks size={15} className="text-indigo-600" />
                  <span>1. Chọn thủ công</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Tự chọn từng câu hỏi trong ngân hàng để đưa vào đề.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSetExamCreationMode("AI_CRITERIA")}
                className={`p-3 rounded-xl border-2 text-left transition cursor-pointer space-y-1 ${
                  examCreationMode === "AI_CRITERIA"
                    ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-xs"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-slate-100">
                  <Wand2 size={15} className="text-emerald-600" />
                  <span>2. Chọn theo ma trận</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Chọn tỷ lệ độ khó, hệ thống lọc câu hỏi đã xuất bản.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSetExamCreationMode("RANDOM")}
                className={`p-3 rounded-xl border-2 text-left transition cursor-pointer space-y-1 ${
                  examCreationMode === "RANDOM"
                    ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-xs"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-slate-100">
                  <RefreshCw size={15} className="text-amber-600" />
                  <span>3. Ngẫu nhiên</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Bốc ngẫu nhiên số lượng câu hỏi và tự động xáo trộn.
                </p>
              </button>
            </div>
          </div>

          {examCreationMode === "MANUAL" && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {bankBuilderAssignmentType === "ESSAY"
                    ? `Chọn câu tự luận (${manualExamSelectedQuestions.length}/${scopedPublishedBankQuestions.length} câu đã xuất bản):`
                    : `Chọn câu trắc nghiệm (${manualExamSelectedQuestions.length}/${scopedPublishedBankQuestions.length} câu đã xuất bản):`}
                </span>

                <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-[260px]">
                  <div className="relative flex-1 min-w-[150px] max-w-[220px]">
                    <Search
                      size={13}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={manualExamSearch}
                      onChange={(e) => onSetSearch(e.target.value)}
                      placeholder="Tìm câu hỏi, nguồn..."
                      aria-label="Tìm kiếm câu hỏi ngân hàng"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-7 pr-6 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {manualExamSearch.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSetSearch("")}
                        aria-label="Xóa từ khóa tìm kiếm"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div ref={manualDifficultyFilterRef} className="relative shrink-0">
                    <button
                      type="button"
                      aria-expanded={manualDifficultyDropdownOpen}
                      aria-haspopup="true"
                      onClick={() => onSetDifficultyDropdownOpen((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                        manualExamDifficulties.length > 0
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Filter size={13} aria-hidden="true" />
                      <span>
                        {manualExamDifficulties.length > 0 ? `Lọc (${manualExamDifficulties.length})` : "Lọc"}
                      </span>
                      <ChevronDown
                        size={13}
                        aria-hidden="true"
                        className={`transition-transform ${manualDifficultyDropdownOpen ? "rotate-180" : ""}`}
                      />
                    </button>

                    {manualDifficultyDropdownOpen && (
                      <div
                        role="group"
                        aria-label="Lọc mức độ khó câu hỏi"
                        className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 shadow-xl space-y-1.5"
                      >
                        <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Mức độ khó
                          </span>
                          {manualExamDifficulties.length > 0 && (
                            <button
                              type="button"
                              onClick={() => onSetDifficulties([])}
                              className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              Bỏ lọc
                            </button>
                          )}
                        </div>
                        <div className="space-y-1">
                          {BANK_DIFFICULTY_LEVELS.map((level) => {
                            const checked = manualExamDifficulties.includes(level);
                            return (
                              <label
                                key={level}
                                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs cursor-pointer transition ${
                                  checked
                                    ? "bg-indigo-50/80 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 font-semibold"
                                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    aria-label={`Độ khó ${level}`}
                                    checked={checked}
                                    onChange={(e) => {
                                      onSetDifficulties((prev) =>
                                        e.target.checked
                                          ? prev.includes(level)
                                            ? prev
                                            : [...prev, level]
                                          : prev.filter((item) => item !== level),
                                      );
                                    }}
                                    className="rounded text-indigo-600 accent-indigo-600"
                                  />
                                  <span>{level}</span>
                                </span>
                                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                  {manualExamDifficultyCounts[level] ?? 0}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {manualExamSelectedQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetCustomScored(false);
                        onSetQuestionScores(
                          buildEqualBankScoreMap(manualExamSelectedQuestions, manualExamTargetScore),
                        );
                      }}
                      className="text-emerald-600 font-bold hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Chia đều điểm
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const visibleIds = manualExamVisibleQuestions.map((question) => question.id);
                      const nextSelected = toggleVisibleExamQuestions(manualExamSelectedQuestions, visibleIds);
                      onSetSelectedQuestions(nextSelected);
                      onSetCustomScored(false);
                      onSetQuestionScores(buildEqualBankScoreMap(nextSelected, manualExamTargetScore));
                    }}
                    disabled={manualExamVisibleQuestions.length === 0}
                    className="text-indigo-600 font-bold hover:underline cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    {manualExamAllVisibleSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}
                  </button>
                </div>
              </div>

              {manualExamVisibleQuestions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500 space-y-2">
                  <p>
                    {scopedPublishedBankQuestions.length === 0
                      ? bankBuilderAssignmentType === "ESSAY"
                        ? "Ngân hàng lớp hiện chưa có câu hỏi tự luận nào đã xuất bản."
                        : "Ngân hàng lớp hiện chưa có câu hỏi trắc nghiệm nào đã xuất bản."
                      : "Không tìm thấy câu hỏi phù hợp với từ khóa hoặc bộ lọc độ khó đang chọn."}
                  </p>
                  {scopedPublishedBankQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetSearch("");
                        onSetDifficulties([]);
                      }}
                      className="font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Xóa tìm kiếm & bộ lọc
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {manualExamVisibleQuestions.map((q, qIdx) => {
                    const isSelected = manualExamSelectedQuestions.includes(q.id);
                    return (
                      <div
                        key={q.id}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-3 transition ${
                          isSelected
                            ? "border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850"
                        }`}
                      >
                        <label className="flex flex-1 items-start gap-3 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const nextSelected = e.target.checked
                                ? manualExamSelectedQuestions.includes(q.id)
                                  ? manualExamSelectedQuestions
                                  : [...manualExamSelectedQuestions, q.id]
                                : manualExamSelectedQuestions.filter((id) => id !== q.id);
                              onSetSelectedQuestions(nextSelected);
                              if (!manualExamCustomScored) {
                                onSetQuestionScores(
                                  buildEqualBankScoreMap(nextSelected, manualExamTargetScore),
                                );
                              } else {
                                onSetQuestionScores((prev) => {
                                  const next = { ...prev };
                                  if (e.target.checked && next[q.id] === undefined) {
                                    next[q.id] = 1;
                                  }
                                  const sum =
                                    Math.round(
                                      nextSelected.reduce((acc, id) => acc + (Number(next[id]) || 0), 0) * 100,
                                    ) / 100;
                                  if (sum >= 0.25) onSetTargetScore(sum);
                                  return next;
                                });
                              }
                            }}
                            className="mt-0.5 rounded text-indigo-600 accent-indigo-600"
                          />
                          <div className="flex-1 space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {q.type}
                              </span>
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                                {q.difficulty}
                              </span>
                              <span className="text-[10px] text-slate-400">Nguồn: {q.source}</span>
                            </div>
                            <RichText className="font-semibold text-slate-800 dark:text-slate-200 [&>p]:my-0">
                              {q.content}
                            </RichText>
                          </div>
                        </label>
                        {isSelected && (
                          <div className="shrink-0 flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Điểm:</span>
                            <ScoreStepperInput
                              ariaLabel={`Điểm câu ngân hàng ${qIdx + 1}`}
                              stepTargetLabel={`câu ngân hàng ${qIdx + 1}`}
                              min={0.25}
                              max={1000}
                              value={manualExamQuestionScores[q.id] ?? 1}
                              onChange={(val) => {
                                onSetCustomScored(true);
                                onSetQuestionScores((prev) => {
                                  const next = { ...prev, [q.id]: val };
                                  const sum =
                                    Math.round(
                                      manualExamSelectedQuestions.reduce(
                                        (acc, id) => acc + (Number(next[id]) || 0),
                                        0,
                                      ) * 100,
                                    ) / 100;
                                  if (sum >= 0.25) onSetTargetScore(sum);
                                  return next;
                                });
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {examCreationMode === "AI_CRITERIA" && (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {bankBuilderAssignmentType === "ESSAY"
                    ? `Tổng số lượng câu tự luận trong bài (khả dụng ${scopedPublishedBankQuestions.length} câu đã xuất bản):`
                    : `Tổng số lượng câu trắc nghiệm trong đề (khả dụng ${scopedPublishedBankQuestions.length} câu đã xuất bản):`}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={aiCriteriaQuestionCount || ""}
                  onChange={(e) => {
                    const digits = sanitizeIntegerInput(e.target.value, 3);
                    onSetAiCriteriaQuestionCount(digits ? Number(digits) : 0);
                    onClearAiCriteriaPreview();
                  }}
                  className={withInputError(
                    "w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold",
                    validateIntegerRange(
                      aiCriteriaQuestionCount || "",
                      1,
                      Math.max(1, scopedPublishedBankQuestions.length),
                      "Số lượng câu",
                    ),
                  )}
                />
                <FieldError
                  message={validateIntegerRange(
                    aiCriteriaQuestionCount || "",
                    1,
                    Math.max(1, scopedPublishedBankQuestions.length),
                    "Số lượng câu",
                  )}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mốc ma trận phân bố độ khó:
                </label>
                <select
                  value={aiCriteriaPreset}
                  onChange={(e) => {
                    const val = e.target.value as typeof aiCriteriaPreset;
                    onSetAiCriteriaPreset(val);
                    onClearAiCriteriaPreview();
                    if (val === "STANDARD") {
                      onSetAiRatioBasic(40);
                      onSetAiRatioMedium(30);
                      onSetAiRatioHard(20);
                      onSetAiRatioVeryHard(10);
                    } else if (val === "BASIC") {
                      onSetAiRatioBasic(50);
                      onSetAiRatioMedium(35);
                      onSetAiRatioHard(15);
                      onSetAiRatioVeryHard(0);
                    } else if (val === "ADVANCED") {
                      onSetAiRatioBasic(20);
                      onSetAiRatioMedium(30);
                      onSetAiRatioHard(30);
                      onSetAiRatioVeryHard(20);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="STANDARD">
                    Ma trận chuẩn Bộ GD&ĐT (40% Cơ bản, 30% Thông hiểu, 20% Vận dụng, 10% Vận dụng cao)
                  </option>
                  <option value="BASIC">
                    Đề 15 phút - Ôn tập cơ bản (50% Cơ bản, 35% Thông hiểu, 15% Vận dụng)
                  </option>
                  <option value="ADVANCED">
                    Đề nâng cao - Phân hóa học sinh (20% Cơ bản, 30% Thông hiểu, 30% Vận dụng, 20% Vận dụng cao)
                  </option>
                  <option value="CUSTOM">Tùy chỉnh tỷ lệ ma trận</option>
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Cơ bản (Nhận biết)
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={aiRatioBasic}
                      onChange={(e) => {
                        const digits = sanitizeIntegerInput(e.target.value, 3);
                        onSetAiRatioBasic(Math.min(100, digits ? Number(digits) : 0));
                        onClearAiCriteriaPreview();
                      }}
                      disabled={aiCriteriaPreset !== "CUSTOM"}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-bold text-xs"
                    />
                    <span className="text-xs font-bold text-slate-500">%</span>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Thông hiểu
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={aiRatioMedium}
                      onChange={(e) => {
                        const digits = sanitizeIntegerInput(e.target.value, 3);
                        onSetAiRatioMedium(Math.min(100, digits ? Number(digits) : 0));
                        onClearAiCriteriaPreview();
                      }}
                      disabled={aiCriteriaPreset !== "CUSTOM"}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-bold text-xs"
                    />
                    <span className="text-xs font-bold text-slate-500">%</span>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Vận dụng
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={aiRatioHard}
                      onChange={(e) => {
                        const digits = sanitizeIntegerInput(e.target.value, 3);
                        onSetAiRatioHard(Math.min(100, digits ? Number(digits) : 0));
                        onClearAiCriteriaPreview();
                      }}
                      disabled={aiCriteriaPreset !== "CUSTOM"}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-bold text-xs"
                    />
                    <span className="text-xs font-bold text-slate-500">%</span>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Vận dụng cao
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={aiRatioVeryHard}
                      onChange={(e) => {
                        const digits = sanitizeIntegerInput(e.target.value, 3);
                        onSetAiRatioVeryHard(Math.min(100, digits ? Number(digits) : 0));
                        onClearAiCriteriaPreview();
                      }}
                      disabled={aiCriteriaPreset !== "CUSTOM"}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-bold text-xs"
                    />
                    <span className="text-xs font-bold text-slate-500">%</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onTriggerAiCriteriaSelection}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles size={14} />
                  <span>Lọc câu hỏi & Xem trước</span>
                </button>
                {aiCriteriaPreviewIsCurrent && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSetCustomScored(false);
                        onSetQuestionScores(
                          buildEqualBankScoreMap(
                            aiCriteriaPreviewList.map((q) => q.id),
                            manualExamTargetScore,
                          ),
                        );
                      }}
                      className="text-indigo-600 font-bold hover:underline cursor-pointer"
                    >
                      Chia đều điểm
                    </button>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      ✓ Đã chọn {aiCriteriaPreviewList.length} câu hỏi theo mốc
                    </span>
                  </div>
                )}
              </div>

              {aiCriteriaPreviewIsCurrent && (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {aiCriteriaPreviewList.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/20 dark:bg-emerald-950/20 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/80 text-emerald-700 dark:text-emerald-300">
                            Câu {idx + 1}
                          </span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {q.type}
                          </span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                            {q.difficulty}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Điểm:</span>
                          <ScoreStepperInput
                            ariaLabel={`Điểm câu ma trận ${idx + 1}`}
                            stepTargetLabel={`câu ma trận ${idx + 1}`}
                            min={0.25}
                            max={1000}
                            value={manualExamQuestionScores[q.id] ?? 1}
                            onChange={(val) => {
                              onSetCustomScored(true);
                              onSetQuestionScores((prev) => {
                                const next = { ...prev, [q.id]: val };
                                const sum =
                                  Math.round(
                                    aiCriteriaPreviewList.reduce(
                                      (acc, item) => acc + (Number(next[item.id]) || 0),
                                      0,
                                    ) * 100,
                                  ) / 100;
                                if (sum >= 0.25) onSetTargetScore(sum);
                                return next;
                              });
                            }}
                          />
                        </div>
                      </div>
                      <RichText className="font-semibold text-slate-800 dark:text-slate-200 text-xs [&>p]:my-0">
                        {q.content}
                      </RichText>
                    </div>
                  ))}
                </div>
              )}
              {aiCriteriaPreviewList.length > 0 && !aiCriteriaPreviewIsCurrent && (
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Ngân hàng câu hỏi đã thay đổi. Hãy lọc lại để xem trước danh sách hiện tại.
                </p>
              )}
            </div>
          )}

          {examCreationMode === "RANDOM" && (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {bankBuilderAssignmentType === "ESSAY"
                    ? `Số lượng câu tự luận cần bốc ngẫu nhiên (tối đa ${scopedPublishedBankQuestions.length} câu đã xuất bản):`
                    : `Số lượng câu trắc nghiệm cần bốc ngẫu nhiên (tối đa ${scopedPublishedBankQuestions.length} câu đã xuất bản):`}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={randomQuestionCount || ""}
                  onChange={(e) => {
                    const digits = sanitizeIntegerInput(e.target.value, 3);
                    onSetRandomQuestionCount(digits ? Number(digits) : 0);
                  }}
                  className={withInputError(
                    "w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold",
                    validateIntegerRange(
                      randomQuestionCount || "",
                      1,
                      Math.max(1, scopedPublishedBankQuestions.length),
                      "Số lượng câu",
                    ),
                  )}
                />
                <FieldError
                  message={validateIntegerRange(
                    randomQuestionCount || "",
                    1,
                    Math.max(1, scopedPublishedBankQuestions.length),
                    "Số lượng câu",
                  )}
                />
              </div>

              {bankBuilderAssignmentType === "MULTIPLE_CHOICE" && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={randomShuffle}
                    onChange={(e) => onSetRandomShuffle(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <div>
                    <strong className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      Xáo trộn ngẫu nhiên thứ tự các câu hỏi
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      Đảm bảo cấu trúc đề thi đa dạng và khách quan cho học sinh
                    </span>
                  </div>
                </label>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            {openedFromCreationHub && (
              <button
                type="button"
                disabled={examSaving}
                onClick={onReturnToHub}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft size={14} />
                <span>Quay lại chọn cách tạo khác</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Hủy
            </button>
          </div>

          {examCreationMode === "MANUAL" && (
            <button
              type="button"
              onClick={onCreateManual}
              disabled={examSaving || manualExamSelectedQuestions.length === 0}
              className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 shadow-xs cursor-pointer disabled:opacity-40"
            >
              {examSaving
                ? "Đang phát hành..."
                : bankBuilderAssignmentType === "ESSAY"
                  ? `Tạo bài tự luận (${manualExamSelectedQuestions.length} câu)`
                  : `Tạo đề trắc nghiệm (${manualExamSelectedQuestions.length} câu)`}
            </button>
          )}

          {examCreationMode === "AI_CRITERIA" && (
            <button
              type="button"
              onClick={onCreateAiCriteria}
              disabled={examSaving || !aiCriteriaPreviewIsCurrent}
              className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-xs cursor-pointer"
            >
              {examSaving
                ? "Đang phát hành..."
                : bankBuilderAssignmentType === "ESSAY"
                  ? "Xác nhận & Tạo bài tự luận theo ma trận"
                  : "Xác nhận & Tạo đề trắc nghiệm theo ma trận"}
            </button>
          )}

          {examCreationMode === "RANDOM" && (
            <button
              type="button"
              onClick={onCreateRandom}
              disabled={examSaving}
              className="px-5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 shadow-xs cursor-pointer"
            >
              {examSaving
                ? "Đang phát hành..."
                : bankBuilderAssignmentType === "ESSAY"
                  ? "Bốc ngẫu nhiên & Tạo bài tự luận"
                  : "Bốc ngẫu nhiên & Tạo đề trắc nghiệm"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
