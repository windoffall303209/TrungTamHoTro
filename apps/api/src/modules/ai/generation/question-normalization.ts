import { ServiceUnavailableException } from "@nestjs/common";
import { answerKey } from "./question-document-parser.js";
import type { ScannedQuestionDraft } from "../providers/ai-provider.types.js";

/** Bắt buộc AI trả đúng tổng và đúng từng loại câu; câu trùng hoặc sai đáp án được lưu kèm cảnh báo để giảng viên sửa. */
export function assertGeneratedDistribution(
  questions: ScannedQuestionDraft[],
  distribution: Array<{ type: ScannedQuestionDraft["type"]; count: number }>,
): void {
  const expected = new Map(distribution.map((item) => [item.type, item.count]));
  const actual = new Map<ScannedQuestionDraft["type"], number>();
  questions.forEach((question) => actual.set(question.type, (actual.get(question.type) ?? 0) + 1));
  if (
    questions.length !== distribution.reduce((sum, item) => sum + item.count, 0) ||
    [...expected].some(([type, count]) => (actual.get(type) ?? 0) !== count)
  ) {
    throw new ServiceUnavailableException("AI trả sai ma trận câu hỏi. Hãy thử tạo lại hoặc đổi model.");
  }
}

/** Bỏ markup hiển thị khỏi văn bản đáp án trước khi so khớp và lưu dữ liệu. */
export function cleanAnswerMarkup(value: string): string {
  return value
    .replace(/<\/?strong>/giu, "")
    .replace(/\*\*/g, "")
    .replace(/__([^_]+)__/gu, "$1")
    .replace(/^(?:đáp\s*án(?:\s+đúng)?|answer)(?:\s+là)?\s*[:.]?\s*/iu, "")
    .trim();
}

/** Đổi đáp án dạng chữ cái hoặc mô tả về đúng chuỗi phương án đã nhận diện. */
export function resolveCorrectAnswers(answers: string[], options: string[]): string[] {
  return answers
    .map((answer) => {
      const normalized = cleanAnswerMarkup(answer);
      const letter = normalized.match(/^([A-F])(?:[.)\s:-]|$)/iu)?.[1]?.toUpperCase();
      if (letter) return options[letter.charCodeAt(0) - 65] ?? normalized;
      const comparable = normalized.replace(/^[A-F][.)\s:-]+/iu, "").trim().toLocaleLowerCase();
      return options.find((option) => option.toLocaleLowerCase() === comparable) ?? normalized;
    })
    .filter(Boolean);
}

/** Thu hẹp dữ liệu AI không tin cậy thành câu hỏi, options, đáp án và độ khó hợp lệ. */
export function normalizeScannedQuestions(raw: unknown, scan = false): ScannedQuestionDraft[] {
  const values =
    typeof raw === "object" && raw !== null && Array.isArray((raw as { questions?: unknown }).questions)
      ? (raw as { questions: unknown[] }).questions
      : [];
  const types = new Set(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "ESSAY"]);
  return values.slice(0, 100).flatMap((value) => {
    if (typeof value !== "object" || value === null) return [];
    const item = value as Record<string, unknown>;
    const content = typeof item.content === "string" ? item.content.trim() : "";
    if (content.length < 5) return [];
    const type = types.has(String(item.type))
      ? (String(item.type) as ScannedQuestionDraft["type"])
      : "SHORT_ANSWER";
    const rawOptions = Array.isArray(item.options)
      ? item.options
          .filter((entry): entry is string => typeof entry === "string")
          .map((entry) => entry.trim())
          .filter(Boolean)
          .slice(0, 20)
      : [];
    const explicitAnswers = Array.isArray(item.correctAnswers)
      ? item.correctAnswers
          .filter((entry): entry is string => typeof entry === "string")
          .map((entry) => cleanAnswerMarkup(entry))
          .filter(Boolean)
          .slice(0, 20)
      : [];
    const markedAnswers = rawOptions
      .filter((entry) => /\*\*.+\*\*|<strong>.+<\/strong>|__.+__/iu.test(entry))
      .map((entry) => cleanAnswerMarkup(entry));
    const options = rawOptions.map((entry) => cleanAnswerMarkup(entry));
    const warnings = Array.isArray(item.warnings)
      ? item.warnings.filter((entry): entry is string => typeof entry === "string").slice(0, 10)
      : [];
    const choices = options.map((text, index) => ({ key: String.fromCharCode(65 + index), text }));
    const objective = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"].includes(type);
    let correctAnswers = resolveCorrectAnswers(
      explicitAnswers.length ? explicitAnswers : markedAnswers,
      options,
    );
    if (scan && objective) {
      const hasEvidence = Array.isArray(item.explicitKeys) || Array.isArray(item.markedKeys);
      const explicit = hasEvidence ? (Array.isArray(item.explicitKeys) ? item.explicitKeys : []) : explicitAnswers;
      const marks = Array.isArray(item.markedKeys) && item.markedKeys.length ? item.markedKeys : markedAnswers;
      /** Quy đổi các phương án bằng chứng thành khóa A..Z hợp lệ trước khi đối chiếu nguồn. */
      const resolve = (evidenceValues: unknown[]): Set<string | undefined> =>
        new Set(
          evidenceValues.map((v) =>
            typeof v === "string"
              ? choices.find((o) => o.key === v.trim().toUpperCase())?.key ?? answerKey(v, choices)
              : undefined,
          ),
        );
      const stated = resolve(explicit);
      const marked = resolve(marks);
      if (marked.size === options.length && options.length > 1 && type === "SINGLE_CHOICE") marked.clear();
      const chosen = stated.size ? stated : marked;
      const conflict =
        stated.size &&
        marked.size &&
        (marked.size !== stated.size || [...marked].some((key) => !stated.has(key)));
      if (chosen.has(undefined) || conflict || (type === "SINGLE_CHOICE" && chosen.size > 1)) {
        warnings.push(
          "Đáp án mâu thuẫn hoặc không khớp phương án. Dòng đáp án: " +
            [...stated].join(", ") +
            ". Phương án đánh dấu: " +
            [...marked].join(", ") +
            ".",
        );
        correctAnswers = [];
      } else {
        correctAnswers = choices.filter((o) => chosen.has(o.key)).map((o) => o.text);
      }
    }
    if (["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"].includes(type) && options.length < 2) {
      warnings.push("Chưa nhận diện đủ lựa chọn trả lời.");
    }
    if (!correctAnswers.length) {
      warnings.push("Ảnh không cung cấp hoặc AI chưa xác định được đáp án đúng.");
    }
    return [
      {
        type,
        content,
        options,
        correctAnswers,
        ...(scan && correctAnswers.length && typeof item.answerSource === "string"
          ? { answerSource: item.answerSource.slice(0, 200) }
          : {}),
        difficulty: [1, 2, 3].includes(Number(item.difficulty))
          ? (Number(item.difficulty) as 1 | 2 | 3)
          : 2,
        tags: Array.isArray(item.tags)
          ? item.tags
              .filter((entry): entry is string => typeof entry === "string")
              .map((entry) => entry.trim())
              .filter(Boolean)
              .slice(0, 20)
          : [],
        confidence: scan && !correctAnswers.length ? 0.5 : Math.min(1, Math.max(0, Number(item.confidence) || 0.5)),
        warnings: [...new Set(warnings)],
      },
    ];
  });
}
