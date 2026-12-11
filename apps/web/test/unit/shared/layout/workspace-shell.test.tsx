import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceShell } from "../../../../src/shared/layout/workspace-shell";

const apiRequest = vi.fn();
const notify = vi.fn();
const useApp = vi.fn();
const realtime = vi.hoisted(() => ({ subscribe: vi.fn(), unsubscribe: vi.fn() }));
const navigation = vi.hoisted(() => ({
  pathname: "/dashboard",
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/realtime-client", () => ({ realtimeClient: { subscribe: realtime.subscribe } }));

vi.mock("@/lib/api-client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args), publicApiUrl: (path: string) => `http://localhost:4000/api/v1${path}` }));
vi.mock("@/providers/app-provider", () => ({
  useApp: () => useApp(),
}));
vi.mock("@/providers/i18n-provider", () => ({
  useI18n: () => ({ locale: "vi-VN", setLocale: vi.fn(), t: (value: string) => value, formatDateTime: (value: string) => new Date(value).toLocaleString("vi-VN"), formatNumber: (value: number) => String(value) }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: navigation.replace, refresh: navigation.refresh }),
}));

describe("WorkspaceShell", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    document.documentElement.classList.remove("theme-changing");
    delete document.documentElement.dataset.theme;
    window.localStorage.clear();
  });

  beforeEach(() => {
    navigation.pathname = "/dashboard";
    navigation.replace.mockReset();
    navigation.refresh.mockReset();
    realtime.subscribe.mockReset().mockReturnValue(realtime.unsubscribe);
    realtime.unsubscribe.mockReset();
    document.documentElement.dataset.theme = "light";
    apiRequest.mockReset();
    notify.mockReset();
    useApp.mockReset();
    useApp.mockReturnValue({
      session: { roleCode: "LEARNER", permissions: ["course:view", "class:view", "material:view", "exam:view", "forum:view", "forum:post", "session:view", "support:create"], availableRoles: [{ code: "LEARNER", name: "Học viên" }], user: { id: "usr-learner", name: "Lê Hoàng Nam", roleName: "Học viên" } },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });
    apiRequest.mockImplementation((path: string) => Promise.resolve(path === "/notifications"
      ? [{ id: "notice-1", recipientId: "usr-learner", type: "GRADE_PUBLISHED", title: "Điểm đã được công bố", entityType: "ExamAttempt", entityId: "attempt-1", createdAt: "2026-08-27T07:00:00.000Z" }]
      : path === "/notifications/read-all" ? [{ id: "notice-1", recipientId: "usr-learner", type: "GRADE_PUBLISHED", title: "Điểm đã được công bố", entityType: "ExamAttempt", entityId: "attempt-1", readAt: "2026-08-27T08:00:00.000Z", createdAt: "2026-08-27T07:00:00.000Z" }]
      : { id: "notice-1", recipientId: "usr-learner", type: "GRADE_PUBLISHED", title: "Điểm đã được công bố", entityType: "ExamAttempt", entityId: "attempt-1", readAt: "2026-08-27T08:00:00.000Z", createdAt: "2026-08-27T07:00:00.000Z" }));
  });

  it("does not let a delayed initial GET overwrite a newer realtime snapshot", async () => {
    let resolve!: (value: unknown) => void;
    apiRequest.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/notifications", { roleCode: "LEARNER" }));
    const observer = realtime.subscribe.mock.calls.find((call) => call[1].channel === "notifications")![2] as { next: (value: unknown) => void };
    act(() => observer.next([{ id: "fresh", recipientId: "usr-learner", title: "Mới", createdAt: "2026-11-25T00:00:00Z" }]));
    await act(async () => resolve([]));
    expect(screen.getByRole("button", { name: "Thông báo, 1 chưa đọc" })).toBeInTheDocument();
  });

  it("updates notifications through the shared subscription without idle polling", async () => {
    const view = render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" });
    expect(realtime.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "usr-learner", roleCode: "LEARNER" }),
      { channel: "notifications" }, expect.any(Object));
    const observer = realtime.subscribe.mock.calls.find((call) => call[1].channel === "notifications")![2] as { next: (value: unknown) => void };
    act(() => observer.next([]));
    expect(screen.queryByRole("button", { name: "Thông báo, 1 chưa đọc" })).not.toBeInTheDocument();
    vi.useFakeTimers();
    apiRequest.mockClear();
    act(() => vi.advanceTimersByTime(60000));
    expect(apiRequest).not.toHaveBeenCalled();
    view.unmount();
    expect(realtime.unsubscribe).toHaveBeenCalled();
  });

  it("đặt nút giao diện trước thông báo và lưu lựa chọn sáng tối", async () => {
    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);

    const themeToggle = await screen.findByRole("button", { name: "Chuyển sang giao diện tối" });
    const notification = await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" });
    expect(themeToggle.compareDocumentPosition(notification) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(themeToggle);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(window.localStorage.getItem("wind-edu-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: "Chuyển sang giao diện sáng" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Chuyển sang giao diện sáng" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(window.localStorage.getItem("wind-edu-theme")).toBe("light");
  });

  it("hiển thị số chưa đọc và đánh dấu toàn bộ thông báo", async () => {
    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    const trigger = await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" });
    fireEvent.click(trigger);
    expect(screen.getByText("Điểm đã được công bố")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Đọc tất cả/i }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/notifications/read-all", { method: "PATCH", roleCode: "LEARNER" }));
    await waitFor(() => expect(screen.getByText("Đã đọc tất cả")).toBeInTheDocument());
  });

  it("đóng bảng thông báo khi bấm ra ngoài", async () => {
    render(<WorkspaceShell><p>Nội dung bên ngoài</p></WorkspaceShell>);
    fireEvent.click(await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" }));
    expect(screen.getByRole("region", { name: "Trung tâm thông báo" })).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText("Nội dung bên ngoài"));
    expect(screen.queryByRole("region", { name: "Trung tâm thông báo" })).not.toBeInTheDocument();
  });

  it("đưa thông tin người dùng lên header và mở menu tài khoản khi rê chuột", async () => {
    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" });

    const trigger = screen.getByRole("button", { name: "Mở menu tài khoản" });
    expect(screen.getByText("Lê Hoàng Nam")).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Lịch học" }).some((link) => link.getAttribute("href") === "/live-classes"),
    ).toBe(true);
    fireEvent.mouseEnter(trigger.parentElement!);

    expect(screen.getByRole("menuitem", { name: "Thông tin" })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("menuitem", { name: "Hướng dẫn sử dụng" })).toHaveAttribute("href", "/guide");
    expect(screen.getByRole("menuitem", { name: "Đăng xuất" })).toBeInTheDocument();
    fireEvent.mouseLeave(trigger.parentElement!);
    fireEvent.click(trigger);
    expect(screen.getByRole("menuitem", { name: "Thông tin" })).toBeInTheDocument();
  });

  it("giữ toàn bộ quyền giám sát chung cho quản trị hệ thống nhưng không trộn không gian cá nhân", async () => {
    useApp.mockReturnValue({
      session: {
        roleCode: "SYSTEM_ADMIN",
        permissions: ["user:view", "role:view", "course:view", "course:manage", "class:view", "class:manage", "material:view", "material:manage", "question:view", "question:manage", "exam:view", "exam:manage", "forum:view", "forum:moderate", "session:view", "session:manage", "report:view", "support:manage", "system:configure"],
        availableRoles: [{ code: "SYSTEM_ADMIN", name: "Quản trị hệ thống" }],
        user: { id: "usr-admin", name: "Quản trị viên", roleName: "Quản trị hệ thống" },
      },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });

    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);

    expect(screen.getAllByRole("link", { name: /Người dùng/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Vai trò & quyền/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Khóa học & lớp/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Kho học liệu/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Ngân hàng câu hỏi/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Điều hành lớp/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Cấu hình/i })).not.toHaveLength(0);
    expect(screen.queryAllByRole("link", { name: /Nghiệp vụ giảng dạy/i })).toHaveLength(0);
    expect(screen.queryAllByRole("link", { name: /Lịch & bài tập/i })).toHaveLength(0);
    expect(screen.queryAllByRole("link", { name: /Lịch sử học tập/i })).toHaveLength(0);
    expect(screen.queryByText("Quản trị hệ thống")).not.toBeInTheDocument();
  });

  it("đặt mục chuyển đổi vai trò ngay phía trên Hướng dẫn sử dụng trong menu avatar và mở danh sách vai trò khi bấm", async () => {
    const setRole = vi.fn();
    useApp.mockReturnValue({
      session: {
        roleCode: "SYSTEM_ADMIN",
        permissions: ["user:view", "class:view", "class:manage", "system:configure"],
        availableRoles: [
          { code: "SYSTEM_ADMIN", name: "Quản trị hệ thống" },
          { code: "CENTER_MANAGER", name: "Quản lý trung tâm" },
          { code: "INSTRUCTOR", name: "Giảng viên" },
        ],
        user: { id: "usr-admin", name: "Hoàng Thanh Mai", roleName: "Quản trị hệ thống" },
      },
      setRole,
      logout: vi.fn(),
      notify,
    });

    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    expect(screen.queryByRole("combobox", { name: "Chọn vai trò sử dụng" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mở menu tài khoản" }));
    const roleMenuTrigger = screen.getByRole("menuitem", { name: /Chuyển đổi vai trò/i });
    const guideLink = screen.getByRole("menuitem", { name: "Hướng dẫn sử dụng" });
    expect(roleMenuTrigger.compareDocumentPosition(guideLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("menu", { name: "Chọn vai trò sử dụng" })).not.toBeInTheDocument();

    fireEvent.click(roleMenuTrigger);
    const roleSubmenu = screen.getByRole("menu", { name: "Chọn vai trò sử dụng" });
    expect(roleSubmenu.parentElement?.className).toContain("sm:right-full");

    fireEvent.click(screen.getByRole("menuitemradio", { name: "Giảng viên" }));
    expect(setRole).toHaveBeenCalledWith("INSTRUCTOR");
  });

  it("điều hướng thông báo lịch học sang Lịch học trên header cho học sinh và vào tab Lịch học của lớp cho quản lý trung tâm", async () => {
    apiRequest.mockImplementation((path: string) =>
      Promise.resolve(
        path === "/notifications"
          ? [
              {
                id: "notice-live-1",
                recipientId: "usr-manager",
                type: "LIVE_SESSION_SCHEDULED",
                title: "Đã lên lịch: Buổi ôn tập tuần 4",
                entityType: "LIVE_SESSION",
                entityId: "ses-04",
                classId: "cls-12",
                createdAt: "2026-11-26T08:00:00.000Z",
              },
            ]
          : [],
      ),
    );
    useApp.mockReturnValue({
      session: {
        roleCode: "LEARNER",
        permissions: ["class:view", "session:view"],
        availableRoles: [{ code: "LEARNER", name: "Học viên" }],
        user: { id: "usr-learner", name: "Học viên", roleName: "Học viên" },
      },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });

    const view = render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    fireEvent.click(await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" }));
    expect(screen.getByRole("link", { name: /Đã lên lịch: Buổi ôn tập tuần 4/i })).toHaveAttribute(
      "href",
      "/live-classes?classId=cls-12&sessionId=ses-04",
    );

    view.unmount();
    useApp.mockReturnValue({
      session: {
        roleCode: "CENTER_MANAGER",
        permissions: ["class:view", "class:manage"],
        availableRoles: [{ code: "CENTER_MANAGER", name: "Quản lý trung tâm" }],
        user: { id: "usr-manager", name: "Quản lý", roleName: "Quản lý trung tâm" },
      },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });

    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);
    fireEvent.click(await screen.findByRole("button", { name: "Thông báo, 1 chưa đọc" }));
    const notificationLink = screen.getByRole("link", { name: /Đã lên lịch: Buổi ôn tập tuần 4/i });
    expect(notificationLink).toHaveAttribute(
      "href",
      "/courses/classes/cls-12?tab=schedule&sessionId=ses-04",
    );
  });

  it("không hiển thị nghiệp vụ giảng dạy cho quản lý trung tâm", () => {
    useApp.mockReturnValue({
      session: { roleCode: "CENTER_MANAGER", permissions: ["class:view", "class:manage", "question:view", "exam:manage", "session:manage"], availableRoles: [{ code: "CENTER_MANAGER", name: "Quản lý trung tâm" }], user: { id: "usr-manager", name: "Quản lý", roleName: "Quản lý trung tâm" } },
      setRole: vi.fn(), logout: vi.fn(), notify,
    });

    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);

    expect(screen.getAllByRole("link", { name: /Điều hành lớp/i })).not.toHaveLength(0);
    expect(screen.queryAllByRole("link", { name: /Nghiệp vụ giảng dạy/i })).toHaveLength(0);
    expect(screen.queryAllByRole("link", { name: /Ngân hàng câu hỏi/i })).toHaveLength(0);
  });

  it("hiển thị nghiệp vụ giảng dạy cho giảng viên đủ quyền", () => {
    useApp.mockReturnValue({
      session: { roleCode: "INSTRUCTOR", permissions: ["question:view", "question:manage", "exam:manage", "session:manage"], availableRoles: [{ code: "INSTRUCTOR", name: "Giảng viên" }], user: { id: "usr-instructor", name: "Giảng viên", roleName: "Giảng viên" } },
      setRole: vi.fn(), logout: vi.fn(), notify,
    });

    render(<WorkspaceShell><p>Nội dung</p></WorkspaceShell>);

    expect(screen.getAllByRole("link", { name: /Nghiệp vụ giảng dạy/i })).not.toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Ngân hàng câu hỏi/i })).not.toHaveLength(0);
  });

  it("chuyển về /courses và làm mới router khi đổi từ SYSTEM_ADMIN ở trang cấu hình sang LEARNER", async () => {
    navigation.pathname = "/admin/settings";
    const setRole = vi.fn().mockResolvedValue(undefined);
    useApp.mockReturnValue({
      session: {
        roleCode: "SYSTEM_ADMIN",
        permissions: ["system:configure", "class:view"],
        availableRoles: [
          { code: "SYSTEM_ADMIN", name: "Quản trị hệ thống" },
          { code: "LEARNER", name: "Học viên" },
        ],
        user: { id: "usr-multi", name: "Đa vai trò", roleName: "Quản trị hệ thống" },
      },
      setRole,
      logout: vi.fn(),
      notify,
    });

    render(<WorkspaceShell><p>Cấu hình hệ thống nhạy cảm</p></WorkspaceShell>);
    fireEvent.click(screen.getByRole("button", { name: "Mở menu tài khoản" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Chuyển đổi vai trò/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Học viên" }));

    await waitFor(() => {
      expect(setRole).toHaveBeenCalledWith("LEARNER");
      expect(navigation.replace).toHaveBeenCalledWith("/courses");
      expect(navigation.refresh).toHaveBeenCalled();
    });
  });

  it("ẩn nội dung trang quản trị và tự động chuyển hướng nếu vai trò hiện tại không có quyền truy cập tuyến đường", async () => {
    navigation.pathname = "/admin/settings";
    useApp.mockReturnValue({
      session: {
        roleCode: "LEARNER",
        permissions: ["class:view"],
        availableRoles: [{ code: "LEARNER", name: "Học viên" }],
        user: { id: "usr-learner", name: "Học viên", roleName: "Học viên" },
      },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });

    render(<WorkspaceShell><p>Cấu hình hệ thống nhạy cảm</p></WorkspaceShell>);

    expect(screen.queryByText("Cấu hình hệ thống nhạy cảm")).not.toBeInTheDocument();
    expect(screen.getByText("Đang chuyển sang không gian làm việc phù hợp...")).toBeInTheDocument();
    await waitFor(() => {
      expect(navigation.replace).toHaveBeenCalledWith("/courses");
    });
  });

  it("remount sạch cây nội dung khi đổi vai trò trên tuyến dùng chung /courses để không rò rỉ state cũ", () => {
    navigation.pathname = "/courses";

    // Component con giữ state cục bộ để xác minh việc remount khi vai trò thay đổi.
    function StatefulProbe() {
      const [draft, setDraft] = useState("mặc định");
      return (
        <div>
          <span data-testid="probe-state">{draft}</span>
          <button type="button" onClick={() => setDraft("dữ liệu vai trò cũ")}>
            Ghi nháp
          </button>
        </div>
      );
    }

    useApp.mockReturnValue({
      session: {
        roleCode: "SYSTEM_ADMIN",
        permissions: ["class:view"],
        availableRoles: [
          { code: "SYSTEM_ADMIN", name: "Quản trị hệ thống" },
          { code: "LEARNER", name: "Học viên" },
        ],
        user: { id: "usr-multi", name: "Đa vai trò", roleName: "Quản trị hệ thống" },
      },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });

    const { rerender } = render(<WorkspaceShell><StatefulProbe /></WorkspaceShell>);
    fireEvent.click(screen.getByRole("button", { name: "Ghi nháp" }));
    expect(screen.getByTestId("probe-state")).toHaveTextContent("dữ liệu vai trò cũ");

    useApp.mockReturnValue({
      session: {
        roleCode: "LEARNER",
        permissions: ["class:view"],
        availableRoles: [
          { code: "SYSTEM_ADMIN", name: "Quản trị hệ thống" },
          { code: "LEARNER", name: "Học viên" },
        ],
        user: { id: "usr-multi", name: "Đa vai trò", roleName: "Học viên" },
      },
      setRole: vi.fn(),
      logout: vi.fn(),
      notify,
    });

    rerender(<WorkspaceShell><StatefulProbe /></WorkspaceShell>);
    expect(screen.getByTestId("probe-state")).toHaveTextContent("mặc định");
  });
});
