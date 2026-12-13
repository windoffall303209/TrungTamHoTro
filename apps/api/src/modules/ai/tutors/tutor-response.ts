import { ServiceUnavailableException } from "@nestjs/common";
import { stripInvisibleText } from "../ai-untrusted-content.js";
import type { ExamLanguage, RawTutorFollowUpOption } from "../providers/ai-provider.types.js";

/** Chuẩn hóa danh sách 3 câu hỏi mẫu nối tiếp cho hỏi đáp tài liệu và bổ sung gợi ý dự phòng khi thiếu. */
export function normalizeMaterialFollowUpOptions(
  rawOptions: unknown,
  language: ExamLanguage,
): RawTutorFollowUpOption[] {
  const followUpOptions: RawTutorFollowUpOption[] = [];
  const seenLabels = new Set<string>();
  const seenPrompts = new Set<string>();
  const list = Array.isArray(rawOptions) ? rawOptions : [];

  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as { label?: unknown; prompt?: unknown };
    const rawLabel = typeof record.label === "string" ? stripInvisibleText(record.label).trim() : "";
    const rawPrompt = typeof record.prompt === "string" ? stripInvisibleText(record.prompt).trim() : "";
    if (rawLabel.length < 2 || rawPrompt.length < 4) continue;
    const label = rawLabel.length > 100 ? `${rawLabel.slice(0, 97).trimEnd()}...` : rawLabel;
    const prompt = rawPrompt.length > 400 ? rawPrompt.slice(0, 400).trimEnd() : rawPrompt;
    const labelKey = label.toLowerCase();
    const promptKey = prompt.toLowerCase();
    if (seenLabels.has(labelKey) || seenPrompts.has(promptKey)) continue;
    seenLabels.add(labelKey);
    seenPrompts.add(promptKey);
    followUpOptions.push({ label, prompt });
    if (followUpOptions.length >= 3) break;
  }

  const fallbacks: RawTutorFollowUpOption[] =
    language === "EN"
      ? [
          {
            label: "Explain the key points in more detail",
            prompt: "Could you break down the main points just mentioned in greater detail using the document?",
          },
          {
            label: "Examples or practical applications",
            prompt: "What concrete examples, formulas, or practical rules in the document illustrate these points?",
          },
          {
            label: "Important caveats to remember",
            prompt: "Are there any specific notes, conditions, or common misunderstandings highlighted in this material?",
          },
        ]
      : [
          {
            label: "Giải thích chi tiết hơn các ý vừa nêu",
            prompt: "Hãy phân tích sâu hơn các nội dung trọng tâm vừa nêu dựa trên dẫn chứng trong tài liệu.",
          },
          {
            label: "Ví dụ hoặc công thức minh họa trong bài",
            prompt: "Trong tài liệu có ví dụ cụ thể, quy tắc hay công thức nào minh họa trực tiếp cho phần này không?",
          },
          {
            label: "Những lưu ý dễ nhầm cần ghi nhớ",
            prompt: "Tài liệu có nhấn mạnh điều kiện áp dụng hay lưu ý quan trọng nào liên quan đến nội dung trên không?",
          },
        ];

  if (followUpOptions.length < 2) {
    for (const candidate of fallbacks) {
      if (followUpOptions.length >= 3) break;
      const labelKey = candidate.label.toLowerCase();
      const promptKey = candidate.prompt.toLowerCase();
      if (seenLabels.has(labelKey) || seenPrompts.has(promptKey)) continue;
      seenLabels.add(labelKey);
      seenPrompts.add(promptKey);
      followUpOptions.push(candidate);
    }
  }

  return followUpOptions;
}

/** Kiểm tra cấu trúc JSON gia sư Socratic, chuẩn hóa 3 câu hỏi mẫu nối tiếp và chặn mọi mẫu câu lộ đáp án. */
export function sanitizeTutorReply(
  raw: unknown,
  language: ExamLanguage,
  includeFollowUps = true,
): { reply: string; followUpOptions: RawTutorFollowUpOption[] } {
  if (!raw || typeof raw !== "object") {
    throw new ServiceUnavailableException("Trợ lý AI trả về định dạng gợi ý không hợp lệ.");
  }
  const record = raw as {
    guidingSteps?: unknown;
    followUpQuestion?: unknown;
    followUpOptions?: unknown;
  };
  const guidingSteps =
    typeof record.guidingSteps === "string" ? stripInvisibleText(record.guidingSteps).trim() : "";
  const followUpQuestion =
    typeof record.followUpQuestion === "string"
      ? stripInvisibleText(record.followUpQuestion).trim()
      : "";
  if (
    !guidingSteps ||
    guidingSteps.length > 4_000 ||
    !followUpQuestion ||
    followUpQuestion.length > 1_000
  ) {
    throw new ServiceUnavailableException("Nội dung gợi ý của trợ lý AI vượt giới hạn hoặc bị rỗng.");
  }
  const directLeakPattern =
    /(?:đáp\s*án\s*(?:đúng|chính\s*xác|cuối\s*cùng)\s*(?:là|:)|chọn\s+(?:đáp\s*án|phương\s*án)\s+[A-F]\b|phương\s*án\s+[A-F]\s+là\s+đúng|the\s+(?:correct|right|final)\s+answer\s+is)/iu;
  const combined = `${guidingSteps}\n${followUpQuestion}`;
  if (directLeakPattern.test(combined)) {
    throw new ServiceUnavailableException(
      "Phản hồi AI bị chặn để bảo đảm nguyên tắc không tiết lộ đáp án trực tiếp. Hãy đặt câu hỏi về cách làm bài.",
    );
  }
  const followUpLabel = language === "EN" ? "Guiding question" : "Câu hỏi gợi mở";
  if (!includeFollowUps) {
    return {
      reply: `${guidingSteps}\n\n**${followUpLabel}:** ${followUpQuestion}`,
      followUpOptions: [],
    };
  }
  if (record.followUpOptions !== undefined && !Array.isArray(record.followUpOptions)) {
    throw new ServiceUnavailableException("Trợ lý AI trả về danh sách gợi ý nối tiếp không hợp lệ.");
  }

  const followUpOptions: RawTutorFollowUpOption[] = [];
  const seenLabels = new Set<string>();
  const seenPrompts = new Set<string>();
  const rawList = Array.isArray(record.followUpOptions) ? record.followUpOptions : [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== "object") continue;
    const optionRecord = entry as { label?: unknown; prompt?: unknown };
    const rawLabel =
      typeof optionRecord.label === "string" ? stripInvisibleText(optionRecord.label).trim() : "";
    const rawPrompt =
      typeof optionRecord.prompt === "string" ? stripInvisibleText(optionRecord.prompt).trim() : "";
    if (directLeakPattern.test(`${rawLabel}\n${rawPrompt}`)) {
      throw new ServiceUnavailableException(
        "Phản hồi AI bị chặn để bảo đảm nguyên tắc không tiết lộ đáp án trực tiếp. Hãy đặt câu hỏi về cách làm bài.",
      );
    }
    if (rawLabel.length < 2 || rawPrompt.length < 4) continue;
    const label = rawLabel.length > 100 ? `${rawLabel.slice(0, 97).trimEnd()}...` : rawLabel;
    const prompt = rawPrompt.length > 400 ? rawPrompt.slice(0, 400).trimEnd() : rawPrompt;
    const labelKey = label.toLowerCase();
    const promptKey = prompt.toLowerCase();
    if (seenLabels.has(labelKey) || seenPrompts.has(promptKey)) continue;
    seenLabels.add(labelKey);
    seenPrompts.add(promptKey);
    followUpOptions.push({ label, prompt });
    if (followUpOptions.length >= 3) break;
  }

  const shortFollowUp = followUpQuestion.slice(0, 160);
  const fallbackCandidates: RawTutorFollowUpOption[] =
    language === "EN"
      ? [
          {
            label: "Unpack the guiding question above",
            prompt: `Based on "${shortFollowUp}", how should I reason through this specific step?`,
          },
          {
            label: "Apply this hint to the problem clues",
            prompt: "How do I connect the hint you just explained to the concrete data in this question?",
          },
          {
            label: "Check pitfalls in this intermediate step",
            prompt: "What common mistake should I watch out for when performing this intermediate step?",
          },
        ]
      : [
          {
            label: "Gợi ý giải quyết câu hỏi gợi mở trên",
            prompt: `Từ câu hỏi gợi mở "${shortFollowUp}", hãy hướng dẫn em cách suy luận bước này rõ hơn.`,
          },
          {
            label: "Áp dụng gợi ý vào dữ kiện đề bài",
            prompt: "Làm thế nào để đối chiếu gợi ý vừa rồi với các dữ kiện cụ thể trong đề bài?",
          },
          {
            label: "Cách tự kiểm tra bước trung gian này",
            prompt: "Khi thực hiện bước suy luận vừa rồi, em cần lưu ý bẫy nào và tự kiểm tra ra sao?",
          },
        ];

  if (followUpOptions.length < 2) {
    for (const candidate of fallbackCandidates) {
      if (followUpOptions.length >= 3) break;
      const labelKey = candidate.label.toLowerCase();
      const promptKey = candidate.prompt.toLowerCase();
      if (seenLabels.has(labelKey) || seenPrompts.has(promptKey)) continue;
      seenLabels.add(labelKey);
      seenPrompts.add(promptKey);
      followUpOptions.push(candidate);
    }
  }

  return {
    reply: `${guidingSteps}\n\n**${followUpLabel}:** ${followUpQuestion}`,
    followUpOptions,
  };
}
