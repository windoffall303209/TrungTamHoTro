type TitledItem = { title: string };
type FileItem = TitledItem & { fileType: string; uploadedAt: string };
type AssignmentItem = TitledItem & { createdAt?: string; dueAt?: string };

// Lọc danh sách theo từ khóa tìm kiếm trên bản sao để không thay đổi dữ liệu gốc.
function filterByTitle<T extends TitledItem>(items: ReadonlyArray<T>, search: string): T[] {
  if (!search.trim()) return [...items];
  const query = search.toLowerCase().trim();
  return items.filter((item) => item.title.toLowerCase().includes(query));
}

// Sắp xếp bài tập theo tên, thời gian tạo hoặc hạn nộp như màn hình học viên.
export function filterLearnerAssignments<T extends AssignmentItem>(
  items: ReadonlyArray<T>, search: string, sort: "alpha" | "newest" | "due",
): T[] {
  const result = filterByTitle(items, search);
  if (sort === "alpha") {
    result.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sort === "newest") {
    result.sort((a, b) => new Date(b.createdAt || b.dueAt || 0).getTime() - new Date(a.createdAt || a.dueAt || 0).getTime());
  } else if (sort === "due") {
    result.sort((a, b) => new Date(a.dueAt || 0).getTime() - new Date(b.dueAt || 0).getTime());
  }
  return result;
}

// Lọc bài giảng và tài liệu theo tên, định dạng hoặc ngày tải lên.
export function filterLearnerFiles<T extends FileItem>(
  items: ReadonlyArray<T>, search: string, sort: "alpha" | "newest" | "type",
): T[] {
  const result = filterByTitle(items, search);
  if (sort === "alpha") {
    result.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sort === "type") {
    result.sort((a, b) => a.fileType.localeCompare(b.fileType));
  } else if (sort === "newest") {
    result.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  }
  return result;
}
