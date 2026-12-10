import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFileName, apiRequest, downloadApiFile, previewApiFile } from "../../../src/lib/api-client";

describe("apiRequest", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("trả undefined cho phản hồi 204 không có body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest<void>("/auth/logout", { method: "POST" })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("đọc data từ JSON envelope bình thường", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      data: { id: "usr-1" },
      meta: { requestId: "req-1", timestamp: "2026-08-30T00:00:00.000Z" },
    })));

    await expect(apiRequest<{ id: string }>("/account/profile")).resolves.toEqual({ id: "usr-1" });
  });

  it("trả ApiError ổn định khi phản hồi lỗi không có body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 500 })));

    await expect(apiRequest("/system/failure")).rejects.toMatchObject({
      name: "ApiError",
      message: "Không thể xử lý yêu cầu.",
      status: 500,
    } satisfies Partial<ApiError>);
  });

  it("không làm lộ lỗi JSON parser khi máy chủ trả dữ liệu sai định dạng", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not-json", { status: 502 })));

    await expect(apiRequest("/system/failure")).rejects.toMatchObject({
      name: "ApiError",
      message: "Phản hồi từ hệ thống không đúng định dạng.",
      status: 502,
    } satisfies Partial<ApiError>);
  });

  it("không phát sự kiện hết phiên khi xác thực lại thất bại hoặc giữ phiên, nhưng vẫn phát khi phiên thực sự hết hạn", async () => {
    const unauthorizedListener = vi.fn();
    window.addEventListener("wind-edu:unauthorized", unauthorizedListener);
    try {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(Response.json({
          data: { sessionId: "s-1", csrfToken: "v3.active-csrf" },
          meta: { requestId: "req-1", timestamp: "2026-08-30T00:00:00.000Z" },
        }))
        .mockResolvedValueOnce(Response.json({
          error: {
            code: "HTTP_400",
            message: "Mật khẩu hiện tại không chính xác.",
            details: { statusCode: 400, code: "STEP_UP_VERIFICATION_FAILED", message: "Mật khẩu hiện tại không chính xác." },
          },
        }, { status: 400 }))
        .mockResolvedValueOnce(Response.json({
          error: {
            code: "HTTP_401",
            message: "Mật khẩu hiện tại không chính xác.",
            details: { statusCode: 401, code: "STEP_UP_VERIFICATION_FAILED", message: "Mật khẩu hiện tại không chính xác." },
          },
        }, { status: 401 }))
        .mockResolvedValueOnce(Response.json({
          data: { ok: true },
          meta: { requestId: "req-4", timestamp: "2026-08-30T00:00:00.000Z" },
        }))
        .mockResolvedValueOnce(Response.json({
          error: { code: "HTTP_401", message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
        }, { status: 401 }));
      vi.stubGlobal("fetch", fetchMock);

      await apiRequest("/auth/session");
      await expect(apiRequest("/account/password", { method: "PATCH", body: "{}" })).rejects.toMatchObject({
        status: 400,
        message: "Mật khẩu hiện tại không chính xác.",
      });
      await expect(apiRequest("/account/mfa/disable-challenge", { method: "POST", body: "{}" })).rejects.toMatchObject({
        status: 401,
        message: "Mật khẩu hiện tại không chính xác.",
      });
      expect(unauthorizedListener).not.toHaveBeenCalled();

      // Token CSRF vẫn được giữ nguyên sau lỗi xác thực lại để lần thử tiếp theo hoạt động bình thường.
      await apiRequest("/account/password", { method: "PATCH", body: "{}" });
      const fourthHeaders = fetchMock.mock.calls[3]?.[1]?.headers as Headers;
      expect(fourthHeaders.get("x-csrf-token")).toBe("v3.active-csrf");

      await expect(apiRequest("/account/profile")).rejects.toMatchObject({ status: 401 });
      expect(unauthorizedListener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("wind-edu:unauthorized", unauthorizedListener);
    }
  });
});

describe("apiFileName", () => {
  it("ưu tiên tên UTF-8 và giữ nguyên dấu tiếng Việt", () => {
    expect(apiFileName("attachment; filename=\"Bai giang.pdf\"; filename*=UTF-8''B%C3%A0i%20gi%E1%BA%A3ng.pdf")).toBe("Bài giảng.pdf");
  });

  it("dùng filename tương thích khi máy chủ không gửi filename*", () => {
    expect(apiFileName('attachment; filename="tai-lieu.docx"')).toBe("tai-lieu.docx");
  });
});

describe("downloadApiFile resource cleanup", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("dọn anchor và URL cả khi browser từ chối thao tác tải", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", class extends URL {
      static override createObjectURL = vi.fn(() => "blob:download-test");
      static override revokeObjectURL = revokeObjectURL;
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("file", {
      status: 200,
      headers: { "content-disposition": 'attachment; filename="export.csv"' },
    })));
    const originalAnchors = document.querySelectorAll("a").length;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => { throw new Error("Download blocked"); });

    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      await expect(downloadApiFile("/exports/1", "LEARNER")).rejects.toThrow("Download blocked");
      expect(document.querySelectorAll("a")).toHaveLength(originalAnchors);
      // Firefox/Safari tải bất đồng bộ sau click: URL chỉ được thu hồi sau 60 giây, không ngay lập tức.
      expect(revokeObjectURL).not.toHaveBeenCalled();
      vi.advanceTimersByTime(60_000);
      expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:download-test");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("previewApiFile resource cleanup", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("không tạo object URL hoặc báo lỗi khi người dùng đóng cửa sổ trước lúc tệp tải xong", async () => {
    // Phản hồi tải tệp được điều khiển để mô phỏng thao tác đóng cửa sổ giữa chừng.
    let finishDownload: (response: Response) => void = () => { throw new Error("Chưa thiết lập yêu cầu tải."); };
    const download = new Promise<Response>((resolve) => { finishDownload = resolve; });
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(download));
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview-test");
    const popup = {
      closed: false,
      document: document.implementation.createHTMLDocument(""),
      close: vi.fn(),
    } as unknown as Window;

    const pendingPreview = previewApiFile("/materials/preview", "LEARNER", "Bài giảng", popup);
    Object.assign(popup, { closed: true });
    finishDownload(new Response("file", { status: 200, headers: { "content-type": "application/pdf" } }));

    await expect(pendingPreview).resolves.toBeUndefined();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(popup.close).not.toHaveBeenCalled();
  });

  it("chặn render SVG thành thẻ img, hỗ trợ audio và dùng thông báo chung cho định dạng không hỗ trợ (BUG-017)", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview-check");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    // 1. Tệp SVG không được render thành thẻ <img> và không hiển thị sai là tệp Word
    const svgPopup = {
      closed: false,
      document: document.implementation.createHTMLDocument(""),
      addEventListener: vi.fn(),
      focus: vi.fn(),
      close: vi.fn(),
    } as unknown as Window;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<svg></svg>", {
          status: 200,
          headers: { "content-type": "image/svg+xml" },
        }),
      ),
    );
    await previewApiFile("/materials/svg", "LEARNER", "bieu-do.svg", svgPopup);
    expect(svgPopup.document.querySelector("img")).toBeNull();
    expect(svgPopup.document.body.textContent).toContain("Định dạng tệp này không hỗ trợ xem trực tiếp");
    expect(svgPopup.document.body.textContent).not.toContain("Microsoft Word");

    // 2. Tệp audio/mpeg hiển thị thẻ <audio controls>
    const audioPopup = {
      closed: false,
      document: document.implementation.createHTMLDocument(""),
      addEventListener: vi.fn(),
      focus: vi.fn(),
      close: vi.fn(),
    } as unknown as Window;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("audio", {
          status: 200,
          headers: { "content-type": "audio/mpeg" },
        }),
      ),
    );
    await previewApiFile("/materials/audio", "LEARNER", "bai-nghe.mp3", audioPopup);
    expect(audioPopup.document.querySelector("audio")).not.toBeNull();
  });
});
