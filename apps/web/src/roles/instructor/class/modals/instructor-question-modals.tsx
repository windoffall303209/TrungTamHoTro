"use client";

import { QuestionRenderPreview } from "@/features/questions/question-render-preview";
import {
  ArrowLeft,
  Edit3,
  Eye,
  FileCheck2,
  Layers,
  Scan,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

export interface EditingBankQuestionData {
  id: string;
  content: string;
  type: string;
  difficulty: string;
  source: string;
  options: string[];
  correctAnswers: number[];
  solution: string;
}

export interface CreationHubModalProps {
  open: boolean;
  className: string;
  creationTarget: "ASSIGNMENT" | "QUESTION";
  assignmentHubType: "MULTIPLE_CHOICE" | "ESSAY" | null;
  onClose: () => void;
  onSetAssignmentHubType: (type: "MULTIPLE_CHOICE" | "ESSAY" | null) => void;
  onChooseManualQuestion: () => void;
  onChooseScanQuestion: () => void;
  onChooseManualAssignment: () => void;
  onChooseScanAssignment: () => void;
  onChooseAiAssignment: () => void;
  onChooseBankAssignment: () => void;
  onChooseDocumentParseAssignment: () => void;
}

/** Hộp thoại trung tâm điều phối các luồng tạo bài tập và bổ sung câu hỏi mới. */
export function CreationHubModal({
  open,
  className,
  creationTarget,
  assignmentHubType,
  onClose,
  onSetAssignmentHubType,
  onChooseManualQuestion,
  onChooseScanQuestion,
  onChooseManualAssignment,
  onChooseScanAssignment,
  onChooseAiAssignment,
  onChooseBankAssignment,
  onChooseDocumentParseAssignment,
}: CreationHubModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles size={18} className="text-blue-600" />
              <span>
                {creationTarget === "ASSIGNMENT"
                  ? `Tạo bài tập mới cho lớp ${className}`
                  : `Thêm câu hỏi mới vào Ngân hàng câu hỏi`}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {creationTarget === "QUESTION"
                ? "Chọn phương thức bổ sung câu hỏi mới vào Ngân hàng câu hỏi của lớp:"
                : !assignmentHubType
                  ? "Chọn loại bài trước, sau đó chọn một trong 5 phương thức tạo bài tương ứng."
                  : assignmentHubType === "ESSAY"
                    ? "Chọn 1 trong 5 phương thức tạo bài tập tự luận dưới đây:"
                    : "Chọn 1 trong 5 phương thức tạo đề trắc nghiệm dưới đây:"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        {creationTarget === "QUESTION" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onChooseManualQuestion}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 bg-white dark:bg-slate-800/60 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left transition space-y-2 cursor-pointer group shadow-2xs"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                <Edit3 size={18} />
              </div>
              <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                1. Soạn câu hỏi thủ công
              </strong>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Nhập nội dung, phương án, đáp án và mức độ khó cho từng câu hỏi mới lưu vào ngân hàng lớp.
              </p>
            </button>

            <button
              type="button"
              onClick={onChooseScanQuestion}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 bg-white dark:bg-slate-800/60 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 text-left transition space-y-2 cursor-pointer group shadow-2xs"
            >
              <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                <Scan size={18} />
              </div>
              <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                2. Quét câu hỏi từ ảnh (AI OCR)
              </strong>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Chọn tối đa 5 ảnh đề chụp thực tế, quét cộng dồn câu hỏi và chỉnh sửa trước khi nhập vào ngân hàng.
              </p>
            </button>
          </div>
        ) : !assignmentHubType ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onSetAssignmentHubType("MULTIPLE_CHOICE")}
              className="rounded-2xl border-2 border-slate-200 p-5 text-left transition hover:border-blue-500 hover:bg-blue-50/50 dark:border-slate-800 dark:hover:bg-blue-950/30 cursor-pointer"
            >
              <strong className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                Đề Trắc nghiệm
              </strong>
              <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                Có phương án lựa chọn, chấm điểm tự động trên thang 10 điểm và hỗ trợ hỏi đáp AI dẫn dắt.
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSetAssignmentHubType("ESSAY")}
              className="rounded-2xl border-2 border-slate-200 p-5 text-left transition hover:border-blue-500 hover:bg-blue-50/50 dark:border-slate-800 dark:hover:bg-blue-950/30 cursor-pointer"
            >
              <strong className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                Đề Tự luận
              </strong>
              <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                Học viên trình bày lời giải hoặc nộp tệp bài làm trên thang 10 điểm để giảng viên chấm.
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs dark:border-blue-900/60 dark:bg-blue-950/30">
              <span className="font-bold text-blue-800 dark:text-blue-200">
                Loại bài đang chọn:{" "}
                {assignmentHubType === "ESSAY" ? "Đề Tự luận" : "Đề Trắc nghiệm"}
              </span>
              <button
                type="button"
                onClick={() => onSetAssignmentHubType(null)}
                className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Đổi loại đề</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={onChooseManualAssignment}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 bg-white dark:bg-slate-800/60 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left transition space-y-2 cursor-pointer group shadow-2xs"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                  <Edit3 size={18} />
                </div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  {assignmentHubType === "ESSAY"
                    ? "1. Soạn đề tự luận thủ công"
                    : "1. Soạn đề trắc nghiệm thủ công"}
                </strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {assignmentHubType === "ESSAY"
                    ? "Tự nhập từng câu hỏi tự luận, đính kèm tệp đề (nếu có) và thiết lập hạn nộp."
                    : "Tự nhập từng câu trắc nghiệm, phương án A–D, đáp án đúng và tự động chia đều 10 điểm."}
                </p>
              </button>

              <button
                type="button"
                onClick={onChooseScanAssignment}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 bg-white dark:bg-slate-800/60 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 text-left transition space-y-2 cursor-pointer group shadow-2xs"
              >
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                  <Scan size={18} />
                </div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  {assignmentHubType === "ESSAY"
                    ? "2. Quét ảnh đề tự luận (AI OCR)"
                    : "2. Quét ảnh đề trắc nghiệm (AI OCR)"}
                </strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {assignmentHubType === "ESSAY"
                    ? "Quét cộng dồn tối đa 5 ảnh đề tự luận, sửa từng câu hỏi và lưu tạo trực tiếp thành bài tập."
                    : "Quét cộng dồn tối đa 5 ảnh đề thi, sửa câu hỏi/đáp án, chia đều 10 điểm và lưu tạo thành bài tập."}
                </p>
              </button>

              <button
                type="button"
                onClick={onChooseAiAssignment}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 bg-white dark:bg-slate-800/60 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-left transition space-y-2 cursor-pointer group shadow-2xs"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                  <Wand2 size={18} />
                </div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  {assignmentHubType === "ESSAY"
                    ? "3. Tạo đề tự luận bằng AI"
                    : "3. Tạo đề trắc nghiệm bằng AI"}
                </strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {assignmentHubType === "ESSAY"
                    ? "Nhập môn học & chuyên đề để AI sinh câu tự luận nháp, xem & sửa từng câu trước khi phát hành."
                    : "Nhập môn học & chuyên đề để AI sinh câu trắc nghiệm nháp, xem & sửa câu hỏi/đáp án trước khi phát hành."}
                </p>
              </button>

              <button
                type="button"
                onClick={onChooseBankAssignment}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-600 bg-white dark:bg-slate-800/60 hover:bg-amber-50/50 dark:hover:bg-amber-950/30 text-left transition space-y-2 cursor-pointer group shadow-2xs"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                  <Layers size={18} />
                </div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  {assignmentHubType === "ESSAY"
                    ? "4. Chọn câu tự luận từ Ngân hàng"
                    : "4. Chọn câu trắc nghiệm từ Ngân hàng"}
                </strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {assignmentHubType === "ESSAY"
                    ? "Chỉ hiển thị và bốc các câu tự luận đã xuất bản trong ngân hàng để giao bài tập."
                    : "Chỉ hiển thị và bốc các câu trắc nghiệm đã xuất bản trong ngân hàng thành đề 10 điểm."}
                </p>
              </button>

              <button
                type="button"
                onClick={onChooseDocumentParseAssignment}
                className="p-4 rounded-2xl border border-blue-300 dark:border-blue-700 hover:border-blue-500 bg-linear-to-r from-blue-50/80 to-indigo-50/80 dark:from-blue-950/40 dark:to-indigo-950/40 text-left transition space-y-2 cursor-pointer group shadow-sm sm:col-span-2"
              >
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
                    <FileCheck2 size={18} />
                  </div>
                  <div>
                    <strong className="block text-xs font-bold text-blue-900 dark:text-blue-100">
                      {assignmentHubType === "ESSAY"
                        ? "5. Tách đề tự luận từ tệp Word / PDF / TXT"
                        : "5. Tách đề trắc nghiệm từ tệp Word / PDF / TXT"}
                    </strong>
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                      {assignmentHubType === "ESSAY"
                        ? "Tự động tách từng câu hỏi tự luận để giảng viên rà soát và đính kèm tệp đề"
                        : "Hỗ trợ nhận diện bảng phương án, bảng đáp án cuối đề và tự động chia đều 10 điểm"}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {assignmentHubType === "ESSAY"
                    ? "Tải tệp Word, PDF hoặc TXT có sẵn để bóc tách câu hỏi tự luận, chỉnh sửa nội dung và đính kèm tệp đề gốc."
                    : "Tải tệp Word, PDF hoặc TXT có sẵn để tự tách câu hỏi, phương án, ghép đáp án và kiểm duyệt trước khi lưu."}
                </p>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export interface ManualQuestionAuthoringModalProps {
  open: boolean;
  openedFromCreationHub: boolean;
  authoringPreview: boolean;
  authoringType: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "ESSAY";
  authoringDifficulty: "EASY" | "MEDIUM" | "HARD";
  authoringContent: string;
  authoringOptions: string[];
  authoringCorrect: number[];
  authoringSaving: boolean;
  onTogglePreview: () => void;
  onSetType: (type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "ESSAY") => void;
  onSetDifficulty: (difficulty: "EASY" | "MEDIUM" | "HARD") => void;
  onSetContent: (content: string) => void;
  onSetOptions: (options: string[]) => void;
  onSetCorrect: (correct: number[]) => void;
  onReturnToHub: () => void;
  onClose: () => void;
  onSave: () => void;
}

/** Hộp thoại soạn câu hỏi thủ công kèm chế độ xem trước hiển thị LaTeX. */
export function ManualQuestionAuthoringModal({
  open,
  openedFromCreationHub,
  authoringPreview,
  authoringType,
  authoringDifficulty,
  authoringContent,
  authoringOptions,
  authoringCorrect,
  authoringSaving,
  onTogglePreview,
  onSetType,
  onSetDifficulty,
  onSetContent,
  onSetOptions,
  onSetCorrect,
  onReturnToHub,
  onClose,
  onSave,
}: ManualQuestionAuthoringModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Soạn câu hỏi thủ công"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Edit3 size={18} className="text-blue-600" />
            <span>Soạn câu hỏi thủ công</span>
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={authoringPreview}
              onClick={onTogglePreview}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                authoringPreview
                  ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/70 dark:bg-blue-950/60 dark:text-blue-300"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              {authoringPreview ? <Edit3 size={13} /> : <Eye size={14} />}
              <span>{authoringPreview ? "Quay lại chỉnh sửa" : "Xem giao diện"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {authoringPreview ? (
            <div className="space-y-3">
              <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                Bản xem trước giao diện sau khi render LaTeX
              </p>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60">
                    {authoringType === "SINGLE_CHOICE"
                      ? "Trắc nghiệm một đáp án"
                      : authoringType === "MULTIPLE_CHOICE"
                        ? "Trắc nghiệm nhiều đáp án"
                        : "Tự luận"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                    {authoringDifficulty === "EASY"
                      ? "Cơ bản"
                      : authoringDifficulty === "MEDIUM"
                        ? "Thông hiểu"
                        : "Vận dụng cao"}
                  </span>
                </div>
                <QuestionRenderPreview
                  content={authoringContent}
                  options={authoringType !== "ESSAY" ? authoringOptions : []}
                  correctOptionIndexes={authoringCorrect}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Loại câu hỏi:
                  </label>
                  <select
                    value={authoringType}
                    onChange={(e) => onSetType(e.target.value as typeof authoringType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="SINGLE_CHOICE">Trắc nghiệm một đáp án</option>
                    <option value="MULTIPLE_CHOICE">Trắc nghiệm nhiều đáp án</option>
                    <option value="ESSAY">Tự luận</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mức độ khó:
                  </label>
                  <select
                    value={authoringDifficulty}
                    onChange={(e) => onSetDifficulty(e.target.value as typeof authoringDifficulty)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="EASY">Cơ bản (Nhận biết)</option>
                    <option value="MEDIUM">Thông hiểu</option>
                    <option value="HARD">Vận dụng cao</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nội dung câu hỏi <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  rows={3}
                  placeholder="Nhập nội dung đề bài câu hỏi..."
                  value={authoringContent}
                  onChange={(e) => onSetContent(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 resize-none font-medium"
                />
              </div>

              {authoringType !== "ESSAY" && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Các phương án trả lời (chọn phương án đúng):
                  </label>
                  {authoringOptions.map((opt, idx) => {
                    const isChecked = authoringCorrect.includes(idx);
                    const prefix = String.fromCharCode(65 + idx);
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (authoringType === "SINGLE_CHOICE") {
                              onSetCorrect([idx]);
                            } else if (authoringCorrect.includes(idx)) {
                              onSetCorrect(authoringCorrect.filter((c) => c !== idx));
                            } else {
                              onSetCorrect([...authoringCorrect, idx]);
                            }
                          }}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 cursor-pointer transition ${
                            isChecked
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300"
                          }`}
                        >
                          {prefix}
                        </button>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const next = [...authoringOptions];
                            next[idx] = e.target.value;
                            onSetOptions(next);
                          }}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                        />
                        {isChecked && (
                          <span className="text-[11px] font-bold text-emerald-600 shrink-0">
                            ✓ Đáp án đúng
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-xs text-blue-700 dark:text-blue-300">
                Câu hỏi mới được lưu trong ngân hàng và có thể dùng để tạo đề thi ngay.
              </p>
            </>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 bg-slate-50/50 dark:bg-slate-900/50">
          <div>
            {openedFromCreationHub && (
              <button
                type="button"
                disabled={authoringSaving}
                onClick={onReturnToHub}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft size={14} />
                <span>Chọn cách thêm khác</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={authoringSaving}
              className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 shadow-xs cursor-pointer disabled:opacity-50"
            >
              {authoringSaving ? "Đang lưu..." : "Lưu câu hỏi"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface EditBankQuestionModalProps {
  open: boolean;
  editingQuestionData: EditingBankQuestionData | null;
  editingQuestionPreview: boolean;
  editingQuestionSaving: boolean;
  onTogglePreview: () => void;
  onSetData: Dispatch<SetStateAction<EditingBankQuestionData | null>>;
  onClose: () => void;
  onSave: () => void;
}

/** Hộp thoại chỉnh sửa câu hỏi đã lưu trong ngân hàng câu hỏi của lớp. */
export function EditBankQuestionModal({
  open,
  editingQuestionData,
  editingQuestionPreview,
  editingQuestionSaving,
  onTogglePreview,
  onSetData,
  onClose,
  onSave,
}: EditBankQuestionModalProps) {
  if (!open || !editingQuestionData) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa câu hỏi ngân hàng lớp"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Edit3 size={18} className="text-blue-600" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Chỉnh sửa câu hỏi ngân hàng lớp
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={editingQuestionPreview}
              onClick={onTogglePreview}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                editingQuestionPreview
                  ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/70 dark:bg-blue-950/60 dark:text-blue-300"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              {editingQuestionPreview ? <Edit3 size={13} /> : <Eye size={14} />}
              <span>{editingQuestionPreview ? "Quay lại chỉnh sửa" : "Xem giao diện"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {editingQuestionPreview ? (
            <div className="space-y-3">
              <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                Bản xem trước giao diện sau khi render LaTeX
              </p>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60">
                    {editingQuestionData.type}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                    {editingQuestionData.difficulty}
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Nguồn:{" "}
                    <strong className="text-slate-600 dark:text-slate-300">
                      {editingQuestionData.source.trim() || "Ngân hàng câu hỏi"}
                    </strong>
                  </span>
                </div>
                <QuestionRenderPreview
                  content={editingQuestionData.content}
                  options={editingQuestionData.type !== "Tự luận" ? editingQuestionData.options : []}
                  correctOptionIndexes={editingQuestionData.correctAnswers}
                  solution={editingQuestionData.solution}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Loại câu hỏi:
                  </label>
                  <select
                    value={editingQuestionData.type}
                    onChange={(e) => onSetData({ ...editingQuestionData, type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium"
                  >
                    <option value="Trắc nghiệm một đáp án">Trắc nghiệm một đáp án</option>
                    <option value="Nhiều đáp án">Nhiều đáp án</option>
                    <option value="Đúng / Sai">Đúng / Sai</option>
                    <option value="Điền khuyết">Điền khuyết</option>
                    <option value="Tự luận">Tự luận</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mức độ khó:
                  </label>
                  <select
                    value={editingQuestionData.difficulty}
                    onChange={(e) => onSetData({ ...editingQuestionData, difficulty: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium"
                  >
                    <option value="Cơ bản">Cơ bản (Nhận biết)</option>
                    <option value="Thông hiểu">Thông hiểu</option>
                    <option value="Vận dụng">Vận dụng</option>
                    <option value="Vận dụng cao">Vận dụng cao</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nội dung câu hỏi <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  aria-label="Nội dung câu hỏi"
                  rows={3}
                  value={editingQuestionData.content}
                  onChange={(e) => onSetData({ ...editingQuestionData, content: e.target.value })}
                  placeholder="Nhập nội dung câu hỏi..."
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium"
                />
              </div>

              {editingQuestionData.type !== "Tự luận" && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Các phương án trả lời & Chọn đáp án đúng:
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextLetter = String.fromCharCode(65 + editingQuestionData.options.length);
                        onSetData({
                          ...editingQuestionData,
                          options: [...editingQuestionData.options, `Phương án ${nextLetter}`],
                        });
                      }}
                      className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      + Thêm phương án
                    </button>
                  </div>

                  <div className="space-y-2">
                    {editingQuestionData.options.map((opt, idx) => {
                      const prefix = String.fromCharCode(65 + idx);
                      const isCorrect = editingQuestionData.correctAnswers.includes(idx);
                      return (
                        <div key={idx} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (["Nhiều đáp án", "Trắc nghiệm nhiều đáp án"].includes(editingQuestionData.type)) {
                                const exists = editingQuestionData.correctAnswers.includes(idx);
                                onSetData({
                                  ...editingQuestionData,
                                  correctAnswers: exists
                                    ? editingQuestionData.correctAnswers.filter((a) => a !== idx)
                                    : [...editingQuestionData.correctAnswers, idx],
                                });
                              } else {
                                onSetData({
                                  ...editingQuestionData,
                                  correctAnswers: [idx],
                                });
                              }
                            }}
                            className={`size-7 rounded-lg font-bold text-xs shrink-0 flex items-center justify-center transition cursor-pointer ${
                              isCorrect
                                ? "bg-emerald-600 text-white shadow-2xs"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                            }`}
                            title={isCorrect ? "Đáp án đúng (Bấm để đổi)" : "Bấm để chọn làm đáp án đúng"}
                          >
                            {prefix}
                          </button>
                          <input
                            aria-label={`Phương án ${prefix}`}
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const newOpts = [...editingQuestionData.options];
                              newOpts[idx] = e.target.value;
                              onSetData({ ...editingQuestionData, options: newOpts });
                            }}
                            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                          {editingQuestionData.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                const newOpts = editingQuestionData.options.filter((_, oIdx) => oIdx !== idx);
                                const newCorrect = editingQuestionData.correctAnswers
                                  .filter((a) => a !== idx)
                                  .map((a) => (a > idx ? a - 1 : a));
                                onSetData({
                                  ...editingQuestionData,
                                  options: newOpts,
                                  correctAnswers: newCorrect.length > 0 ? newCorrect : [0],
                                });
                              }}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Xóa phương án này"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nguồn câu hỏi / Xuất xứ đề:
                </label>
                <input
                  aria-label="Nguồn câu hỏi / Xuất xứ đề"
                  type="text"
                  value={editingQuestionData.source}
                  onChange={(e) => onSetData({ ...editingQuestionData, source: e.target.value })}
                  placeholder="Ví dụ: Đề kiểm tra giữa kỳ 1, Tách từ Word..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={editingQuestionSaving}
            className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 shadow-xs cursor-pointer disabled:opacity-50"
          >
            Lưu cập nhật
          </button>
        </div>
      </div>
    </div>
  );
}
