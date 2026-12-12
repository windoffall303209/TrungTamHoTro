/** Chuẩn hóa nhãn khối, môn hoặc mã tùy chọn từ số hay chuỗi sang chuỗi đã cắt khoảng trắng. */
export function normalizeOptionalLabel(value: unknown): unknown {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return value;
}
