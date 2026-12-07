import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
});
