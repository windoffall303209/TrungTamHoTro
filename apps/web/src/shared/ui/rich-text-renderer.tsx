"use client";

import "katex/dist/katex.min.css";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

export interface RichTextProps {
  children: string;
  className?: string;
}

/** Khôi phục các lệnh LaTeX bị biến thành ký tự điều khiển (\f -> \x0c, \b -> \x08, \t -> \x09) do JSON.parse ở dữ liệu cũ. */
export function repairCorruptedLatexCommands(segment: string): string {
  return segment
    .replace(/\u000c([a-zA-Z]+)/g, "\\f$1")
    .replace(/\u0008([a-zA-Z]+)/g, "\\b$1")
    .replace(
      /\t(ext(?:bf|it|rm|sf|tt)?|imes|heta|au|an|frac|ilde|riangle|o|op|herefore)(?![a-zA-Z])/g,
      "\\t$1",
    );
}

/** Chuyển delimiter LaTeX chuẩn \(...\) và \[...\] sang cú pháp $...$ / $$...$$ cho remark-math. */
export function normalizeLatexDelimiters(content: string): string {
  return content
    .split(/(```[\s\S]*?```|`[^`\n]+`)/g)
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return repairCorruptedLatexCommands(segment)
        .replace(/\\\[([\s\S]+?)\\\]/g, (_match, expr: string) => `\n$$\n${expr.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_match, expr: string) => `$${expr.trim()}$`);
    })
    .join("");
}

/** Bộ kết xuất Markdown/GFM và công thức toán KaTeX được tách chunk riêng để nạp theo nhu cầu. */
export function RichTextRenderer({ children, className = "" }: RichTextProps) {
  const normalized = normalizeLatexDelimiters(children);
  return (
    <div className={`rich-content min-w-0 text-slate-800 dark:text-slate-200 ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
        {normalized}
      </ReactMarkdown>
    </div>
  );
}

export default RichTextRenderer;
