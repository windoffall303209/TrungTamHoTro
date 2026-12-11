import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssignmentAiGrading } from "../../../../src/features/academic/assignment-ai-grading";
import type { Assignment, AssignmentSubmission } from "@/lib/learning-types";

const api = vi.fn();
const onUse = vi.fn();
const onApplyScores = vi.fn();
const onApplyFeedback = vi.fn();
const onApplyCriterion = vi.fn();

vi.mock("@/lib/api-client", () => ({
  apiRequest: (...args: unknown[]) => api(...args),
}));
vi.mock("@/providers/app-provider", () => ({
  useApp: () => ({
    session: {
      user: { id: "teacher" },
      roleCode: "INSTRUCTOR",
      permissions: ["exam:manage"],
    },
  }),
}));

const assignment = {
  id: "assignment",
  version: 3,
  maxScore: 5,
  rubric: [
    {
      id: "r1",
      title: "Accuracy",
      description: "Correct layer",
      maxPoints: 5,
    },
  ],
} as Assignment;

const submission = {
  id: "submission",
  revision: 2,
  content: "HTTP is an application-layer protocol.",
  attachments: [],
} as unknown as AssignmentSubmission;

const result = {
  insufficientEvidence: false,
  feedback: "Good explanation",
  suggestedTotal: 4.5,
  requiresHumanReview: true as const,
  model: "admin-model",
  submissionRevision: 2,
  assignmentVersion: 3,
  criteria: [
    {
      criterionId: "r1",
      suggestedPoints: 4.5,
      reasoning: "The correct layer is identified.",
      evidence: [submission.content],
    },
  ],
};

const txt = {
  id: "file",
  originalName: "answer.txt",
  mimeType: "text/plain",
  sizeBytes: 100,
  createdAt: "2026-09-08",
  canPreview: false,
};
const pdf = {
  ...txt,
  originalName: "answer.pdf",
  mimeType: "application/pdf",
  sizeBytes: 1024,
};
const docx = {
  ...txt,
  originalName: "answer.docx",
  mimeType:
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  sizeBytes: 2048,
};
const source = {
  attachmentId: "file",
  name: "answer.txt",
  checksum: `sha256:${"a".repeat(64)}`,
  text: submission.content,
};

describe("instructor AI grading review", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // Mở khung gợi ý chấm AI đang thu gọn mặc định (sẽ tự gọi GET kiểm tra cache, không gọi POST).
  function expandAiPanel() {
    fireEvent.click(screen.getByRole("button", { name: /Gợi ý chấm AI/ }));
  }

  it("thu gọn mặc định không tự gọi API; bấm mở tự kiểm tra cache 1 chạm, hiện kết quả và không lộ tên model", async () => {
    api.mockResolvedValueOnce({ state: "READY", result });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
      />,
    );

    const toggle = screen.getByRole("button", { name: /Gợi ý chấm AI/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(api).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText(result.feedback)).toBeInTheDocument();
    expect(screen.queryByText(result.model)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Model$/i)).not.toBeInTheDocument();
    expect(api).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0]?.[1]).not.toHaveProperty("method");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(result.feedback)).not.toBeInTheDocument();
  });

  it("áp dụng trực tiếp 1 chạm khi biểu mẫu trống và hỗ trợ áp từng phần (Chỉ điểm / Chỉ nhận xét / từng tiêu chí)", async () => {
    api.mockResolvedValueOnce({
      state: "READY",
      result: { ...result, sources: [source] },
    });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{ ...submission, content: "", attachments: [txt] }}
        onUse={onUse}
        onApplyScores={onApplyScores}
        onApplyFeedback={onApplyFeedback}
        onApplyCriterion={onApplyCriterion}
        hasExistingDraft={false}
      />,
    );

    expandAiPanel();
    expect(await screen.findByText(result.feedback)).toBeInTheDocument();
    expect(screen.getByText(/Nguồn dùng để chấm/)).toBeInTheDocument();
    expect(screen.getByText(source.text, { selector: "p" })).toHaveAttribute(
      "translate",
      "no",
    );
    expect(screen.getByText(/Bản văn bản đã được máy chủ đối chiếu/)).toBeInTheDocument();
    expect(screen.queryByText(/OCR chưa được xác minh độc lập/)).not.toBeInTheDocument();
    expect(onUse).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Áp dụng điểm & nhận xét" }),
    );
    expect(onUse).toHaveBeenCalledExactlyOnceWith({ r1: 4.5 }, result.feedback);
    expect(screen.getByRole("status")).toHaveTextContent("chưa lưu điểm");

    fireEvent.click(screen.getByRole("button", { name: "Chỉ điểm" }));
    expect(onApplyScores).toHaveBeenCalledExactlyOnceWith({ r1: 4.5 });

    fireEvent.click(screen.getByRole("button", { name: "Chỉ nhận xét" }));
    expect(onApplyFeedback).toHaveBeenCalledExactlyOnceWith(result.feedback);

    fireEvent.click(screen.getByRole("button", { name: "Áp điểm" }));
    expect(onApplyCriterion).toHaveBeenCalledExactlyOnceWith("r1", 4.5);
  });

  it("hỏi xác nhận ghi đè khi biểu mẫu đã có dữ liệu nhập tay trước đó", async () => {
    api.mockResolvedValueOnce({ state: "READY", result });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
        hasExistingDraft={true}
      />,
    );

    expandAiPanel();
    await screen.findByText(result.feedback);

    fireEvent.click(
      screen.getByRole("button", { name: "Áp dụng điểm & nhận xét" }),
    );
    expect(onUse).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Biểu mẫu đang có dữ liệu đã nhập",
    );

    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onUse).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Áp dụng điểm & nhận xét" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận ghi đè" }));
    expect(onUse).toHaveBeenCalledExactlyOnceWith({ r1: 4.5 }, result.feedback);
  });

  it.each([
    undefined,
    [],
    [source, source],
    [{ ...source, attachmentId: "other" }],
    [{ ...source, checksum: "missing" }],
    [{ ...source, name: "different.txt" }],
    [{ ...source, text: "not the quoted answer" }],
  ])(
    "rejects missing, mismatched or duplicate TXT sources %#",
    async (sources) => {
      api.mockResolvedValueOnce({ state: "READY", result: { ...result, sources } });
      render(
        <AssignmentAiGrading
          assignment={assignment}
          submission={{ ...submission, content: "", attachments: [txt] }}
          onUse={onUse}
        />,
      );
      expandAiPanel();
      expect(await screen.findByRole("alert")).toHaveTextContent("không khớp");
      expect(
        screen.queryByRole("button", { name: "Áp dụng điểm & nhận xét" }),
      ).not.toBeInTheDocument();
      expect(onUse).not.toHaveBeenCalled();
    },
  );

  it("requires both inline content and TXT sources, including for insufficient-evidence results", async () => {
    api.mockResolvedValueOnce({
      state: "READY",
      result: { ...result, insufficientEvidence: true, sources: [source] },
    });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{ ...submission, attachments: [txt] }}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    expect(await screen.findByRole("alert")).toHaveTextContent("không khớp");
  });

  it("creates a TXT suggestion in 1 click after NOT_REQUESTED without uploading source text or choosing a model", async () => {
    api
      .mockResolvedValueOnce({ state: "NOT_REQUESTED" })
      .mockResolvedValueOnce({ ...result, sources: [source] });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{
          ...submission,
          content: "",
          attachments: [{ ...txt, sizeBytes: 80000 }],
        }}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    fireEvent.click(
      await screen.findByRole("button", { name: "Tạo gợi ý chấm AI" }),
    );
    expect(await screen.findByText(/Nguồn dùng để chấm/)).toBeInTheDocument();
    expect(api).toHaveBeenCalledTimes(2);
    expect(api).toHaveBeenLastCalledWith(
      "/instructor/assignment-submissions/submission/ai-suggestion",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ expectedSubmissionRevision: 2, language: "VI" }),
      }),
    );
    expect(onUse).not.toHaveBeenCalled();
  });

  it("creates a PDF suggestion only after status inspection and surfaces OCR notice", async () => {
    const pdfSource = {
      ...source,
      name: pdf.originalName,
      text: "Text transcribed from the submitted PDF.",
    };
    api
      .mockResolvedValueOnce({ state: "NOT_REQUESTED" })
      .mockResolvedValueOnce({
        ...result,
        criteria: [{ ...result.criteria[0], evidence: [pdfSource.text] }],
        sources: [pdfSource],
      });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{ ...submission, content: "", attachments: [pdf] }}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    expect(
      await screen.findByRole("button", { name: "Tạo gợi ý chấm AI" }),
    ).toBeEnabled();
    expect(api).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Tạo gợi ý chấm AI" }));
    expect((await screen.findAllByText(pdfSource.text))[0]).toHaveAttribute(
      "translate",
      "no",
    );
    expect(screen.getByText(/OCR chưa được xác minh độc lập/)).toBeInTheDocument();
    expect(api).toHaveBeenLastCalledWith(
      "/instructor/assignment-submissions/submission/ai-suggestion",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ expectedSubmissionRevision: 2, language: "VI" }),
      }),
    );
    expect(onUse).not.toHaveBeenCalled();
  });

  it("creates a DOCX suggestion with local-extraction guidance and no OCR warning", async () => {
    const docxSource = {
      ...source,
      name: docx.originalName,
      text: "Text extracted locally from the submitted DOCX.",
    };
    api
      .mockResolvedValueOnce({ state: "NOT_REQUESTED" })
      .mockResolvedValueOnce({
        ...result,
        criteria: [{ ...result.criteria[0], evidence: [docxSource.text] }],
        sources: [docxSource],
      });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{ ...submission, content: "", attachments: [docx] }}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    fireEvent.click(
      await screen.findByRole("button", { name: "Tạo gợi ý chấm AI" }),
    );
    expect((await screen.findAllByText(docxSource.text))[0]).toHaveAttribute(
      "translate",
      "no",
    );
    expect(
      screen.getByText(/Văn bản DOCX là bản trích xuất cục bộ/),
    ).toBeInTheDocument();
  });

  it.each([
    [{ ...pdf, sizeBytes: 12 * 1024 * 1024 + 1 }, "vượt mức tối đa 12 MB"],
    [{ ...docx, sizeBytes: 12 * 1024 * 1024 + 1 }, "vượt mức tối đa 12 MB"],
    [
      { ...pdf, mimeType: "application/msword", originalName: "answer.doc" },
      "Word .doc cũ chưa được hỗ trợ",
    ],
    [{ ...txt, sizeBytes: 80001 }, "vượt mức tối đa 80 KB"],
    [{ ...txt, sizeBytes: 0 }, "tệp rỗng"],
    [{ ...txt, mimeType: "application/pdf" }, "định dạng hoặc phần mở rộng"],
  ])(
    "blocks unsupported or oversized attachments and names the exact offending file %#",
    (file, expectedMessage) => {
      render(
        <AssignmentAiGrading
          assignment={assignment}
          submission={{ ...submission, attachments: [txt, file] }}
          onUse={onUse}
        />,
      );
      expandAiPanel();
      expect(
        screen.queryByRole("button", { name: "Tạo gợi ý chấm AI" }),
      ).not.toBeInTheDocument();
      expect(screen.getByText(new RegExp(expectedMessage))).toBeInTheDocument();
      expect(api).not.toHaveBeenCalled();
    },
  );

  it("shows inline and file sources without permitting quotes across their boundary", async () => {
    const inline = {
      attachmentId: null,
      name: "Inline",
      checksum: null,
      text: "Inline answer.",
    };
    api.mockResolvedValueOnce({
      state: "READY",
      result: { ...result, sources: [inline, source] },
    });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{ ...submission, content: inline.text, attachments: [txt] }}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    await screen.findByText(/Nguồn dùng để chấm/);
    expect(screen.getByText("Nội dung nhập trực tiếp")).toBeInTheDocument();
    expect(screen.getByText(inline.text)).toHaveAttribute("translate", "no");

    api.mockResolvedValueOnce({
      state: "READY",
      result: {
        ...result,
        sources: [inline, source],
        criteria: [
          {
            ...result.criteria[0],
            evidence: [`${inline.text}\n\n${source.text}`],
          },
        ],
      },
    });
    // Bấm Kiểm tra trạng thái tải lại trực tiếp (không ẩn mất khung như hành vi cũ).
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra trạng thái" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("không khớp");
    expect(
      screen.queryByRole("button", { name: "Áp dụng điểm & nhận xét" }),
    ).not.toBeInTheDocument();
    expect(onUse).not.toHaveBeenCalled();
  });

  it.each(["GENERATING", "UNCERTAIN"])(
    "never exposes regeneration for %s and allows read-only status refresh",
    async (state) => {
      api.mockResolvedValue({ state });
      render(
        <AssignmentAiGrading
          assignment={assignment}
          submission={submission}
          onUse={onUse}
        />,
      );
      expandAiPanel();
      await screen.findByText(/Yêu cầu đang xử lý hoặc chưa rõ kết quả/);
      expect(
        screen.queryByRole("button", { name: "Tạo gợi ý chấm AI" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Kiểm tra trạng thái" }),
      ).toBeEnabled();
      expect(onUse).not.toHaveBeenCalled();
    },
  );

  it.each([
    { ...result, submissionRevision: 3 },
    { ...result, assignmentVersion: 4 },
    {
      ...result,
      criteria: [{ ...result.criteria[0], evidence: ["invented quote"] }],
    },
  ])("rejects stale or mismatched results", async (value) => {
    api.mockResolvedValue({ state: "READY", result: value });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    expect(await screen.findByRole("alert")).toHaveTextContent("không khớp");
    expect(
      screen.queryByRole("button", { name: "Áp dụng điểm & nhận xét" }),
    ).not.toBeInTheDocument();
    expect(onUse).not.toHaveBeenCalled();
  });

  it("does not allow applying insufficient-evidence results", async () => {
    api.mockResolvedValueOnce({
      state: "READY",
      result: {
        ...result,
        insufficientEvidence: true,
        criteria: [],
        suggestedTotal: null,
      },
    });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    await screen.findByText("Chưa đủ bằng chứng để gợi ý điểm");
    expect(
      screen.queryByRole("button", { name: "Áp dụng điểm & nhận xét" }),
    ).not.toBeInTheDocument();
  });

  it("re-checks cache on language switch, persists open state across submissions, and aborts stale in-flight requests", async () => {
    api.mockResolvedValueOnce({ state: "READY", result });
    const view = render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
        persistOpenKey="test:ai-open"
      />,
    );
    expandAiPanel();
    await screen.findByText(result.feedback);

    let resolve!: (value: unknown) => void;
    api.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.queryByText(result.feedback)).not.toBeInTheDocument();
    const signal = api.mock.lastCall?.[1].signal as AbortSignal;

    api.mockResolvedValueOnce({ state: "NOT_REQUESTED" });
    view.rerender(
      <AssignmentAiGrading
        assignment={assignment}
        submission={{ ...submission, id: "other" }}
        onUse={onUse}
        persistOpenKey="test:ai-open"
      />,
    );
    expect(signal.aborted).toBe(true);
    await act(async () => {
      resolve({ state: "READY", result });
    });
    // Khung AI vẫn giữ trạng thái mở khi chuyển sang bài khác và hiện ngay nút Tạo gợi ý chấm AI.
    expect(
      await screen.findByRole("button", { name: "Tạo gợi ý chấm AI" }),
    ).toBeInTheDocument();
  });

  it("locks duplicate status requests and leaves timeout recovery read-only", async () => {
    vi.useFakeTimers();
    api.mockImplementation(
      (_path: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    expect(api).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "không gửi lại yêu cầu tạo",
    );
    expect(
      screen.queryByRole("button", { name: "Tạo gợi ý chấm AI" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Kiểm tra trạng thái" }),
    ).toBeEnabled();
  });

  it("requires a status read after a paid generation times out", async () => {
    api.mockResolvedValueOnce({ state: "NOT_REQUESTED" });
    render(
      <AssignmentAiGrading
        assignment={assignment}
        submission={submission}
        onUse={onUse}
      />,
    );
    expandAiPanel();
    const create = await screen.findByRole("button", {
      name: "Tạo gợi ý chấm AI",
    });
    vi.useFakeTimers();
    api.mockImplementationOnce(
      (_path: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );
    fireEvent.click(create);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Máy chủ có thể vẫn đang xử lý",
    );
    expect(api).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByRole("button", { name: "Tạo gợi ý chấm AI" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Kiểm tra trạng thái" }),
    ).toBeEnabled();
  });
});
