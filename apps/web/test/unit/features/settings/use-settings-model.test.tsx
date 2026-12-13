import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings } from "../../../../src/features/settings/settings.shared";
import { useSettingsModel } from "../../../../src/features/settings/use-settings-model";

const mocks = vi.hoisted(() => ({ request: vi.fn(), notify: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/api-client", () => ({ apiRequest: mocks.request }));
vi.mock("@/lib/access-control", () => ({ hasPermission: () => true }));
vi.mock("@/providers/app-provider", () => ({
  useApp: () => ({ session: { roleCode: "SYSTEM_ADMIN" }, notify: mocks.notify }),
}));

// Tạo cấu hình đầy đủ để xác nhận thứ tự phản hồi không thay đổi bản được hiển thị.
function makeSettings(centerName: string): Settings {
  return {
    centerName, timezone: "Asia/Bangkok", locale: "vi",
    maxFileSizeMb: 10, storageQuotaMb: 100, allowedMimeTypes: [],
    notificationSender: "support@example.com", maintenanceMode: false,
    learnerEmailNotificationsEnabled: false,
    aiTutorMaxPerQuestion: 3, aiTutorMaxPerExam: 15,
    aiMaterialQaMaxPerMaterial: 15, aiMaterialQaMaxPerDay: 50,
    aiLectureQaMaxPerLecture: 15, aiLectureQaMaxPerDay: 50,
    version: 1,
    updatedAt: "2026-10-31T00:00:00Z", updatedBy: "admin",
  };
}

// Giữ yêu cầu GET đầu tiên để kiểm tra các phản hồi API đến sai thứ tự.
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

describe("useSettingsModel request lifecycle", () => {
  let initial: ReturnType<typeof deferred<Settings>>;
  let settingsReads: number;

  beforeEach(() => {
    initial = deferred<Settings>();
    settingsReads = 0;
    mocks.request.mockReset();
    mocks.notify.mockReset();
    mocks.request.mockImplementation((path: string, options?: { method?: string }) => {
      if (path === "/system/settings" && !options?.method) {
        settingsReads += 1;
        return settingsReads === 1 ? initial.promise : Promise.resolve(makeSettings("New center"));
      }
      if (path === "/system/backups" && options?.method === "POST") return Promise.resolve({});
      if (path === "/system/ai-providers/catalog") {
        return Promise.resolve({ GEMINI: [], NVIDIA_NIM: [], OPENAI: [] });
      }
      if (["/system/integrations", "/system/backups", "/system/ai-providers"].includes(path)) {
        return Promise.resolve([]);
      }
      if (["/system/health-overview", "/system/storage-overview"].includes(path)) return Promise.resolve({});
      throw new Error(`Unexpected request: ${path}`);
    });
  });

  afterEach(() => cleanup());

  it("giữ cấu hình mới hơn khi GET đầu tiên trả về sau lần tải lại", async () => {
    const { result } = renderHook(() => useSettingsModel());
    await waitFor(() => expect(settingsReads).toBe(1));
    await act(async () => result.current.reload());
    await waitFor(() => expect(result.current.settings?.centerName).toBe("New center"));

    await act(async () => initial.resolve(makeSettings("Old center")));
    expect(result.current.settings?.centerName).toBe("New center");
  });

  it("không thông báo lỗi của lượt tải cấu hình đã lỗi thời", async () => {
    const { result } = renderHook(() => useSettingsModel());
    await waitFor(() => expect(settingsReads).toBe(1));
    await act(async () => result.current.reload());
    await act(async () => initial.reject(new Error("Obsolete settings error")));
    expect(mocks.notify).not.toHaveBeenCalledWith("Obsolete settings error", "error");
  });

  it("không thông báo lỗi nếu GET bị từ chối sau khi unmount", async () => {
    const hook = renderHook(() => useSettingsModel());
    await waitFor(() => expect(settingsReads).toBe(1));
    hook.unmount();
    await act(async () => initial.reject(new Error("Unmounted settings error")));
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("kiểm tra ràng buộc và gửi đầy đủ 6 hạn mức hỏi đáp AI khi gọi saveAiTutorQuota", async () => {
    const { result } = renderHook(() => useSettingsModel());
    await waitFor(() => expect(settingsReads).toBe(1));
    await act(async () => initial.resolve(makeSettings("Wind EDU")));
    await waitFor(() => expect(result.current.settings).not.toBeNull());

    // Giá trị vi phạm: hạn mức ngày < hạn mức trên 1 bài giảng -> chặn phía client trước khi gọi API.
    act(() => {
      result.current.setSettings({
        ...result.current.settings!,
        aiLectureQaMaxPerLecture: 40,
        aiLectureQaMaxPerDay: 20,
      });
    });
    await act(async () => {
      await result.current.saveAiTutorQuota();
    });
    expect(mocks.notify).toHaveBeenCalledWith(
      "Giới hạn hỏi đáp AI bài giảng mỗi ngày không được nhỏ hơn giới hạn của một bài giảng.",
      "error",
    );

    // Giá trị hợp lệ -> gửi PATCH đầy đủ 6 hạn mức lên máy chủ.
    const validSettings: Settings = {
      ...result.current.settings!,
      aiTutorMaxPerQuestion: 4,
      aiTutorMaxPerExam: 20,
      aiMaterialQaMaxPerMaterial: 25,
      aiMaterialQaMaxPerDay: 80,
      aiLectureQaMaxPerLecture: 18,
      aiLectureQaMaxPerDay: 60,
    };
    mocks.request.mockImplementationOnce(() => Promise.resolve(validSettings));
    act(() => {
      result.current.setSettings(validSettings);
    });
    await act(async () => {
      await result.current.saveAiTutorQuota();
    });
    expect(mocks.request).toHaveBeenCalledWith(
      "/system/settings",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          aiTutorMaxPerQuestion: 4,
          aiTutorMaxPerExam: 20,
          aiMaterialQaMaxPerMaterial: 25,
          aiMaterialQaMaxPerDay: 80,
          aiLectureQaMaxPerLecture: 18,
          aiLectureQaMaxPerDay: 60,
        }),
      }),
    );
    expect(mocks.notify).toHaveBeenCalledWith("Đã lưu hạn mức hỏi đáp AI.");
  });
});
