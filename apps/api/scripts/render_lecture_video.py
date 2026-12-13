#!/usr/bin/env python3
"""Render video bài giảng động (MP4) với Gemini TTS/Edge-TTS/gTTS, sơ đồ SVG, Progressive Reveal, xfade và phụ đề động .ass."""

from __future__ import annotations

import argparse
import asyncio
import base64
import html
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import wave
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

GEMINI_VOICE_MAP = {
    "vi-VN-HoaiMyNeural": "Kore",
    "vi-VN-NamMinhNeural": "Puck",
    "en-US-AriaNeural": "Aoede",
    "en-US-GuyNeural": "Charon",
}

SUPPORTED_THEMES = {"dark", "light", "chalkboard"}
SLIDE_TRANSITIONS = ["fade", "slideleft", "smoothleft", "wipeleft"]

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
        description="Render video bài giảng động từ kịch bản JSON (Gemini TTS + KaTeX + SVG + Progressive Reveal + ASS subtitles)."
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
        choices=["auto", "gemini", "edge", "gtts"],
        help="Động cơ TTS: auto (Gemini TTS -> edge-tts -> gTTS), gemini, edge, hoặc gtts.",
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


# Tải và kiểm tra tính hợp lệ của kịch bản JSON đầu vào (hỗ trợ cả visual diagram tùy chọn).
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

        visual = None
        raw_visual = slide.get("visual")
        if isinstance(raw_visual, dict):
            v_type = str(raw_visual.get("type") or "NONE").upper()
            v_items = []
            for item in raw_visual.get("items") or []:
                if isinstance(item, dict) and str(item.get("label") or "").strip():
                    v_items.append(
                        {
                            "label": str(item.get("label")).strip()[:120],
                            "detail": str(item.get("detail") or "").strip()[:200],
                        }
                    )
            if v_type in {"FLOW", "CARDS", "COMPARE", "STATS"} and v_items:
                visual = {
                    "type": v_type,
                    "title": str(raw_visual.get("title") or "").strip()[:120],
                    "items": v_items[:6],
                }

        normalized_slides.append(
            {
                "index": idx,
                "heading": heading,
                "bullets": bullets,
                "formula": formula,
                "narration": narration,
                "visual": visual,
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


# Tạo âm thanh tự nhiên bằng Gemini Native TTS (gemini-2.5-flash-preview-tts) và ghi ra file WAV 24kHz.
def synthesize_gemini_tts(
    text: str,
    voice: str,
    api_key: str,
    out_wav_path: Path,
    bare_text: bool = False,
) -> None:
    gemini_voice = GEMINI_VOICE_MAP.get(voice, "Kore")
    is_english = voice.lower().startswith("en-")
    if bare_text:
        prompt_text = text
    else:
        prompt_text = (
            f"Read aloud clearly and naturally: {text}"
            if is_english
            else f"Đọc to, rõ ràng, tự nhiên như giảng viên: {text}"
        )
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent"
    body = {
        "contents": [{"parts": [{"text": prompt_text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {
                    "prebuiltVoiceConfig": {"voiceName": gemini_voice},
                }
            },
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=40) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    candidates = payload.get("candidates") or []
    if not candidates:
        raise RuntimeError("Gemini TTS không trả về ứng viên âm thanh.")
    parts = candidates[0].get("content", {}).get("parts") or []
    inline = next((p.get("inlineData") for p in parts if isinstance(p, dict) and p.get("inlineData")), None)
    if not inline or not inline.get("data"):
        finish_reason = candidates[0].get("finishReason", "UNKNOWN")
        raise RuntimeError(f"Gemini TTS trả về rỗng (finishReason={finish_reason}).")

    pcm_bytes = base64.b64decode(inline["data"])
    mime_type = str(inline.get("mimeType") or "audio/L16;codec=pcm;rate=24000")
    rate_match = re.search(r"rate=(\d+)", mime_type)
    sample_rate = int(rate_match.group(1)) if rate_match else 24000

    with wave.open(str(out_wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)


# Tạo file âm thanh cho một slide bằng gTTS làm nguồn dự phòng cuối cùng.
def synthesize_gtts(text: str, voice: str, out_mp3_path: Path) -> None:
    lang = "en" if voice.lower().startswith("en-") else "vi"
    tts = gTTS(text=text, lang=lang, slow=False)
    tts.save(str(out_mp3_path))


# Đọc danh sách API key Gemini từ biến môi trường để xoay vòng tránh giới hạn 429 RPM.
def load_gemini_tts_keys() -> list[str]:
    keys: list[str] = []
    raw_list = os.environ.get("GEMINI_TTS_API_KEYS", "").strip()
    if raw_list:
        try:
            parsed = json.loads(raw_list)
            if isinstance(parsed, list):
                for item in parsed:
                    val = str(item or "").strip()
                    if val and val not in keys:
                        keys.append(val)
        except Exception:
            pass
    single = os.environ.get("GEMINI_TTS_API_KEY", "").strip()
    if single and single not in keys:
        keys.append(single)
    return keys


# Tự động bọc các biểu thức chứa lệnh LaTeX trần (như "4 \in M") bằng $...$ để KaTeX render đúng ký hiệu toán học.
def auto_wrap_latex(text: str) -> str:
    if not text or "$" in text or r"\(" in text or r"\[" in text:
        return text
    if re.search(
        r"\\(?:in|notin|frac|sqrt|subset|subseteq|supset|cup|cap|leq|geq|neq|approx|pm|mp|times|cdot|div|infty|sum|int|lim|to|rightarrow|Rightarrow|Leftrightarrow|forall|exists|emptyset|mathbb|text|alpha|beta|gamma|delta|Delta|pi|theta|sigma|omega)\b",
        text,
    ):
        return f"${text}$"
    return text


# Trả về icon SVG gọn sắc nét theo chỉ số thẻ để slide trực quan và sinh động hơn.
def get_card_icon_svg(index: int) -> str:
    icons = [
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="m16.2 7.8 2.9-2.9"/><path d="M18 12h4"/><path d="m16.2 16.2 2.9 2.9"/><path d="M12 18v4"/><path d="m4.9 19.1 2.9-2.9"/><path d="M2 12h4"/><path d="m4.9 4.9 2.9 2.9"/></svg>',
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>',
    ]
    return icons[index % len(icons)]


# Gọi Gemini TTS có xoay vòng API key và tự chờ đủ chu kỳ 60s khi gặp HTTP 429 để KHÔNG BAO GIỜ đổi giọng giữa video.
def synthesize_gemini_tts_with_retry(
    text: str,
    voice: str,
    keys: list[str],
    slide_idx: int,
    total_slides: int,
    pct: int,
    out_wav_path: Path,
    logger: logging.Logger,
    locked_to_gemini: bool,
) -> None:
    # Khi slide trước đã dùng Gemini thành công, kiên nhẫn chờ qua cửa sổ 60s RPM (tối đa ~95s) thay vì nhảy sang giọng khác.
    wait_schedule = [25, 35, 40] if locked_to_gemini else [18, 25]
    max_rounds = len(wait_schedule) + 1
    last_exc: Exception | None = None

    for round_idx in range(max_rounds):
        hit_rate_limit = False
        bare_mode = round_idx > 0
        for offset in range(len(keys)):
            key_index = (slide_idx - 1 + offset) % len(keys)
            api_key = keys[key_index]
            try:
                synthesize_gemini_tts(text, voice, api_key, out_wav_path, bare_text=bare_mode)
                return
            except urllib.error.HTTPError as exc:
                err_body = ""
                try:
                    err_body = exc.read().decode("utf-8", errors="ignore")[:240]
                except Exception:
                    pass
                last_exc = RuntimeError(f"HTTP {exc.code}: {err_body or exc.reason}")
                if exc.code in (429, 503):
                    hit_rate_limit = True
                    logger.warning("Gemini TTS key #%d hit HTTP %d on slide %d: %s", key_index + 1, exc.code, slide_idx, err_body)
                    continue
                if exc.code == 400 and not bare_mode:
                    try:
                        synthesize_gemini_tts(text, voice, api_key, out_wav_path, bare_text=True)
                        return
                    except Exception as retry_exc:
                        last_exc = retry_exc
                        continue
                raise last_exc from exc
            except Exception as exc:
                last_exc = exc
                logger.warning("Gemini TTS key #%d error on slide %d: %s", key_index + 1, slide_idx, exc)
                if not bare_mode:
                    try:
                        synthesize_gemini_tts(text, voice, api_key, out_wav_path, bare_text=True)
                        return
                    except Exception as retry_exc:
                        last_exc = retry_exc
                continue

        if not hit_rate_limit or round_idx >= len(wait_schedule):
            break
        wait_sec = wait_schedule[round_idx]
        emit_event(
            "progress",
            stage="tts",
            percent=pct,
            message=f"Đang chờ nhịp API ({wait_sec}s) để giữ đồng nhất 1 giọng đọc slide {slide_idx}/{total_slides}...",
        )
        logger.info("All Gemini TTS keys rate-limited on slide %d; waiting %ds before retry...", slide_idx, wait_sec)
        time.sleep(wait_sec)

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("Không thể tổng hợp giọng đọc bằng Gemini TTS.")


# Sinh toàn bộ file âm thanh TTS theo chuỗi ưu tiên: Gemini Native TTS (giữ đồng nhất giọng) -> edge-tts -> gTTS.
async def synthesize_all_audio(
    slides: list[dict[str, Any]],
    voice: str,
    tts_engine: str,
    work_dir: Path,
    logger: logging.Logger,
) -> tuple[list[Path], str]:
    audio_paths: list[Path] = []
    total = len(slides)
    gemini_keys = load_gemini_tts_keys()

    if tts_engine == "gtts":
        active_engine = "gtts"
    elif tts_engine == "edge":
        active_engine = "edge"
    elif tts_engine == "gemini":
        if not gemini_keys:
            raise RuntimeError("Yêu cầu GEMINI_TTS_API_KEY cho chế độ --tts-engine gemini.")
        active_engine = "gemini"
    else:
        active_engine = "gemini" if gemini_keys else "edge"

    gemini_succeeded_once = False
    for idx, slide in enumerate(slides, start=1):
        pct = 8 + int((idx / max(1, total)) * 28)
        emit_event(
            "progress",
            stage="tts",
            percent=pct,
            message=f"Đang tạo giọng đọc tự nhiên slide {idx}/{total}...",
        )
        out_path: Path | None = None

        if active_engine == "gemini":
            wav_path = work_dir / f"slide_{idx:02d}.wav"
            try:
                logger.info("Synthesizing Gemini TTS for slide %d (available keys: %d)", idx, len(gemini_keys))
                synthesize_gemini_tts_with_retry(
                    slide["narration"],
                    voice,
                    gemini_keys,
                    idx,
                    total,
                    pct,
                    wav_path,
                    logger,
                    locked_to_gemini=gemini_succeeded_once,
                )
                gemini_succeeded_once = True
                out_path = wav_path
                # Giãn nhịp nhẹ 1.2s khi chỉ có 1 key để giảm nguy cơ dồn request gây 429.
                if len(gemini_keys) == 1 and idx < total:
                    time.sleep(1.2)
            except Exception as exc:
                if tts_engine == "gemini":
                    raise RuntimeError(
                        f"Gemini TTS lỗi ở slide {idx}/{total} ({len(gemini_keys)} key): {exc}"
                    ) from exc
                logger.warning(
                    "Gemini TTS exhausted/failed on slide %d/%d (%d keys): %s. Re-synthesizing all slides uniformly with gTTS to keep 1 consistent voice.",
                    idx,
                    total,
                    len(gemini_keys),
                    exc,
                )
                active_engine = "gtts"
                if gemini_succeeded_once:
                    emit_event(
                        "progress",
                        stage="tts",
                        percent=pct,
                        message="Gemini TTS hết hạn mức — đang đồng bộ lại toàn bộ 1 giọng đọc thống nhất...",
                    )
                    audio_paths.clear()
                    for prev_idx in range(1, idx):
                        prev_mp3 = work_dir / f"slide_{prev_idx:02d}_uniform.mp3"
                        synthesize_gtts(slides[prev_idx - 1]["narration"], voice, prev_mp3)
                        audio_paths.append(prev_mp3)

        if out_path is None and active_engine == "edge":
            mp3_path = work_dir / f"slide_{idx:02d}.mp3"
            try:
                logger.info("Synthesizing edge-tts for slide %d with voice %s", idx, voice)
                communicate = edge_tts.Communicate(slide["narration"], voice=voice)
                await asyncio.wait_for(communicate.save(str(mp3_path)), timeout=12)
                out_path = mp3_path
            except Exception as exc:
                if tts_engine == "edge":
                    raise
                logger.warning("edge-tts failed (%s); falling back to gTTS.", exc)
                active_engine = "gtts"

        if out_path is None:
            mp3_path = work_dir / f"slide_{idx:02d}.mp3"
            logger.info("Synthesizing gTTS for slide %d", idx)
            synthesize_gtts(slide["narration"], voice, mp3_path)
            out_path = mp3_path

        if not out_path.is_file() or out_path.stat().st_size == 0:
            raise RuntimeError(f"Không tạo được âm thanh cho slide #{idx}.")
        audio_paths.append(out_path)
    return audio_paths, active_engine


# Dựng khối đồ họa SVG/HTML trực quan (FLOW, CARDS, COMPARE, STATS) cho slide kèm trạng thái highlight theo bước.
def build_visual_html(visual: dict[str, Any] | None, active_stage: int) -> str:
    if not visual or not visual.get("items"):
        return ""
    v_type = visual["type"]
    v_title = html.escape(visual.get("title") or "")
    items: list[dict[str, str]] = visual["items"]
    header = f'<div class="visual-title">{v_title}</div>' if v_title else ""

    if v_type == "FLOW":
        nodes_html = []
        for idx, item in enumerate(items):
            state_cls = "is-active" if (active_stage > 0 and idx == min(active_stage - 1, len(items) - 1)) else (
                "is-done" if (active_stage > idx) else "is-idle"
            )
            label_txt = html.escape(auto_wrap_latex(item["label"]))
            detail_txt = html.escape(auto_wrap_latex(item["detail"])) if item.get("detail") else ""
            detail_html = f'<div class="node-detail">{detail_txt}</div>' if detail_txt else ""
            nodes_html.append(
                f'<div class="flow-node {state_cls}">'
                f'<div class="node-step">{get_card_icon_svg(idx)}</div>'
                f'<div class="node-body"><div class="node-label">{label_txt}</div>{detail_html}</div>'
                f"</div>"
            )
            if idx < len(items) - 1:
                nodes_html.append(
                    '<div class="flow-arrow"><svg width="26" height="20" viewBox="0 0 26 20" fill="none">'
                    '<path d="M13 2V16M13 16L7 10M13 16L19 10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
                    "</svg></div>"
                )
        return f'<div class="visual-panel visual-flow">{header}<div class="flow-stack">{"".join(nodes_html)}</div></div>'

    if v_type == "COMPARE":
        cols_html = []
        for idx, item in enumerate(items[:2]):
            side_cls = "compare-left" if idx == 0 else "compare-right"
            label_txt = html.escape(auto_wrap_latex(item["label"]))
            detail_txt = html.escape(auto_wrap_latex(item["detail"])) if item.get("detail") else ""
            detail_html = f'<div class="compare-detail">{detail_txt}</div>' if detail_txt else ""
            cols_html.append(
                f'<div class="compare-card {side_cls}">'
                f'<div class="compare-badge">{get_card_icon_svg(idx)}</div>'
                f'<div class="compare-label">{label_txt}</div>'
                f"{detail_html}"
                f"</div>"
            )
        return f'<div class="visual-panel visual-compare">{header}<div class="compare-grid">{"".join(cols_html)}</div></div>'

    if v_type == "STATS":
        stat_cards = []
        for idx, item in enumerate(items[:4]):
            state_cls = "is-active" if (active_stage > 0 and idx == (active_stage - 1) % len(items)) else ""
            label_txt = html.escape(auto_wrap_latex(item["label"]))
            detail_txt = html.escape(auto_wrap_latex(item["detail"])) if item.get("detail") else ""
            detail_html = f'<div class="stat-detail">{detail_txt}</div>' if detail_txt else ""
            stat_cards.append(
                f'<div class="stat-card accent-{(idx % 3) + 1} {state_cls}">'
                f'<div class="stat-icon">{get_card_icon_svg(idx)}</div>'
                f'<div class="stat-value">{label_txt}</div>'
                f"{detail_html}"
                f"</div>"
            )
        return f'<div class="visual-panel visual-stats">{header}<div class="stats-grid">{"".join(stat_cards)}</div></div>'

    # Mặc định CARDS: lưới thẻ trực quan có icon SVG, viền accent đa sắc và hỗ trợ KaTeX.
    cards_html = []
    for idx, item in enumerate(items[:4]):
        state_cls = "is-active" if (active_stage > 0 and idx == min(active_stage - 1, len(items) - 1)) else ""
        label_txt = html.escape(auto_wrap_latex(item["label"]))
        detail_txt = html.escape(auto_wrap_latex(item["detail"])) if item.get("detail") else ""
        detail_html = f'<div class="card-detail">{detail_txt}</div>' if detail_txt else ""
        cards_html.append(
            f'<div class="info-card accent-{(idx % 3) + 1} {state_cls}">'
            f'<div class="card-head"><span class="card-icon">{get_card_icon_svg(idx)}</span><span class="card-num">0{idx + 1}</span></div>'
            f'<div class="card-label">{label_txt}</div>'
            f"{detail_html}"
            f"</div>"
        )
    return f'<div class="visual-panel visual-cards">{header}<div class="cards-grid">{"".join(cards_html)}</div></div>'


# Xây dựng HTML cho một khung hình Progressive Reveal của slide (không chứa phụ đề tĩnh vì phụ đề động do .ass đảm nhiệm).
def build_slide_html(
    lecture_title: str,
    slide: dict[str, Any],
    total_slides: int,
    theme: str,
    katex_dir: Path | None,
    width: int,
    height: int,
    reveal_stage: int,
    total_stages: int,
) -> str:
    palette = {
        "dark": {
            "bg": "radial-gradient(circle at 12% 10%, #1e3a5f 0%, #0f172a 55%, #070b14 100%)",
            "card": "rgba(30, 41, 59, 0.72)",
            "card_active": "rgba(14, 165, 233, 0.22)",
            "card_border": "rgba(56, 189, 248, 0.32)",
            "text": "#f1f5f9",
            "muted": "#94a3b8",
            "accent": "#38bdf8",
            "accent2": "#a78bfa",
            "formula_bg": "rgba(15, 23, 42, 0.92)",
            "formula_text": "#f8fafc",
            "badge_bg": "rgba(56, 189, 248, 0.16)",
        },
        "chalkboard": {
            "bg": "radial-gradient(circle at 18% 15%, #1d473a 0%, #133128 58%, #0b1e18 100%)",
            "card": "rgba(20, 56, 45, 0.72)",
            "card_active": "rgba(251, 191, 36, 0.20)",
            "card_border": "rgba(251, 191, 36, 0.38)",
            "text": "#f8fafc",
            "muted": "#cbd5e1",
            "accent": "#fbbf24",
            "accent2": "#34d399",
            "formula_bg": "rgba(11, 33, 27, 0.90)",
            "formula_text": "#fef3c7",
            "badge_bg": "rgba(251, 191, 36, 0.18)",
        },
        "light": {
            "bg": "linear-gradient(135deg, #f8fafc 0%, #eef2ff 52%, #f0f9ff 100%)",
            "card": "rgba(255, 255, 255, 0.94)",
            "card_active": "rgba(14, 165, 233, 0.12)",
            "card_border": "rgba(14, 165, 233, 0.30)",
            "text": "#0f172a",
            "muted": "#475569",
            "accent": "#0284c7",
            "accent2": "#7c3aed",
            "formula_bg": "#f0f9ff",
            "formula_text": "#0c4a6e",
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

    bullets = slide["bullets"]
    bullets_html_parts = []
    for idx, b in enumerate(bullets):
        if reveal_stage == 0:
            item_cls = "bullet-upcoming"
        elif idx + 1 < reveal_stage:
            item_cls = "bullet-done"
        elif idx + 1 == reveal_stage:
            item_cls = "bullet-active"
        else:
            item_cls = "bullet-upcoming"
        bullets_html_parts.append(
            f'<li class="{item_cls}"><span class="bullet-num">{idx + 1}</span><span class="bullet-text">{html.escape(auto_wrap_latex(b))}</span></li>'
        )
    bullets_block = f'<ul class="bullets">{"".join(bullets_html_parts)}</ul>' if bullets_html_parts else ""

    formula_raw = slide["formula"]
    formula_block = ""
    if formula_raw:
        wrapped = formula_raw if (formula_raw.startswith("$$") or formula_raw.startswith(r"\[")) else f"$${formula_raw}$$"
        formula_block = (
            '<div class="formula-box">'
            '<div class="formula-label">CÔNG THỨC TRỌNG TÂM</div>'
            f'<div class="formula-content">{html.escape(wrapped)}</div>'
            "</div>"
        )

    visual_block = build_visual_html(slide.get("visual"), reveal_stage)
    has_split = bool(visual_block and (bullets_block or formula_block))

    # Thanh tiến độ chạy mượt theo từng stage của slide trong toàn bộ bài giảng.
    slide_base = (slide["index"] - 1) / max(1, total_slides)
    stage_frac = (reveal_stage + 1) / max(1, total_stages)
    progress_pct = round(min(100.0, (slide_base + stage_frac / max(1, total_slides)) * 100.0), 1)

    if has_split:
        # Đảo chiều trái/phải luân phiên giữa slide chẵn/lẻ để bố cục sinh động, không bị đơn điệu lặp khuôn.
        if slide["index"] % 2 == 0:
            body_stage = (
                '<div class="split-grid split-reversed">'
                f'<div class="split-right">{visual_block}</div>'
                f'<div class="split-left">{formula_block}{bullets_block}</div>'
                "</div>"
            )
        else:
            body_stage = (
                '<div class="split-grid">'
                f'<div class="split-left">{formula_block}{bullets_block}</div>'
                f'<div class="split-right">{visual_block}</div>'
                "</div>"
            )
    else:
        body_stage = f'<div class="single-stack">{formula_block}{visual_block}{bullets_block}</div>'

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
    position: relative;
    font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
    background: {palette['bg']};
    color: {palette['text']};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 30px 48px 18px 48px;
  }}
  .bg-grid {{
    position: absolute; inset: 0; pointer-events: none; opacity: 0.06;
    background-image: linear-gradient(to right, {palette['text']} 1px, transparent 1px),
                      linear-gradient(to bottom, {palette['text']} 1px, transparent 1px);
    background-size: 48px 48px;
  }}
  .bg-orb-1 {{
    position: absolute; top: -110px; right: -90px; width: 420px; height: 420px;
    border-radius: 50%; background: {palette['accent']}; opacity: 0.11; filter: blur(65px); pointer-events: none;
  }}
  .bg-orb-2 {{
    position: absolute; bottom: 80px; left: -120px; width: 360px; height: 360px;
    border-radius: 50%; background: {palette['accent2']}; opacity: 0.10; filter: blur(60px); pointer-events: none;
  }}
  .top-bar {{
    position: relative; z-index: 2;
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
  }}
  .lecture-pill {{
    font-size: 15px; font-weight: 700; color: {palette['accent']};
    background: {palette['badge_bg']}; border: 1px solid {palette['card_border']};
    padding: 6px 16px; border-radius: 999px; max-width: 78%;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }}
  .slide-counter {{
    font-size: 15px; font-weight: 800; color: {palette['muted']}; letter-spacing: 0.08em;
  }}
  .main-stage {{
    position: relative; z-index: 2;
    flex: 1; display: flex; flex-direction: column; justify-content: center;
    gap: 16px; padding: 8px 0 112px 0; min-height: 0;
  }}
  .title-wrap {{
    display: flex; flex-direction: column; gap: 8px;
  }}
  .title-accent-line {{
    width: 72px; height: 4px; border-radius: 999px;
    background: linear-gradient(90deg, {palette['accent']}, {palette['accent2']});
  }}
  h1 {{
    font-size: 33px; line-height: 1.18; font-weight: 800; color: {palette['text']}; letter-spacing: -0.02em;
  }}
  .split-grid {{
    display: grid; grid-template-columns: 1.06fr 0.94fr; gap: 24px; align-items: stretch;
  }}
  .split-grid.split-reversed {{
    grid-template-columns: 0.94fr 1.06fr;
  }}
  .split-left, .split-right, .single-stack {{
    display: flex; flex-direction: column; gap: 14px; justify-content: center;
  }}
  .formula-box {{
    background: {palette['formula_bg']}; border: 1.5px solid {palette['card_border']};
    border-left: 5px solid {palette['accent']}; border-radius: 14px; padding: 14px 22px;
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.16);
  }}
  .formula-label {{
    font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: {palette['accent']}; margin-bottom: 6px;
  }}
  .formula-content {{
    font-size: 26px; color: {palette['formula_text']}; text-align: center;
  }}
  ul.bullets {{
    list-style: none; display: flex; flex-direction: column; gap: 11px;
  }}
  ul.bullets li {{
    display: flex; align-items: flex-start; gap: 13px; font-size: 19px; line-height: 1.38;
    padding: 13px 16px; border-radius: 13px; border: 1px solid {palette['card_border']};
    background: {palette['card']};
  }}
  ul.bullets li.bullet-active {{
    background: {palette['card_active']};
    border-color: {palette['accent']};
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.14);
  }}
  ul.bullets li.bullet-done {{ opacity: 0.92; }}
  ul.bullets li.bullet-upcoming {{ opacity: 0.34; }}
  .bullet-num {{
    width: 26px; height: 26px; border-radius: 8px; flex-shrink: 0;
    background: {palette['badge_bg']}; color: {palette['accent']};
    font-size: 13px; font-weight: 800; display: flex; align-items: center; justify-content: center; margin-top: 1px;
  }}
  ul.bullets li.bullet-active .bullet-num {{
    background: {palette['accent']}; color: #0f172a;
  }}
  .visual-panel {{
    background: {palette['card']}; border: 1px solid {palette['card_border']};
    border-radius: 16px; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.15);
  }}
  .visual-title {{
    font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.12em; color: {palette['accent']};
  }}
  .flow-stack {{ display: flex; flex-direction: column; align-items: stretch; gap: 4px; }}
  .flow-node {{
    display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-radius: 12px;
    background: rgba(15, 23, 42, 0.32); border: 1px solid {palette['card_border']};
  }}
  .flow-node.is-active {{
    border-color: {palette['accent']}; background: {palette['card_active']};
  }}
  .node-step {{
    width: 32px; height: 32px; border-radius: 10px; background: {palette['accent']}; color: #0f172a;
    font-size: 13px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }}
  .node-label {{ font-size: 16px; font-weight: 700; color: {palette['text']}; }}
  .node-detail {{ font-size: 13px; color: {palette['muted']}; margin-top: 2px; line-height: 1.3; }}
  .flow-arrow {{ display: flex; justify-content: center; color: {palette['accent']}; opacity: 0.85; }}
  .cards-grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }}
  .info-card {{
    padding: 14px; border-radius: 12px; border: 1px solid {palette['card_border']};
    border-top: 3px solid {palette['accent']};
    background: rgba(15, 23, 42, 0.28); display: flex; flex-direction: column; gap: 6px;
  }}
  .info-card.accent-2, .stat-card.accent-2 {{ border-top-color: {palette['accent2']}; }}
  .info-card.accent-3, .stat-card.accent-3 {{ border-top-color: #38bdf8; }}
  .info-card.is-active {{ border-color: {palette['accent']}; background: {palette['card_active']}; box-shadow: 0 8px 22px rgba(0, 0, 0, 0.18); }}
  .card-head {{ display: flex; align-items: center; justify-content: space-between; }}
  .card-icon, .stat-icon {{
    width: 30px; height: 30px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center;
    background: {palette['badge_bg']}; color: {palette['accent']};
  }}
  .card-num {{ font-size: 12px; font-weight: 900; color: {palette['muted']}; letter-spacing: 0.08em; }}
  .card-label {{ font-size: 16px; font-weight: 800; color: {palette['text']}; line-height: 1.25; }}
  .card-detail {{ font-size: 13px; color: {palette['muted']}; line-height: 1.32; }}
  .compare-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }}
  .compare-card {{
    padding: 16px; border-radius: 12px; border: 1.5px solid {palette['card_border']};
    border-top: 3px solid {palette['accent']};
    background: rgba(15, 23, 42, 0.30); display: flex; flex-direction: column; gap: 8px;
  }}
  .compare-right {{ border-color: {palette['accent2']}; border-top-color: {palette['accent2']}; }}
  .compare-badge {{
    display: inline-flex; width: 32px; height: 32px; border-radius: 9px; align-items: center; justify-content: center;
    background: {palette['badge_bg']}; color: {palette['accent']};
  }}
  .compare-label {{ font-size: 17px; font-weight: 800; color: {palette['text']}; }}
  .compare-detail {{ font-size: 14px; color: {palette['muted']}; line-height: 1.4; }}
  .stats-grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }}
  .stat-card {{
    padding: 16px; border-radius: 12px; border: 1px solid {palette['card_border']};
    border-top: 3px solid {palette['accent']};
    background: rgba(15, 23, 42, 0.30); text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px;
  }}
  .stat-card.is-active {{ border-color: {palette['accent']}; background: {palette['card_active']}; }}
  .stat-value {{ font-size: 24px; font-weight: 900; color: {palette['accent']}; line-height: 1.15; }}
  .stat-detail {{ font-size: 13px; color: {palette['muted']}; line-height: 1.3; }}
  .progress-track {{
    position: relative; z-index: 2; width: 100%; height: 5px;
    background: rgba(148, 163, 184, 0.25); border-radius: 999px; overflow: hidden;
  }}
  .progress-fill {{ width: {progress_pct}%; height: 100%; background: {palette['accent']}; border-radius: 999px; }}
  .katex-display {{ margin: 0.15em 0 !important; }}
</style>
</head>
<body>
  <div class="bg-grid"></div>
  <div class="bg-orb-1"></div>
  <div class="bg-orb-2"></div>
  <div class="top-bar">
    <div class="lecture-pill">{html.escape(lecture_title)}</div>
    <div class="slide-counter">SLIDE {slide['index']:02d} / {total_slides:02d}</div>
  </div>
  <div class="main-stage">
    <div class="title-wrap">
      <div class="title-accent-line"></div>
      <h1>{html.escape(auto_wrap_latex(slide['heading']))}</h1>
    </div>
    {body_stage}
  </div>
  <div class="progress-track"><div class="progress-fill"></div></div>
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


# Chụp các khung hình Progressive Reveal cho từng slide bằng Playwright + KaTeX cục bộ.
def render_all_slide_frames(
    lecture_title: str,
    slides: list[dict[str, Any]],
    theme: str,
    katex_dir: Path | None,
    width: int,
    height: int,
    work_dir: Path,
    logger: logging.Logger,
) -> list[list[Path]]:
    all_slide_frames: list[list[Path]] = []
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
                pct = 38 + int((idx / max(1, total)) * 28)
                emit_event(
                    "progress",
                    stage="slides",
                    percent=pct,
                    message=f"Đang kết xuất sơ đồ & hoạt ảnh từng ý slide {idx}/{total}...",
                )
                num_bullets = len(slide["bullets"])
                stage_count = max(1, num_bullets + 1) if num_bullets > 0 else 1
                frames: list[Path] = []
                for stage in range(stage_count):
                    html_path = work_dir / f"slide_{idx:02d}_s{stage}.html"
                    png_path = work_dir / f"slide_{idx:02d}_s{stage}.png"
                    html_content = build_slide_html(
                        lecture_title=lecture_title,
                        slide=slide,
                        total_slides=total,
                        theme=theme,
                        katex_dir=katex_dir,
                        width=width,
                        height=height,
                        reveal_stage=stage,
                        total_stages=stage_count,
                    )
                    html_path.write_text(html_content, encoding="utf-8")
                    page.goto(html_path.resolve().as_uri(), wait_until="load", timeout=15000)
                    page.wait_for_function("window.__katexDone === true", timeout=10000)
                    page.screenshot(path=str(png_path), type="png")
                    frames.append(png_path)
                all_slide_frames.append(frames)
        finally:
            browser.close()
    return all_slide_frames


# Đo thời lượng âm thanh (giây) bằng ffprobe để đồng bộ chính xác độ dài từng slide và mốc phụ đề.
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
    return max(1.2, float(result.stdout.strip()))


# Tách lời giảng của 1 slide thành các cụm phụ đề ngắn (tối đa ~78 ký tự) theo dấu câu tự nhiên.
def split_subtitle_cues(text: str, max_chars: int = 78) -> list[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        return []
    raw_sentences = [s.strip() for s in re.split(r"(?<=[.!?;:])\s+", clean) if s.strip()]
    cues: list[str] = []
    for sentence in raw_sentences:
        if len(sentence) <= max_chars:
            cues.append(sentence)
            continue
        # Tách tiếp theo dấu phẩy hoặc cụm từ nếu câu quá dài.
        words = sentence.split(" ")
        buf = ""
        for word in words:
            candidate = f"{buf} {word}".strip()
            if len(candidate) > max_chars and buf:
                cues.append(buf)
                buf = word
            else:
                buf = candidate
        if buf:
            cues.append(buf)
    return cues


# Định dạng thời gian giây sang chuẩn ASS H:MM:SS.cc.
def format_ass_time(seconds: float) -> str:
    sec = max(0.0, seconds)
    hours = int(sec // 3600)
    minutes = int((sec % 3600) // 60)
    rem = sec % 60
    return f"{hours}:{minutes:02d}:{rem:05.2f}"


# Tạo file phụ đề động .ass đồng bộ từng câu đọc trên toàn bộ video (đã bù thời gian chuyển cảnh xfade).
def build_ass_subtitles(
    slides: list[dict[str, Any]],
    slide_durations: list[float],
    xfade_sec: float,
    width: int,
    height: int,
    ass_path: Path,
) -> None:
    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "WrapStyle: 2",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Default,Segoe UI,28,&H00FFFFFF,&H0000FFFF,&H00000000,&HB0020617,-1,0,0,0,100,100,0,0,3,10,0,2,54,54,70,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    cursor = 0.0
    for idx, (slide, dur) in enumerate(zip(slides, slide_durations)):
        cues = split_subtitle_cues(slide["narration"])
        speech_window = max(0.8, dur - 0.45)
        total_weight = sum(max(8, len(c)) for c in cues) or 1
        local_t = cursor + 0.08
        for cue in cues:
            cue_dur = speech_window * (max(8, len(cue)) / total_weight)
            start_s = format_ass_time(local_t)
            end_s = format_ass_time(local_t + max(0.4, cue_dur - 0.04))
            escaped = cue.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")
            lines.append(f"Dialogue: 0,{start_s},{end_s},Default,,0,0,0,,{{\\fad(130,130)}}{escaped}")
            local_t += cue_dur
        cursor += dur - (xfade_sec if idx < len(slides) - 1 else 0.0)

    ass_path.write_text("\n".join(lines), encoding="utf-8")


# Ghép các khung Progressive Reveal của 1 slide kèm âm thanh thành 1 đoạn MP4 mượt.
def build_slide_segment(
    frames: list[Path],
    audio_path: Path,
    duration: float,
    fps: int,
    seg_path: Path,
    logger: logging.Logger,
) -> None:
    if len(frames) == 1:
        cmd = [
            "ffmpeg",
            "-y",
            "-loop",
            "1",
            "-framerate",
            str(fps),
            "-i",
            str(frames[0]),
            "-i",
            str(audio_path),
            "-t",
            f"{duration:.3f}",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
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
    else:
        # Phân bổ thời lượng: khung mở đầu ~14%, các ý còn lại chia đều với chuyển cảnh fade 0.25s.
        intro_dur = max(0.8, min(1.8, duration * 0.14))
        rem_dur = max(0.8, duration - intro_dur)
        step_dur = rem_dur / (len(frames) - 1)
        fade_d = min(0.25, step_dur * 0.3)

        stage_durs = [intro_dur] + [step_dur] * (len(frames) - 1)
        cmd = ["ffmpeg", "-y"]
        for frame, s_dur in zip(frames, stage_durs):
            cmd.extend(["-loop", "1", "-framerate", str(fps), "-t", f"{s_dur + fade_d:.3f}", "-i", str(frame)])
        cmd.extend(["-i", str(audio_path)])

        filter_parts: list[str] = []
        prev_label = "0:v"
        offset = stage_durs[0]
        for i in range(1, len(frames)):
            out_label = f"v{i}"
            filter_parts.append(
                f"[{prev_label}][{i}:v]xfade=transition=fade:duration={fade_d:.3f}:offset={offset:.3f}[{out_label}]"
            )
            prev_label = out_label
            offset += stage_durs[i]

        audio_idx = len(frames)
        cmd.extend(
            [
                "-filter_complex",
                ";".join(filter_parts),
                "-map",
                f"[{prev_label}]",
                "-map",
                f"{audio_idx}:a",
                "-t",
                f"{duration:.3f}",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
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
        )

    logger.debug("Segment FFmpeg cmd: %s", " ".join(cmd))
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg lỗi khi ghép slide: {proc.stderr[-400:]}")


# Nối toàn bộ các đoạn slide với chuyển cảnh xfade mượt và chèn phụ đề động .ass vào video đầu ra.
def assemble_video_with_transitions_and_subtitles(
    slides: list[dict[str, Any]],
    all_frames: list[list[Path]],
    audio_paths: list[Path],
    output_path: Path,
    width: int,
    height: int,
    fps: int,
    work_dir: Path,
    logger: logging.Logger,
) -> float:
    segment_paths: list[Path] = []
    slide_durations: list[float] = []
    total = len(slides)

    for idx, (frames, aud) in enumerate(zip(all_frames, audio_paths), start=1):
        pct = 68 + int((idx / max(1, total)) * 18)
        emit_event(
            "progress",
            stage="encode",
            percent=pct,
            message=f"Đang dựng hoạt ảnh & ghép âm thanh slide {idx}/{total}...",
        )
        duration = probe_duration_seconds(aud) + 0.55
        slide_durations.append(duration)
        seg_path = work_dir / f"seg_{idx:02d}.mp4"
        build_slide_segment(frames, aud, duration, fps, seg_path, logger)
        segment_paths.append(seg_path)

    emit_event(
        "progress",
        stage="finalize",
        percent=90,
        message="Đang ghép chuyển cảnh mượt & chèn phụ đề động...",
    )

    xfade_sec = 0.45 if len(segment_paths) > 1 else 0.0
    ass_path = work_dir / "subtitles.ass"
    build_ass_subtitles(slides, slide_durations, xfade_sec, width, height, ass_path)
    # Thoát đường dẫn Windows cho bộ lọc libass của FFmpeg.
    ass_filter_path = ass_path.resolve().as_posix().replace(":", "\\:")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    if len(segment_paths) == 1:
        final_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(segment_paths[0]),
            "-vf",
            f"ass='{ass_filter_path}'",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "copy",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
        total_duration = slide_durations[0]
    else:
        final_cmd = ["ffmpeg", "-y"]
        for seg in segment_paths:
            final_cmd.extend(["-i", str(seg)])

        v_filters: list[str] = []
        a_filters: list[str] = []
        prev_v = "0:v"
        prev_a = "0:a"
        offset = slide_durations[0] - xfade_sec

        for i in range(1, len(segment_paths)):
            transition = SLIDE_TRANSITIONS[(i - 1) % len(SLIDE_TRANSITIONS)]
            next_v = f"xv{i}"
            next_a = f"xa{i}"
            v_filters.append(
                f"[{prev_v}][{i}:v]xfade=transition={transition}:duration={xfade_sec:.3f}:offset={offset:.3f}[{next_v}]"
            )
            a_filters.append(f"[{prev_a}][{i}:a]acrossfade=d={xfade_sec:.3f}:c1=tri:c2=tri[{next_a}]")
            prev_v = next_v
            prev_a = next_a
            offset += slide_durations[i] - xfade_sec

        v_filters.append(f"[{prev_v}]ass='{ass_filter_path}'[vout]")
        final_cmd.extend(
            [
                "-filter_complex",
                ";".join(v_filters + a_filters),
                "-map",
                "[vout]",
                "-map",
                f"[{prev_a}]",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        )
        total_duration = sum(slide_durations) - xfade_sec * (len(segment_paths) - 1)

    logger.debug("Final FFmpeg cmd: %s", " ".join(final_cmd))
    proc = subprocess.run(final_cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg lỗi khi ghép chuyển cảnh và phụ đề: {proc.stderr[-500:]}")
    return round(total_duration, 2)


# Điều phối toàn bộ quy trình render video bài giảng động từ tham số CLI.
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
        all_frames = render_all_slide_frames(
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
        duration_sec = assemble_video_with_transitions_and_subtitles(
            slides=script["slides"],
            all_frames=all_frames,
            audio_paths=audio_paths,
            output_path=output_path,
            width=args.width,
            height=args.height,
            fps=args.fps,
            work_dir=work_dir,
            logger=logger,
        )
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
