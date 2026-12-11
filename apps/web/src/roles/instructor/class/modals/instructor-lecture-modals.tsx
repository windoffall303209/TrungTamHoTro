"use client";

import { Link as LinkIcon, UploadCloud, X } from "lucide-react";
import type { ChangeEvent } from "react";
import { sanitizeSingleLineInput, sanitizeUrlInput } from "@wind-of-fall/contracts";
import {
  getLectureYoutubeId,
  type AttachableClassWork,
  type LectureItem,
} from "../instructor-class-workspace.helpers";

interface LectureAttachedWorksPickerProps {
  attachableWorks: AttachableClassWork[];
  loadingAttachableWorks?: boolean;
  selectedWorkIds: string[];
  onChangeSelectedWorkIds: (ids: string[]) => void;
  onOpenCreateAssignmentNow?: () => void;
}

/** Hiển thị danh sách bài tập trắc nghiệm và tự luận của lớp để đính kèm vào bài giảng. */
function LectureAttachedWorksPicker({
  attachableWorks,
  loadingAttachableWorks,
  selectedWorkIds,
  onChangeSelectedWorkIds,
  onOpenCreateAssignmentNow,
}: LectureAttachedWorksPickerProps) {
  return (
    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Bài tập đi kèm:
      </label>
      {loadingAttachableWorks && attachableWorks.length === 0 ? (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
          Đang tải bài tập…
        </div>
      ) : attachableWorks.length > 0 ? (
        <div className="max-h-32 overflow-y-auto space-y-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
          {attachableWorks.map((work) => (
            <label
              key={work.id}
              className="flex items-center gap-2 cursor-pointer rounded-lg px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/80"
            >
              <input
                type="checkbox"
                checked={selectedWorkIds.includes(work.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    onChangeSelectedWorkIds(
                      selectedWorkIds.includes(work.id)
                        ? selectedWorkIds
                        : [...selectedWorkIds, work.id],
                    );
                  } else {
                    onChangeSelectedWorkIds(selectedWorkIds.filter((id) => id !== work.id));
                  }
                }}
              />
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  work.kind === "EXAM"
                    ? "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                    : "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                }`}
              >
                {work.kind === "EXAM" ? "Trắc nghiệm" : "Tự luận"}
              </span>
              <span className="truncate text-slate-800 dark:text-slate-200">{work.title}</span>
            </label>
          ))}
        </div>
      ) : (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-400">
          Lớp chưa có bài tập nào.
          {onOpenCreateAssignmentNow ? (
            <>
              {" "}
              <button
                type="button"
                onClick={onOpenCreateAssignmentNow}
                className="text-sky-600 font-bold hover:underline"
              >
                + Tạo bài tập ngay
              </button>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

export interface AddLectureModalProps {
  open: boolean;
  className: string;
  lectureMethod: "LINK" | "FILE";
  lectureInputUrl: string;
  lectureUrlError: string;
  lectureDetectedPlatform: "YOUTUBE" | "FACEBOOK" | "DRIVE" | "INVALID";
  lectureFileObj: File | null;
  lectureFormTitle: string;
  lectureFormVisibility: "PUBLISHED" | "HIDDEN";
  lectureFormFolder: string;
  customLectureFolders: string[];
  attachableWorks: AttachableClassWork[];
  loadingAttachableWorks?: boolean;
  lectureAttachedAssignments: string[];
  onClose: () => void;
  onSetLectureMethod: (method: "LINK" | "FILE") => void;
  onLinkChange: (value: string) => void;
  onFileSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onSetLectureFormTitle: (title: string) => void;
  onSetLectureFormVisibility: (visibility: "PUBLISHED" | "HIDDEN") => void;
  onSetLectureFormFolder: (folder: string) => void;
  onSetLectureAttachedAssignments: (ids: string[]) => void;
  onOpenCreateAssignmentNow: () => void;
  onSaveLecture: () => void;
}

/** Hộp thoại hai vùng thêm bài giảng mới (liên kết video hoặc tệp tải lên). */
export function AddLectureModal({
  open,
  className,
  lectureMethod,
  lectureInputUrl,
  lectureUrlError,
  lectureDetectedPlatform,
  lectureFileObj,
  lectureFormTitle,
  lectureFormVisibility,
  lectureFormFolder,
  customLectureFolders,
  attachableWorks,
  loadingAttachableWorks,
  lectureAttachedAssignments,
  onClose,
  onSetLectureMethod,
  onLinkChange,
  onFileSelect,
  onSetLectureFormTitle,
  onSetLectureFormVisibility,
  onSetLectureFormFolder,
  onSetLectureAttachedAssignments,
  onOpenCreateAssignmentNow,
  onSaveLecture,
}: AddLectureModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Thêm bài giảng mới vào lớp {className}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid md:grid-cols-2 gap-6">
          <div className="space-y-4 border-r border-slate-100 dark:border-slate-800 pr-0 md:pr-6">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-600 block">
              Bước 1: Chọn cách thêm bài giảng
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSetLectureMethod("LINK")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  lectureMethod === "LINK"
                    ? "bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-700"
                    : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                <LinkIcon size={14} />
                <span>Dán liên kết</span>
              </button>
              <button
                type="button"
                onClick={() => onSetLectureMethod("FILE")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  lectureMethod === "FILE"
                    ? "bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-700"
                    : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                <UploadCloud size={14} />
                <span>Tải tệp từ máy</span>
              </button>
            </div>

            {lectureMethod === "LINK" && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Dán liên kết (YouTube, Facebook, Google Drive):
                </label>
                <div className="relative">
                  <input
                    type="url"
                    maxLength={1000}
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={lectureInputUrl}
                    onChange={(e) => onLinkChange(sanitizeUrlInput(e.target.value, 1000))}
                    className={`w-full px-3 py-2 pr-9 rounded-xl border text-xs ${
                      lectureUrlError
                        ? "border-rose-500 bg-rose-50/20 text-rose-700"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    }`}
                  />
                  {lectureDetectedPlatform !== "INVALID" && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-600 font-extrabold text-[10px]">
                      ✓ {lectureDetectedPlatform}
                    </span>
                  )}
                </div>
                {lectureUrlError && <p className="text-[11px] text-rose-500 font-bold">{lectureUrlError}</p>}
              </div>
            )}

            {lectureMethod === "FILE" && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tải tệp bài giảng (PDF, Word, PPTX, Ảnh):
                </label>
                <label className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-5 block text-center cursor-pointer hover:border-sky-500 transition">
                  <input type="file" onChange={onFileSelect} className="hidden" />
                  <UploadCloud size={28} className="mx-auto text-sky-500 mb-1" />
                  <span className="block text-xs font-bold">Bấm để chọn tệp từ máy</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">Hỗ trợ PDF, DOCX, PPTX, Ảnh</span>
                </label>

                {lectureFileObj && (
                  <div className="space-y-1.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                    <div className="font-bold text-[11px] break-all">
                      <span>{lectureFileObj.name}</span>
                    </div>
                    <p className="text-[10px] text-slate-500">Đã chọn tệp. Tệp sẽ được tải lên khi lưu bài giảng.</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            className={`space-y-4 transition-all duration-280 ${
              lectureMethod === "LINK" || lectureFileObj !== null
                ? "opacity-100 translate-x-0"
                : "opacity-40 pointer-events-none translate-x-4"
            }`}
          >
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 block">
              Bước 2: Thông tin bài giảng & Đính kèm
            </span>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tên bài giảng <span className="text-rose-500">*</span>:
              </label>
              <input
                type="text"
                maxLength={255}
                placeholder="Ví dụ: Bài giảng số 1..."
                value={lectureFormTitle}
                onChange={(e) => onSetLectureFormTitle(sanitizeSingleLineInput(e.target.value, 255))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Trạng thái hiển thị:
              </label>
              <select
                value={lectureFormVisibility}
                onChange={(e) => onSetLectureFormVisibility(e.target.value as "PUBLISHED" | "HIDDEN")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="PUBLISHED">Hiển thị với học sinh</option>
                <option value="HIDDEN">Ẩn với học sinh</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Thư mục lưu trữ bài giảng:
              </label>
              <div className="flex gap-2">
                <select
                  value={lectureFormFolder}
                  onChange={(e) => onSetLectureFormFolder(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                >
                  {customLectureFolders.length === 0 && (
                    <option value="">Chưa có thư mục bài giảng</option>
                  )}
                  {Array.from(new Set(customLectureFolders.filter(Boolean))).map((f) => (
                    <option key={f} value={f}>
                      📁 {f}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Đang lưu vào thư mục: <strong className="text-purple-600 dark:text-purple-400">{lectureFormFolder}</strong>
              </span>
            </div>

            <LectureAttachedWorksPicker
              attachableWorks={attachableWorks}
              loadingAttachableWorks={loadingAttachableWorks}
              selectedWorkIds={lectureAttachedAssignments}
              onChangeSelectedWorkIds={onSetLectureAttachedAssignments}
              onOpenCreateAssignmentNow={onOpenCreateAssignmentNow}
            />

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={onSaveLecture}
                className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition"
              >
                Lưu bài giảng
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface EditLectureModalProps {
  open: boolean;
  editingLecture: LectureItem | null;
  editLectureMethod: "LINK" | "FILE";
  editLectureInputUrl: string;
  editLectureUrlError: string;
  editLectureDetectedPlatform: "YOUTUBE" | "FACEBOOK" | "DRIVE" | "INVALID";
  editLectureFileObj: File | null;
  editLectureFormTitle: string;
  editLectureFormFolder: string;
  editLectureFormVisibility: "PUBLISHED" | "HIDDEN";
  lectureFolders: string[];
  attachableWorks: AttachableClassWork[];
  loadingAttachableWorks?: boolean;
  editLectureAttachedAssignments: string[];
  onClose: () => void;
  onSetEditLectureMethod: (method: "LINK" | "FILE") => void;
  onEditLinkChange: (value: string) => void;
  onEditFileSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onSetEditLectureFormTitle: (title: string) => void;
  onSetEditLectureFormFolder: (folder: string) => void;
  onSetEditLectureFormVisibility: (visibility: "PUBLISHED" | "HIDDEN") => void;
  onSetEditLectureAttachedAssignments: (ids: string[]) => void;
  onSaveEditLecture: () => void;
}

/** Hộp thoại hai vùng chỉnh sửa thông tin và nguồn của bài giảng hiện có. */
export function EditLectureModal({
  open,
  editingLecture,
  editLectureMethod,
  editLectureInputUrl,
  editLectureUrlError,
  editLectureDetectedPlatform,
  editLectureFileObj,
  editLectureFormTitle,
  editLectureFormFolder,
  editLectureFormVisibility,
  lectureFolders,
  attachableWorks,
  loadingAttachableWorks,
  editLectureAttachedAssignments,
  onClose,
  onSetEditLectureMethod,
  onEditLinkChange,
  onEditFileSelect,
  onSetEditLectureFormTitle,
  onSetEditLectureFormFolder,
  onSetEditLectureFormVisibility,
  onSetEditLectureAttachedAssignments,
  onSaveEditLecture,
}: EditLectureModalProps) {
  if (!open || !editingLecture) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Chỉnh sửa bài giảng: {editingLecture.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid md:grid-cols-2 gap-6">
          <div className="space-y-4 border-r border-slate-100 dark:border-slate-800 pr-0 md:pr-6">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-600 block">
              Bước 1: Nguồn bài giảng (Link hoặc Tệp tải lên)
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSetEditLectureMethod("LINK")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  editLectureMethod === "LINK"
                    ? "bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-700"
                    : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                <LinkIcon size={14} />
                <span>Dán liên kết</span>
              </button>
              <button
                type="button"
                onClick={() => onSetEditLectureMethod("FILE")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  editLectureMethod === "FILE"
                    ? "bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-700"
                    : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                <UploadCloud size={14} />
                <span>Tải tệp từ máy</span>
              </button>
            </div>

            {editLectureMethod === "LINK" && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Liên kết video bài giảng (YouTube, Facebook, Google Drive):
                </label>
                <div className="relative">
                  <input
                    type="url"
                    maxLength={1000}
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={editLectureInputUrl}
                    onChange={(e) => onEditLinkChange(sanitizeUrlInput(e.target.value, 1000))}
                    className={`w-full px-3 py-2 pr-9 rounded-xl border text-xs ${
                      editLectureUrlError
                        ? "border-rose-500 bg-rose-50/20 text-rose-700"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    }`}
                  />
                  {editLectureDetectedPlatform !== "INVALID" && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-600 font-extrabold text-[10px]">
                      ✓ {editLectureDetectedPlatform}
                    </span>
                  )}
                </div>
                {editLectureUrlError && (
                  <p className="text-[11px] text-rose-500 font-bold">{editLectureUrlError}</p>
                )}

                {getLectureYoutubeId(editLectureInputUrl) && (
                  <div className="mt-2 rounded-xl overflow-hidden aspect-video bg-black border border-slate-200 dark:border-slate-700 shadow-sm">
                    <iframe
                      src={`https://www.youtube.com/embed/${getLectureYoutubeId(editLectureInputUrl)}`}
                      className="w-full h-full border-0"
                      title="Xem trước video bài giảng"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    />
                  </div>
                )}
              </div>
            )}

            {editLectureMethod === "FILE" && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Chọn tệp bài giảng mới từ máy tính (PPTX, Video, PDF):
                </label>
                <label className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-5 block text-center cursor-pointer hover:border-sky-500 transition">
                  <input type="file" onChange={onEditFileSelect} className="hidden" />
                  <UploadCloud size={28} className="mx-auto text-sky-500 mb-1" />
                  <span className="block text-xs font-bold">Bấm để chọn tệp thay thế</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">
                    Hỗ trợ PowerPoint (.pptx), Video (.mp4), PDF, Word
                  </span>
                </label>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                  <div className="flex justify-between font-bold text-[11px]">
                    <span className="truncate max-w-[200px]">
                      {editLectureFileObj
                        ? `Tệp mới: ${editLectureFileObj.name}`
                        : `Tệp hiện tại: ${editingLecture.sourceUrl || editingLecture.title}`}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {editLectureFileObj
                      ? "Đã chọn tệp thay thế. Tệp sẽ được tải lên khi lưu thay đổi."
                      : "Chưa chọn tệp thay thế."}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 block">
              Bước 2: Cập nhật thông tin bài giảng
            </span>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tên bài giảng <span className="text-rose-500">*</span>:
              </label>
              <input
                type="text"
                maxLength={255}
                value={editLectureFormTitle}
                onChange={(e) => onSetEditLectureFormTitle(sanitizeSingleLineInput(e.target.value, 255))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Thư mục lưu trữ:
              </label>
              <div className="flex gap-2">
                <select
                  value={editLectureFormFolder}
                  onChange={(e) => onSetEditLectureFormFolder(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
                >
                  {Array.from(
                    new Set(
                      [...lectureFolders, editLectureFormFolder, "Bài giảng chung"].filter(Boolean),
                    ),
                  ).map((f) => (
                    <option key={f} value={f}>
                      📁 {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Trạng thái hiển thị:
              </label>
              <select
                value={editLectureFormVisibility}
                onChange={(e) => onSetEditLectureFormVisibility(e.target.value as "PUBLISHED" | "HIDDEN")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="PUBLISHED">Hiển thị với học sinh</option>
                <option value="HIDDEN">Ẩn với học sinh</option>
              </select>
            </div>

            <LectureAttachedWorksPicker
              attachableWorks={attachableWorks}
              loadingAttachableWorks={loadingAttachableWorks}
              selectedWorkIds={editLectureAttachedAssignments}
              onChangeSelectedWorkIds={onSetEditLectureAttachedAssignments}
            />
          </div>
        </div>

        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onSaveEditLecture}
            className="px-5 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 shadow-xs cursor-pointer"
          >
            Lưu toàn bộ thay đổi
          </button>
        </div>
      </div>
    </div>
  );
}
