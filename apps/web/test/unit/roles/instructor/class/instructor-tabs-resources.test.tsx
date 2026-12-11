import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LectureItem, MaterialDisplayItem } from "@/roles/instructor/class/instructor-class-workspace.helpers";
import { InstructorLecturesTab } from "@/roles/instructor/class/tabs/instructor-lectures-tab";
import { InstructorMaterialsTab } from "@/roles/instructor/class/tabs/instructor-materials-tab";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const lectures: LectureItem[] = [
  {
    id: "lec-1",
    title: "Bài giảng Hàm số bậc hai",
    visibility: "PUBLISHED",
    sourceType: "FILE",
    fileType: "mp4",
    folder: "Chương 1",
    uploadedAt: "2026-11-01",
    authorName: "GV A",
    teacher: "GV A",
    duration: "25 phút",
  },
  {
    id: "lec-2",
    title: "Bài giảng Đạo hàm",
    visibility: "HIDDEN",
    sourceType: "FILE",
    fileType: "mp4",
    folder: "Chương 2",
    uploadedAt: "2026-11-02",
    authorName: "GV A",
    teacher: "GV A",
    duration: "30 phút",
  },
];

const materials: MaterialDisplayItem[] = [
  {
    id: "mat-1",
    title: "Đề cương Hàm số.pdf",
    fileType: "pdf",
    size: "1.2 MB",
    uploadedAt: "01/11/2026",
    folder: "Chương 1",
    visibility: "PUBLISHED",
  },
  {
    id: "mat-2",
    title: "Bài tập Đạo hàm.docx",
    fileType: "docx",
    size: "0.8 MB",
    uploadedAt: "02/11/2026",
    folder: "Chương 2",
    visibility: "HIDDEN",
  },
];

describe("C06b Instructor Lectures & Materials tabs state isolation", () => {
  it("cô lập state tìm kiếm và sắp xếp trong InstructorLecturesTab (0 re-render cha khi gõ)", () => {
    let parentRenders = 0;
    const onOpenLecturePage = vi.fn();

    /** Vỏ cha đo số lần re-render khi người dùng lọc danh sách bài giảng. */
    function LecturesParent() {
      parentRenders += 1;
      return (
        <InstructorLecturesTab
          lectures={lectures}
          lectureFolders={["Chương 1", "Chương 2"]}
          selectedLectureFolder="__ALL__"
          selectedLectureId="lec-1"
          canManageClassContent
          onSelectFolder={vi.fn()}
          onSelectLectureId={vi.fn()}
          onOpenLecturePage={onOpenLecturePage}
          onOpenAddLecture={vi.fn()}
          onOpenNewFolder={vi.fn()}
          onToggleVisibility={vi.fn()}
          onEditLecture={vi.fn()}
          onMoveLecture={vi.fn()}
          onDeleteLecture={vi.fn()}
        />
      );
    }

    render(<LecturesParent />);
    expect(parentRenders).toBe(1);

    fireEvent.change(screen.getByPlaceholderText("Tìm kiếm bài giảng..."), {
      target: { value: "Đạo hàm" },
    });

    expect(screen.getAllByText("Bài giảng Đạo hàm").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Bài giảng Hàm số bậc hai")).not.toBeInTheDocument();
    expect(parentRenders).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Xem bài giảng" }));
    expect(onOpenLecturePage).toHaveBeenCalledWith(lectures[1]);
  });

  it("cô lập state tìm kiếm và sắp xếp trong InstructorMaterialsTab (0 re-render cha khi gõ)", () => {
    let parentRenders = 0;
    const onDownloadMaterial = vi.fn();
    const onOpenMaterialPage = vi.fn();

    /** Vỏ cha đo số lần re-render khi người dùng lọc danh sách tài liệu. */
    function MaterialsParent() {
      parentRenders += 1;
      return (
        <InstructorMaterialsTab
          materials={materials}
          materialFolders={["Chương 1", "Chương 2"]}
          selectedMaterialFolder="__ALL__"
          selectedMaterialId="mat-1"
          canManageClassContent
          onSelectFolder={vi.fn()}
          onSelectMaterialId={vi.fn()}
          onOpenMaterialPage={onOpenMaterialPage}
          onOpenAddMaterial={vi.fn()}
          onOpenNewFolder={vi.fn()}
          onDownloadMaterial={onDownloadMaterial}
          onToggleVisibility={vi.fn()}
          onEditMaterial={vi.fn()}
          onMoveMaterial={vi.fn()}
          onDeleteMaterial={vi.fn()}
        />
      );
    }

    render(<MaterialsParent />);
    expect(parentRenders).toBe(1);

    fireEvent.change(screen.getByPlaceholderText("Tìm kiếm tài liệu..."), {
      target: { value: "Đề cương" },
    });

    expect(screen.getAllByText("Đề cương Hàm số.pdf").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Bài tập Đạo hàm.docx")).not.toBeInTheDocument();
    expect(parentRenders).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Xem tài liệu" }));
    expect(onOpenMaterialPage).toHaveBeenCalledWith(materials[0]);

    fireEvent.click(screen.getByRole("button", { name: "Tải xuống tài liệu" }));
    expect(onDownloadMaterial).toHaveBeenCalledWith("mat-1");
  });

  it("hiển thị icon nền tảng (YouTube, Google Drive, Facebook) và icon định dạng tài liệu (Word, PDF, TXT) tương ứng ở danh sách bên ngoài", () => {
    const multiPlatformLectures: LectureItem[] = [
      {
        id: "lec-yt",
        title: "Video YouTube",
        visibility: "PUBLISHED",
        sourceType: "LINK",
        platform: "YOUTUBE",
        sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        folder: "Chương 1",
        uploadedAt: "2026-11-01",
        authorName: "GV A",
      },
      {
        id: "lec-gd",
        title: "Video Google Drive",
        visibility: "PUBLISHED",
        sourceType: "LINK",
        platform: "DRIVE",
        sourceUrl: "https://drive.google.com/file/d/abc123/view",
        folder: "Chương 1",
        uploadedAt: "2026-11-01",
        authorName: "GV A",
      },
      {
        id: "lec-fb",
        title: "Livestream Facebook",
        visibility: "PUBLISHED",
        sourceType: "LINK",
        platform: "FACEBOOK",
        sourceUrl: "https://www.facebook.com/watch/?v=999",
        folder: "Chương 1",
        uploadedAt: "2026-11-01",
        authorName: "GV A",
      },
      {
        id: "lec-doc",
        title: "Tài liệu giảng dạy.docx",
        visibility: "PUBLISHED",
        sourceType: "FILE",
        fileName: "Tài liệu giảng dạy.docx",
        folder: "Chương 1",
        uploadedAt: "2026-11-01",
        authorName: "GV A",
      },
      {
        id: "lec-pdf",
        title: "Bài giảng slide.pdf",
        visibility: "PUBLISHED",
        sourceType: "FILE",
        fileName: "Bài giảng slide.pdf",
        folder: "Chương 1",
        uploadedAt: "2026-11-01",
        authorName: "GV A",
      },
      {
        id: "lec-txt",
        title: "Ghi chú bài học.txt",
        visibility: "PUBLISHED",
        sourceType: "FILE",
        fileName: "Ghi chú bài học.txt",
        folder: "Chương 1",
        uploadedAt: "2026-11-01",
        authorName: "GV A",
      },
    ];

    const { container } = render(
      <InstructorLecturesTab
        lectures={multiPlatformLectures}
        lectureFolders={["Chương 1"]}
        selectedLectureFolder="__ALL__"
        selectedLectureId="lec-yt"
        canManageClassContent
        onSelectFolder={vi.fn()}
        onSelectLectureId={vi.fn()}
        onOpenLecturePage={vi.fn()}
        onOpenAddLecture={vi.fn()}
        onOpenNewFolder={vi.fn()}
        onToggleVisibility={vi.fn()}
        onEditLecture={vi.fn()}
        onMoveLecture={vi.fn()}
        onDeleteLecture={vi.fn()}
      />,
    );

    expect(container.querySelector('[data-icon-kind="youtube"]')).not.toBeNull();
    expect(container.querySelector('[data-icon-kind="drive"]')).not.toBeNull();
    expect(container.querySelector('[data-icon-kind="facebook"]')).not.toBeNull();
    expect(container.querySelector('[data-icon-kind="word"]')).not.toBeNull();
    expect(container.querySelector('[data-icon-kind="pdf"]')).not.toBeNull();
    expect(container.querySelector('[data-icon-kind="txt"]')).not.toBeNull();
  });
});
