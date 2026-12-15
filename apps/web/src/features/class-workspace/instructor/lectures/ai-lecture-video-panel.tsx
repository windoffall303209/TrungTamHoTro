"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Film,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type { Material } from "@/lib/learning-types";
import { formatFileSize, searchMaterialsPage } from "@/lib/materials";
import { RichText } from "@/shared/ui/rich-text";
import type { RoleCode } from "@wind-of-fall/contracts";

export type AiLectureVideoVoice =
  | "vi-VN-HoaiMyNeural"
  | "vi-VN-NamMinhNeural"
  | "en-US-AriaNeural"
  | "en-US-GuyNeural";

export type AiLectureVideoTheme = "dark" | "chalkboard" | "light";
export type AiLectureVideoDetailLevel = "CONCISE" | "DETAILED";

export interface AiLectureVideoVisual {
  type: "FLOW" | "CARDS" | "COMPARE" | "STATS" | "NONE";
  title?: string;
  items: Array<{ label: string; detail?: string }>;
}

export interface AiLectureVideoSlide {
  heading: string;
  formula: string;
  bullets: string[];
  narration: string;
  visual?: AiLectureVideoVisual;
  htmlContent?: string;
}

interface GenerateScriptResponse {
  title: string;
  summary: string;
  slides: AiLectureVideoSlide[];
  model: string;
  sourceFileName: string;
  warnings: string[];
}

interface RenderJobResponse {
  jobId: string;
  classId: string;
  status: "QUEUED" | "RENDERING" | "SAVING" | "COMPLETED" | "FAILED";
  stage: string;
  percent: number;
  message: string;
  durationSec?: number;
  material?: Material;
  error?: string;
}

export interface AiLectureVideoPanelProps {
  classId: string;
  roleCode: RoleCode;
  lectureTitle: string;
  visibility: "PUBLISHED" | "HIDDEN";
  attachedAssignmentIds: string[];
  onSuggestTitle: (title: string) => void;
  onNotify: (message: string, type?: "success" | "error" | "info") => void;
  onVideoLectureCreated: (material: Material) => void;
  onBusyChange?: (busy: boolean) => void;
}

const ACCEPTED_DOCUMENT_EXTENSIONS = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp";

const AI_ADD_SLIDE_PRESETS = [
  "Thêm 1 slide ví dụ minh họa thực tế",
  "Thêm 1 slide bài tập vận dụng ngắn",
  "Thêm 1 slide tổng kết trọng tâm",
];

const AI_REFINE_SLIDE_PRESETS = [
  "Viết ngắn gọn, súc tích hơn",
  "Đổi sang sơ đồ luồng FLOW",
  "Chuyển sang so sánh 2 cột COMPARE",
  "Viết lại lời giảng tự nhiên hơn",
];

/** Kiểm tra tài liệu trong kho lớp có đúng định dạng hỗ trợ trích xuất kịch bản video AI không. */
function isSupportedLectureSourceMaterial(material: Material): boolean {
  const name = (material.name ?? "").toLowerCase();
  const mime = (material.mimeType ?? "").toLowerCase();
  return (
    mime === "application/pdf" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mime === "text/plain" ||
    mime === "text/markdown" ||
    mime === "image/png" ||
    mime === "image/jpeg" ||
    mime === "image/webp" ||
    /\.(pdf|docx|txt|md|png|jpe?g|webp)$/.test(name)
  );
}

/** Bảng tạo video bài giảng từ tệp tải lên hoặc tài liệu có sẵn trong lớp (Sinh kịch bản -> Duyệt/Sửa có KaTeX -> Render MP4). */
export function AiLectureVideoPanel({
  classId,
  roleCode,
  lectureTitle,
  visibility,
  attachedAssignmentIds,
  onSuggestTitle,
  onNotify,
  onVideoLectureCreated,
  onBusyChange,
}: AiLectureVideoPanelProps) {
  const [sourceMode, setSourceMode] = useState<"UPLOAD" | "EXISTING">("UPLOAD");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [classMaterials, setClassMaterials] = useState<Material[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState("");
  const [voice, setVoice] = useState<AiLectureVideoVoice>("vi-VN-HoaiMyNeural");
  const [theme, setTheme] = useState<AiLectureVideoTheme>("chalkboard");
  const [detailLevel, setDetailLevel] = useState<AiLectureVideoDetailLevel>("CONCISE");

  const [generatingScript, setGeneratingScript] = useState(false);
  const [scriptModel, setScriptModel] = useState("");
  const [scriptSummary, setScriptSummary] = useState("");
  const [scriptWarnings, setScriptWarnings] = useState<string[]>([]);
  const [slides, setSlides] = useState<AiLectureVideoSlide[]>([]);
  const [errorMessage, setErrorMessage] = useState("");

  // Trạng thái trợ lý AI thêm slide mới hoặc chỉnh sửa từng slide cụ thể.
  const [aiAddOpen, setAiAddOpen] = useState(false);
  const [aiAddPrompt, setAiAddPrompt] = useState("");
  const [aiAddingSlide, setAiAddingSlide] = useState(false);
  const [aiRefineIdx, setAiRefineIdx] = useState<number | null>(null);
  const [aiRefinePrompt, setAiRefinePrompt] = useState("");
  const [aiRefiningIdx, setAiRefiningIdx] = useState<number | null>(null);
  const [previousSlideSnapshots, setPreviousSlideSnapshots] = useState<Record<number, AiLectureVideoSlide>>({});

  const [renderJob, setRenderJob] = useState<RenderJobResponse | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const isRendering =
    renderJob !== null &&
    (renderJob.status === "QUEUED" || renderJob.status === "RENDERING" || renderJob.status === "SAVING");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    onBusyChange?.(generatingScript || isRendering || aiAddingSlide || aiRefiningIdx !== null);
  }, [aiAddingSlide, aiRefiningIdx, generatingScript, isRendering, onBusyChange]);

  useEffect(() => {
    if (!classId) return;
    const controller = new AbortController();
    setLoadingMaterials(true);
    void searchMaterialsPage(
      { classId, kind: "materials", page: 1, pageSize: 50 },
      { roleCode, signal: controller.signal },
    )
      .then((res) => {
        if (!mountedRef.current) return;
        const supported = res.items.filter(isSupportedLectureSourceMaterial);
        setClassMaterials(supported);
      })
      .catch(() => {
        // Không làm gián đoạn luồng tải tệp từ máy nếu nạp danh sách tài liệu lớp thất bại.
      })
      .finally(() => {
        if (mountedRef.current) setLoadingMaterials(false);
      });
    return () => controller.abort();
  }, [classId, roleCode]);

  const hasSelectedSource =
    sourceMode === "EXISTING" ? Boolean(selectedMaterialId) : Boolean(sourceFile);

  /** Chọn tệp tài liệu nguồn và kiểm tra dung lượng hợp lệ trước khi gửi lên AI. */
  const handleDocumentChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage("Tệp tài liệu không được vượt quá 15 MB.");
      return;
    }
    setErrorMessage("");
    setSourceFile(file);
    setSelectedMaterialId("");
  };

  /** Gọi API trích xuất tài liệu (tải lên hoặc tài liệu có sẵn trong lớp) và sinh kịch bản slide kèm lời đọc tự nhiên. */
  const handleGenerateScript = async () => {
    if (sourceMode === "EXISTING") {
      if (!selectedMaterialId) {
        setErrorMessage("Vui lòng chọn một tài liệu có sẵn trong lớp.");
        return;
      }
    } else if (!sourceFile) {
      setErrorMessage("Vui lòng chọn một tệp tài liệu (PDF, DOCX, TXT, Markdown hoặc Ảnh).");
      return;
    }
    setGeneratingScript(true);
    setErrorMessage("");
    setRenderJob(null);
    try {
      const form = new FormData();
      if (sourceMode === "EXISTING") {
        form.append("materialId", selectedMaterialId);
      } else if (sourceFile) {
        form.append("file", sourceFile);
      }
      form.append("detailLevel", detailLevel);
      form.append("language", voice.startsWith("en-") ? "EN" : "VI");

      const result = await apiRequest<GenerateScriptResponse>(
        `/instructor/classes/${encodeURIComponent(classId)}/lecture-videos/script`,
        {
          method: "POST",
          roleCode,
          body: form,
        },
      );
      if (!mountedRef.current) return;
      setSlides(result.slides);
      setScriptModel(result.model);
      setScriptSummary(result.summary);
      setScriptWarnings(result.warnings ?? []);
      if (!lectureTitle.trim() && result.title) {
        onSuggestTitle(result.title);
      }
      onNotify(`AI đã tạo kịch bản gồm ${result.slides.length} slide. Bạn có thể chỉnh sửa trước khi tạo video.`, "success");
    } catch (cause) {
      if (!mountedRef.current) return;
      const msg = cause instanceof Error ? cause.message : "Không thể sinh kịch bản từ tài liệu.";
      setErrorMessage(msg);
      onNotify(msg, "error");
    } finally {
      if (mountedRef.current) setGeneratingScript(false);
    }
  };

  /** Cập nhật một trường cụ thể của slide trong danh sách kịch bản đang duyệt. */
  const updateSlide = (index: number, patch: Partial<AiLectureVideoSlide>) => {
    setSlides((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  /** Thêm một slide mới vào cuối kịch bản bài giảng. */
  const addSlide = () => {
    if (slides.length >= 20) return;
    setSlides((prev) => [
      ...prev,
      {
        heading: `Phần ${prev.length + 1}`,
        formula: "",
        bullets: ["Nội dung trọng tâm"],
        narration: "Tiếp theo, chúng ta cùng tìm hiểu phần nội dung này.",
      },
    ]);
  };

  /** Xóa một slide khỏi kịch bản nếu còn nhiều hơn 1 slide. */
  const removeSlide = (index: number) => {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, idx) => idx !== index));
  };

  /** Theo dõi tiến độ tác vụ render MP4 theo chu kỳ 1.2 giây cho đến khi hoàn tất hoặc thất bại. */
  const pollRenderJob = (jobId: string) => {
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    pollTimerRef.current = setTimeout(async () => {
      try {
        const status = await apiRequest<RenderJobResponse>(
          `/instructor/classes/${encodeURIComponent(classId)}/lecture-videos/jobs/${encodeURIComponent(jobId)}`,
          { method: "GET", roleCode },
        );
        if (!mountedRef.current) return;
        setRenderJob(status);
        if (status.status === "COMPLETED" && status.material) {
          onNotify("Đã tạo và lưu video bài giảng AI thành công.", "success");
          onVideoLectureCreated(status.material);
          return;
        }
        if (status.status === "FAILED") {
          const err = status.error || status.message || "Tạo video bài giảng thất bại.";
          setErrorMessage(err);
          onNotify(err, "error");
          return;
        }
        pollRenderJob(jobId);
      } catch (cause) {
        if (!mountedRef.current) return;
        const err = cause instanceof Error ? cause.message : "Mất kết nối khi theo dõi tiến độ tạo video.";
        setErrorMessage(err);
        setRenderJob((prev) => (prev ? { ...prev, status: "FAILED", error: err } : null));
        onNotify(err, "error");
      }
    }, 1200);
  };

  /** Gửi kịch bản đã duyệt lên backend để render video MP4 chạy nền và lưu vào bài giảng lớp. */
  const handleStartRender = async () => {
    const finalTitle = lectureTitle.trim();
    if (finalTitle.length < 2) {
      setErrorMessage("Vui lòng nhập Tên bài giảng (tối thiểu 2 ký tự) ở cột bên phải trước khi tạo video.");
      return;
    }
    if (slides.length === 0) {
      setErrorMessage("Cần có ít nhất 1 slide kịch bản trước khi tạo video.");
      return;
    }
    const invalidIndex = slides.findIndex((s) => !s.heading.trim() || !s.narration.trim());
    if (invalidIndex >= 0) {
      setErrorMessage(`Slide #${invalidIndex + 1} cần có đủ Tiêu đề và Lời giảng đọc.`);
      return;
    }

    setErrorMessage("");
    try {
      const started = await apiRequest<RenderJobResponse>(
        `/instructor/classes/${encodeURIComponent(classId)}/lecture-videos/render`,
        {
          method: "POST",
          roleCode,
          body: JSON.stringify({
            title: finalTitle,
            slides: slides.map((s) => ({
              heading: s.heading.trim(),
              formula: s.formula.trim(),
              bullets: s.bullets.map((b) => b.trim()).filter(Boolean),
              narration: s.narration.trim(),
              ...(s.visual ? { visual: s.visual } : {}),
              ...(s.htmlContent?.trim() ? { htmlContent: s.htmlContent.trim() } : {}),
            })),
            voice,
            theme,
            visibility,
            attachedAssignmentIds,
          }),
        },
      );
      if (!mountedRef.current) return;
      setRenderJob(started);
      pollRenderJob(started.jobId);
    } catch (cause) {
      if (!mountedRef.current) return;
      const err = cause instanceof Error ? cause.message : "Không thể khởi chạy tiến trình tạo video.";
      setErrorMessage(err);
      onNotify(err, "error");
    }
  };

  /** Gọi AI tạo mới 1 slide theo yêu cầu giảng viên rồi chèn vào cuối danh sách. */
  const handleAiAddSlide = async () => {
    const prompt = aiAddPrompt.trim();
    if (!prompt || aiAddingSlide || isRendering || slides.length >= 20) return;
    setAiAddingSlide(true);
    setErrorMessage("");
    try {
      const language = voice.startsWith("en-") ? "EN" : "VI";
      const result = await apiRequest<{ slide: AiLectureVideoSlide; model: string }>(
        `/instructor/classes/${encodeURIComponent(classId)}/lecture-videos/slides/ai-assist`,
        {
          method: "POST",
          roleCode,
          body: JSON.stringify({
            mode: "CREATE",
            instruction: prompt,
            lectureTitle: lectureTitle.trim(),
            language,
            existingHeadings: slides.map((item) => item.heading).filter(Boolean),
          }),
        },
      );
      if (!mountedRef.current) return;
      setSlides((prev) => [...prev, result.slide]);
      setAiAddPrompt("");
      setAiAddOpen(false);
      onNotify("AI đã tạo thêm 1 slide mới vào kịch bản.", "success");
    } catch (cause) {
      if (!mountedRef.current) return;
      const err = cause instanceof Error ? cause.message : "Không thể nhờ AI tạo slide mới.";
      setErrorMessage(err);
      onNotify(err, "error");
    } finally {
      if (mountedRef.current) setAiAddingSlide(false);
    }
  };

  /** Gọi AI tinh chỉnh 1 slide cụ thể và lưu bản sao trước đó để giảng viên có thể hoàn tác. */
  const handleAiRefineSlide = async (index: number) => {
    const prompt = aiRefinePrompt.trim();
    const target = slides[index];
    if (!prompt || !target || aiRefiningIdx !== null || isRendering) return;
    setAiRefiningIdx(index);
    setErrorMessage("");
    try {
      const language = voice.startsWith("en-") ? "EN" : "VI";
      const result = await apiRequest<{ slide: AiLectureVideoSlide; model: string }>(
        `/instructor/classes/${encodeURIComponent(classId)}/lecture-videos/slides/ai-assist`,
        {
          method: "POST",
          roleCode,
          body: JSON.stringify({
            mode: "REFINE",
            instruction: prompt,
            lectureTitle: lectureTitle.trim(),
            language,
            existingHeadings: slides.map((item) => item.heading).filter(Boolean),
            targetSlide: {
              heading: target.heading.trim() || `Slide ${index + 1}`,
              formula: target.formula.trim(),
              bullets: target.bullets.map((b) => b.trim()).filter(Boolean),
              narration: target.narration.trim() || target.heading.trim() || `Slide ${index + 1}`,
              ...(target.visual ? { visual: target.visual } : {}),
              ...(target.htmlContent ? { htmlContent: target.htmlContent } : {}),
            },
          }),
        },
      );
      if (!mountedRef.current) return;
      setPreviousSlideSnapshots((prev) => ({ ...prev, [index]: target }));
      setSlides((prev) => prev.map((item, i) => (i === index ? result.slide : item)));
      setAiRefinePrompt("");
      setAiRefineIdx(null);
      onNotify(`AI đã cập nhật xong Slide ${index + 1}.`, "success");
    } catch (cause) {
      if (!mountedRef.current) return;
      const err = cause instanceof Error ? cause.message : "Không thể nhờ AI chỉnh sửa slide.";
      setErrorMessage(err);
      onNotify(err, "error");
    } finally {
      if (mountedRef.current) setAiRefiningIdx(null);
    }
  };

  /** Hoàn tác slide về phiên bản ngay trước lần AI chỉnh sửa gần nhất. */
  const handleUndoAiRefine = (index: number) => {
    const snapshot = previousSlideSnapshots[index];
    if (!snapshot) return;
    setSlides((prev) => prev.map((item, i) => (i === index ? snapshot : item)));
    setPreviousSlideSnapshots((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Bước 1A: Chọn tài liệu và cấu hình giọng đọc / giao diện */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Tài liệu nguồn (PDF, DOCX, TXT, Markdown hoặc Ảnh):
          </label>
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              disabled={generatingScript || isRendering}
              onClick={() => {
                setSourceMode("UPLOAD");
                setErrorMessage("");
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition cursor-pointer ${
                sourceMode === "UPLOAD"
                  ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <UploadCloud size={12} />
              <span>Tải từ máy</span>
            </button>
            <button
              type="button"
              disabled={generatingScript || isRendering}
              onClick={() => {
                setSourceMode("EXISTING");
                setErrorMessage("");
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition cursor-pointer ${
                sourceMode === "EXISTING"
                  ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <FolderOpen size={12} />
              <span>Tài liệu có sẵn ({classMaterials.length})</span>
            </button>
          </div>
        </div>

        {sourceMode === "UPLOAD" ? (
          <label className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-lg p-4 block text-center cursor-pointer hover:border-sky-500 transition">
            <input
              type="file"
              accept={ACCEPTED_DOCUMENT_EXTENSIONS}
              onChange={handleDocumentChange}
              disabled={generatingScript || isRendering}
              className="hidden"
            />
            <UploadCloud size={24} className="mx-auto text-sky-500 mb-1" />
            <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
              {sourceFile ? sourceFile.name : "Bấm để chọn tệp tài liệu bài giảng từ máy"}
            </span>
            <span className="block text-[10px] text-slate-400 mt-0.5">
              Hỗ trợ PDF, DOCX, TXT, Markdown, PNG/JPG (tối đa 15 MB)
            </span>
          </label>
        ) : loadingMaterials ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 size={14} className="animate-spin text-sky-600" />
            <span>Đang tải danh sách tài liệu của lớp...</span>
          </div>
        ) : classMaterials.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center space-y-1.5">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Lớp chưa có tệp tài liệu hỗ trợ (PDF, DOCX, TXT, Ảnh).
            </p>
            <button
              type="button"
              onClick={() => setSourceMode("UPLOAD")}
              className="text-xs font-bold text-sky-600 hover:underline cursor-pointer"
            >
              Chuyển sang tải tệp từ máy
            </button>
          </div>
        ) : (
          <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
            {classMaterials.map((material) => {
              const isSelected = selectedMaterialId === material.id;
              return (
                <button
                  key={material.id}
                  type="button"
                  disabled={generatingScript || isRendering}
                  onClick={() => {
                    setSelectedMaterialId(material.id);
                    setSourceFile(null);
                    setErrorMessage("");
                    if (!lectureTitle.trim()) {
                      onSuggestTitle(material.name.replace(/\.[^.]+$/, ""));
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? "bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText
                      size={14}
                      className={isSelected ? "text-sky-600 shrink-0" : "text-slate-400 shrink-0"}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold truncate">{material.name}</span>
                      <span className="block text-[10px] text-slate-400 truncate">
                        {material.folder || "Tài liệu lớp"} · {formatFileSize(material.sizeBytes)}
                      </span>
                    </div>
                  </div>
                  {isSelected && (
                    <CheckCircle2 size={15} className="text-sky-600 dark:text-sky-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Giọng đọc bài giảng
            </label>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value as AiLectureVideoVoice)}
              disabled={generatingScript || isRendering}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
            >
              <option value="vi-VN-HoaiMyNeural">Tiếng Việt (Nữ - Hoài My)</option>
              <option value="vi-VN-NamMinhNeural">Tiếng Việt (Nam - Nam Minh)</option>
              <option value="en-US-AriaNeural">English (Female - Aria)</option>
              <option value="en-US-GuyNeural">English (Male - Guy)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Phong cách slide
            </label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as AiLectureVideoTheme)}
              disabled={generatingScript || isRendering}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
            >
              <option value="chalkboard">Bảng xanh phấn trắng</option>
              <option value="dark">Tối hiện đại (Dark)</option>
              <option value="light">Sáng học thuật (Light)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              Độ dài kịch bản
            </label>
            <select
              value={detailLevel}
              onChange={(e) => setDetailLevel(e.target.value as AiLectureVideoDetailLevel)}
              disabled={generatingScript || isRendering}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
            >
              <option value="CONCISE">Ngắn gọn (4–6 slide)</option>
              <option value="DETAILED">Chi tiết (7–12 slide)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerateScript()}
          disabled={!hasSelectedSource || generatingScript || isRendering}
          className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
        >
          {generatingScript ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>AI đang đọc tài liệu &amp; soạn kịch bản bài giảng...</span>
            </>
          ) : (
            <>
              {slides.length > 0 ? <RefreshCw size={14} /> : <Sparkles size={14} />}
              <span>{slides.length > 0 ? "Tạo lại kịch bản AI" : "Phân tích tài liệu & Tạo kịch bản AI"}</span>
            </>
          )}
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {scriptWarnings.length > 0 && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
          {scriptWarnings.map((warning, idx) => (
            <p key={idx}>• {warning}</p>
          ))}
        </div>
      )}

      {/* Bước 1B: Duyệt và chỉnh sửa kịch bản slide có xem trước KaTeX */}
      {slides.length > 0 && (
        <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                Kịch bản bài giảng ({slides.length} slide)
              </span>
              {scriptModel && (
                <span className="ml-2 text-[10px] font-semibold text-slate-400">
                  Model: {scriptModel}
                </span>
              )}
              {scriptSummary && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{scriptSummary}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAiAddOpen((prev) => !prev);
                  setAiRefineIdx(null);
                }}
                disabled={isRendering || aiAddingSlide || aiRefiningIdx !== null || slides.length >= 20}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 disabled:opacity-40 cursor-pointer"
              >
                <Sparkles size={12} />
                <span>AI thêm slide</span>
              </button>
              <button
                type="button"
                onClick={addSlide}
                disabled={isRendering || aiAddingSlide || slides.length >= 20}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 disabled:opacity-40 cursor-pointer"
              >
                <Plus size={12} />
                <span>Thêm thủ công</span>
              </button>
            </div>
          </div>

          {aiAddOpen && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                  <Sparkles size={13} />
                  <span>Mô tả slide mới bạn muốn AI tạo thêm:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAiAddOpen(false)}
                  disabled={aiAddingSlide}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AI_ADD_SLIDE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={aiAddingSlide}
                    onClick={() => setAiAddPrompt(preset)}
                    className="px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={aiAddPrompt}
                  onChange={(e) => setAiAddPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAiAddSlide();
                    }
                  }}
                  disabled={aiAddingSlide}
                  placeholder="Ví dụ: Thêm 1 slide ví dụ bài tập tính cạnh huyền với số 6 và 8..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleAiAddSlide()}
                  disabled={aiAddingSlide || aiAddPrompt.trim().length < 2}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {aiAddingSlide ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  <span>{aiAddingSlide ? "Đang tạo..." : "Tạo slide"}</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
            {slides.map((slide, index) => (
              <div
                key={index}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      Slide {index + 1}
                    </span>
                    {slide.htmlContent && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        SVG Minh họa
                      </span>
                    )}
                    {slide.visual && slide.visual.type !== "NONE" && slide.visual.items.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {slide.visual.type === "FLOW"
                          ? "Sơ đồ luồng"
                          : slide.visual.type === "COMPARE"
                            ? "So sánh 2 cột"
                            : slide.visual.type === "STATS"
                              ? "Điểm nhấn số liệu"
                              : "Thẻ trực quan"}{" "}
                        • {slide.visual.items.length} mục
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {previousSlideSnapshots[index] && (
                      <button
                        type="button"
                        onClick={() => handleUndoAiRefine(index)}
                        disabled={isRendering || aiRefiningIdx !== null}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                        title="Hoàn tác về bản trước khi AI sửa"
                      >
                        <RotateCcw size={11} />
                        <span>Hoàn tác</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAiRefineIdx((prev) => (prev === index ? null : index));
                        setAiRefinePrompt("");
                        setAiAddOpen(false);
                      }}
                      disabled={isRendering || aiAddingSlide || aiRefiningIdx !== null}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950 disabled:opacity-40 cursor-pointer"
                      title="Nhờ AI chỉnh sửa slide này"
                    >
                      <Wand2 size={11} />
                      <span>AI sửa</span>
                    </button>
                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSlide(index)}
                        disabled={isRendering || aiRefiningIdx !== null}
                        className="text-slate-400 hover:text-rose-500 p-1 rounded cursor-pointer"
                        title="Xóa slide"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {aiRefineIdx === index && (
                  <div className="rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 p-2.5 space-y-2">
                    <div className="flex flex-wrap gap-1">
                      {AI_REFINE_SLIDE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={aiRefiningIdx === index}
                          onClick={() => setAiRefinePrompt(preset)}
                          className="px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/60 cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={aiRefinePrompt}
                        onChange={(e) => setAiRefinePrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAiRefineSlide(index);
                          }
                        }}
                        disabled={aiRefiningIdx === index}
                        placeholder="Nhập yêu cầu sửa slide này..."
                        className="flex-1 min-w-0 px-2.5 py-1 rounded-md border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAiRefineSlide(index)}
                        disabled={aiRefiningIdx === index || aiRefinePrompt.trim().length < 2}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {aiRefiningIdx === index ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
                        <span>{aiRefiningIdx === index ? "Đang sửa..." : "Áp dụng"}</span>
                      </button>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={slide.heading}
                  onChange={(e) => updateSlide(index, { heading: e.target.value })}
                  disabled={isRendering}
                  placeholder="Tiêu đề slide..."
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                />

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Công thức nổi bật (LaTeX — tùy chọn, để trống nếu bài giảng không có công thức):
                  </label>
                  <input
                    type="text"
                    value={slide.formula}
                    onChange={(e) => updateSlide(index, { formula: e.target.value })}
                    disabled={isRendering}
                    placeholder="Để trống nếu là slide lý thuyết/văn bản thuần..."
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                  />
                  {slide.formula.trim() && (
                    <div className="mt-1.5 rounded-md border border-sky-200/70 dark:border-sky-900/60 bg-white dark:bg-slate-950 px-3 py-2 text-center overflow-x-auto">
                      <RichText className="text-xs">
                        {slide.formula.trim().startsWith("$$")
                          ? slide.formula.trim()
                          : `$$${slide.formula.trim()}$$`}
                      </RichText>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Ý chính hiển thị trên slide (mỗi dòng 1 ý, hỗ trợ $LaTeX$):
                  </label>
                  <textarea
                    rows={3}
                    value={slide.bullets.join("\n")}
                    onChange={(e) =>
                      updateSlide(index, {
                        bullets: e.target.value.split(/\r?\n/),
                      })
                    }
                    disabled={isRendering}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Lời giảng đọc thành tiếng (viết bằng chữ tự nhiên, không dùng ký hiệu LaTeX):
                  </label>
                  <textarea
                    rows={3}
                    value={slide.narration}
                    onChange={(e) => updateSlide(index, { narration: e.target.value })}
                    disabled={isRendering}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Tiến trình render video MP4 */}
          {renderJob && (
            <div className="rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                <span className="flex items-center gap-1.5">
                  {renderJob.status === "COMPLETED" ? (
                    <CheckCircle2 size={15} className="text-emerald-600" />
                  ) : renderJob.status === "FAILED" ? (
                    <AlertCircle size={15} className="text-rose-500" />
                  ) : (
                    <Loader2 size={15} className="animate-spin text-sky-600" />
                  )}
                  <span>{renderJob.message}</span>
                </span>
                <span>{renderJob.percent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-sky-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    renderJob.status === "FAILED"
                      ? "bg-rose-500"
                      : renderJob.status === "COMPLETED"
                        ? "bg-emerald-500"
                        : "bg-sky-600"
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, renderJob.percent))}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleStartRender()}
            disabled={isRendering || generatingScript}
            className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {isRendering ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>Đang tạo video bài giảng MP4 ({renderJob?.percent ?? 0}%)...</span>
              </>
            ) : (
              <>
                <Film size={15} />
                <span>Tạo video MP4 & Lưu thành bài giảng</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
