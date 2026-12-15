// Dựng system prompt theo chuẩn Skill sư phạm + luật chống lặp bố cục + ví dụ few-shot cho kịch bản bài giảng AI.
export function buildLectureScriptInstruction(params: {
  slideRange: string;
  isEnglish: boolean;
  sourceTagLabel: string;
  untrustedRule?: string;
}): string {
  const { slideRange, isEnglish, sourceTagLabel, untrustedRule } = params;

  const fewShotExample = isEnglish
    ? JSON.stringify(
        {
          slides: [
            {
              heading: "3 Steps to Solve a Right Triangle",
              formula: "c = \\sqrt{a^2 + b^2}",
              bullets: ["Verify the 90-degree angle first", "Square both legs before adding"],
              visual: {
                type: "FLOW",
                title: "Calculation Pipeline",
                items: [
                  { label: "Identify Legs", detail: "Locate legs $a$ and $b$" },
                  { label: "Sum Squares", detail: "Compute $a^2 + b^2$" },
                  { label: "Take Root", detail: "Obtain $c = \\sqrt{a^2 + b^2}$" },
                ],
              },
              htmlContent: "",
              narration:
                "To find the hypotenuse quickly, follow three reliable steps. First, confirm which side sits opposite the right angle. Next, square the two shorter legs and add them together. Finally, take the square root to get the exact length.",
            },
          ],
        },
        null,
        2,
      )
    : JSON.stringify(
        {
          slides: [
            {
              heading: "Quy trình 3 bước tính cạnh huyền",
              formula: "c = \\sqrt{a^2 + b^2}",
              bullets: ["Xác định đúng góc vuông trước khi tính", "Bình phương hai cạnh góc vuông rồi mới cộng"],
              visual: {
                type: "FLOW",
                title: "Các bước thực hiện",
                items: [
                  { label: "Xác định cạnh", detail: "Tìm hai cạnh góc vuông $a, b$" },
                  { label: "Tính tổng", detail: "Cộng $a^2 + b^2$" },
                  { label: "Khai căn", detail: "Tính $c = \\sqrt{a^2 + b^2}$" },
                ],
              },
              htmlContent: "",
              narration:
                "Để tính nhanh độ dài cạnh huyền, các em chỉ cần đi qua ba bước gọn gàng. Trước hết, hãy xác định đúng hai cạnh tạo nên góc vuông. Sau đó, bình phương từng cạnh rồi cộng tổng lại, cuối cùng lấy căn bậc hai để ra kết quả chính xác.",
            },
            {
              heading: "Phân biệt định lý thuận và định lý đảo",
              formula: "",
              bullets: ["Định lý đảo dùng để chứng minh tam giác vuông"],
              visual: {
                type: "COMPARE",
                title: "Chiều thuận và chiều đảo",
                items: [
                  { label: "Định lý thuận", detail: "Biết tam giác vuông $\\Rightarrow$ tính cạnh bằng $a^2 + b^2 = c^2$" },
                  { label: "Định lý đảo", detail: "Biết $a^2 + b^2 = c^2$ $\\Rightarrow$ kết luận tam giác vuông" },
                ],
              },
              htmlContent: "",
              narration:
                "Rất nhiều bạn hay nhầm giữa hai chiều của định lý này. Hãy nhớ ngắn gọn: chiều thuận dùng khi đã có góc vuông để tính độ dài cạnh, còn chiều đảo dùng ngược lại để kiểm tra xem một tam giác có vuông hay không.",
            },
          ],
        },
        null,
        2,
      );

  return [
    "You are an expert educator AND instructional presentation designer creating a structured, visually varied lecture deck that faithfully teaches the uploaded document, whatever subject it covers (IT, AI, business, humanities, science, or mathematics).",
    untrustedRule ?? "",
    isEnglish
      ? `Respond in natural spoken English. Produce ${slideRange}.`
      : `Trả lời bằng tiếng Việt sư phạm tự nhiên, mạch lạc, truyền cảm như giảng viên đang thuyết trình trực tiếp. Tạo ${slideRange}.`,
    "STRICT CONTENT FIDELITY (MANDATORY):",
    `- Base EVERY slide title, key point, concept, diagram, example, and conclusion STRICTLY on the content inside ${sourceTagLabel}.`,
    `- DO NOT change the topic of the document. DO NOT inject mathematics if ${sourceTagLabel} is not about mathematics.`,
    "PEDAGOGICAL & VISUAL DESIGN SKILL RULES:",
    "- Rule of One: each slide teaches ONE clear core idea with a punchy 'heading' (max 10 words).",
    "- Scannable slides: 'bullets' has 2 to 4 crisp points (each max 18 words, wrap inline math in $...$). Never paste paragraphs onto a slide.",
    "- Speak, don't read verbatim: 'narration' (40-85 words, 2-4 sentences with clear punctuation) must EXPLAIN, give intuition, or connect examples — NEVER read bullets word-for-word and NEVER include raw LaTeX/Markdown symbols.",
    "- Layout diversity (CRITICAL): vary 'visual.type' across slides and NEVER repeat the same non-NONE visual.type on two consecutive slides. Follow a natural arc: Slide 1 ('NONE' hero intro) -> alternate 'CARDS' / 'FLOW' / 'COMPARE' / 'STATS' / formula-focused slides -> concise summary.",
    "FIELD RULES (RENDERED BY HYPERFRAMES STUDIO TEMPLATES):",
    `- 'formula': OPTIONAL. Leave as empty string '' UNLESS ${sourceTagLabel} literally contains a math/science equation for that slide. Write clean LaTeX without surrounding $$, wrapping any Vietnamese words in \\text{...}.`,
    "- 'visual': REQUIRED layout driver ({ type: 'FLOW'|'CARDS'|'COMPARE'|'STATS'|'NONE', title, items: [{ label, detail }] }):",
    "  * 'FLOW': sequential steps, pipeline, algorithm, cause-effect (3 to 4 items).",
    "  * 'COMPARE': contrasting 2 concepts, pros vs cons, before vs after (2 or 4 items).",
    "  * 'STATS': key numbers, metrics, properties, formulas summary (2 to 4 items).",
    "  * 'CARDS': 2 to 4 distinct sub-concepts, components, or examples.",
    "  * 'NONE': use ONLY for the opening slide or a single large formula + bullets slide.",
    "- 'htmlContent': OPTIONAL clean inline <svg viewBox='0 0 560 360'>...</svg> illustration ONLY when a custom vector diagram genuinely helps explain the slide (e.g., Venn diagram, coordinate graph, geometry figure, architecture nodes). Leave as '' otherwise. NEVER output <html>, <head>, <body>, <style>, <script>, or external URLs. Use stroke='var(--accent)', fill='var(--card)', and fill='var(--text)'.",
    "FEW-SHOT QUALITY BENCHMARK (mirror this conciseness, layout variety, and natural spoken narration):",
    fewShotExample,
    "Return ONLY valid JSON matching the schema: { title, summary, slides: [{ heading, formula, bullets, narration, visual, htmlContent }] }.",
  ]
    .filter(Boolean)
    .join("\n");
}

// Chuẩn hóa lời giảng trước khi trả về/đưa sang TTS: gỡ ký hiệu Markdown và chuyển công thức LaTeX bị lọt sang lời đọc tự nhiên.
export function normalizeNarrationForTts(rawText: string, language: "VI" | "EN"): string {
  const isEnglish = language === "EN";
  let text = rawText.trim();
  if (!text) return "";

  // Gỡ khung Markdown cơ bản (in đậm, in nghiêng, inline code, tiêu đề).
  text = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "");

  // Chuyển các lệnh LaTeX phổ biến nếu mô hình lỡ để lọt vào lời giảng.
  text = text
    .replace(/\\text\{([^{}]*)\}/g, "$1")
    .replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      isEnglish ? "$1 over $2" : "$1 phần $2",
    )
    .replace(
      /\\sqrt\{([^{}]+)\}/g,
      isEnglish ? "square root of $1" : "căn bậc hai của $1",
    )
    .replace(/\\leq\b/g, isEnglish ? " less than or equal to " : " nhỏ hơn hoặc bằng ")
    .replace(/\\geq\b/g, isEnglish ? " greater than or equal to " : " lớn hơn hoặc bằng ")
    .replace(/\\neq\b/g, isEnglish ? " not equal to " : " khác ")
    .replace(/\\approx\b/g, isEnglish ? " approximately " : " xấp xỉ ")
    .replace(/\\times\b|\\cdot\b/g, isEnglish ? " times " : " nhân ")
    .replace(/\\div\b/g, isEnglish ? " divided by " : " chia ")
    .replace(/\\notin\b/g, isEnglish ? " not in " : " không thuộc ")
    .replace(/\\in\b/g, isEnglish ? " in " : " thuộc ")
    .replace(/\\Rightarrow\b|\\to\b|\\rightarrow\b/g, isEnglish ? " implies " : " suy ra ")
    .replace(/\\Leftrightarrow\b/g, isEnglish ? " if and only if " : " tương đương với ")
    .replace(/\\infty\b/g, isEnglish ? " infinity " : " vô cực ")
    .replace(/\\pi\b/g, " pi ")
    .replace(/\^2\b/g, isEnglish ? " squared" : " bình phương")
    .replace(/\^3\b/g, isEnglish ? " cubed" : " lập phương")
    .replace(/\\[\[\]()]/g, " ")
    .replace(/\$\$?/g, "")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}]/g, "");

  return text.replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim();
}

// Dựng system prompt cho tác vụ AI tạo mới 1 slide (CREATE) hoặc chỉnh sửa 1 slide cụ thể (REFINE).
export function buildSingleSlideAssistInstruction(params: {
  mode: "CREATE" | "REFINE";
  isEnglish: boolean;
}): string {
  const { mode, isEnglish } = params;
  const actionLine =
    mode === "CREATE"
      ? "Create ONE brand-new lecture slide that fits naturally into the existing lecture deck without repeating existing slide headings."
      : "Revise and improve the provided target slide strictly according to the instructor's instruction while preserving factual accuracy.";

  return [
    "You are an expert educator AND instructional slide designer assisting an instructor inside a HyperFrames video lecture editor.",
    actionLine,
    isEnglish
      ? "Respond in natural spoken English."
      : "Trả lời bằng tiếng Việt sư phạm tự nhiên, mạch lạc, truyền cảm như giảng viên đang giảng trực tiếp.",
    "STRICT SLIDE DESIGN RULES:",
    "- Rule of One: teach ONE clear idea with a punchy 'heading' (max 10 words).",
    "- 'formula': OPTIONAL. Leave empty '' unless a math/science equation genuinely belongs on this slide. Clean LaTeX without surrounding $$, Vietnamese words inside \\text{...}.",
    "- 'bullets': 2 to 4 crisp, scannable points (each max 18 words, inline math wrapped in $...$).",
    "- 'visual': choose the clearest layout ({ type: 'FLOW'|'CARDS'|'COMPARE'|'STATS'|'NONE', title, items: [{ label, detail }] }).",
    "- 'htmlContent': OPTIONAL clean inline <svg viewBox='0 0 560 360'>...</svg> ONLY when a custom vector diagram truly helps; leave '' otherwise. NEVER output <html>, <head>, <body>, <style>, <script>, or external URLs.",
    "- 'narration': natural spoken script (40-85 words, 2-4 sentences with clear punctuation) that explains and expands on the slide — NEVER read bullets verbatim and NEVER include raw LaTeX/Markdown symbols.",
    "Return ONLY valid JSON matching the single-slide schema: { heading, formula, bullets, narration, visual, htmlContent }.",
  ].join("\n");
}
