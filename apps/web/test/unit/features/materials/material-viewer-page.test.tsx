import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LectureRightSidebar,
  type LectureRightSidebarEntry,
} from "../../../../src/features/materials/lecture-right-sidebar";
import { isMaterialAiQaSupported } from "../../../../src/features/materials/material-ai-tutor-panel";
import {
  MaterialViewerPage,
  resolveMaterialMimeType,
  type MaterialViewerItem,
} from "../../../../src/features/materials/material-viewer-page";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  downloadApiFile: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  publicApiUrl: (path: string) => path,
  apiRequest: mocks.apiRequest,
  downloadApiFile: mocks.downloadApiFile,
}));

vi.mock("@/providers/app-provider", () => ({
  useApp: () => ({
    session: {
      roleCode: "LEARNER",
      permissions: ["material:view"],
      user: { id: "lrn-1", name: "Học viên A" },
    },
    notify: mocks.notify,
  }),
}));

const sampleMaterials: MaterialViewerItem[] = [
  {
    id: "mat-pdf",
    title: "De-cuong-on-tap.pdf",
    fileType: "pdf",
    mimeType: "application/pdf",
    sizeBytes: 204800,
    size: "200 KB",
    uploadedAt: "01/11/2026",
    folder: "Chương 1",
    visibility: "PUBLISHED",
    authorName: "Cô Hoa",
  },
  {
    id: "mat-docx",
    title: "Bai-tap-ham-so.docx",
    fileType: "doc",
    sizeBytes: 102400,
    size: "100 KB",
    uploadedAt: "02/11/2026",
    folder: "Chương 2",
    visibility: "HIDDEN",
    authorName: "Cô Hoa",
  },
];

describe("MaterialViewerPage", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.downloadApiFile.mockReset();
    mocks.notify.mockReset();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:material-preview");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(["%PDF"], { type: "application/pdf" }),
      }),
    );
    mocks.apiRequest.mockImplementation(async (path: string) => {
      if (path.includes("/access?action=PREVIEW")) {
        return { url: "/materials/mat-pdf/download?token=signed" };
      }
      if (path.includes("/preview-content")) {
        return {
          kind: "html",
          fileName: "Bai-tap-ham-so.docx",
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          html: "<p>Bài tập đạo hàm mức độ vận dụng</p>",
          warnings: [],
        };
      }
      return {};
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("suy ra đúng MIME DOCX dù fileType được gom thành doc", () => {
    expect(resolveMaterialMimeType("doc", undefined, "Bai-tap-ham-so.docx")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(resolveMaterialMimeType("pdf", "application/pdf", "De-cuong.pdf")).toBe("application/pdf");
  });

  it("hiển thị bố cục 3 cột, chuyển tài liệu theo thư mục và gọi các hành động chính", async () => {
    const onBack = vi.fn();
    const onDownload = vi.fn();
    const onSelectMaterial = vi.fn();
    const onSelectFolder = vi.fn();
    const onSelectTab = vi.fn();
    const onEdit = vi.fn();

    const { rerender } = render(
      <MaterialViewerPage
        material={sampleMaterials[0]!}
        materials={sampleMaterials}
        folders={["Chương 1", "Chương 2"]}
        selectedFolder="__ALL__"
        onSelectFolder={onSelectFolder}
        onSelectMaterial={onSelectMaterial}
        onBack={onBack}
        showVisibilityStatus
        onDownload={onDownload}
        classContext={{
          name: "Toán 10A",
          code: "TOAN10A",
          onSelectTab,
        }}
        managementActions={{ onEdit }}
      />,
    );

    await waitFor(() => {
      const iframe = document.querySelector('iframe[title="De-cuong-on-tap.pdf"]');
      expect(iframe).not.toBeNull();
      expect(iframe).toHaveAttribute("src", "blob:material-preview");
      expect(iframe?.parentElement).toHaveClass("h-[84dvh]", "min-h-[760px]");
      expect(iframe?.parentElement).not.toHaveClass("flex-1");
    });

    expect(screen.getByText("Thư mục tài liệu")).toBeInTheDocument();
    expect(screen.getByText("2 tài liệu")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Quay lại tài liệu" }));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Tải xuống tài liệu" }));
    expect(onDownload).toHaveBeenCalledWith(sampleMaterials[0]);

    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    expect(onEdit).toHaveBeenCalledWith(sampleMaterials[0]);

    fireEvent.change(screen.getByRole("combobox", { name: "Chọn thư mục tài liệu" }), {
      target: { value: "Chương 2" },
    });
    expect(onSelectFolder).toHaveBeenCalledWith("Chương 2");

    fireEvent.click(screen.getByRole("button", { name: /Bai-tap-ham-so\.docx/i }));
    expect(onSelectMaterial).toHaveBeenCalledWith(sampleMaterials[1]);

    // Chuyển sang file DOCX: DocumentRichViewer nạp /preview-content và hỗ trợ tìm từ khóa.
    rerender(
      <MaterialViewerPage
        material={sampleMaterials[1]!}
        materials={sampleMaterials}
        folders={["Chương 1", "Chương 2"]}
        selectedFolder="Chương 2"
        onSelectFolder={onSelectFolder}
        onSelectMaterial={onSelectMaterial}
        onBack={onBack}
        showVisibilityStatus
        onDownload={onDownload}
        classContext={{
          name: "Toán 10A",
          code: "TOAN10A",
          onSelectTab,
        }}
      />,
    );

    expect(await screen.findByText(/Bài tập đạo hàm mức độ vận dụng/i)).toBeInTheDocument();
    expect(screen.getByText("Đã ẩn với học sinh")).toBeInTheDocument();
    expect(screen.getByText("1 tài liệu")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bài tập" }));
    expect(onSelectTab).toHaveBeenCalledWith("assignments");
  });

  it("mở tab Hỏi đáp AI bên cạnh tài liệu, hiển thị trích dẫn trang và bấm nối tiếp cây câu hỏi mẫu đa lượt", async () => {
    mocks.apiRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.includes("/access?action=PREVIEW")) {
        return { url: "/materials/mat-pdf/download?token=signed" };
      }
      if (path === "/materials/mat-pdf/ai-tutor" && (!init || !init.method || init.method === "GET")) {
        return {
          supported: true,
          materialVersion: 1,
          presets: [
            {
              key: "OVERVIEW_SUMMARY",
              label: "Tóm tắt nội dung cốt lõi",
              prompt: "Hãy tóm tắt các ý chính trong tài liệu này.",
            },
          ],
          turns: [],
        };
      }
      if (path === "/materials/mat-pdf/ai-tutor" && init?.method === "POST") {
        const body = JSON.parse(String(init.body ?? "{}")) as { presetKey?: string };
        if (body.presetKey === "OVERVIEW_SUMMARY") {
          return {
            turn: {
              id: "mat-turn-1",
              materialId: "mat-pdf",
              sourceVersion: 1,
              presetKey: "OVERVIEW_SUMMARY",
              userPrompt: "Hãy tóm tắt các ý chính trong tài liệu này.",
              aiReply: "Tài liệu hệ thống hóa định lý đạo hàm hàm hợp và quy tắc xét tính đơn điệu.",
              insufficientContext: false,
              citations: [
                {
                  id: "cite-p2",
                  page: 2,
                  text: "Định lý 2: Nếu f'(x) > 0 trên khoảng (a, b) thì hàm số đồng biến trên khoảng đó.",
                },
              ],
              followUpPresets: [
                {
                  key: "OVERVIEW_SUMMARY.F1",
                  label: "Ví dụ xét dấu đạo hàm hàm hợp",
                  prompt: "Tài liệu trình bày các bước lập bảng xét dấu đạo hàm hàm hợp như thế nào?",
                },
              ],
              warning: "Đối chiếu tài liệu gốc",
              fromCache: false,
              createdAt: "2026-12-08T01:30:00.000Z",
            },
          };
        }
        return {
          turn: {
            id: "mat-turn-2",
            materialId: "mat-pdf",
            sourceVersion: 1,
            presetKey: "OVERVIEW_SUMMARY.F1",
            userPrompt: "Tài liệu trình bày các bước lập bảng xét dấu đạo hàm hàm hợp như thế nào?",
            aiReply: "Bước 1 tìm nghiệm của u'(x) và f'(u), bước 2 xét dấu trên từng khoảng phân chia.",
            insufficientContext: false,
            citations: [{ id: "cite-p3", page: 3, text: "Quy trình 2 bước lập bảng biến thiên hàm hợp." }],
            followUpPresets: [
              {
                key: "OVERVIEW_SUMMARY.F1.F1",
                label: "Lưu ý tại điểm đạo hàm không xác định",
                prompt: "Tài liệu lưu ý gì tại các điểm làm mẫu thức của đạo hàm bằng 0?",
              },
            ],
            warning: "Đối chiếu tài liệu gốc",
            fromCache: true,
            createdAt: "2026-12-08T01:30:05.000Z",
          },
        };
      }
      return {};
    });

    render(
      <MaterialViewerPage
        material={sampleMaterials[0]!}
        materials={sampleMaterials}
        folders={["Chương 1", "Chương 2"]}
        selectedFolder="__ALL__"
        onSelectFolder={vi.fn()}
        onSelectMaterial={vi.fn()}
        onBack={vi.fn()}
        onDownload={vi.fn()}
      />,
    );

    // Chuyển sang tab Hỏi đáp AI từ thanh công cụ tài liệu.
    fireEvent.click(screen.getAllByRole("button", { name: "Hỏi đáp AI" })[0]!);

    const rootPresetBtn = await screen.findByRole("button", { name: "Tóm tắt nội dung cốt lõi" });
    fireEvent.click(rootPresetBtn);

    // Kiểm tra câu trả lời lượt 1, mở trích dẫn Trang 2 và sự xuất hiện của gợi ý nối tiếp OVERVIEW_SUMMARY.F1.
    const page2Button = await screen.findByRole("button", { name: "Trang 2" });
    fireEvent.click(page2Button);
    expect(screen.getByText(/Định lý 2: Nếu f'\(x\) > 0/i)).toBeInTheDocument();

    const followUpBtn = screen.getByRole("button", { name: "Ví dụ xét dấu đạo hàm hàm hợp" });
    fireEvent.click(followUpBtn);

    // Lượt 2 trả về từ cache ("Gợi ý tức thì") kèm nút gợi ý nối tiếp tầng 3 OVERVIEW_SUMMARY.F1.F1.
    await waitFor(() => {
      expect(screen.getByText("Gợi ý tức thì")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Lưu ý tại điểm đạo hàm không xác định" }),
      ).toBeInTheDocument();
    });
  });

  it("hiển thị hàng thao tác phía trên dạng chỉ icon (không kèm chữ) và giữ nguyên tên tệp dài kèm cắt dấu ba chấm (truncate)", () => {
    const longNamedMaterial: MaterialViewerItem = {
      id: "mat-long-docx",
      title: "Đặc tả chi tiết luồng tuần tự 22 chức năng chính của hệ thống Wind Edu phiên bản hoàn chỉnh",
      fileType: "docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      sizeBytes: 512000,
      size: "500 KB",
      uploadedAt: "08/12/2026",
      folder: "Tài liệu chung",
      visibility: "PUBLISHED",
    };

    render(
      <MaterialViewerPage
        material={longNamedMaterial}
        materials={[longNamedMaterial]}
        folders={["Tài liệu chung"]}
        selectedFolder="__ALL__"
        onSelectFolder={vi.fn()}
        onSelectMaterial={vi.fn()}
        onBack={vi.fn()}
        onDownload={vi.fn()}
        managementActions={{
          onEdit: vi.fn(),
          onToggleVisibility: vi.fn(),
          onMove: vi.fn(),
          onDelete: vi.fn(),
        }}
      />,
    );

    // Các nút thao tác trên thanh tiêu đề chỉ chứa icon (textContent rỗng) và định danh qua aria-label/title.
    const topAiBtn = screen.getAllByRole("button", { name: "Hỏi đáp AI" })[0]!;
    const downloadBtn = screen.getByRole("button", { name: "Tải xuống tài liệu" });
    const editBtn = screen.getByRole("button", { name: "Chỉnh sửa" });
    const hideBtn = screen.getByRole("button", { name: "Ẩn" });
    const moveBtn = screen.getByRole("button", { name: "Di chuyển" });
    const deleteBtn = screen.getByRole("button", { name: "Xóa" });

    for (const btn of [topAiBtn, downloadBtn, editBtn, hideBtn, moveBtn, deleteBtn]) {
      expect(btn.textContent).toBe("");
    }

    // Tên tệp hiển thị đúng nguyên văn tên đã đặt và có lớp truncate để tự rút gọn thành "..." khi quá dài.
    const headingTitleSpan = screen.getAllByText(longNamedMaterial.title)[0]!;
    expect(headingTitleSpan).toHaveClass("truncate");
  });

  it("hỗ trợ Hỏi đáp AI trên cột phải trang Bài giảng (YouTube, PPTX, MP4) với nhãn trích dẫn Phân đoạn / Slide", async () => {
    expect(
      isMaterialAiQaSupported("text/uri-list", "Bài giảng Đạo hàm", {
        sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }),
    ).toBe(true);
    expect(
      isMaterialAiQaSupported("text/uri-list", "Bài giảng Drive", {
        sourceUrl: "https://drive.google.com/file/d/1abc/view",
      }),
    ).toBe(false);
    expect(
      isMaterialAiQaSupported(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Slide-chuong-1.pptx",
      ),
    ).toBe(true);
    expect(isMaterialAiQaSupported("video/mp4", "Bai-giang.mp4")).toBe(true);

    const sampleLectures: LectureRightSidebarEntry[] = [
      {
        id: "lec-yt-demo",
        title: "Bài giảng YouTube Hàm số",
        platform: "YOUTUBE",
        sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        youtubeId: "dQw4w9WgXcQ",
        mimeType: "text/uri-list",
      },
      {
        id: "lec-pptx-demo",
        title: "Slide Tổng kết Chương 1.pptx",
        platform: "DIRECT",
        fileType: "pptx",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      },
    ];

    mocks.apiRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === "/materials/lec-yt-demo/ai-tutor" && (!init?.method || init.method === "GET")) {
        return {
          supported: true,
          materialVersion: 1,
          presets: [
            {
              key: "OVERVIEW_SUMMARY",
              label: "Tóm tắt nội dung cốt lõi",
              prompt: "Hãy tóm tắt các ý chính trong bài giảng này.",
            },
          ],
          turns: [
            {
              id: "lec-turn-1",
              materialId: "lec-yt-demo",
              sourceVersion: 1,
              presetKey: "OVERVIEW_SUMMARY",
              userPrompt: "Hãy tóm tắt các ý chính trong bài giảng này.",
              aiReply: "Bài giảng trình bày điều kiện đồng biến, nghịch biến của hàm số.",
              insufficientContext: false,
              citations: [
                {
                  id: "seg-1",
                  page: 1,
                  text: "[01:40] Định lý dấu đạo hàm trên một khoảng.",
                },
              ],
              followUpPresets: [
                {
                  key: "OVERVIEW_SUMMARY.F1",
                  label: "Ví dụ ở phút 01:40",
                  prompt: "Giải thích rõ hơn ví dụ ở phút 01:40.",
                },
              ],
              warning: "Đối chiếu nội dung bài giảng gốc",
              fromCache: true,
              createdAt: "2026-12-08T03:00:00.000Z",
            },
          ],
        };
      }
      return {
        supported: true,
        materialVersion: 1,
        presets: [],
        turns: [
          {
            id: "pptx-turn-1",
            materialId: "lec-pptx-demo",
            sourceVersion: 1,
            presetKey: "KEY_CONCEPTS",
            userPrompt: "Khái niệm trọng tâm",
            aiReply: "Slide 2 tổng hợp bảng đạo hàm cơ bản.",
            insufficientContext: false,
            citations: [{ id: "sl-2", page: 2, text: "Bảng công thức đạo hàm cơ bản." }],
            followUpPresets: [],
            warning: "Đối chiếu slide",
            fromCache: false,
            createdAt: "2026-12-08T03:05:00.000Z",
          },
        ],
      };
    });

    const onChangeTab = vi.fn();
    const { rerender } = render(
      <LectureRightSidebar
        activeTab="ai"
        onChangeTab={onChangeTab}
        activeLecture={sampleLectures[0]!}
        playlist={sampleLectures}
        folders={["Chương 1"]}
        selectedFolder="__ALL__"
        onSelectFolder={vi.fn()}
        onSelectLecture={vi.fn()}
      />,
    );

    expect(screen.getByText("Trợ lý AI bài giảng")).toBeInTheDocument();
    const segmentBtn = await screen.findByRole("button", { name: "Phân đoạn 1" });
    fireEvent.click(segmentBtn);
    expect(screen.getByText(/\[01:40\] Định lý dấu đạo hàm/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ví dụ ở phút 01:40" })).toBeInTheDocument();

    // Chuyển sang bài giảng Slide PPTX hiển thị nhãn trích dẫn "Slide 2".
    rerender(
      <LectureRightSidebar
        activeTab="ai"
        onChangeTab={onChangeTab}
        activeLecture={sampleLectures[1]!}
        playlist={sampleLectures}
        folders={["Chương 1"]}
        selectedFolder="__ALL__"
        onSelectFolder={vi.fn()}
        onSelectLecture={vi.fn()}
      />,
    );
    expect(await screen.findByRole("button", { name: "Slide 2" })).toBeInTheDocument();
  });
});
