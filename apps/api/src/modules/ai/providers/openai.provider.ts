/** Lấy output_text đầu tiên trong phản hồi REST của Responses API. */
export function extractOpenAiResponseText(payload: Record<string, unknown> | undefined): unknown {
  const output = Array.isArray(payload?.output) ? payload.output : [];
  for (const item of output) {
    if (typeof item !== "object" || item === null || (item as { type?: unknown }).type !== "message") continue;
    const content = Array.isArray((item as { content?: unknown }).content)
      ? (item as { content: unknown[] }).content
      : [];
    const text = content.find(
      (part) => typeof part === "object" && part !== null && (part as { type?: unknown }).type === "output_text",
    ) as { text?: unknown } | undefined;
    if (text) return text.text;
  }
  return undefined;
}

/** Thu thập và khử trùng lặp nguồn URL mà Web Search đã dùng. */
export function extractOpenAiWebSources(
  payload: Record<string, unknown> | undefined,
): Array<{ title: string; url: string }> {
  const found = new Map<string, { title: string; url: string }>();
  /** Duyệt dữ liệu trả về để gom các đường dẫn nguồn hợp lệ, loại trùng theo URL. */
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value !== "object" || value === null) return;
    const record = value as Record<string, unknown>;
    if (typeof record.url === "string" && /^https?:\/\//i.test(record.url)) {
      found.set(record.url, {
        title: typeof record.title === "string" ? record.title : new URL(record.url).hostname,
        url: record.url,
      });
    }
    Object.values(record).forEach(visit);
  };
  visit(payload?.output);
  return [...found.values()].slice(0, 12);
}
