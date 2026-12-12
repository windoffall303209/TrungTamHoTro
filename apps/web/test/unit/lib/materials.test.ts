import { describe, expect, it } from "vitest";
import type { Material } from "../../../src/lib/learning-types";
import { formatFileSize, isMaterialForClass } from "../../../src/lib/materials";

describe("isMaterialForClass", () => {
  const material = { classId: "cls-1", courseId: "crs-1", scope: "CLASS" } as Material;

  it("chỉ nhận tài liệu thuộc đúng lớp hiện tại", () => {
    expect(isMaterialForClass(material, "cls-1")).toBe(true);
  });

  it("loại tài liệu thuộc lớp khác", () => {
    expect(isMaterialForClass({ ...material, classId: "cls-2" }, "cls-1")).toBe(false);
  });
});

describe("formatFileSize", () => {
  it("hiển thị đúng đơn vị B, KB, MB, GB và không làm tròn tệp nhỏ thành 0.0 MB", () => {
    expect(formatFileSize(0)).toBe("—");
    expect(formatFileSize(-12)).toBe("—");
    expect(formatFileSize(undefined)).toBe("—");
    expect(formatFileSize(0, "0 B")).toBe("0 B");
    expect(formatFileSize(43)).toBe("43 B");
    expect(formatFileSize(38_058)).toBe("37.2 KB");
    expect(formatFileSize(344_528)).toBe("336.5 KB");
    expect(formatFileSize(1_048_550)).toBe("1.0 MB");
    expect(formatFileSize(1_048_576)).toBe("1.0 MB");
    expect(formatFileSize(3_500_000)).toBe("3.3 MB");
    expect(formatFileSize(1_073_741_824)).toBe("1.00 GB");
  });
});
