import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountSession } from "@/lib/app-types";
import AccountSessionsPage from "../../../../../../src/app/(workspace)/account/sessions/page";

const { apiMock, notifyMock } = vi.hoisted(() => ({ apiMock: vi.fn(), notifyMock: vi.fn() }));

vi.mock("@/lib/api-client", () => ({ apiRequest: apiMock }));
vi.mock("@/providers/app-provider", () => ({
  useApp: () => ({ notify: notifyMock }),
}));
vi.mock("@/providers/i18n-provider", () => ({
  useI18n: () => ({ t: (value: string) => value, locale: "vi-VN", formatDateTime: (value: string) => value }),
}));

/** Tạo danh sách phiên đăng nhập mẫu gồm phiên hiện tại và hai thiết bị khác. */
function makeSessions(): AccountSession[] {
  return [
    {
      id: "sess-1",
      current: true,
      currentRoleCode: "SYSTEM_ADMIN",
      ipAddress: "127.0.0.1",
      userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/120.0",
      createdAt: "2026-10-01T08:00:00Z",
      lastSeenAt: "2026-10-01T10:00:00Z",
      expiresAt: "2026-11-01T08:00:00Z",
    },
    {
      id: "sess-2",
      current: false,
      currentRoleCode: "SYSTEM_ADMIN",
      ipAddress: "10.0.0.2",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1",
      createdAt: "2026-10-01T07:00:00Z",
      lastSeenAt: "2026-10-01T09:00:00Z",
      expiresAt: "2026-11-01T07:00:00Z",
    },
    {
      id: "sess-3",
      current: false,
      currentRoleCode: "SYSTEM_ADMIN",
      ipAddress: "10.0.0.3",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X) Firefox/122.0",
      createdAt: "2026-10-01T06:00:00Z",
      lastSeenAt: "2026-10-01T08:30:00Z",
      expiresAt: "2026-11-01T06:00:00Z",
    },
  ];
}

describe("AccountSessionsPage", () => {
  beforeEach(() => {
    apiMock.mockReset();
    notifyMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("hiển thị toàn bộ thiết bị đăng nhập, cho phép thu hồi từng phiên và đăng xuất tất cả thiết bị khác", async () => {
    apiMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === "/account/sessions" && !init?.method) return Promise.resolve(makeSessions());
      if (path === "/account/sessions/sess-2" && init?.method === "DELETE") return Promise.resolve(undefined);
      if (path === "/account/sessions/revoke-others" && init?.method === "POST") {
        return Promise.resolve({ revokedSessions: 1 });
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<AccountSessionsPage />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Thiết bị đăng nhập (3)" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: /Quay lại bảo mật tài khoản/ })).toHaveAttribute("href", "/account?tab=security");
    expect(screen.getByText("Google Chrome · Windows")).toBeInTheDocument();
    expect(screen.getByText("Phiên hiện tại")).toBeInTheDocument();
    expect(screen.getByText("Safari · iOS/iPadOS")).toBeInTheDocument();
    expect(screen.getByText("Firefox · macOS")).toBeInTheDocument();

    const revokeButtons = screen.getAllByRole("button", { name: /Đăng xuất phiên này/ });
    expect(revokeButtons).toHaveLength(2);

    await act(async () => {
      fireEvent.click(revokeButtons[0]!);
    });
    expect(apiMock).toHaveBeenCalledWith("/account/sessions/sess-2", { method: "DELETE" });
    expect(screen.queryByText("Safari · iOS/iPadOS")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đăng xuất tất cả/ }));
    });
    expect(apiMock).toHaveBeenCalledWith("/account/sessions/revoke-others", { method: "POST", body: "{}" });
    expect(screen.queryByText("Firefox · macOS")).not.toBeInTheDocument();
    expect(screen.getByText("Google Chrome · Windows")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Đăng xuất tất cả/ })).not.toBeInTheDocument();
  });
});
