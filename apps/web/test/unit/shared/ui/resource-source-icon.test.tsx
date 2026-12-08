import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  ResourceSourceIcon,
  detectResourceIconKind,
  getResourceShortBadge,
} from "../../../../src/shared/ui/resource-source-icon";

afterEach(() => {
  cleanup();
});

describe("ResourceSourceIcon", () => {
  it("nhận diện chính xác nền tảng YouTube, Google Drive, Facebook và các định dạng Word, PDF, TXT", () => {
    expect(detectResourceIconKind({ sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" })).toBe("youtube");
    expect(detectResourceIconKind({ sourceUrl: "https://drive.google.com/file/d/1abcDefGhiJkl/view" })).toBe("drive");
    expect(detectResourceIconKind({ sourceUrl: "https://www.facebook.com/watch/?v=123456789" })).toBe("facebook");
    expect(detectResourceIconKind({ fileName: "giao-an.docx" })).toBe("word");
    expect(detectResourceIconKind({ fileName: "de-cuong.pdf" })).toBe("pdf");
    expect(detectResourceIconKind({ fileName: "ghi-chu.txt" })).toBe("txt");

    // Không tự cắt 4 chữ đầu tên tệp không đuôi thành badge định dạng.
    expect(detectResourceIconKind({ fileName: "gythnjmk", fileType: "gythnjmk" })).toBe("file");
    expect(getResourceShortBadge("file", "gythnjmk", "gythnjmk").label).toBe("FILE");
  });

  it("hiển thị đầy đủ icon tương ứng cho từng nền tảng và loại tài liệu", () => {
    render(
      <div>
        <ResourceSourceIcon platform="YOUTUBE" fileName="Bai giang 1" />
        <ResourceSourceIcon sourceUrl="https://drive.google.com/file/d/xyz/view" fileName="Video Drive" />
        <ResourceSourceIcon sourceUrl="https://fb.watch/abcd1234/" fileName="Live Facebook" />
        <ResourceSourceIcon fileName="Bai-tap.docx" />
        <ResourceSourceIcon fileName="Tai-lieu.pdf" />
        <ResourceSourceIcon fileName="Tom-tat.txt" />
      </div>,
    );

    expect(screen.getByLabelText("YouTube")).toHaveAttribute("data-icon-kind", "youtube");
    expect(screen.getByLabelText("Google Drive")).toHaveAttribute("data-icon-kind", "drive");
    expect(screen.getByLabelText("Facebook")).toHaveAttribute("data-icon-kind", "facebook");
    expect(screen.getByLabelText("Word")).toHaveAttribute("data-icon-kind", "word");
    expect(screen.getByLabelText("PDF")).toHaveAttribute("data-icon-kind", "pdf");
    expect(screen.getByLabelText("Văn bản TXT")).toHaveAttribute("data-icon-kind", "txt");
  });
});
