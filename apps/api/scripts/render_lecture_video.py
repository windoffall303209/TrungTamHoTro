#!/usr/bin/env python3
"""Render video bài giảng Toán học (MP4) từ kịch bản JSON dùng KaTeX + Playwright + edge-tts + FFmpeg."""

from __future__ import annotations

import argparse
import asyncio
import html
import json
import logging
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import edge_tts
from gtts import gTTS
from playwright.sync_api import sync_playwright

SUPPORTED_VOICES = {
    "vi-VN-HoaiMyNeural",
    "vi-VN-NamMinhNeural",
    "en-US-AriaNeural",
    "en-US-GuyNeural",
}

SUPPORTED_THEMES = {"dark", "light", "chalkboard"}

CHROME_CANDIDATES = [
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
]


# Cấu hình logger có cấu trúc ra stderr để không làm nhiễu luồng JSON tiến độ trên stdout.
def configure_logging(verbose: bool, debug: bool) -> logging.Logger:
    level = logging.DEBUG if debug else (logging.INFO if verbose else logging.WARNING)
    logging.basicConfig(
        level=level,
        format="%(asctime)s [%(levelname)s] %(message)s",
        stream=sys.stderr,
    )
    return logging.getLogger("render_lecture_video")


# Phát sự kiện tiến độ dạng JSON line ra stdout để backend NestJS đọc theo thời gian thực.
def emit_event(event_type: str, **payload: Any) -> None:
    record = {"type": event_type, **payload}
    sys.stdout.write(json.dumps(record, ensure_ascii=False) + "\n")
    sys.stdout.flush()


# Phân tích và kiểm tra tham số dòng lệnh của công cụ render video bài giảng.
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Render video bài giảng Toán học từ kịch bản JSON (KaTeX + Playwright + edge-tts + FFmpeg)."
    )
    parser.add_argument("--input", required=True, help="Đường dẫn file JSON kịch bản bài giảng.")
    parser.add_argument("--output", required=True, help="Đường dẫn file MP4 đầu ra.")
    parser.add_argument(
        "--voice",
        default="vi-VN-HoaiMyNeural",
        help="Giọng đọc TTS (mặc định: vi-VN-HoaiMyNeural).",
    )
    parser.add_argument(
        "--tts-engine",
        default="auto",
        choices=["auto", "edge", "gtts"],
        help="Động cơ TTS: auto (thử edge-tts, dự phòng gTTS), edge, hoặc gtts.",
    )
    parser.add_argument(
        "--theme",
        default="dark",
        choices=sorted(SUPPORTED_THEMES),
        help="Giao diện slide: dark, light, chalkboard.",
    )
    parser.add_argument("--katex-dir", default="", help="Thư mục dist của katex nội bộ (tùy chọn).")
    parser.add_argument("--width", type=int, default=1280, help="Chiều rộng video (mặc định: 1280).")
    parser.add_argument("--height", type=int, default=720, help="Chiều cao video (mặc định: 720).")
    parser.add_argument("--fps", type=int, default=30, help="Khung hình mỗi giây (mặc định: 30).")
    parser.add_argument("--verbose", action="store_true", help="Hiển thị log chi tiết ra stderr.")
    parser.add_argument("--debug", action="store_true", help="Bật chế độ debug và giữ lại thư mục tạm.")
    return parser.parse_args(argv)


# Tải và kiểm tra tính hợp lệ của kịch bản JSON đầu vào.
def load_and_validate_script(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise FileNotFoundError(f"Không tìm thấy file kịch bản: {path}")
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(raw, dict):
        raise ValueError("Kịch bản đầu vào phải là đối tượng JSON.")
    title = str(raw.get("title") or "").strip()
    if not title:
        raise ValueError("Kịch bản thiếu tiêu đề bài giảng (title).")
    slides = raw.get("slides")
    if not isinstance(slides, list) or not (1 <= len(slides) <= 25):
        raise ValueError("Kịch bản phải có từ 1 đến 25 slide.")

    normalized_slides: list[dict[str, Any]] = []
    for idx, slide in enumerate(slides, start=1):
        if not isinstance(slide, dict):
            raise ValueError(f"Slide #{idx} không đúng định dạng đối tượng.")
        heading = str(slide.get("heading") or "").strip()
        narration = str(slide.get("narration") or "").strip()
        formula = str(slide.get("formula") or "").strip()
        raw_bullets = slide.get("bullets") or []
        if not isinstance(raw_bullets, list):
            raise ValueError(f"Trường bullets của slide #{idx} phải là danh sách.")
        bullets = [str(item).strip() for item in raw_bullets if str(item).strip()][:8]
        if not heading:
            raise ValueError(f"Slide #{idx} thiếu tiêu đề (heading).")
        if not narration:
            raise ValueError(f"Slide #{idx} thiếu lời giảng (narration).")
        normalized_slides.append(
            {
                "index": idx,
                "heading": heading,
                "bullets": bullets,
                "formula": formula,
                "narration": narration,
            }
        )
    return {"title": title, "slides": normalized_slides}


# Tìm thư mục dist của KaTeX trong workspace để render công thức hoàn toàn offline.
def resolve_katex_dir(explicit_dir: str) -> Path | None:
    candidates: list[Path] = []
    if explicit_dir:
        candidates.append(Path(explicit_dir))
    script_dir = Path(__file__).resolve().parent
    repo_root = script_dir.parent.parent.parent
    candidates.extend(
        [
            repo_root / "apps" / "web" / "node_modules" / "katex" / "dist",
            repo_root / "node_modules" / "katex" / "dist",
        ]
    )
    for candidate in candidates:
        if (candidate / "katex.min.css").is_file() and (candidate / "katex.min.js").is_file():
            return candidate
    return None


# Tìm trình duyệt Chromium/Edge/Chrome sẵn có trên máy để Playwright khởi chạy nhanh.
def detect_browser_executable() -> str | None:
    for candidate in CHROME_CANDIDATES:
        if Path(candidate).is_file():
            return candidate
    return None


# Xây dựng HTML hoàn chỉnh cho một slide Toán học hỗ trợ KaTeX và 3 chủ đề giao diện.
def build_slide_html(
    lecture_title: str,
    slide: dict[str, Any],
    total_slides: int,
    theme: str,
    katex_dir: Path | None,
    width: int,
    height: int,
) -> str:
    palette = {
        "dark": {
            "bg": "radial-gradient(circle at 12% 10%, #1e3a5f 0%, #0f172a 55%, #090d16 100%)",
            "card": "rgba(30, 41, 59, 0.78)",
            "card_border": "rgba(56, 189, 248, 0.35)",
            "text": "#f1f5f9",
            "muted": "#94a3b8",
            "accent": "#38bdf8",
            "formula_bg": "rgba(15, 23, 42, 0.92)",
            "formula_text": "#f8fafc",
            "subtitle_bg": "rgba(2, 6, 23, 0.82)",
            "badge_bg": "rgba(56, 189, 248, 0.16)",
        },
        "chalkboard": {
            "bg": "radial-gradient(circle at 18% 15%, #1d473a 0%, #133128 58%, #0c211b 100%)",
            "card": "rgba(20, 56, 45, 0.72)",
            "card_border": "rgba(251, 191, 36, 0.42)",
            "text": "#f8fafc",
            "muted": "#cbd5e1",
            "accent": "#fbbf24",
            "formula_bg": "rgba(11, 33, 27, 0.88)",
            "formula_text": "#fef3c7",
            "subtitle_bg": "rgba(7, 22, 18, 0.86)",
            "badge_bg": "rgba(251, 191, 36, 0.18)",
        },
        "light": {
            "bg": "linear-gradient(135deg, #f8fafc 0%, #eef2ff 52%, #f0f9ff 100%)",
            "card": "rgba(255, 255, 255, 0.94)",
            "card_border": "rgba(14, 165, 233, 0.32)",
            "text": "#0f172a",
            "muted": "#475569",
            "accent": "#0284c7",
            "formula_bg": "#f0f9ff",
            "formula_text": "#0c4a6e",
            "subtitle_bg": "rgba(15, 23, 42, 0.90)",
            "badge_bg": "rgba(2, 132, 199, 0.12)",
        },
    }[theme]

    if katex_dir is not None:
        katex_uri = katex_dir.resolve().as_uri()
        katex_head = (
            f'<link rel="stylesheet" href="{katex_uri}/katex.min.css" />\n'
            f'<script src="{katex_uri}/katex.min.js"></script>\n'
            f'<script src="{katex_uri}/contrib/auto-render.min.js"></script>'
        )
    else:
        katex_head = (
            '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />\n'
            '<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>\n'
            '<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>'
        )

    bullets_html = "".join(
        f'<li><span class="dot"></span><span class="bullet-text">{html.escape(b)}</span></li>'
        for b in slide["bullets"]
    )

    formula_raw = slide["formula"]
    formula_block = ""
    if formula_raw:
        # Đảm bảo công thức display luôn có dấu $$ bao quanh để KaTeX auto-render xử lý chuẩn.
        wrapped = formula_raw if (formula_raw.startswith("$$") or formula_raw.startswith(r"\[")) else f"$${formula_raw}$$"
        formula_block = f'<div class="formula-box"><div class="formula-label">CÔNG THỨC TRỌNG TÂM</div><div class="formula-content">{html.escape(wrapped)}</div></div>'

    narration_preview = slide["narration"]
    if len(narration_preview) > 210:
        narration_preview = narration_preview[:207].rstrip() + "..."

    progress_pct = round((slide["index"] / max(1, total_slides)) * 100, 1)

    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
{katex_head}
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: {width}px;
    height: {height}px;
    overflow: hidden;
    font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
    background: {palette['bg']};
    color: {palette['text']};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 36px 52px 26px 52px;
  }}
  .top-bar {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }}
  .lecture-pill {{
    font-size: 16px;
    font-weight: 700;
    color: {palette['accent']};
    background: {palette['badge_bg']};
    border: 1px solid {palette['card_border']};
    padding: 7px 16px;
    border-radius: 999px;
    max-width: 78%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }}
  .slide-counter {{
    font-size: 16px;
    font-weight: 800;
    color: {palette['muted']};
    letter-spacing: 0.08em;
  }}
  .main-stage {{
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 22px;
    padding: 18px 0;
    min-height: 0;
  }}
  h1 {{
    font-size: 38px;
    line-height: 1.2;
    font-weight: 800;
    color: {palette['text']};
    letter-spacing: -0.02em;
  }}
  .formula-box {{
    background: {palette['formula_bg']};
    border: 1.5px solid {palette['card_border']};
    border-left: 6px solid {palette['accent']};
    border-radius: 16px;
    padding: 18px 28px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
  }}
  .formula-label {{
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.14em;
    color: {palette['accent']};
    margin-bottom: 8px;
  }}
  .formula-content {{
    font-size: 30px;
    color: {palette['formula_text']};
    text-align: center;
    overflow-x: hidden;
  }}
  ul.bullets {{
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 13px;
    background: {palette['card']};
    border: 1px solid {palette['card_border']};
    border-radius: 16px;
    padding: 20px 26px;
  }}
  ul.bullets li {{
    display: flex;
    align-items: flex-start;
    gap: 14px;
    font-size: 22px;
    line-height: 1.42;
    color: {palette['text']};
  }}
  .dot {{
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: {palette['accent']};
    margin-top: 11px;
    flex-shrink: 0;
  }}
  .bottom-zone {{
    display: flex;
    flex-direction: column;
    gap: 12px;
  }}
  .subtitle-bar {{
    background: {palette['subtitle_bg']};
    color: #f8fafc;
    border-radius: 12px;
    padding: 12px 20px;
    font-size: 18px;
    line-height: 1.4;
    text-align: center;
    border: 1px solid rgba(255, 255, 255, 0.10);
  }}
  .progress-track {{
    width: 100%;
    height: 5px;
    background: rgba(148, 163, 184, 0.25);
    border-radius: 999px;
    overflow: hidden;
  }}
  .progress-fill {{
    width: {progress_pct}%;
    height: 100%;
    background: {palette['accent']};
    border-radius: 999px;
  }}
  .katex-display {{ margin: 0.2em 0 !important; }}
</style>
</head>
<body>
  <div class="top-bar">
    <div class="lecture-pill">{html.escape(lecture_title)}</div>
    <div class="slide-counter">SLIDE {slide['index']:02d} / {total_slides:02d}</div>
  </div>
  <div class="main-stage">
    <h1>{html.escape(slide['heading'])}</h1>
    {formula_block}
    {f'<ul class="bullets">{bullets_html}</ul>' if bullets_html else ''}
  </div>
  <div class="bottom-zone">
    <div class="subtitle-bar">{html.escape(narration_preview)}</div>
    <div class="progress-track"><div class="progress-fill"></div></div>
  </div>
  <script>
    window.__katexDone = false;
    try {{
      if (typeof renderMathInElement === 'function') {{
        renderMathInElement(document.body, {{
          delimiters: [
            {{ left: '$$', right: '$$', display: true }},
            {{ left: '\\\\[', right: '\\\\]', display: true }},
            {{ left: '$', right: '$', display: false }},
            {{ left: '\\\\(', right: '\\\\)', display: false }}
          ],
          throwOnError: false
        }});
      }}
    }} finally {{
      window.__katexDone = true;
    }}
  </script>
</body>
</html>
"""


# Tạo file âm thanh cho một slide bằng gTTS làm nguồn dự phòng ổn định.
def synthesize_gtts(text: str, voice: str, out_path: Path) -> None:
    lang = "en" if voice.lower().startswith("en-") else "vi"
    tts = gTTS(text=text, lang=lang, slow=False)
    tts.save(str(out_path))


# Sinh toàn bộ file âm thanh TTS cho các slide (ưu tiên edge-tts, tự chuyển gTTS nếu bị chặn).
async def synthesize_all_audio(
    slides: list[dict[str, Any]],
    voice: str,
    tts_engine: str,
    work_dir: Path,
    logger: logging.Logger,
) -> tuple[list[Path], str]:
    audio_paths: list[Path] = []
    total = len(slides)
    active_engine = "gtts" if tts_engine == "gtts" else "edge"

    for idx, slide in enumerate(slides, start=1):
        out_path = work_dir / f"slide_{idx:02d}.mp3"
        pct = 10 + int((idx / max(1, total)) * 30)
        emit_event(
            "progress",
            stage="tts",
            percent=pct,
            message=f"Đang tạo giọng đọc slide {idx}/{total}...",
        )
        if active_engine == "edge":
            try:
                logger.info("Synthesizing edge-tts for slide %d with voice %s", idx, voice)
                communicate = edge_tts.Communicate(slide["narration"], voice=voice)
                await asyncio.wait_for(communicate.save(str(out_path)), timeout=15)
            except Exception as exc:
                if tts_engine == "edge":
                    raise
                logger.warning("edge-tts failed (%s); falling back to gTTS for remaining slides.", exc)
                active_engine = "gtts"
                synthesize_gtts(slide["narration"], voice, out_path)
        else:
            logger.info("Synthesizing gTTS for slide %d (voice hint: %s)", idx, voice)
            synthesize_gtts(slide["narration"], voice, out_path)

        if not out_path.is_file() or out_path.stat().st_size == 0:
            raise RuntimeError(f"Không tạo được âm thanh cho slide #{idx}.")
        audio_paths.append(out_path)
    return audio_paths, active_engine


# Chụp ảnh PNG độ phân giải cao cho từng slide Toán học bằng Playwright + KaTeX.
def render_all_slides(
    lecture_title: str,
    slides: list[dict[str, Any]],
    theme: str,
    katex_dir: Path | None,
    width: int,
    height: int,
    work_dir: Path,
    logger: logging.Logger,
) -> list[Path]:
    image_paths: list[Path] = []
    total = len(slides)
    executable_path = detect_browser_executable()
    launch_kwargs: dict[str, Any] = {"headless": True}
    if executable_path:
        launch_kwargs["executable_path"] = executable_path
        logger.info("Using system browser: %s", executable_path)

    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kwargs)
        try:
            page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
            for idx, slide in enumerate(slides, start=1):
                pct = 42 + int((idx / max(1, total)) * 28)
                emit_event(
                    "progress",
                    stage="slides",
                    percent=pct,
                    message=f"Đang kết xuất hình ảnh slide Toán {idx}/{total}...",
                )
                html_path = work_dir / f"slide_{idx:02d}.html"
                png_path = work_dir / f"slide_{idx:02d}.png"
                html_content = build_slide_html(
                    lecture_title=lecture_title,
                    slide=slide,
                    total_slides=total,
                    theme=theme,
                    katex_dir=katex_dir,
                    width=width,
                    height=height,
                )
                html_path.write_text(html_content, encoding="utf-8")
                page.goto(html_path.resolve().as_uri(), wait_until="load", timeout=15000)
                page.wait_for_function("window.__katexDone === true", timeout=10000)
                page.screenshot(path=str(png_path), type="png")
                image_paths.append(png_path)
        finally:
            browser.close()
    return image_paths


# Đo thời lượng âm thanh (giây) bằng ffprobe để đồng bộ chính xác độ dài từng slide.
def probe_duration_seconds(media_path: Path) -> float:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    return max(1.0, float(result.stdout.strip()))


# Ghép từng cặp ảnh slide + âm thanh thành đoạn MP4 rồi nối thành video bài giảng hoàn chỉnh.
def assemble_video(
    image_paths: list[Path],
    audio_paths: list[Path],
    output_path: Path,
    fps: int,
    work_dir: Path,
    logger: logging.Logger,
) -> float:
    segment_paths: list[Path] = []
    total = len(image_paths)
    total_duration = 0.0

    for idx, (img, aud) in enumerate(zip(image_paths, audio_paths), start=1):
        pct = 72 + int((idx / max(1, total)) * 20)
        emit_event(
            "progress",
            stage="encode",
            percent=pct,
            message=f"Đang ghép âm thanh và hình ảnh slide {idx}/{total}...",
        )
        duration = probe_duration_seconds(aud) + 0.5
        total_duration += duration
        seg_path = work_dir / f"seg_{idx:02d}.mp4"
        cmd = [
            "ffmpeg",
            "-y",
            "-loop",
            "1",
            "-framerate",
            str(fps),
            "-i",
            str(img),
            "-i",
            str(aud),
            "-t",
            f"{duration:.3f}",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-tune",
            "stillimage",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-af",
            "apad",
            "-shortest",
            str(seg_path),
        ]
        logger.debug("Running ffmpeg segment cmd: %s", " ".join(cmd))
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg lỗi khi ghép slide #{idx}: {proc.stderr[-400:]}")
        segment_paths.append(seg_path)

    emit_event(
        "progress",
        stage="finalize",
        percent=94,
        message="Đang hoàn thiện và tối ưu video MP4...",
    )
    concat_file = work_dir / "concat.txt"
    concat_lines = [f"file '{seg.resolve().as_posix()}'" for seg in segment_paths]
    concat_file.write_text("\n".join(concat_lines), encoding="utf-8")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    concat_cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(concat_file),
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        str(output_path),
    ]
    proc = subprocess.run(concat_cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg lỗi khi nối video: {proc.stderr[-400:]}")
    return round(total_duration, 2)


# Điều phối toàn bộ quy trình render video bài giảng từ tham số CLI.
def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")
    args = parse_args(argv)
    logger = configure_logging(args.verbose, args.debug)

    if args.voice not in SUPPORTED_VOICES:
        emit_event("error", message=f"Giọng đọc không hợp lệ: {args.voice}")
        return 2
    if args.width < 640 or args.height < 360 or args.fps < 10 or args.fps > 60:
        emit_event("error", message="Thông số độ phân giải hoặc FPS không hợp lệ.")
        return 2

    work_dir = Path(tempfile.mkdtemp(prefix="lecture_video_"))
    try:
        emit_event("progress", stage="init", percent=5, message="Đang kiểm tra kịch bản bài giảng...")
        script = load_and_validate_script(Path(args.input))
        katex_dir = resolve_katex_dir(args.katex_dir)
        logger.info("Resolved KaTeX dir: %s", katex_dir)

        audio_paths, used_tts_engine = asyncio.run(
            synthesize_all_audio(script["slides"], args.voice, args.tts_engine, work_dir, logger)
        )
        image_paths = render_all_slides(
            lecture_title=script["title"],
            slides=script["slides"],
            theme=args.theme,
            katex_dir=katex_dir,
            width=args.width,
            height=args.height,
            work_dir=work_dir,
            logger=logger,
        )
        output_path = Path(args.output)
        duration_sec = assemble_video(image_paths, audio_paths, output_path, args.fps, work_dir, logger)
        size_bytes = output_path.stat().st_size
        emit_event(
            "done",
            percent=100,
            output=str(output_path.resolve()),
            durationSec=duration_sec,
            sizeBytes=size_bytes,
            slideCount=len(script["slides"]),
            ttsEngine=used_tts_engine,
        )
        return 0
    except Exception as exc:
        logger.exception("Render lecture video failed")
        emit_event("error", message=str(exc))
        return 1
    finally:
        if not args.debug:
            shutil.rmtree(work_dir, ignore_errors=True)
        else:
            logger.info("Debug mode active: keeping work_dir %s", work_dir)


if __name__ == "__main__":
    raise SystemExit(main())
