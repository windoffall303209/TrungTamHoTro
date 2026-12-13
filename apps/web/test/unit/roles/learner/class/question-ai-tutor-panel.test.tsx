import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/providers/i18n-provider";
import type {
  ExamAttemptTutorState,
  ExamTutorAskResult,
} from "@/lib/learning-types";
import { QuestionAiTutorPanel } from "@/features/class-workspace/shared/exam/question-ai-tutor-panel";

const apiRequestMock = vi.fn();

vi.mock("@/lib/api-client", () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
}));

// Bọc khung gia sư AI trong state hội thoại thực tế để kiểm thử chuỗi bấm câu hỏi mẫu đa lượt.
function StatefulTutorHarness({
  initialState,
  isInstructorPreview = false,
}: {
  initialState: ExamAttemptTutorState;
  isInstructorPreview?: boolean;
}) {
  const [state, setState] = useState<ExamAttemptTutorState>(initialState);

  // Đồng bộ lượt trả lời mới và cập nhật hạn mức còn lại giống màn làm bài thật.
  const handleTurnCompleted = (result: ExamTutorAskResult) => {
    setState((prev) => {
      const existing = prev.threads[result.turn.questionId] ?? [];
      const duplicated = existing.some((item) => item.id === result.turn.id);
      return {
        ...prev,
        quota: result.quota,
        threads: {
          ...prev.threads,
          [result.turn.questionId]: duplicated ? existing : [...existing, result.turn],
        },
      };
    });
  };

  return (
    <I18nProvider>
      <QuestionAiTutorPanel
        examId="exam-01"
        attemptId={isInstructorPreview ? null : "attempt-01"}
        questionId="q-01"
        questionNumber={1}
        enabled
        isInstructorPreview={isInstructorPreview}
        tutorState={state}
        onTurnCompleted={handleTurnCompleted}
      />
    </I18nProvider>
  );
}

// Tạo trạng thái khởi tạo chuẩn của khung gia sư AI với 4 câu hỏi mẫu gốc.
function buildInitialTutorState(overrides?: Partial<ExamAttemptTutorState>): ExamAttemptTutorState {
  return {
    enabled: true,
    presets: [
      {
        key: "FIRST_STEP",
        label: "Gợi ý bước đầu tiên",
        prompt: "Em chưa biết bắt đầu từ đâu, hãy gợi ý bước phân tích đầu tiên.",
      },
      {
        key: "CONCEPT_HINT",
        label: "Kiến thức & công thức cần dùng",
        prompt: "Câu hỏi này cần vận dụng kiến thức nào?",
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
    ...overrides,
  };
}

describe("QuestionAiTutorPanel - Cây câu hỏi mẫu nối tiếp theo ngữ cảnh", () => {
  afterEach(() => {
    apiRequestMock.mockReset();
  });

  it("hiển thị các lựa chọn câu hỏi mẫu nối tiếp ngay dưới câu trả lời và gửi đúng khóa nhánh ở các lượt sau", async () => {
    apiRequestMock
      .mockResolvedValueOnce({
        turn: {
          id: "turn-1",
          questionId: "q-01",
          presetKey: "FIRST_STEP",
          userPrompt: "Em chưa biết bắt đầu từ đâu, hãy gợi ý bước phân tích đầu tiên.",
          aiReply: "Hãy xác định điều kiện xác định của biểu thức trước khi quy đồng.",
          followUpPresets: [
            {
              key: "FIRST_STEP.F1",
              label: "Cách tìm điều kiện mẫu khác 0",
              prompt: "Làm sao đặt điều kiện cho mẫu thức trong bài này không bị sót nghiệm?",
            },
            {
              key: "FIRST_STEP.F2",
              label: "Bước biến đổi sau khi có điều kiện",
              prompt: "Sau khi có điều kiện xác định thì em nên phân tích mẫu thức ra sao?",
            },
          ],
          fromCache: true,
          createdAt: "2026-12-08T01:00:00.000Z",
        },
        quota: {
          maxPerQuestion: 3,
          maxPerExam: 10,
          examUsed: 1,
          examRemaining: 9,
          questionUsedById: { "q-01": 1 },
        },
      } satisfies ExamTutorAskResult)
      .mockResolvedValueOnce({
        turn: {
          id: "turn-2",
          questionId: "q-01",
          presetKey: "FIRST_STEP.F2",
          userPrompt: "Sau khi có điều kiện xác định thì em nên phân tích mẫu thức ra sao?",
          aiReply: "Hãy tách mẫu thức bậc hai thành tích hai nhân tử bậc nhất.",
          followUpPresets: [
            {
              key: "FIRST_STEP.F2.F1",
              label: "Cách chọn mẫu thức chung gọn nhất",
              prompt: "Từ hai nhân tử vừa tách, cách chọn mẫu thức chung tối giản thế nào?",
            },
          ],
          fromCache: true,
          createdAt: "2026-12-08T01:00:05.000Z",
        },
        quota: {
          maxPerQuestion: 3,
          maxPerExam: 10,
          examUsed: 2,
          examRemaining: 8,
          questionUsedById: { "q-01": 2 },
        },
      } satisfies ExamTutorAskResult);

    render(<StatefulTutorHarness initialState={buildInitialTutorState()} />);

    // Lượt 1: Học viên bấm câu hỏi mẫu gốc "Gợi ý bước đầu tiên".
    fireEvent.click(screen.getByRole("button", { name: "Gợi ý bước đầu tiên" }));

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledTimes(1);
    });
    expect(JSON.parse(String(apiRequestMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      presetKey: "FIRST_STEP",
    });

    // Hiển thị ngay 2 lựa chọn câu hỏi mẫu nối tiếp theo ngữ cảnh dưới câu trả lời lượt 1.
    const followUpButton = await screen.findByRole("button", {
      name: "Bước biến đổi sau khi có điều kiện",
    });
    expect(followUpButton).not.toBeDisabled();
    expect(screen.getByText("Gợi ý tức thì")).toBeInTheDocument();

    // Lượt 2: Học viên bấm tiếp vào câu hỏi mẫu nối tiếp FIRST_STEP.F2.
    fireEvent.click(followUpButton);

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledTimes(2);
    });
    expect(JSON.parse(String(apiRequestMock.mock.calls[1]?.[1]?.body))).toMatchObject({
      presetKey: "FIRST_STEP.F2",
    });

    // Đợt gợi ý cũ (FIRST_STEP.F1, FIRST_STEP.F2) biến mất hoàn toàn và chỉ hiển thị gợi ý tầng 3 mới nhất.
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Bước biến đổi sau khi có điều kiện" }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "Cách chọn mẫu thức chung gọn nhất" }),
    ).not.toBeDisabled();
  });

  it("khôi phục các nút gợi ý nối tiếp đã lưu từ CSDL và tự khóa khi hết hạn mức câu hỏi", () => {
    const exhaustedState = buildInitialTutorState({
      quota: {
        maxPerQuestion: 2,
        maxPerExam: 10,
        examUsed: 2,
        examRemaining: 8,
        questionUsedById: { "q-01": 2 },
      },
      threads: {
        "q-01": [
          {
            id: "saved-turn-1",
            questionId: "q-01",
            presetKey: "CONCEPT_HINT",
            userPrompt: "Câu hỏi này cần vận dụng kiến thức nào?",
            aiReply: "Cần nắm vững định lý Vi-ét cho phương trình bậc hai.",
            followUpPresets: [
              {
                key: "CONCEPT_HINT.F1",
                label: "Điều kiện để áp dụng định lý Vi-ét",
                prompt: "Trước khi dùng tổng và tích hai nghiệm thì cần kiểm tra điều kiện gì của biệt thức?",
              },
            ],
            fromCache: true,
            createdAt: "2026-12-08T01:00:00.000Z",
          },
        ],
      },
    });

    render(<StatefulTutorHarness initialState={exhaustedState} />);

    const restoredFollowUp = screen.getByRole("button", {
      name: "Điều kiện để áp dụng định lý Vi-ét",
    });
    expect(restoredFollowUp).toBeInTheDocument();
    expect(restoredFollowUp).toBeDisabled();
  });
});
