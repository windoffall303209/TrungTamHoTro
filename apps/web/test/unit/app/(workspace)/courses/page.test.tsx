import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningClass } from "@/lib/learning-types";
import CoursesPage from "../../../../../src/app/(workspace)/courses/page";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  notify: vi.fn(),
  session: { roleCode: "INSTRUCTOR" },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api-client", () => ({ apiRequest: mocks.request }));
vi.mock("@/lib/access-control", () => ({ hasPermission: () => true }));
vi.mock("@/providers/app-provider", () => ({
  useApp: () => ({ session: mocks.session, notify: mocks.notify }),
}));
vi.mock("@/providers/i18n-provider", () => ({
  useI18n: () => ({ t: (value: string) => value, locale: "vi-VN" }),
}));

// Tạo phản hồi chủ động để kiểm tra thứ tự hoàn thành của các request lớp học.
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

// Tạo lớp hợp lệ với tên dễ nhận biết trên màn hình.
function makeClass(name: string): LearningClass {
  return {
    id: name, courseId: "course-1", courseVersion: 1, code: `CODE-${name}`,
    name, term: "2026-2027", startAt: "2026-10-31T00:00:00Z",
    endAt: "2027-10-31T00:00:00Z", capacity: 30, timezone: "Asia/Bangkok",
    status: "ACTIVE", instructorIds: [], learnerIds: [],
  };
}

// Tạo payload phân trang chuẩn để kiểm thử các endpoint /page.
function toPage<T>(items: T[], page = 1, pageSize = 10, total = items.length) {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

describe("CoursesPage request lifecycle", () => {
  let instructorRequest: ReturnType<typeof deferred<ReturnType<typeof toPage<LearningClass>>>>;
  let learnerRequest: ReturnType<typeof deferred<ReturnType<typeof toPage<LearningClass>>>>;

  beforeEach(() => {
    mocks.session.roleCode = "INSTRUCTOR";
    mocks.request.mockReset();
    mocks.notify.mockReset();
    instructorRequest = deferred<ReturnType<typeof toPage<LearningClass>>>();
    learnerRequest = deferred<ReturnType<typeof toPage<LearningClass>>>();
    mocks.request.mockImplementation((path: string, options?: { roleCode?: string }) => {
      if (path.startsWith("/classes/page?")) {
        return options?.roleCode === "INSTRUCTOR" ? instructorRequest.promise : learnerRequest.promise;
      }
      throw new Error(`Unexpected request: ${path}`);
    });
  });

  afterEach(() => cleanup());

  it("không ghi đè danh sách lớp mới bằng phản hồi của vai trò cũ", async () => {
    const page = render(<CoursesPage />);
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10",
        expect.objectContaining({ roleCode: "INSTRUCTOR", signal: expect.any(AbortSignal) }),
      ),
    );

    mocks.session.roleCode = "LEARNER";
    page.rerender(<CoursesPage />);
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10",
        expect.objectContaining({ roleCode: "LEARNER", signal: expect.any(AbortSignal) }),
      ),
    );

    await act(async () => learnerRequest.resolve(toPage([makeClass("Latest class")])));
    expect(screen.getByText("Latest class")).toBeInTheDocument();

    await act(async () => instructorRequest.resolve(toPage([makeClass("Old class")])));
    expect(screen.getByText("Latest class")).toBeInTheDocument();
    expect(screen.queryByText("Old class")).not.toBeInTheDocument();
  });

  it("bỏ qua lỗi của request lớp học đã lỗi thời", async () => {
    const page = render(<CoursesPage />);
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10",
        expect.objectContaining({ roleCode: "INSTRUCTOR", signal: expect.any(AbortSignal) }),
      ),
    );
    mocks.session.roleCode = "LEARNER";
    page.rerender(<CoursesPage />);
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10",
        expect.objectContaining({ roleCode: "LEARNER", signal: expect.any(AbortSignal) }),
      ),
    );

    await act(async () => instructorRequest.reject(new Error("Old request failed")));
    await act(async () => learnerRequest.resolve(toPage([makeClass("Latest class")])));
    expect(screen.getByText("Latest class")).toBeInTheDocument();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("không thông báo lỗi khi request hoàn thành sau khi unmount", async () => {
    const page = render(<CoursesPage />);
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10",
        expect.objectContaining({ roleCode: "INSTRUCTOR", signal: expect.any(AbortSignal) }),
      ),
    );
    page.unmount();
    await act(async () => instructorRequest.reject(new Error("Unmounted request failed")));
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});

describe("CoursesPage class pagination and creation", () => {
  beforeEach(() => {
    mocks.session.roleCode = "CENTER_MANAGER";
    mocks.request.mockReset();
    mocks.notify.mockReset();
  });

  afterEach(() => cleanup());

  it("gọi /classes/page theo đúng trang khi người dùng chuyển trang", async () => {
    mocks.request.mockImplementation((path: string) => {
      if (path.startsWith("/classes/page?")) {
        const page = Number(new URL(path, "http://localhost").searchParams.get("page") ?? "1");
        return Promise.resolve(toPage([makeClass(page === 1 ? "Class page 1" : "Class page 2")], page, 10, 15));
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<CoursesPage />);
    expect(await screen.findByText("Class page 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Trang sau/i }));
    expect(await screen.findByText("Class page 2")).toBeInTheDocument();
  });

  it("mở lớp học mới bằng cách chọn Khối và Môn học trên cùng một hàng kèm tùy chọn Khác", async () => {
    mocks.request.mockImplementation((path: string, options?: { method?: string; body?: string }) => {
      if (path.startsWith("/classes/page?")) return Promise.resolve(toPage([]));
      if (path === "/manager/classes" && options?.method === "POST") {
        return Promise.resolve({
          ...makeClass("Lớp AI Đại học"),
          grade: "Đại học",
          subject: "Trí tuệ nhân tạo",
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<CoursesPage />);
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10",
        expect.anything(),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: /Mở lớp học/ }));
    const gradeSelect = screen.getByLabelText("Chọn khối");
    const subjectSelect = screen.getByLabelText("Chọn môn học");

    // Gồm 12 khối chuẩn và tùy chọn Khác
    expect(gradeSelect.querySelectorAll("option")).toHaveLength(1 + 12 + 1);
    fireEvent.change(gradeSelect, { target: { value: "__OTHER__" } });
    fireEvent.change(screen.getByLabelText("Tên khối tùy chỉnh"), {
      target: { value: "Đại học" },
    });

    fireEvent.change(subjectSelect, { target: { value: "__OTHER__" } });
    fireEvent.change(screen.getByLabelText("Tên môn học tùy chỉnh"), {
      target: { value: "Trí tuệ nhân tạo" },
    });

    fireEvent.change(screen.getByPlaceholderText("VD: Lớp 11A1 - Chuyên Tin"), {
      target: { value: "Lớp AI Đại học" },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mở lớp" }));
    });

    const postCall = mocks.request.mock.calls.find(
      ([path, opts]) => path === "/manager/classes" && opts?.method === "POST",
    );
    expect(postCall).toBeTruthy();
    const body = JSON.parse(postCall![1].body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      name: "Lớp AI Đại học",
      grade: "Đại học",
      subject: "Trí tuệ nhân tạo",
      capacity: 40,
      allowPeerGradeViewing: false,
      allowLearnerFeedPosting: true,
    });
    expect("courseId" in body).toBe(false);
    expect("allowLateEnrollment" in body).toBe(false);
  });

  it("hiển thị bộ lọc khối, môn học cho cả học viên/giảng viên và gửi đúng query lọc lên /classes/page", async () => {
    mocks.session.roleCode = "LEARNER";
    mocks.request.mockImplementation((path: string) => {
      if (path.startsWith("/classes/page?")) return Promise.resolve(toPage([makeClass("Lớp Toán 10A")]));
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<CoursesPage />);
    expect(await screen.findByText("Lớp Toán 10A")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Lọc theo khối"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Lọc theo môn học"), { target: { value: "Toán" } });
    fireEvent.change(screen.getByPlaceholderText("Tìm kiếm lớp học theo tên, mã lớp, học kỳ..."), {
      target: { value: "10A" },
    });

    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/classes/page?page=1&pageSize=10&query=10A&grade=10&subject=To%C3%A1n",
        expect.objectContaining({ roleCode: "LEARNER" }),
      ),
    );
  });
});
