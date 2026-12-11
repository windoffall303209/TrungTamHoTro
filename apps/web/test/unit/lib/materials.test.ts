import { describe, expect, it } from "vitest";
import type { Material } from "../../../src/lib/learning-types";
import { isMaterialForClass } from "../../../src/lib/materials";

describe("isMaterialForClass", () => {
  const material = { classId: "cls-1", courseId: "crs-1", scope: "CLASS" } as Material;

  it("chỉ nhận tài liệu thuộc đúng lớp hiện tại", () => {
    expect(isMaterialForClass(material, "cls-1")).toBe(true);
  });

  it("loại tài liệu thuộc lớp khác", () => {
    expect(isMaterialForClass({ ...material, classId: "cls-2" }, "cls-1")).toBe(false);
  });
});
