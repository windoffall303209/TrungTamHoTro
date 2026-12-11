import { translateText } from "@/i18n/catalog";
import { activeLocale } from "@/i18n/runtime";
import type { GradebookRow, Material, Question } from "@/lib/learning-types";
import {
  detectLectureLinkPlatform,
  getLectureAttachedExamTitle,
  getLectureAttachedWorkIds,
  getLectureSourceUrl,
  getLectureYoutubeId,
} from "@/lib/lecture-links";
import { resolveShortMaterialFormat } from "@/shared/ui/resource-source-icon";
export {
  buildLectureAttachmentTags,
  detectLectureLinkPlatform,
  getLectureAttachedExamTitle,
  getLectureAttachedWorkIds,
  getLectureEmbedUrl,
  getLectureYoutubeId,
  stripLectureAttachmentTags,
} from "@/lib/lecture-links";
export { resolveShortMaterialFormat };

export interface AttachableClassWork {
  id: string;
  title: string;
  kind: "EXAM" | "ESSAY";
}

export interface LectureItem {
  id: string;
  title: string;
  tags?: string[];
  visibility: "PUBLISHED" | "HIDDEN";
  sourceType: "LINK" | "FILE";
  sourceUrl?: string;
  youtubeId?: string;
  platform?: "YOUTUBE" | "FACEBOOK" | "DRIVE" | "DIRECT" | "INVALID";
  mimeType?: string;
  sizeBytes?: number;
  fileType?: "mp4" | "mp3" | "pptx";
  duration?: string;
  teacher?: string;
  fileName?: string;
  fileSize?: string;
  folder: string;
  uploadedAt: string;
  authorName: string;
  progressPercent?: number;
  viewsCount?: number;
  assignmentIds?: string[];
  attachedWorkIds?: string[];
  materialIds?: string[];
  attachedExamId?: string;
  attachedExamTitle?: string;
}

export interface MaterialDisplayItem {
  id: string;
  title: string;
  fileType: string;
  size: string;
  uploadedAt: string;
  folder: string;
  visibility: "PUBLISHED" | "HIDDEN";
  url?: string;
}

export type ClassQuestion = {
  id: string;
  familyId?: string;
  status: Question["status"];
  content: string;
  type: string;
  difficulty: string;
  source: string;
  options?: string[];
  correctAnswers?: number[];
  solution?: string;
  createdAt: string;
};

// Chuyển câu hỏi từ API sang dạng hiển thị và chỉ giữ đáp án có trong danh sách lựa chọn.
export function toClassQuestion(question: Question & { solution?: string; createdAt?: string }): ClassQuestion {
  return {
    id: question.id,
    familyId: question.familyId || question.id,
    status: question.status,
    content: question.content,
    type: question.type === "SINGLE_CHOICE" ? "Trắc nghiệm một đáp án" : question.type === "MULTIPLE_CHOICE" ? "Nhiều đáp án" : question.type === "TRUE_FALSE" ? "Đúng / Sai" : question.type === "SHORT_ANSWER" ? "Điền khuyết" : question.type === "ESSAY" ? "Tự luận" : "Trắc nghiệm",
    difficulty: question.difficulty === 1 ? "Cơ bản" : question.difficulty === 2 ? "Thông hiểu" : question.difficulty === 3 ? "Vận dụng" : "Vận dụng cao",
    source: question.tags?.join(", ") || "Ngân hàng câu hỏi CSDL",
    options: Array.isArray(question.options) ? question.options : [],
    correctAnswers: Array.isArray(question.correctAnswers) ? question.correctAnswers.map((answer: string) => (Array.isArray(question.options) ? question.options : []).indexOf(answer)).filter((index: number) => index >= 0) : [],
    solution: question.solution || "",
    createdAt: question.createdAt ? new Date(question.createdAt).toLocaleDateString(activeLocale()) : translateText("Hôm nay", activeLocale()),
  };
}

type ClassResource = {
  title: string;
  folder: string;
  fileType?: string;
  uploadedAt: string;
};

export { getFolderNames as getClassFolderNames } from "@/features/class-detail/folder-names";

// Lọc, sắp xếp học liệu như giao diện hiện tại; bài giảng giữ nguyên thứ tự khi chọn mới nhất.
export function filterClassResources<T extends ClassResource>(
  items: T[], folder: string, search: string, sort: "alpha" | "newest" | "type", newestByDate: boolean,
): T[] {
  let result = [...items];
  if (folder !== "__ALL__") {
    result = result.filter((item) => item.folder === folder);
  }
  if (search.trim()) {
    const query = search.toLowerCase();
    result = result.filter((item) =>
      item.title.toLowerCase().includes(query) || item.folder.toLowerCase().includes(query)
    );
  }
  if (sort === "alpha") {
    result.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sort === "type") {
    result.sort((a, b) => (a.fileType || "").localeCompare(b.fileType || ""));
  } else if (newestByDate) {
    result.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }
  return result;
}

// Thống kê loại câu hỏi theo đúng quy ước 'Tự luận' của ngân hàng câu hỏi.
export function getClassQuestionStats(questions: ReadonlyArray<{ type: string }>) {
  return {
    total: questions.length,
    multipleChoice: questions.filter((question) => question.type !== "Tự luận").length,
    essay: questions.filter((question) => question.type === "Tự luận").length,
  };
}

export const BANK_DIFFICULTY_LEVELS = [
  "Cơ bản",
  "Thông hiểu",
  "Vận dụng",
  "Vận dụng cao",
] as const;

export type BankDifficultyLevel = (typeof BANK_DIFFICULTY_LEVELS)[number];

// Dùng cùng quy tắc phân loại câu hỏi cho ngân hàng, chọn đề thủ công (hỗ trợ lọc đa độ khó và tìm kiếm), AI và chọn ngẫu nhiên.
export function filterClassQuestions(
  questions: ReadonlyArray<ClassQuestion>,
  scope: "ALL" | "MULTIPLE_CHOICE" | "ESSAY",
  difficulty: string | ReadonlyArray<string> = "ALL",
  search = "",
): ClassQuestion[] {
  const query = search.toLowerCase().trim();
  const multiDifficulties = Array.isArray(difficulty)
    ? new Set(difficulty.filter(Boolean))
    : null;
  return questions.filter((question) => {
    if (scope === "MULTIPLE_CHOICE" && question.type === "Tự luận") return false;
    if (scope === "ESSAY" && question.type !== "Tự luận") return false;
    if (multiDifficulties) {
      if (multiDifficulties.size > 0 && !multiDifficulties.has(question.difficulty)) {
        return false;
      }
    } else if (difficulty !== "ALL" && question.difficulty !== difficulty) {
      return false;
    }
    if (!query) return true;
    return (
      question.content.toLowerCase().includes(query) ||
      Boolean(question.source?.toLowerCase().includes(query)) ||
      Boolean(question.options?.some((opt) => opt.toLowerCase().includes(query)))
    );
  });
}

/** Chuyển metadata thực tế từ API thành dữ liệu hiển thị, không tự tạo số liệu thống kê. */
export function toMaterialDisplayItem(material: Material): MaterialDisplayItem {
  const format = resolveShortMaterialFormat(material.name, material.mimeType);
  const date = new Date(material.createdAt);
  return {
    id: material.id,
    title: material.name,
    fileType: format,
    size: material.sizeBytes > 0 ? `${(material.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : "—",
    uploadedAt: Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(activeLocale()),
    folder: material.folder || "Tài liệu chung",
    visibility: material.visibility === "HIDDEN" ? "HIDDEN" : "PUBLISHED",
  };
}

/** Nhận diện bài giảng bằng cùng quy tắc metadata mà màn hình học viên sử dụng. */
export function isLectureMaterial(material: Material): boolean {
  return material.mimeType.startsWith("video/") || material.mimeType.startsWith("audio/") ||
    material.tags.some((tag) => /lecture|video|bài giảng/i.test(tag));
}

/** Chuyển học liệu thật thành bài giảng mà không tự tạo lượt xem hay thời lượng. */
export function toLectureItem(material: Material, authorName: string): LectureItem {
  // Đọc metadata bài giảng đã được lưu trong tags từ API.
  const metadata = (prefix: string) => material.tags.find((tag) => tag.startsWith(prefix))?.slice(prefix.length);
  const sourceUrl = getLectureSourceUrl(material.tags);
  const youtubeId = getLectureYoutubeId(sourceUrl) ?? metadata("youtube:") ?? undefined;
  const attachedWorkIds = getLectureAttachedWorkIds(material.tags);
  const attachedExamId = metadata("attachedExamId:")?.trim() || attachedWorkIds[0];
  const attachedExamTitle = getLectureAttachedExamTitle(material.tags);
  const extension = material.name.split(".").pop()?.toLowerCase();
  const fileType: LectureItem["fileType"] = extension === "pptx" || extension === "ppt" ? "pptx"
    : material.mimeType.startsWith("audio/") ? "mp3"
      : material.mimeType.startsWith("video/") ? "mp4" : undefined;
  return {
    id: material.id,
    title: material.name,
    tags: material.tags,
    visibility: material.visibility === "HIDDEN" ? "HIDDEN" : "PUBLISHED",
    sourceType: sourceUrl ? "LINK" : "FILE",
    sourceUrl,
    youtubeId,
    platform: sourceUrl ? detectLectureLinkPlatform(sourceUrl) : "DIRECT",
    mimeType: material.mimeType,
    sizeBytes: material.sizeBytes,
    fileType,
    fileName: material.name,
    folder: material.folder,
    uploadedAt: material.createdAt,
    authorName,
    assignmentIds: attachedWorkIds,
    attachedWorkIds,
    attachedExamId,
    attachedExamTitle,
  };
}

/** Trả về màu sắc giao diện theo thang điểm K-12: < 5 đỏ cảnh báo, 8.5-10 xanh lá, còn lại xanh lam. */
export function getScoreColorClass(score: number, maxScore = 10): string {
  const normalized = (score / (maxScore || 10)) * 10;
  if (normalized < 5) {
    return "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/80";
  }
  if (normalized >= 8.5) {
    return "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80";
  }
  return "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/80";
}

/** Xuất dữ liệu CSV an toàn, vô hiệu hóa công thức từ các ô chuỗi. */
function exportCsv(columns: string[], values: Array<Array<string | number>>, filename: string): void {
  // Escape ô CSV và vô hiệu hóa công thức trong giá trị văn bản.
  const escapeCell = (value: string | number): string => {
    const raw = String(value);
    const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(raw) && typeof value === "string"
      ? `'${raw}`
      : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = "\uFEFF" + [columns, ...values].map((line) => line.map(escapeCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Xuất bảng điểm (bao gồm điểm cao nhất từng bài kiểm tra nếu có) từ dữ liệu API đang hiển thị. */
export function exportGradebookCsv(
  rows: GradebookRow[],
  className: string,
  assessmentColumns?: NonNullable<GradebookRow["assessments"]>,
): void {
  const assessments =
    assessmentColumns && assessmentColumns.length > 0
      ? assessmentColumns
      : (rows[0]?.assessments ?? []);
  const fileName = `bang-diem-${className.replace(/[^a-zA-Z0-9_-]/g, "-")}.csv`;
  if (assessments.length > 0) {
    const headers = [
      "Học sinh",
      "Email",
      "Trung bình (/10)",
      "Tổng (%)",
      ...assessments.map((col) => `${col.title} (/${col.maxScore})`),
    ];
    const dataRows = rows.map((row) => {
      const avg =
        typeof row.averageScore === "number"
          ? row.averageScore.toFixed(2)
          : (row.examPossible + row.assignmentPossible) > 0
            ? (
                ((row.examEarned + row.assignmentEarned) /
                  (row.examPossible + row.assignmentPossible)) *
                10
              ).toFixed(2)
            : "—";
      const cellValues = assessments.map((col) => {
        const cell = row.cells?.find((entry) => entry.assessmentId === col.id);
        if (!cell) return "Chưa nộp";
        if (cell.status === "GRADED" && typeof cell.score === "number") return cell.score;
        if (cell.status === "AWAITING_GRADE") return "Chờ chấm";
        if (cell.status === "IN_PROGRESS") return "Đang làm";
        return "Chưa nộp";
      });
      return [row.learnerName, row.learnerEmail ?? "", avg, `${row.totalPercent}%`, ...cellValues];
    });
    exportCsv(headers, dataRows, fileName);
    return;
  }
  exportCsv(
    ["Học sinh", "Email", "Điểm thi", "Tổng điểm thi", "Điểm bài tập", "Tổng điểm bài tập", "Tổng (%)", "Chờ chấm", "Chưa nộp"],
    rows.map((row) => [row.learnerName, row.learnerEmail ?? "", row.examEarned, row.examPossible,
      row.assignmentEarned, row.assignmentPossible, row.totalPercent, row.awaitingGrade, row.notSubmitted]),
    fileName,
  );
}
