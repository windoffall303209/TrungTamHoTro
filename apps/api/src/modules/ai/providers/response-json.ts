import { ServiceUnavailableException } from "@nestjs/common";

/** Bảo vệ các lệnh LaTeX đơn dấu gạch chéo (\frac, \text, \sqrt...) bên trong chuỗi JSON trước khi gọi JSON.parse. */
export function protectLatexBackslashesInJson(rawJson: string): string {
  let out = "";
  let inString = false;
  for (let i = 0; i < rawJson.length; i += 1) {
    const ch = rawJson[i]!;
    if (!inString) {
      if (ch === "\"") inString = true;
      out += ch;
      continue;
    }
    if (ch === "\"") {
      inString = false;
      out += ch;
      continue;
    }
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = rawJson[i + 1];
    if (next === undefined) {
      out += "\\\\";
      continue;
    }
    if (next === "\"" || next === "\\" || next === "/") {
      out += ch + next;
      i += 1;
      continue;
    }
    if (next === "u" && /^[0-9a-fA-F]{4}$/.test(rawJson.slice(i + 2, i + 6))) {
      out += rawJson.slice(i, i + 6);
      i += 5;
      continue;
    }
    const tail = rawJson.slice(i + 1, i + 18);
    const isLatexEscapeCollision =
      /^[fb][a-zA-Z]/.test(tail) ||
      /^t(?:ext(?:bf|it|rm|sf|tt)?|imes|heta|au|an|frac|ilde|riangle|o|op|herefore)(?![a-zA-Z])/.test(tail) ||
      /^r(?:ight|ho|angle|ceil|floor|mathrm)(?![a-zA-Z])/.test(tail) ||
      /^n(?:eq|abla|otin|leq|geq|atural)(?![a-zA-Z])/.test(tail);
    if (isLatexEscapeCollision) {
      out += "\\\\" + next;
      i += 1;
      continue;
    }
    if (next === "n" || next === "r" || next === "t" || next === "b" || next === "f") {
      out += ch + next;
      i += 1;
      continue;
    }
    out += "\\\\" + next;
    i += 1;
  }
  return out;
}

/** Trích JSON từ phản hồi thuần hoặc code fence Markdown, tự động bảo toàn ký hiệu LaTeX và báo lỗi định dạng rõ ràng. */
export function parseAiJson(value: unknown): unknown {
  if (typeof value !== "string") {
    throw new ServiceUnavailableException("Nhà cung cấp AI không trả về nội dung hợp lệ.");
  }
  const cleaned = value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(protectLatexBackslashesInJson(cleaned));
  } catch {
    try {
      return JSON.parse(cleaned);
    } catch {
      throw new ServiceUnavailableException("Không đọc được JSON do nhà cung cấp AI trả về.");
    }
  }
}
