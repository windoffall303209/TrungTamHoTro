import { describe, expect, it } from "vitest";
import { filterLearnerAssignments, filterLearnerFiles } from "../../../../../src/features/class-workspace/learner/learner-class-workspace.helpers";

describe("learner class workspace filters", () => {
  it("filters assignments by trimmed case-insensitive title without mutating input", () => {
    const items = [
      { id: "a", title: "Bài toán B", dueAt: "2026-11-03T00:00:00Z" },
      { id: "b", title: "BÀI TOÁN A", dueAt: "2026-11-01T00:00:00Z" },
      { id: "c", title: "Bài văn C" },
    ];
    const original = [...items];
    expect(filterLearnerAssignments(items, "  TOÁN  ", "alpha").map((item) => item.id)).toEqual(["b", "a"]);
    expect(filterLearnerAssignments(items, "", "due").map((item) => item.id)).toEqual(["c", "b", "a"]);
    expect(items).toEqual(original);
  });

  it("uses createdAt then dueAt for newest assignments and preserves tie order", () => {
    const items = [
      { id: "due", title: "Due", dueAt: "2026-11-05T00:00:00Z" },
      { id: "created", title: "Created", createdAt: "2026-11-10T00:00:00Z", dueAt: "2026-11-01T00:00:00Z" },
      { id: "empty", title: "Empty" },
    ];
    expect(filterLearnerAssignments(items, "", "newest").map((item) => item.id)).toEqual(["created", "due", "empty"]);
    expect(filterLearnerAssignments(items, "", "due").map((item) => item.id)).toEqual(["empty", "created", "due"]);
  });

  it("sorts files by format or upload time while preserving the source array", () => {
    const items = [
      { id: "z", title: "Zeta", fileType: "pdf", uploadedAt: "2026-11-01T00:00:00Z" },
      { id: "a", title: "Alpha", fileType: "mp4", uploadedAt: "2026-11-03T00:00:00Z" },
      { id: "b", title: "Beta", fileType: "pdf", uploadedAt: "2026-11-02T00:00:00Z" },
    ];
    expect(filterLearnerFiles(items, "", "type").map((item) => item.id)).toEqual(["a", "z", "b"]);
    expect(filterLearnerFiles(items, "", "newest").map((item) => item.id)).toEqual(["a", "b", "z"]);
    expect(filterLearnerFiles(items, " alpha ", "alpha").map((item) => item.id)).toEqual(["a"]);
    expect(items.map((item) => item.id)).toEqual(["z", "a", "b"]);
  });
});
