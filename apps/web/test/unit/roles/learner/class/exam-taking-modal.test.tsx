import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExamTakingModal } from "../../../../../src/features/class-workspace/learner/exam-taking-modal";

const mockApiRequest = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api-client", () => ({ apiRequest: mockApiRequest }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ExamTakingModal instructor preview", () => {
  it.each([
    {
      label: "plain options with prefixed labels",
      options: ["A. First", "B. Second"],
      correctAnswers: ["B. Second"],
      selection: "Second",
    },
    {
      label: "object options with nonsequential keys",
      options: [{ key: "Z", text: "First", value: "first" }, { key: "K", text: "Second", value: "second" }],
      correctAnswers: ["second"],
      selection: "Second",
    },
    {
      label: "object options with answer key",
      options: [{ key: "Z", text: "First", value: "first" }, { key: "K", text: "Second", value: "second" }],
      correctAnswers: ["K"],
      selection: "Second",
    },
  ])("scores $label correctly", async ({ options, correctAnswers, selection }) => {
    mockApiRequest.mockResolvedValueOnce([{
      id: "question-1",
      content: "Choose the correct option",
      options,
      correctAnswers,
    }]);
    const onSubmitted = vi.fn();
    const { container } = render(
      <ExamTakingModal
        open
        exam={{ id: "exam-1", title: "Preview", durationMinutes: 15, totalScore: 10 }}
        isInstructorPreview
        onClose={vi.fn()}
        onSubmitted={onSubmitted}
      />,
    );

    expect(container.firstElementChild?.className).toContain("w-screen");
    expect(container.firstElementChild?.className).toContain("h-dvh");
    fireEvent.click(await screen.findByText(selection));
    expect(screen.queryByRole("button", { name: "Bắt đầu làm thử" })).not.toBeInTheDocument();
    expect(screen.queryByText(/lưu lịch sử/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Nộp bài$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài ngay" }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith({ score: 10, total: 10 }));
    expect(screen.queryByText(/lưu lịch sử/i)).not.toBeInTheDocument();
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  it("renders LaTeX expressions with KaTeX in taking and result review views", async () => {
    mockApiRequest.mockResolvedValueOnce([{
      id: "q-math",
      content: "Rút gọn phân số $\\frac{16}{24}$ ta được phân số tối giản là:",
      options: ["$\\frac{2}{3}$", "$\\frac{8}{12}$"],
      correctAnswers: ["$\\frac{2}{3}$"],
      explanation: "Chia cả tử và mẫu cho $8$ thu được $\\frac{2}{3}$.",
    }]);

    const { container } = render(
      <ExamTakingModal
        open
        exam={{ id: "exam-math", title: "Toán", durationMinutes: 15, totalScore: 10 }}
        isInstructorPreview
        onClose={vi.fn()}
      />,
    );

    await screen.findByText(/Rút gọn phân số/, {}, { timeout: 5000 });
    expect(container.querySelectorAll(".katex").length).toBeGreaterThanOrEqual(3);
    expect(container.querySelector(".katex-mathml annotation")?.textContent).toContain("\\frac{16}{24}");
    expect(screen.queryByText(/\$\\frac\{16\}\{24\}\$/)).not.toBeInTheDocument();

    const firstOptionBadge = screen.getByText("A");
    fireEvent.click(firstOptionBadge);
    fireEvent.click(screen.getByRole("button", { name: /^Nộp bài$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài ngay" }));

    expect(await screen.findByText("Đã nộp bài")).toBeVisible();
    expect(container.querySelectorAll(".katex").length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByText(/\$\\frac\{16\}\{24\}\$/)).not.toBeInTheDocument();
  });

  it("cho phép giảng viên dùng đầy đủ hỏi đáp AI dẫn dắt ở chế độ Làm thử mà không gọi endpoint học viên", async () => {
    mockApiRequest.mockImplementation((path: string, init?: { method?: string; body?: string; roleCode?: string }) => {
      if (path === "/instructor/exams/exam-preview-tutor/preview") {
        return Promise.resolve([
          {
            id: "q-prev-1",
            type: "SINGLE_CHOICE",
            content: "Tìm tập xác định của hàm số $y = \\frac{1}{x - 2}$.",
            options: ["$x \\neq 2$", "$x > 2$"],
            correctAnswers: ["$x \\neq 2$"],
          },
        ]);
      }
      if (path === "/instructor/exams/exam-preview-tutor/ai-tutor") {
        return Promise.resolve({
          enabled: true,
          presets: [
            {
              key: "FIRST_STEP",
              label: "Gợi ý bước đầu tiên",
              prompt: "Em chưa biết bắt đầu từ đâu, hãy gợi ý cho em bước phân tích đầu tiên để làm câu này.",
            },
          ],
          quota: {
            maxPerQuestion: 3,
            maxPerExam: 10,
            examUsed: 0,
            examRemaining: 10,
            questionUsedById: {},
          },
          threads: {},
        });
      }
      if (path === "/instructor/exams/exam-preview-tutor/questions/q-prev-1/ai-tutor" && init?.method === "POST") {
        expect(init.roleCode).toBe("INSTRUCTOR");
        return Promise.resolve({
          turn: {
            id: "preview-turn-1",
            questionId: "q-prev-1",
            presetKey: "FIRST_STEP",
            userPrompt: "Em chưa biết bắt đầu từ đâu, hãy gợi ý cho em bước phân tích đầu tiên để làm câu này.",
            aiReply: "Biểu thức phân thức xác định khi mẫu số thỏa mãn điều kiện gì nhỉ?",
            fromCache: true,
            createdAt: new Date().toISOString(),
          },
          quota: {
            maxPerQuestion: 3,
            maxPerExam: 10,
            examUsed: 1,
            examRemaining: 9,
            questionUsedById: { "q-prev-1": 1 },
          },
        });
      }
      return Promise.resolve({});
    });

    render(
      <ExamTakingModal
        open
        exam={{
          id: "exam-preview-tutor",
          title: "Đề làm thử có AI",
          durationMinutes: 20,
          totalScore: 10,
          aiTutorEnabled: true,
        }}
        isInstructorPreview
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findByText(/Gia sư AI dẫn dắt · Câu 1/)).toBeInTheDocument();
    expect(screen.getAllByText("Làm thử").length).toBeGreaterThanOrEqual(2);
    const presetButton = await screen.findByRole("button", { name: /Gợi ý bước đầu tiên/ });
    expect(presetButton).not.toBeDisabled();
    fireEvent.click(presetButton);

    expect(
      await screen.findByText(/Biểu thức phân thức xác định khi mẫu số thỏa mãn điều kiện gì nhỉ\?/),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Câu này: 2\/3/)).toBeInTheDocument();
    expect(
      mockApiRequest.mock.calls.some(([url]) => typeof url === "string" && url.includes("/learner/")),
    ).toBe(false);
  });
});

describe("ExamTakingModal learner attempt lifecycle", () => {
  it("không tạo lượt thi khi chỉ mở modal rồi Hủy; chỉ tạo sau khi bấm Bắt đầu làm bài", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/learner/exams/exam-2/attempts") return Promise.resolve({ id: "attempt-1", startedAt: new Date().toISOString(), serverTime: new Date().toISOString(), answers: {} });
      if (path === "/learner/exams/exam-2/questions") return Promise.resolve([{ id: "q-1", type: "ESSAY", content: "Trình bày khái niệm REST", options: [], correctAnswers: [] }]);
      return Promise.resolve({});
    });
    const onClose = vi.fn();
    const exam = { id: "exam-2", title: "Kiểm tra", durationMinutes: 15, totalScore: 10, totalQuestions: 1, remainingAttempts: 1 };
    const { rerender } = render(<ExamTakingModal open exam={exam} onClose={onClose} />);
    expect(await screen.findByText("Xác nhận bắt đầu làm bài")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(onClose).toHaveBeenCalled();
    expect(mockApiRequest).not.toHaveBeenCalled();

    rerender(<ExamTakingModal open exam={exam} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu làm bài" }));
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalledWith("/learner/exams/exam-2/attempts", { method: "POST" }));
    expect(await screen.findByText("Trình bày khái niệm REST")).toBeInTheDocument();
    expect(screen.queryByText(/Gia sư AI dẫn dắt/)).not.toBeInTheDocument();
    expect(mockApiRequest).not.toHaveBeenCalledWith(expect.stringContaining("/ai-tutor"));
  });

  it("tách biệt khung chat gia sư AI theo từng câu, hỗ trợ câu hỏi mẫu có cache và cập nhật quota 2 tầng", async () => {
    mockApiRequest.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === "/learner/exams/exam-tutor/attempts") {
        return Promise.resolve({
          id: "attempt-tutor-1",
          startedAt: new Date().toISOString(),
          serverTime: new Date().toISOString(),
          answers: {},
        });
      }
      if (path === "/learner/exams/exam-tutor/questions") {
        return Promise.resolve([
          { id: "q-1", type: "SINGLE_CHOICE", content: "Giải phương trình bậc hai", options: ["x = 1", "x = 2"], correctAnswers: [] },
          { id: "q-2", type: "ESSAY", content: "Phân tích độ phức tạp thuật toán", options: [], correctAnswers: [] },
        ]);
      }
      if (path === "/learner/exam-attempts/attempt-tutor-1/ai-tutor") {
        return Promise.resolve({
          enabled: true,
          presets: [
            {
              key: "FIRST_STEP",
              label: "Gợi ý bước đầu tiên",
              prompt: "Em chưa biết bắt đầu từ đâu, hãy gợi ý cho em bước phân tích đầu tiên để làm câu này.",
            },
          ],
          quota: {
            maxPerQuestion: 2,
            maxPerExam: 5,
            examUsed: 0,
            examRemaining: 5,
            questionUsedById: {},
          },
          threads: {},
        });
      }
      if (path === "/learner/exam-attempts/attempt-tutor-1/questions/q-1/ai-tutor" && init?.method === "POST") {
        const parsed = JSON.parse(init.body ?? "{}") as { presetKey?: string; message?: string };
        return Promise.resolve({
          turn: {
            id: "turn-q1-1",
            questionId: "q-1",
            presetKey: parsed.presetKey ?? null,
            userPrompt: parsed.presetKey
              ? "Em chưa biết bắt đầu từ đâu, hãy gợi ý cho em bước phân tích đầu tiên để làm câu này."
              : (parsed.message ?? ""),
            aiReply: "Trước hết hãy tính biệt thức $\\Delta = b^2 - 4ac$ rồi xét dấu của nó nhé?",
            fromCache: true,
            createdAt: new Date().toISOString(),
          },
          quota: {
            maxPerQuestion: 2,
            maxPerExam: 5,
            examUsed: 1,
            examRemaining: 4,
            questionUsedById: { "q-1": 1 },
          },
        });
      }
      return Promise.resolve({});
    });

    const exam = {
      id: "exam-tutor",
      title: "Đề có gia sư AI",
      durationMinutes: 30,
      totalScore: 10,
      totalQuestions: 2,
      remainingAttempts: 1,
      aiTutorEnabled: true,
    };

    const { container } = render(<ExamTakingModal open exam={exam} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu làm bài" }));

    expect(await screen.findByText(/Gia sư AI dẫn dắt · Câu 1/)).toBeInTheDocument();
    expect(await screen.findByText(/Câu này: 2\/2/)).toBeInTheDocument();
    expect(screen.getByText(/Toàn đề: 5\/5/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Gợi ý bước đầu tiên/ }));

    expect(await screen.findByText(/Gợi ý tức thì/)).toBeInTheDocument();
    expect(container.querySelector(".katex-mathml annotation")?.textContent).toContain("\\Delta = b^2 - 4ac");
    expect(await screen.findByText(/Câu này: 1\/2/)).toBeInTheDocument();
    expect(screen.getByText(/Toàn đề: 4\/5/)).toBeInTheDocument();

    // Chuyển sang Câu 2: khung chat của Câu 2 độc lập hoàn toàn, hạn mức câu là 2/2 nhưng toàn đề còn 4/5.
    fireEvent.click(screen.getByRole("button", { name: "Câu tiếp theo" }));
    expect(await screen.findByText(/Gia sư AI dẫn dắt · Câu 2/)).toBeInTheDocument();
    expect(screen.queryByText(/Gợi ý tức thì/)).not.toBeInTheDocument();
    expect(await screen.findByText(/Câu này: 2\/2/)).toBeInTheDocument();
    expect(screen.getByText(/Toàn đề: 4\/5/)).toBeInTheDocument();

    // Quay lại Câu 1: lịch sử dẫn dắt của Câu 1 vẫn giữ nguyên.
    fireEvent.click(screen.getByRole("button", { name: "Câu trước" }));
    expect(await screen.findByText(/Gợi ý tức thì/)).toBeInTheDocument();
  });

  it("ẩn bảng đối soát đáp án khi showAnswersAfterSubmit tắt và hiển thị đầy đủ khi giảng viên bật cho phép xem đáp án", async () => {
    mockApiRequest.mockImplementation((path: string, init?: { method?: string }) => {
      if (path === "/learner/exams/exam-hide-ans/attempts") {
        return Promise.resolve({
          id: "attempt-hide-1",
          startedAt: new Date().toISOString(),
          serverTime: new Date().toISOString(),
          answers: {},
        });
      }
      if (path === "/learner/exams/exam-hide-ans/questions") {
        return Promise.resolve([
          { id: "q-1", type: "SINGLE_CHOICE", content: "2 + 2 bằng mấy?", options: ["3", "4"], correctAnswers: [] },
        ]);
      }
      if (path === "/learner/exam-attempts/attempt-hide-1/submit" && init?.method === "POST") {
        return Promise.resolve({ status: "GRADED", score: 10 });
      }
      if (path === "/learner/exams/exam-show-ans/attempts") {
        return Promise.resolve({
          id: "attempt-show-1",
          startedAt: new Date().toISOString(),
          serverTime: new Date().toISOString(),
          answers: {},
        });
      }
      if (path === "/learner/exams/exam-show-ans/questions") {
        return Promise.resolve([
          { id: "q-1", type: "SINGLE_CHOICE", content: "2 + 2 bằng mấy?", options: ["3", "4"], correctAnswers: [] },
          { id: "q-2", type: "SINGLE_CHOICE", content: "5 + 5 bằng mấy?", options: ["9", "10"], correctAnswers: [] },
        ]);
      }
      if (path === "/learner/exam-attempts/attempt-show-1/submit" && init?.method === "POST") {
        return Promise.resolve({ status: "GRADED", score: 5 });
      }
      if (path === "/learner/attempts/attempt-show-1/result") {
        return Promise.resolve({
          attempt: { id: "attempt-show-1", examId: "exam-show-ans", learnerId: "u1", answers: {}, status: "GRADED", startedAt: new Date().toISOString(), score: 5 },
          exam: { id: "exam-show-ans", title: "Đề mở đáp án", totalScore: 10, closeAt: new Date(Date.now() + 60_000).toISOString(), showAnswersAfterSubmit: true },
          answerBreakdown: [
            { questionId: "q-1", content: "2 + 2 bằng mấy?", submittedAnswers: ["4"], awardedScore: 5, maxScore: 5, options: ["3", "4"], correctAnswers: ["4"] },
            { questionId: "q-2", content: "5 + 5 bằng mấy?", submittedAnswers: ["9"], awardedScore: 0, maxScore: 5, options: ["9", "10"], correctAnswers: ["10"] },
          ],
        });
      }
      return Promise.resolve({});
    });

    // 1. Khi showAnswersAfterSubmit = false (mặc định): không lộ đúng/sai từng câu sau khi nộp
    const { unmount } = render(
      <ExamTakingModal
        open
        exam={{ id: "exam-hide-ans", title: "Đề ẩn đáp án", durationMinutes: 15, totalScore: 10, showAnswersAfterSubmit: false }}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu làm bài" }));
    fireEvent.click(await screen.findByText("4"));
    fireEvent.click(screen.getByRole("button", { name: /^Nộp bài$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài ngay" }));

    expect(await screen.findByText("Đã nộp bài")).toBeInTheDocument();
    expect(screen.queryByText("Rà soát chi tiết bài làm")).not.toBeInTheDocument();
    expect(screen.getByText(/Giáo viên đang tắt chế độ xem đáp án chi tiết sau khi nộp bài/)).toBeInTheDocument();
    unmount();

    // 2. Khi showAnswersAfterSubmit = true: hiển thị rà soát đúng/sai và đáp án đúng ngay sau khi nộp
    render(
      <ExamTakingModal
        open
        exam={{ id: "exam-show-ans", title: "Đề mở đáp án", durationMinutes: 15, totalScore: 10, showAnswersAfterSubmit: true }}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu làm bài" }));
    fireEvent.click(await screen.findByText("4"));
    fireEvent.click(screen.getByRole("button", { name: "Câu tiếp theo" }));
    fireEvent.click(await screen.findByText("9"));
    fireEvent.click(screen.getByRole("button", { name: /^Nộp bài$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài ngay" }));

    expect(await screen.findByText("Rà soát chi tiết bài làm")).toBeInTheDocument();
    expect(screen.getByText("Câu đúng (1)")).toBeInTheDocument();
    expect(screen.getByText("Câu sai / Bỏ trống (1)")).toBeInTheDocument();
  });

  it("gửi mảng rỗng cho câu đã xóa trắng khi nộp bài và hủy timer lưu tự luận đang chờ (BUG-004)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const submittedPayloads: Array<{ answers?: Array<{ questionId: string; answers: string[] }> }> = [];
    mockApiRequest.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === "/learner/exams/exam-clear/attempts") {
        return Promise.resolve({
          id: "attempt-clear-1",
          startedAt: new Date().toISOString(),
          serverTime: new Date().toISOString(),
          answers: { "q-essay": ["Nội dung cũ đã lưu"] },
        });
      }
      if (path === "/learner/exams/exam-clear/questions") {
        return Promise.resolve([
          { id: "q-essay", type: "ESSAY", content: "Viết đoạn phân tích", options: [], correctAnswers: [] },
        ]);
      }
      if (path === "/learner/exam-attempts/attempt-clear-1/submit" && init?.method === "POST") {
        submittedPayloads.push(
          JSON.parse(init.body ?? "{}") as {
            answers?: Array<{ questionId: string; answers: string[] }>;
          },
        );
        return Promise.resolve({ status: "SUBMITTED" });
      }
      return Promise.resolve({});
    });

    try {
      render(
        <ExamTakingModal
          open
          exam={{ id: "exam-clear", title: "Đề tự luận", durationMinutes: 15, totalScore: 10 }}
          onClose={vi.fn()}
        />,
      );
      fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu làm bài" }));
      const textarea = (await screen.findByPlaceholderText(/Gõ nội dung câu trả lời/)) as HTMLTextAreaElement;
      expect(textarea.value).toBe("Nội dung cũ đã lưu");

      // Xóa trắng nội dung và nộp ngay trước khi timer debounce 1,5s kịp bắn PATCH.
      fireEvent.change(textarea, { target: { value: "" } });
      fireEvent.click(screen.getByRole("button", { name: /^Nộp bài$/ }));
      fireEvent.click(screen.getByRole("button", { name: "Nộp bài ngay" }));

      expect(await screen.findByText("Đã nộp bài")).toBeInTheDocument();
      expect(submittedPayloads[0]?.answers).toEqual([{ questionId: "q-essay", answers: [] }]);

      const patchCallsBefore = mockApiRequest.mock.calls.filter(
        ([url, init]) => url === "/learner/exam-attempts/attempt-clear-1/answers" && init?.method === "PATCH",
      ).length;
      await vi.advanceTimersByTimeAsync(2000);
      const patchCallsAfter = mockApiRequest.mock.calls.filter(
        ([url, init]) => url === "/learner/exam-attempts/attempt-clear-1/answers" && init?.method === "PATCH",
      ).length;
      expect(patchCallsAfter).toBe(patchCallsBefore);
    } finally {
      vi.useRealTimers();
    }
  });

  it("cập nhật đúng thời lượng làm thử ngay ở lần mở đầu tiên và khi đổi sang đề khác", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path.endsWith("/preview")) {
        return Promise.resolve([
          {
            id: "q-trial-1",
            type: "SINGLE_CHOICE",
            content: "2 + 3 = ?",
            options: ["4", "5"],
            correctAnswer: "5",
          },
        ]);
      }
      return Promise.resolve({});
    });

    const onClose = vi.fn();
    // Mô phỏng modal gắn sẵn ở trạng thái đóng giống InstructorClassWorkspace trước khi bấm Làm thử.
    const { rerender } = render(
      <ExamTakingModal open={false} exam={null} isInstructorPreview onClose={onClose} />,
    );

    // Lần 1: mở đề 5 phút phải hiện 05:00 (hoặc 04:59), không bị kẹt mặc định 15:00.
    rerender(
      <ExamTakingModal
        open
        exam={{ id: "exam-5m", title: "Đề 5 phút", durationMinutes: 5, totalScore: 10 }}
        isInstructorPreview
        onClose={onClose}
      />,
    );
    await screen.findByText(/2 \+ 3 = \?/);
    expect(screen.getByText(/Thời gian còn:\s*0(5:00|4:5\d)/)).toBeInTheDocument();

    // Đóng rồi mở sang đề 20 phút khác: lần đầu phải hiện 20:00 (không giữ 05:00 của đề trước).
    rerender(<ExamTakingModal open={false} exam={null} isInstructorPreview onClose={onClose} />);
    rerender(
      <ExamTakingModal
        open
        exam={{ id: "exam-20m", title: "Đề 20 phút", durationMinutes: 20, totalScore: 10 }}
        isInstructorPreview
        onClose={onClose}
      />,
    );
    await screen.findByText(/2 \+ 3 = \?/);
    expect(screen.getByText(/Thời gian còn:\s*(20:00|19:5\d)/)).toBeInTheDocument();

    // Đóng rồi mở lại cùng đề sau khi sửa thời lượng sang 8 phút: phải nhận ngay 08:00.
    rerender(<ExamTakingModal open={false} exam={null} isInstructorPreview onClose={onClose} />);
    rerender(
      <ExamTakingModal
        open
        exam={{ id: "exam-20m", title: "Đề 20 phút", durationMinutes: 8, totalScore: 10 }}
        isInstructorPreview
        onClose={onClose}
      />,
    );
    await screen.findByText(/2 \+ 3 = \?/);
    expect(screen.getByText(/Thời gian còn:\s*0(8:00|7:5\d)/)).toBeInTheDocument();
  });
});
