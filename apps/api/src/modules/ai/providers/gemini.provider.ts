/** Ghép các phần văn bản trong candidate đầu tiên của Gemini thành một chuỗi hoàn chỉnh (bỏ qua phần suy luận nội bộ thought). */
export function extractGeminiOutputText(payload: Record<string, unknown>): string {
  const candidates: unknown[] = Array.isArray(payload.candidates) ? (payload.candidates as unknown[]) : [];
  const candidate = candidates[0];
  if (typeof candidate !== "object" || candidate === null) return "";
  const content = (candidate as { content?: unknown }).content;
  if (typeof content !== "object" || content === null) return "";
  const parts = Array.isArray((content as { parts?: unknown }).parts)
    ? (content as { parts: unknown[] }).parts
    : [];
  return parts
    .flatMap((part) => {
      if (typeof part !== "object" || part === null) return [];
      if ((part as { thought?: unknown }).thought === true) return [];
      const text = (part as { text?: unknown }).text;
      return typeof text === "string" ? [text] : [];
    })
    .join("\n");
}

/** Thu thập nguồn web đã grounding từ metadata Gemini, loại URL lỗi và trùng lặp. */
export function extractGeminiWebSources(
  payload: Record<string, unknown>,
): Array<{ title: string; url: string }> {
  const found = new Map<string, { title: string; url: string }>();
  const candidates: unknown[] = Array.isArray(payload.candidates) ? (payload.candidates as unknown[]) : [];
  for (const candidate of candidates) {
    if (typeof candidate !== "object" || candidate === null) continue;
    const metadata = (candidate as { groundingMetadata?: unknown }).groundingMetadata;
    if (typeof metadata !== "object" || metadata === null) continue;
    const chunks = Array.isArray((metadata as { groundingChunks?: unknown }).groundingChunks)
      ? (metadata as { groundingChunks: unknown[] }).groundingChunks
      : [];
    for (const chunk of chunks) {
      if (typeof chunk !== "object" || chunk === null) continue;
      const web = (chunk as { web?: unknown }).web;
      if (typeof web !== "object" || web === null) continue;
      const uri = (web as { uri?: unknown }).uri;
      if (typeof uri !== "string" || !/^https?:\/\//i.test(uri)) continue;
      const title = (web as { title?: unknown }).title;
      found.set(uri, {
        title: typeof title === "string" && title.trim() ? title.trim() : new URL(uri).hostname,
        url: uri,
      });
    }
  }
  return [...found.values()].slice(0, 12);
}
