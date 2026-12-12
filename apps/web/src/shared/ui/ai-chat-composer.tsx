"use client";

import { ArrowUp, Plus, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export interface AiChatAttachedImage {
  name: string;
  dataUrl: string;
}

export interface AiChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  attachedImage: AiChatAttachedImage | null;
  onAttachImage: (image: AiChatAttachedImage | null) => void;
  onImageError?: (message: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  placeholder: string;
  inputAriaLabel: string;
  submitAriaLabel: string;
  maxLength?: number;
}

/** Đọc tệp ảnh người dùng chọn hoặc dán thành Data URL sau khi kiểm tra định dạng và dung lượng (<= 4 MB). */
function readValidatedImageFile(
  file: File,
  onLoaded: (image: AiChatAttachedImage) => void,
  onError: (message: string) => void,
): void {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    onError("Chỉ hỗ trợ ảnh định dạng PNG, JPEG hoặc WebP.");
    return;
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    onError("Ảnh đính kèm không được vượt quá 4 MB.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      onLoaded({ name: file.name || "image.png", dataUrl: reader.result });
    } else {
      onError("Không đọc được dữ liệu ảnh.");
    }
  };
  reader.onerror = () => onError("Không đọc được tệp ảnh đã chọn.");
  reader.readAsDataURL(file);
}

/** Thanh nhập chat AI dạng viên thuốc tối giản kèm nút + đính kèm ảnh và nút gửi tròn. */
export function AiChatComposer({
  value,
  onChange,
  attachedImage,
  onAttachImage,
  onImageError,
  onSubmit,
  disabled = false,
  placeholder,
  inputAriaLabel,
  submitAriaLabel,
  maxLength = 1000,
}: AiChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const canSend =
    !disabled && (value.trim().length >= 2 || Boolean(attachedImage));

  // Tự động co giãn chiều cao textarea theo nội dung (giữ đúng 1 dòng gọn khi trống, tối đa ~4 dòng khi gõ).
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!value) {
      el.style.height = "";
      return;
    }
    el.style.height = "0px";
    el.style.height = `${Math.max(28, Math.min(el.scrollHeight, 112))}px`;
  }, [value]);

  const reportError = (message: string) => {
    setLocalError(message);
    onImageError?.(message);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLocalError(null);
    readValidatedImageFile(
      file,
      (loaded) => onAttachImage(loaded),
      (msg) => reportError(msg),
    );
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          setLocalError(null);
          readValidatedImageFile(
            file,
            (loaded) => onAttachImage(loaded),
            (msg) => reportError(msg),
          );
          return;
        }
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) onSubmit();
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSend) onSubmit();
  };

  return (
    <div className="space-y-1.5">
      {localError && !onImageError ? (
        <p role="alert" className="px-2 text-xs font-medium text-rose-600 dark:text-rose-400">
          {localError}
        </p>
      ) : null}

      <form
        onSubmit={handleFormSubmit}
        className={`border border-slate-200/90 bg-slate-100/80 transition-colors focus-within:border-sky-500/80 focus-within:bg-white dark:border-slate-700/80 dark:bg-slate-900 dark:focus-within:border-sky-500/70 dark:focus-within:bg-slate-900 ${
          attachedImage ? "rounded-2xl px-3 py-2 space-y-2" : "rounded-full px-2 py-1.5"
        }`}
      >
        {attachedImage ? (
          <div className="flex items-center gap-2.5 pl-1">
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={attachedImage.dataUrl}
                alt={attachedImage.name}
                className="size-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                aria-label="Gỡ ảnh đính kèm"
                disabled={disabled}
                onClick={() => onAttachImage(null)}
                className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-slate-900 text-white hover:bg-rose-600 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-rose-500 dark:hover:text-white cursor-pointer"
              >
                <X size={11} />
              </button>
            </div>
            <span className="min-w-0 truncate text-xs text-slate-600 dark:text-slate-300">
              {attachedImage.name}
            </span>
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Chọn ảnh đính kèm cho chat AI"
            disabled={disabled}
            onChange={handleFileChange}
          />
          <button
            type="button"
            aria-label="Đính kèm ảnh"
            title="Đính kèm ảnh (PNG, JPEG, WebP · tối đa 4 MB)"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="grid size-8 shrink-0 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
          >
            <Plus size={18} />
          </button>

          <textarea
            ref={textareaRef}
            aria-label={inputAriaLabel}
            rows={1}
            maxLength={maxLength}
            disabled={disabled}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              if (localError) setLocalError(null);
            }}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent py-1 text-[13.5px] leading-5 h-7 text-slate-900 placeholder:text-slate-400 outline-none focus:ring-0 disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-400"
          />

          <button
            type="submit"
            aria-label={submitAriaLabel}
            disabled={!canSend}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-sky-600 text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-sky-500 dark:hover:bg-sky-400 cursor-pointer"
          >
            <ArrowUp size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
