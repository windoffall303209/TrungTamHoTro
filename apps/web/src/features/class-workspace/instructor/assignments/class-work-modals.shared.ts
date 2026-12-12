import type { Question } from "@/lib/learning-types";

export const fieldClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

export const QUESTION_TYPE_LABELS: Record<Question["type"], string> = {
  SINGLE_CHOICE: "Trắc nghiệm một đáp án",
  MULTIPLE_CHOICE: "Trắc nghiệm nhiều đáp án",
  TRUE_FALSE: "Đúng / Sai",
  SHORT_ANSWER: "Điền khuyết / Trả lời ngắn",
  ESSAY: "Tự luận",
};

/** Kiểm tra một phương án có nằm trong danh sách đáp án đúng của câu hỏi hay không. */
export function isOptionMarkedCorrect(
  option: string,
  optionIndex: number,
  correctAnswers: string[],
): boolean {
  const key = String.fromCharCode(65 + optionIndex);
  const stripped = option.replace(/^[A-F][\.:\)]\s*/i, "").trim();
  return correctAnswers.some((expected) => {
    const trimmed = expected.trim();
    return trimmed === option || trimmed === key || trimmed === stripped;
  });
}

/** Chuyển câu hỏi từ API sang dạng chỉnh sửa trong modal sửa đề của lớp học. */
export interface EditableExamQuestion {
  id: string;
  originalId?: string;
  content: string;
  type: Question["type"];
  options: string[];
  correctAnswers: string[];
  score: number;
  isNew?: boolean;
  dirtyContent?: boolean;
}
