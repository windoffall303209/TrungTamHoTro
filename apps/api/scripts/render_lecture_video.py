#!/usr/bin/env python3
"""Render video bài giảng hoạt ảnh thực (MP4) bằng Playwright Video Recording trên slide HTML5/CSS3/SVG + KaTeX qua HTTP cục bộ + Gemini TTS + ASS subtitles."""

from __future__ import annotations

import argparse
import asyncio
import base64
import functools
import html
import http.server
import json
import logging
import mimetypes
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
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

ELEVENLABS_VOICE_MAP = {
    "vi-VN-HoaiMyNeural": "EXAVITQu4vr4xnSDxMaL",  # Sarah (Multilingual Female)
    "vi-VN-NamMinhNeural": "pNInz6obpgDQGcFmaJgB",  # Adam (Multilingual Male)
    "en-US-AriaNeural": "EXAVITQu4vr4xnSDxMaL",
    "en-US-GuyNeural": "pNInz6obpgDQGcFmaJgB",
}

OPENAI_VOICE_MAP = {
    "vi-VN-HoaiMyNeural": "nova",
    "vi-VN-NamMinhNeural": "onyx",
    "en-US-AriaNeural": "alloy",
    "en-US-GuyNeural": "echo",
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

# Đăng ký MIME cho font WOFF2/WOFF/TTF để máy chủ HTTP cục bộ phục vụ font KaTeX chuẩn xác.
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("font/woff", ".woff")
mimetypes.add_type("font/ttf", ".ttf")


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
        description="Render video bài giảng hoạt ảnh HTML5/SVG thực từ kịch bản JSON (Playwright Recording + Local HTTP KaTeX + Gemini TTS + FFmpeg)."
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
        choices=["auto", "elevenlabs", "gemini", "openai", "edge", "gtts"],
        help="Động cơ TTS: auto (ElevenLabs -> Gemini -> OpenAI -> edge-tts -> gTTS), elevenlabs, gemini, openai, edge, hoặc gtts.",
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


# Tải và kiểm tra tính hợp lệ của kịch bản JSON đầu vào (hỗ trợ cả htmlContent tự sinh và visual fallback).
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

        html_content = str(slide.get("htmlContent") or "").strip()
        normalized_slides.append(
            {
                "index": idx,
                "heading": heading,
                "bullets": bullets,
                "formula": formula,
                "narration": narration,
                "visual": visual,
                "htmlContent": html_content if len(html_content) > 20 else "",
            }
        )
    return {"title": title, "slides": normalized_slides}


# Tìm thư mục dist của KaTeX trong workspace để phục vụ offline qua HTTP cục bộ.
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


# Làm sạch mã HTML do AI sinh để chặn thẻ script, iframe, sự kiện inline và URL ngoài trước khi render.
def sanitize_ai_html(raw_html: str) -> str:
    cleaned = re.sub(r"<\s*(?:script|iframe|object|embed|link|meta|base)[^>]*>.*?<\s*/\s*(?:script|iframe|object|embed)\s*>", "", raw_html, flags=re.IGNORECASE | re.DOTALL)
    cleaned = re.sub(r"<\s*(?:script|iframe|object|embed|link|meta|base)[^>]*/?\s*>", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+on[a-z]+\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"javascript\s*:", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"(?:src|href)\s*=\s*(?:\"https?://[^\"]*\"|'https?://[^']*')", 'src=""', cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


# Khởi chạy máy chủ HTTP cục bộ (127.0.0.1:0) phục vụ slide HTML và toàn bộ 60 font WOFF2 của KaTeX không bị chặn CORS.
class LocalSlideAssetServer:
    def __init__(self, slides_dir: Path, katex_dir: Path | None) -> None:
        self.slides_dir = slides_dir.resolve()
        self.katex_dir = katex_dir.resolve() if katex_dir else None
        self.httpd: socketserver.TCPServer | None = None
        self.thread: threading.Thread | None = None
        self.port: int = 0

    def start(self) -> int:
        slides_dir = self.slides_dir
        katex_dir = self.katex_dir

        class Handler(http.server.SimpleHTTPRequestHandler):
            def translate_path(self, path: str) -> str:
                clean = path.split("?", 1)[0].split("#", 1)[0]
                if clean.startswith("/katex/") and katex_dir is not None:
                    rel = clean[len("/katex/"):].lstrip("/")
                    return str((katex_dir / rel).resolve())
                if clean.startswith("/slides/"):
                    rel = clean[len("/slides/"):].lstrip("/")
                    return str((slides_dir / rel).resolve())
                return str((slides_dir / clean.lstrip("/")).resolve())

            def log_message(self, format: str, *args: Any) -> None:
                return

        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        return self.port

    def stop(self) -> None:
        if self.httpd is not None:
            self.httpd.shutdown()
            self.httpd.server_close()
            self.httpd = None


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
    gemini_model = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts").strip() or "gemini-2.5-flash-preview-tts"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent"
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


# Đọc danh sách API key từ biến môi trường dạng JSON array (và fallback biến đơn nếu có).
def load_env_key_list(list_var: str, single_var: str = "") -> list[str]:
    keys: list[str] = []
    raw_list = os.environ.get(list_var, "").strip()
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
    if single_var:
        single = os.environ.get(single_var, "").strip()
        if single and single not in keys:
            keys.append(single)
    return keys


# Tạo âm thanh tự nhiên bằng ElevenLabs TTS (xoay vòng nhiều API key) và ghi ra file MP3.
def synthesize_elevenlabs_tts(
    text: str,
    voice: str,
    keys: list[str],
    slide_idx: int,
    out_mp3_path: Path,
    logger: logging.Logger,
) -> None:
    voice_id = ELEVENLABS_VOICE_MAP.get(voice, "EXAVITQu4vr4xnSDxMaL")
    model_id = os.environ.get("ELEVENLABS_TTS_MODEL", "eleven_multilingual_v2").strip() or "eleven_multilingual_v2"
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    payload = json.dumps(
        {
            "text": text,
            "model_id": model_id,
            "voice_settings": {
                "stability": 0.5,
                "similarity_boost": 0.75,
                "style": 0.15,
                "use_speaker_boost": True,
            },
        }
    ).encode("utf-8")

    last_exc: Exception | None = None
    for offset in range(len(keys)):
        key_index = (slide_idx - 1 + offset) % len(keys)
        api_key = keys[key_index]
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Accept": "audio/mpeg",
                "xi-api-key": api_key,
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=40) as resp:
                audio_bytes = resp.read()
            if not audio_bytes:
                raise RuntimeError("ElevenLabs TTS trả về luồng âm thanh rỗng.")
            out_mp3_path.write_bytes(audio_bytes)
            return
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode("utf-8", errors="ignore")[:240]
            except Exception:
                pass
            last_exc = RuntimeError(f"ElevenLabs HTTP {exc.code}: {err_body or exc.reason}")
            logger.warning("ElevenLabs key #%d failed on slide %d: %s", key_index + 1, slide_idx, last_exc)
            continue
        except Exception as exc:
            last_exc = exc
            logger.warning("ElevenLabs key #%d error on slide %d: %s", key_index + 1, slide_idx, exc)
            continue

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("Không thể tạo giọng đọc bằng ElevenLabs.")


# Tạo âm thanh bằng OpenAI TTS (xoay vòng nhiều API key) và ghi ra file MP3.
def synthesize_openai_tts(
    text: str,
    voice: str,
    keys: list[str],
    slide_idx: int,
    out_mp3_path: Path,
    logger: logging.Logger,
) -> None:
    openai_voice = OPENAI_VOICE_MAP.get(voice, "nova")
    model_id = os.environ.get("OPENAI_TTS_MODEL", "gpt-4o-mini-tts").strip() or "gpt-4o-mini-tts"
    url = "https://api.openai.com/v1/audio/speech"
    payload = json.dumps({"model": model_id, "voice": openai_voice, "input": text, "response_format": "mp3"}).encode("utf-8")

    last_exc: Exception | None = None
    for offset in range(len(keys)):
        key_index = (slide_idx - 1 + offset) % len(keys)
        api_key = keys[key_index]
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=40) as resp:
                audio_bytes = resp.read()
            if not audio_bytes:
                raise RuntimeError("OpenAI TTS trả về dữ liệu rỗng.")
            out_mp3_path.write_bytes(audio_bytes)
            return
        except Exception as exc:
            last_exc = exc
            logger.warning("OpenAI TTS key #%d error on slide %d: %s", key_index + 1, slide_idx, exc)
            continue

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("Không thể tạo giọng đọc bằng OpenAI TTS.")


# Đọc danh sách API key Gemini từ biến môi trường để xoay vòng tránh giới hạn 429 RPM.
def load_gemini_tts_keys() -> list[str]:
    return load_env_key_list("GEMINI_TTS_API_KEYS", "GEMINI_TTS_API_KEY")


# Gọi Gemini TTS có xoay vòng API key và tự chờ khi gặp HTTP 429 để giữ đồng nhất 1 giọng đọc.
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
    wait_schedule = [12, 18] if locked_to_gemini else [12]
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
                    logger.warning("Gemini TTS key #%d hit HTTP %d on slide %d", key_index + 1, exc.code, slide_idx)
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
        time.sleep(wait_sec)

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("Không thể tổng hợp giọng đọc bằng Gemini TTS.")


# Sinh toàn bộ file âm thanh TTS theo nhà cung cấp đã chọn (ElevenLabs / Gemini / OpenAI -> dự phòng edge/gTTS).
async def synthesize_all_audio(
    slides: list[dict[str, Any]],
    voice: str,
    tts_engine: str,
    work_dir: Path,
    logger: logging.Logger,
) -> tuple[list[Path], str]:
    audio_paths: list[Path] = []
    total = len(slides)
    eleven_keys = load_env_key_list("ELEVENLABS_TTS_API_KEYS")
    gemini_keys = load_gemini_tts_keys()
    openai_keys = load_env_key_list("OPENAI_TTS_API_KEYS")
    env_preferred = os.environ.get("TTS_PREFERRED_ENGINE", "").strip().lower()

    requested = tts_engine if tts_engine != "auto" else (env_preferred or "auto")
    if requested == "elevenlabs" and eleven_keys:
        active_engine = "elevenlabs"
    elif requested == "gemini" and gemini_keys:
        active_engine = "gemini"
    elif requested == "openai" and openai_keys:
        active_engine = "openai"
    elif requested in {"edge", "gtts"}:
        active_engine = requested
    else:
        # Chế độ tự động: ưu tiên ElevenLabs -> Gemini -> OpenAI -> edge-tts -> gTTS.
        if eleven_keys:
            active_engine = "elevenlabs"
        elif gemini_keys:
            active_engine = "gemini"
        elif openai_keys:
            active_engine = "openai"
        else:
            active_engine = "edge"

    gemini_succeeded_once = False
    for idx, slide in enumerate(slides, start=1):
        pct = 8 + int((idx / max(1, total)) * 24)
        emit_event(
            "progress",
            stage="tts",
            percent=pct,
            message=f"Đang tạo giọng đọc ({active_engine}) slide {idx}/{total}...",
        )
        out_path: Path | None = None

        if active_engine == "elevenlabs":
            mp3_path = work_dir / f"slide_{idx:02d}.mp3"
            try:
                synthesize_elevenlabs_tts(slide["narration"], voice, eleven_keys, idx, mp3_path, logger)
                out_path = mp3_path
            except Exception as exc:
                if tts_engine == "elevenlabs":
                    raise
                logger.warning("ElevenLabs TTS failed on slide %d/%d (%s); falling back.", idx, total, exc)
                active_engine = "gemini" if gemini_keys else ("openai" if openai_keys else "gtts")

        if out_path is None and active_engine == "openai":
            mp3_path = work_dir / f"slide_{idx:02d}.mp3"
            try:
                synthesize_openai_tts(slide["narration"], voice, openai_keys, idx, mp3_path, logger)
                out_path = mp3_path
            except Exception as exc:
                if tts_engine == "openai":
                    raise
                logger.warning("OpenAI TTS failed on slide %d/%d (%s); falling back.", idx, total, exc)
                active_engine = "gemini" if gemini_keys else "gtts"

        if out_path is None and active_engine == "gemini":
            wav_path = work_dir / f"slide_{idx:02d}.wav"
            try:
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
                if len(gemini_keys) == 1 and idx < total:
                    time.sleep(1.2)
            except Exception as exc:
                if tts_engine == "gemini":
                    raise RuntimeError(f"Gemini TTS lỗi ở slide {idx}/{total}: {exc}") from exc
                logger.warning("Gemini TTS fallback on slide %d/%d: %s — using gTTS for remaining slides.", idx, total, exc)
                active_engine = "gtts"

        if out_path is None and active_engine == "edge":
            mp3_path = work_dir / f"slide_{idx:02d}.mp3"
            try:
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
            synthesize_gtts(slide["narration"], voice, mp3_path)
            out_path = mp3_path

        if not out_path.is_file() or out_path.stat().st_size == 0:
            raise RuntimeError(f"Không tạo được âm thanh cho slide #{idx}.")
        audio_paths.append(out_path)
    return audio_paths, active_engine


# Dựng giao diện dự phòng có hoạt ảnh CSS mượt nếu một slide không có htmlContent tự sinh.
def build_fallback_animated_scene(slide: dict[str, Any]) -> str:
    bullets_html = "".join(
        f'<li class="fb-bullet" style="animation-delay:{0.5 + idx * 0.9:.2f}s">'
        f'<span class="fb-num">{idx + 1}</span><span>{html.escape(b)}</span></li>'
        for idx, b in enumerate(slide["bullets"])
    )
    formula_html = ""
    if slide["formula"]:
        wrapped = slide["formula"] if (slide["formula"].startswith("$$") or slide["formula"].startswith(r"\[")) else f"$${slide['formula']}$$"
        formula_html = f'<div class="fb-formula">{html.escape(wrapped)}</div>'
    return f"""
    <div class="fb-scene">
      <div class="fb-accent"></div>
      <h1 class="fb-title">{html.escape(slide['heading'])}</h1>
      {formula_html}
      <ul class="fb-list">{bullets_html}</ul>
    </div>
    """


# Xây dựng trang HTML5 hoạt ảnh đầy đủ (CSS variables theo theme + KaTeX qua HTTP cục bộ + thanh sóng âm & tiến trình chạy thực).
def build_animated_slide_document(
    lecture_title: str,
    slide: dict[str, Any],
    total_slides: int,
    theme: str,
    slide_duration: float,
    width: int,
    height: int,
    http_port: int,
    has_local_katex: bool,
) -> str:
    palette = {
        "dark": {
            "bg": "radial-gradient(circle at 12% 10%, #1e3a5f 0%, #0f172a 55%, #070b14 100%)",
            "card": "rgba(30, 41, 59, 0.74)",
            "card_active": "rgba(14, 165, 233, 0.22)",
            "card_border": "rgba(56, 189, 248, 0.34)",
            "text": "#f1f5f9",
            "muted": "#94a3b8",
            "accent": "#38bdf8",
            "accent2": "#a78bfa",
            "badge_bg": "rgba(56, 189, 248, 0.16)",
        },
        "chalkboard": {
            "bg": "radial-gradient(circle at 18% 15%, #1d473a 0%, #133128 58%, #0b1e18 100%)",
            "card": "rgba(20, 56, 45, 0.74)",
            "card_active": "rgba(251, 191, 36, 0.20)",
            "card_border": "rgba(251, 191, 36, 0.40)",
            "text": "#f8fafc",
            "muted": "#cbd5e1",
            "accent": "#fbbf24",
            "accent2": "#34d399",
            "badge_bg": "rgba(251, 191, 36, 0.18)",
        },
        "light": {
            "bg": "linear-gradient(135deg, #f8fafc 0%, #eef2ff 52%, #f0f9ff 100%)",
            "card": "rgba(255, 255, 255, 0.94)",
            "card_active": "rgba(14, 165, 233, 0.12)",
            "card_border": "rgba(14, 165, 233, 0.32)",
            "text": "#0f172a",
            "muted": "#475569",
            "accent": "#0284c7",
            "accent2": "#7c3aed",
            "badge_bg": "rgba(2, 132, 199, 0.12)",
        },
    }[theme]

    if has_local_katex:
        katex_base = f"http://127.0.0.1:{http_port}/katex"
    else:
        katex_base = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist"

    katex_head = (
        f'<link rel="stylesheet" href="{katex_base}/katex.min.css" />\n'
        f'<script src="{katex_base}/katex.min.js"></script>\n'
        f'<script src="{katex_base}/contrib/auto-render.min.js"></script>'
    )

    inner_scene = sanitize_ai_html(slide["htmlContent"]) if slide.get("htmlContent") else build_fallback_animated_scene(slide)
    start_pct = round(((slide["index"] - 1) / max(1, total_slides)) * 100.0, 2)
    end_pct = round((slide["index"] / max(1, total_slides)) * 100.0, 2)

    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
{katex_head}
<style>
  :root {{
    --bg: {palette['bg']};
    --card: {palette['card']};
    --card-active: {palette['card_active']};
    --card-border: {palette['card_border']};
    --text: {palette['text']};
    --muted: {palette['muted']};
    --accent: {palette['accent']};
    --accent2: {palette['accent2']};
    --badge-bg: {palette['badge_bg']};
    --slide-duration: {slide_duration:.2f}s;
  }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: {width}px;
    height: {height}px;
    overflow: hidden;
    font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
    background: var(--bg);
    color: var(--text);
  }}
  body {{
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 24px 44px 16px 44px;
  }}
  body:not(.is-playing) * {{
    animation-play-state: paused !important;
  }}
  .host-grid {{
    position: absolute; inset: 0; pointer-events: none; opacity: 0.055;
    background-image: linear-gradient(to right, var(--text) 1px, transparent 1px),
                      linear-gradient(to bottom, var(--text) 1px, transparent 1px);
    background-size: 48px 48px;
  }}
  .host-orb-1 {{
    position: absolute; top: -110px; right: -80px; width: 420px; height: 420px; border-radius: 50%;
    background: var(--accent); opacity: 0.12; filter: blur(68px); pointer-events: none;
    animation: hostFloat 8s ease-in-out infinite alternate;
  }}
  .host-orb-2 {{
    position: absolute; bottom: 70px; left: -110px; width: 360px; height: 360px; border-radius: 50%;
    background: var(--accent2); opacity: 0.10; filter: blur(62px); pointer-events: none;
    animation: hostFloat 10s ease-in-out infinite alternate-reverse;
  }}
  @keyframes hostFloat {{
    from {{ transform: translate(0px, 0px) scale(1); }}
    to {{ transform: translate(24px, 18px) scale(1.08); }}
  }}
  .host-topbar {{
    position: relative; z-index: 3; height: 40px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
  }}
  .host-pill {{
    font-size: 14px; font-weight: 700; color: var(--accent);
    background: var(--badge-bg); border: 1px solid var(--card-border);
    padding: 5px 15px; border-radius: 999px; max-width: 72%;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }}
  .host-right-meta {{
    display: flex; align-items: center; gap: 14px;
  }}
  .host-eq {{
    display: inline-flex; align-items: flex-end; gap: 3px; height: 18px;
  }}
  .host-eq span {{
    width: 3px; border-radius: 99px; background: var(--accent);
    animation: eqBar 1.1s ease-in-out infinite alternate;
  }}
  .host-eq span:nth-child(1) {{ height: 6px; animation-delay: 0.0s; }}
  .host-eq span:nth-child(2) {{ height: 15px; animation-delay: 0.2s; }}
  .host-eq span:nth-child(3) {{ height: 10px; animation-delay: 0.4s; }}
  .host-eq span:nth-child(4) {{ height: 17px; animation-delay: 0.1s; }}
  @keyframes eqBar {{
    from {{ transform: scaleY(0.35); opacity: 0.65; }}
    to {{ transform: scaleY(1.0); opacity: 1; }}
  }}
  .host-counter {{
    font-size: 14px; font-weight: 800; color: var(--muted); letter-spacing: 0.08em;
  }}
  .host-stage {{
    position: relative; z-index: 2;
    flex: 1; min-height: 0; overflow: hidden;
    padding: 12px 0 108px 0;
    display: flex; flex-direction: column;
  }}
  .host-stage > .slide-scene, .host-stage > div {{
    flex: 1; min-height: 0;
  }}
  .host-progress-track {{
    position: relative; z-index: 3; width: 100%; height: 5px; flex-shrink: 0;
    background: rgba(148, 163, 184, 0.24); border-radius: 999px; overflow: hidden;
  }}
  .host-progress-fill {{
    height: 100%; background: linear-gradient(90deg, var(--accent), var(--accent2));
    border-radius: 999px; width: {start_pct}%;
    animation: progressGrow var(--slide-duration) linear forwards;
  }}
  @keyframes progressGrow {{
    from {{ width: {start_pct}%; }}
    to {{ width: {end_pct}%; }}
  }}
  /* Hoạt ảnh mặc định cho scene dự phòng */
  @keyframes fbSlideUp {{
    from {{ opacity: 0; transform: translateY(18px); }}
    to {{ opacity: 1; transform: translateY(0); }}
  }}
  .fb-scene {{ display: flex; flex-direction: column; justify-content: center; gap: 16px; height: 100%; }}
  .fb-accent {{ width: 72px; height: 4px; border-radius: 99px; background: linear-gradient(90deg, var(--accent), var(--accent2)); }}
  .fb-title {{ font-size: 36px; font-weight: 800; animation: fbSlideUp 0.6s ease both; }}
  .fb-formula {{
    background: var(--card); border: 1.5px solid var(--card-border); border-left: 5px solid var(--accent);
    border-radius: 14px; padding: 16px 24px; font-size: 28px; text-align: center;
    animation: fbSlideUp 0.7s ease 0.3s both;
  }}
  .fb-list {{ list-style: none; display: flex; flex-direction: column; gap: 12px; }}
  .fb-bullet {{
    display: flex; align-items: center; gap: 14px; font-size: 21px; padding: 14px 18px;
    border-radius: 13px; background: var(--card); border: 1px solid var(--card-border);
    animation: fbSlideUp 0.65s ease both;
  }}
  .fb-num {{
    width: 28px; height: 28px; border-radius: 8px; background: var(--accent); color: #0f172a;
    font-size: 14px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  }}
  .katex-display {{ margin: 0.2em 0 !important; }}
</style>
</head>
<body>
  <div class="host-grid"></div>
  <div class="host-orb-1"></div>
  <div class="host-orb-2"></div>
  <div class="host-topbar">
    <div class="host-pill">{html.escape(lecture_title)}</div>
    <div class="host-right-meta">
      <div class="host-eq"><span></span><span></span><span></span><span></span></div>
      <div class="host-counter">SLIDE {slide['index']:02d} / {total_slides:02d}</div>
    </div>
  </div>
  <div class="host-stage">
    {inner_scene}
  </div>
  <div class="host-progress-track"><div class="host-progress-fill"></div></div>
  <script>""" + SLIDE_INIT_JS + """</script>
</body>
</html>
"""


# Script JS khởi tạo KaTeX & tự bọc cụm LaTeX trần (đặt ngoài f-string để không bị lỗi escape regex).
SLIDE_INIT_JS = r"""
window.__slideReady = false;
(async function initSlide() {
  try {
    const stage = document.querySelector('.host-stage');
    if (stage) {
      const latexCmdRe = /((?:[A-Za-z0-9_{}()[\]+\-*/=^]+\s*)?\\(?:in|notin|frac|sqrt|subset|subseteq|supset|cup|cap|leq|geq|neq|approx|pm|times|cdot|div|infty|sum|int|lim|to|rightarrow|Rightarrow|Leftrightarrow|forall|exists|emptyset|mathbb|alpha|beta|gamma|Delta|pi|theta)(?:\s*(?:\{[^{}]*\}|[A-Za-z0-9_^]+))*)/g;
      const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        const parentTag = node.parentElement ? node.parentElement.tagName.toUpperCase() : '';
        if (parentTag === 'STYLE' || parentTag === 'SCRIPT') continue;
        const val = node.nodeValue || '';
        if (val.includes('\\') && !val.includes('$') && latexCmdRe.test(val)) {
          textNodes.push(node);
        }
        latexCmdRe.lastIndex = 0;
      }
      for (const tn of textNodes) {
        tn.nodeValue = (tn.nodeValue || '').replace(latexCmdRe, (m) => '$' + m.trim() + '$');
      }
      if (typeof renderMathInElement === 'function') {
        renderMathInElement(stage, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '\\[', right: '\\]', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false }
          ],
          throwOnError: false
        });
      }
    }
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } finally {
    window.__slideReady = true;
  }
})();
"""


# Đo thời lượng âm thanh (giây) bằng ffprobe để đồng bộ chính xác độ dài quay hoạt ảnh và mốc phụ đề.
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
    return max(1.5, float(result.stdout.strip()))


# Quay trực tiếp hoạt ảnh sống của từng slide HTML5/CSS3/SVG bằng Playwright record_video_dir qua HTTP cục bộ.
def record_animated_slide_videos(
    lecture_title: str,
    slides: list[dict[str, Any]],
    slide_durations: list[float],
    theme: str,
    katex_dir: Path | None,
    width: int,
    height: int,
    work_dir: Path,
    logger: logging.Logger,
) -> list[tuple[Path, float]]:
    recorded_clips: list[tuple[Path, float]] = []
    total = len(slides)
    executable_path = detect_browser_executable()
    launch_kwargs: dict[str, Any] = {"headless": True}
    if executable_path:
        launch_kwargs["executable_path"] = executable_path
        logger.info("Using system browser for live recording: %s", executable_path)

    server = LocalSlideAssetServer(work_dir, katex_dir)
    http_port = server.start()
    logger.info("Started local slide/KaTeX HTTP server on http://127.0.0.1:%d", http_port)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(**launch_kwargs)
            try:
                for idx, (slide, duration) in enumerate(zip(slides, slide_durations), start=1):
                    pct = 35 + int((idx / max(1, total)) * 38)
                    emit_event(
                        "progress",
                        stage="slides",
                        percent=pct,
                        message=f"Đang quay hoạt ảnh HTML5 trực tiếp slide {idx}/{total} ({duration:.1f}s)...",
                    )
                    html_name = f"slide_{idx:02d}.html"
                    html_path = work_dir / html_name
                    html_doc = build_animated_slide_document(
                        lecture_title=lecture_title,
                        slide=slide,
                        total_slides=total,
                        theme=theme,
                        slide_duration=duration,
                        width=width,
                        height=height,
                        http_port=http_port,
                        has_local_katex=(katex_dir is not None),
                    )
                    html_path.write_text(html_doc, encoding="utf-8")

                    rec_dir = work_dir / f"rec_{idx:02d}"
                    rec_dir.mkdir(parents=True, exist_ok=True)

                    t_ctx_start = time.monotonic()
                    context = browser.new_context(
                        viewport={"width": width, "height": height},
                        record_video_dir=str(rec_dir),
                        record_video_size={"width": width, "height": height},
                        device_scale_factor=1,
                    )
                    page = context.new_page()
                    page.goto(f"http://127.0.0.1:{http_port}/slides/{html_name}", wait_until="load", timeout=15000)
                    page.wait_for_function("window.__slideReady === true", timeout=12000)

                    # Kích hoạt hoạt ảnh CSS đúng sau khi KaTeX & font toán đã sẵn sàng 100%.
                    play_offset = max(0.0, time.monotonic() - t_ctx_start)
                    page.evaluate("document.body.classList.add('is-playing')")
                    page.wait_for_timeout(int((duration + 0.35) * 1000))

                    video_obj = page.video
                    context.close()
                    if video_obj is None:
                        raise RuntimeError(f"Playwright không ghi được video cho slide #{idx}.")
                    webm_path = Path(video_obj.path())
                    if not webm_path.is_file() or webm_path.stat().st_size == 0:
                        raise RuntimeError(f"Tệp video quay hoạt ảnh của slide #{idx} bị rỗng.")
                    recorded_clips.append((webm_path, play_offset))
            finally:
                browser.close()
    finally:
        server.stop()

    return recorded_clips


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


# Tạo file phụ đề động .ass đồng bộ từng câu đọc trên toàn bộ video (MarginV=70 thoáng trên thanh điều khiển).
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


# Ghép từng clip hoạt ảnh WebM + âm thanh thành MP4 rồi nối với xfade mượt và phụ đề động .ass.
def mux_and_finalize_video(
    slides: list[dict[str, Any]],
    recorded_clips: list[tuple[Path, float]],
    audio_paths: list[Path],
    slide_durations: list[float],
    output_path: Path,
    width: int,
    height: int,
    fps: int,
    work_dir: Path,
    logger: logging.Logger,
) -> float:
    segment_paths: list[Path] = []
    total = len(slides)

    for idx, ((webm_path, play_offset), aud_path, duration) in enumerate(
        zip(recorded_clips, audio_paths, slide_durations), start=1
    ):
        pct = 74 + int((idx / max(1, total)) * 14)
        emit_event(
            "progress",
            stage="encode",
            percent=pct,
            message=f"Đang đồng bộ hình ảnh hoạt ảnh & giọng đọc slide {idx}/{total}...",
        )
        seg_path = work_dir / f"seg_{idx:02d}.mp4"
        try:
            clip_dur = probe_duration_seconds(webm_path)
        except Exception:
            clip_dur = duration + play_offset
        safe_offset = min(play_offset, max(0.0, clip_dur - duration))
        cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            f"{safe_offset:.3f}",
            "-i",
            str(webm_path),
            "-i",
            str(aud_path),
            "-vf",
            f"fps={fps},scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,tpad=stop_mode=clone:stop_duration={duration:.3f}",
            "-af",
            f"aresample=44100:async=1,apad=whole_dur={duration:.3f},atrim=0:{duration:.3f},asetpts=PTS-STARTPTS",
            "-t",
            f"{duration:.3f}",
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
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
            str(seg_path),
        ]
        logger.debug("Mux segment cmd: %s", " ".join(cmd))
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg lỗi khi ghép slide #{idx}: {proc.stderr[-400:]}")
        segment_paths.append(seg_path)

    # Đo lại thời lượng thực tế của từng đoạn MP4 sau mã hóa để xfade và audio concat khớp chính xác tuyệt đối.
    actual_durations = [probe_duration_seconds(seg) for seg in segment_paths]

    emit_event(
        "progress",
        stage="finalize",
        percent=90,
        message="Đang ghép chuyển cảnh mượt & chèn phụ đề động...",
    )

    xfade_sec = 0.45 if len(segment_paths) > 1 else 0.0
    ass_path = work_dir / "subtitles.ass"
    build_ass_subtitles(slides, actual_durations, xfade_sec, width, height, ass_path)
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
        total_duration = actual_durations[0]
    else:
        final_cmd = ["ffmpeg", "-y"]
        for seg in segment_paths:
            final_cmd.extend(["-i", str(seg)])

        v_filters: list[str] = []
        a_filters: list[str] = []
        a_concat_inputs: list[str] = []
        prev_v = "0:v"
        offset = max(0.2, actual_durations[0] - xfade_sec)

        for i in range(1, len(segment_paths)):
            transition = SLIDE_TRANSITIONS[(i - 1) % len(SLIDE_TRANSITIONS)]
            next_v = f"xv{i}"
            v_filters.append(
                f"[{prev_v}][{i}:v]xfade=transition={transition}:duration={xfade_sec:.3f}:offset={offset:.3f}[{next_v}]"
            )
            prev_v = next_v
            offset += max(0.2, actual_durations[i] - xfade_sec)

        # Cắt/mềm hóa từng đoạn âm thanh khớp đúng khung xfade rồi nối bằng concat (không bao giờ mất tiếng giữa chừng).
        for i, seg_dur in enumerate(actual_durations):
            target_a_dur = max(0.3, seg_dur - xfade_sec) if i < len(actual_durations) - 1 else seg_dur
            fade_out_st = max(0.0, target_a_dur - 0.12)
            a_filters.append(
                f"[{i}:a]atrim=0:{target_a_dur:.3f},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.06,afade=t=out:st={fade_out_st:.3f}:d=0.12[a{i}]"
            )
            a_concat_inputs.append(f"[a{i}]")

        a_filters.append(f"{''.join(a_concat_inputs)}concat=n={len(segment_paths)}:v=0:a=1[aout]")
        v_filters.append(f"[{prev_v}]ass='{ass_filter_path}'[vout]")
        final_cmd.extend(
            [
                "-filter_complex",
                ";".join(v_filters + a_filters),
                "-map",
                "[vout]",
                "-map",
                "[aout]",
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
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        )
        total_duration = sum(actual_durations) - xfade_sec * (len(segment_paths) - 1)

    logger.debug("Final FFmpeg cmd: %s", " ".join(final_cmd))
    proc = subprocess.run(final_cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg lỗi khi ghép chuyển cảnh và phụ đề: {proc.stderr[-500:]}")
    return round(total_duration, 2)


# Điều phối toàn bộ quy trình render video bài giảng hoạt ảnh HTML5 từ tham số CLI.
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
        slide_durations = [probe_duration_seconds(aud) + 0.55 for aud in audio_paths]
        recorded_clips = record_animated_slide_videos(
            lecture_title=script["title"],
            slides=script["slides"],
            slide_durations=slide_durations,
            theme=args.theme,
            katex_dir=katex_dir,
            width=args.width,
            height=args.height,
            work_dir=work_dir,
            logger=logger,
        )
        output_path = Path(args.output)
        duration_sec = mux_and_finalize_video(
            slides=script["slides"],
            recorded_clips=recorded_clips,
            audio_paths=audio_paths,
            slide_durations=slide_durations,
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
