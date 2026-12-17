#!/usr/bin/env python3
"""Render video bài giảng hoạt ảnh thực (MP4) bằng HyperFrames (HTML5/CSS3/GSAP/SVG + KaTeX offline + TTS đa tầng)."""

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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import edge_tts
from gtts import gTTS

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
        description="Render video bài giảng hoạt ảnh HTML5/GSAP/SVG chuẩn từng frame từ kịch bản JSON (HyperFrames + KaTeX offline + TTS đa tầng)."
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
        choices=["auto", "none", "elevenlabs", "gemini", "openai", "edge", "gtts"],
        help="Động cơ TTS: auto (ElevenLabs -> Gemini -> OpenAI -> edge-tts -> gTTS), none (tắt TTS để test slide), elevenlabs, gemini, openai, edge, hoặc gtts.",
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
    parser.add_argument("--fps", type=int, default=15, help="Khung hình mỗi giây (mặc định: 15 để tối ưu tốc độ render slide).")
    parser.add_argument(
        "--quality",
        default="draft",
        choices=["draft", "standard", "looks", "high", "delivery"],
        help="Chất lượng mã hóa HyperFrames (mặc định: draft để render nhanh hơn gấp 2-3 lần).",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=0,
        help="Số worker render song song của HyperFrames (0 = tự động theo số nhân CPU, tối đa 6).",
    )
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


# Tìm file thực thi CLI của HyperFrames (hyperframes.mjs) đã cài trong workspace.
def resolve_hyperframes_bin() -> Path:
    script_dir = Path(__file__).resolve().parent
    api_root = script_dir.parent
    repo_root = api_root.parent.parent
    candidates = [
        api_root / "node_modules" / "hyperframes" / "bin" / "hyperframes.mjs",
        repo_root / "node_modules" / "hyperframes" / "bin" / "hyperframes.mjs",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        "Không tìm thấy HyperFrames CLI (node_modules/hyperframes/bin/hyperframes.mjs). Hãy chạy pnpm install."
    )


# Tìm bản GSAP cục bộ trong workspace để nhúng offline vào project HyperFrames.
def resolve_gsap_script() -> Path | None:
    script_dir = Path(__file__).resolve().parent
    api_root = script_dir.parent
    repo_root = api_root.parent.parent
    candidates = [
        api_root / "node_modules" / "gsap" / "dist" / "gsap.min.js",
        repo_root / "node_modules" / "gsap" / "dist" / "gsap.min.js",
    ]
    for candidate in candidates:
        if candidate.is_file():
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


# Tổng hợp giọng đọc cho 1 slide theo nhà cung cấp ưu tiên và tự động dự phòng khi lỗi.
async def synthesize_single_slide_audio(
    idx: int,
    total: int,
    slide: dict[str, Any],
    voice: str,
    tts_engine: str,
    initial_engine: str,
    eleven_keys: list[str],
    gemini_keys: list[str],
    openai_keys: list[str],
    work_dir: Path,
    logger: logging.Logger,
    locked_to_gemini: bool,
) -> tuple[Path, str]:
    active_engine = initial_engine
    out_path: Path | None = None
    pct = 8 + int((idx / max(1, total)) * 24)

    if active_engine == "elevenlabs":
        mp3_path = work_dir / f"slide_{idx:02d}.mp3"
        try:
            await asyncio.to_thread(
                synthesize_elevenlabs_tts, slide["narration"], voice, eleven_keys, idx, mp3_path, logger
            )
            out_path = mp3_path
        except Exception as exc:
            if tts_engine == "elevenlabs":
                raise
            logger.warning("ElevenLabs TTS failed on slide %d/%d (%s); falling back.", idx, total, exc)
            active_engine = "gemini" if gemini_keys else ("openai" if openai_keys else "gtts")

    if out_path is None and active_engine == "openai":
        mp3_path = work_dir / f"slide_{idx:02d}.mp3"
        try:
            await asyncio.to_thread(
                synthesize_openai_tts, slide["narration"], voice, openai_keys, idx, mp3_path, logger
            )
            out_path = mp3_path
        except Exception as exc:
            if tts_engine == "openai":
                raise
            logger.warning("OpenAI TTS failed on slide %d/%d (%s); falling back.", idx, total, exc)
            active_engine = "gemini" if gemini_keys else "gtts"

    if out_path is None and active_engine == "gemini":
        wav_path = work_dir / f"slide_{idx:02d}.wav"
        try:
            await asyncio.to_thread(
                synthesize_gemini_tts_with_retry,
                slide["narration"],
                voice,
                gemini_keys,
                idx,
                total,
                pct,
                wav_path,
                logger,
                locked_to_gemini,
            )
            out_path = wav_path
            if len(gemini_keys) == 1 and idx < total:
                await asyncio.sleep(0.6)
        except Exception as exc:
            if tts_engine == "gemini":
                raise RuntimeError(f"Gemini TTS lỗi ở slide {idx}/{total}: {exc}") from exc
            logger.warning("Gemini TTS fallback on slide %d/%d: %s — using gTTS.", idx, total, exc)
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
        await asyncio.to_thread(synthesize_gtts, slide["narration"], voice, mp3_path)
        out_path = mp3_path

    if not out_path.is_file() or out_path.stat().st_size == 0:
        raise RuntimeError(f"Không tạo được âm thanh cho slide #{idx}.")
    return out_path, active_engine


# Sinh toàn bộ file âm thanh TTS song song theo nhà cung cấp đã chọn để rút ngắn thời gian chờ.
async def synthesize_all_audio(
    slides: list[dict[str, Any]],
    voice: str,
    tts_engine: str,
    work_dir: Path,
    logger: logging.Logger,
) -> tuple[list[Path], str]:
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

    # Giới hạn đồng thời theo nhà cung cấp: Gemini theo số key (tránh 429 RPM), các engine khác tối đa 4 luồng.
    concurrency = min(4, max(1, len(gemini_keys))) if active_engine == "gemini" else min(4, max(1, total))
    semaphore = asyncio.Semaphore(concurrency)
    completed = 0
    last_used_engine = active_engine

    emit_event(
        "progress",
        stage="tts",
        percent=10,
        message=f"Đang tạo giọng đọc ({active_engine}) song song {concurrency} luồng cho {total} slide...",
    )

    async def run_one(idx: int, slide: dict[str, Any]) -> Path:
        nonlocal completed, last_used_engine
        async with semaphore:
            path, used = await synthesize_single_slide_audio(
                idx=idx,
                total=total,
                slide=slide,
                voice=voice,
                tts_engine=tts_engine,
                initial_engine=active_engine,
                eleven_keys=eleven_keys,
                gemini_keys=gemini_keys,
                openai_keys=openai_keys,
                work_dir=work_dir,
                logger=logger,
                locked_to_gemini=(active_engine == "gemini" and completed > 0),
            )
            completed += 1
            last_used_engine = used
            pct = 8 + int((completed / max(1, total)) * 24)
            emit_event(
                "progress",
                stage="tts",
                percent=pct,
                message=f"Đã tạo giọng đọc ({used}) {completed}/{total} slide...",
            )
            return path

    audio_paths = list(await asyncio.gather(*(run_one(idx, slide) for idx, slide in enumerate(slides, start=1))))
    return audio_paths, last_used_engine


# Trích xuất thẻ <svg> sạch nếu AI trả về minh họa vector độc lập; trả None nếu là HTML tự do cũ.
def extract_clean_svg(raw_html: str) -> str | None:
    cleaned = sanitize_ai_html(raw_html).strip()
    if not cleaned:
        return None
    if re.fullmatch(r"<svg\b[\s\S]*</svg>", cleaned, flags=re.IGNORECASE):
        return cleaned
    return None


# Định dạng công thức LaTeX với dấu bọc $$ an toàn cho KaTeX auto-render.
def format_display_formula(formula: str) -> str:
    clean = formula.strip()
    if not clean:
        return ""
    if clean.startswith("$$") or clean.startswith(r"\["):
        return clean
    return f"$${clean}$$"


# Chọn và dựng bố cục slide theo 6 template chuẩn sư phạm (HERO_INTRO, FLOW, COMPARE, STATS, CARDS/SPLIT_SVG, FORMULA_FOCUS).
def render_slide_template(slide: dict[str, Any], total_slides: int) -> tuple[str, str]:
    idx = slide["index"]
    heading = html.escape(slide["heading"])
    formula_wrapped = format_display_formula(slide.get("formula") or "")
    bullets = slide.get("bullets") or []
    visual = slide.get("visual")
    v_type = str(visual.get("type") or "NONE").upper() if isinstance(visual, dict) else "NONE"
    v_title = html.escape(str(visual.get("title") or "").strip()) if isinstance(visual, dict) else ""
    v_items = visual.get("items") or [] if isinstance(visual, dict) else []

    raw_html = (slide.get("htmlContent") or "").strip()
    clean_svg = extract_clean_svg(raw_html)

    # Tương thích ngược với các kịch bản cũ chứa HTML tự do (không phải SVG độc lập) trong sub-composition cô lập CSS.
    if raw_html and clean_svg is None:
        return "LEGACY_HTML", f'<div class="tpl-legacy anim-item">{sanitize_ai_html(raw_html)}</div>'

    formula_card = (
        f'<div class="tpl-formula anim-item"><span class="tpl-formula-badge">CÔNG THỨC</span>'
        f'<div class="tpl-formula-math">{html.escape(formula_wrapped)}</div></div>'
        if formula_wrapped
        else ""
    )

    bullets_cards = "".join(
        f'<li class="tpl-bullet anim-item"><span class="tpl-bullet-num">{b_idx:02d}</span>'
        f'<span class="tpl-bullet-text">{html.escape(b)}</span></li>'
        for b_idx, b in enumerate(bullets, start=1)
    )

    # Template 1: HERO_INTRO — slide mở đầu nổi bật với tiêu đề lớn và lưới mục tiêu bài học.
    if idx == 1 and v_type == "NONE" and clean_svg is None:
        intro_cards = "".join(
            f'<div class="tpl-hero-card anim-item"><span class="tpl-hero-idx">{b_idx:02d}</span>'
            f'<p class="tpl-hero-text">{html.escape(b)}</p></div>'
            for b_idx, b in enumerate(bullets[:4], start=1)
        )
        return (
            "HERO_INTRO",
            f"""
            <div class="tpl-hero">
              <div class="tpl-kicker anim-item">BÀI GIẢNG TRỰC QUAN • {total_slides} PHẦN</div>
              <h1 class="tpl-hero-title anim-item">{heading}</h1>
              <div class="tpl-accent-line anim-item"></div>
              {formula_card}
              <div class="tpl-hero-grid">{intro_cards}</div>
            </div>
            """,
        )

    # Template 2: VISUAL_FLOW — sơ đồ quy trình các bước có mũi tên định hướng.
    if v_type == "FLOW" and v_items:
        nodes = []
        for i, item in enumerate(v_items[:4], start=1):
            label = html.escape(item.get("label") or "")
            detail = html.escape(item.get("detail") or "")
            arrow = '<div class="tpl-flow-arrow anim-item" aria-hidden="true">→</div>' if i < min(4, len(v_items)) else ""
            detail_html = f'<div class="tpl-flow-detail">{detail}</div>' if detail else ""
            nodes.append(
                f'<div class="tpl-flow-node anim-item">'
                f'<div class="tpl-flow-step">BƯỚC {i:02d}</div>'
                f'<div class="tpl-flow-label">{label}</div>'
                f"{detail_html}"
                f"</div>{arrow}"
            )
        compact_bullets = "".join(
            f'<div class="tpl-chip-bullet anim-item"><span class="tpl-dot"></span><span>{html.escape(b)}</span></div>'
            for b in bullets[:3]
        )
        return (
            "VISUAL_FLOW",
            f"""
            <div class="tpl-stack">
              <div class="tpl-head anim-item">
                <div class="tpl-accent-line"></div>
                <h1 class="tpl-title">{heading}</h1>
                {f'<p class="tpl-sub">{v_title}</p>' if v_title else ''}
              </div>
              {formula_card}
              <div class="tpl-flow-row">{''.join(nodes)}</div>
              {f'<div class="tpl-chip-row">{compact_bullets}</div>' if compact_bullets else ''}
            </div>
            """,
        )

    # Template 3: VISUAL_COMPARE — đối chiếu 2 cột rõ ràng bằng hai màu nhấn bổ trợ.
    if v_type == "COMPARE" and v_items:
        cols = []
        for i, item in enumerate(v_items[:4]):
            tone = "tone-a" if i % 2 == 0 else "tone-b"
            label = html.escape(item.get("label") or "")
            detail = html.escape(item.get("detail") or "")
            cols.append(
                f'<div class="tpl-compare-card {tone} anim-item">'
                f'<div class="tpl-compare-head">{label}</div>'
                f'<div class="tpl-compare-body">{detail}</div>'
                f"</div>"
            )
        takeaway = (
            f'<div class="tpl-takeaway anim-item"><span class="tpl-takeaway-tag">TRỌNG TÂM</span>'
            f'<span>{html.escape(bullets[0])}</span></div>'
            if bullets
            else ""
        )
        return (
            "VISUAL_COMPARE",
            f"""
            <div class="tpl-stack">
              <div class="tpl-head anim-item">
                <div class="tpl-accent-line"></div>
                <h1 class="tpl-title">{heading}</h1>
                {f'<p class="tpl-sub">{v_title}</p>' if v_title else ''}
              </div>
              {formula_card}
              <div class="tpl-compare-grid">{''.join(cols)}</div>
              {takeaway}
            </div>
            """,
        )

    # Template 4: VISUAL_STATS — nổi bật chỉ số / thuộc tính chính kèm diễn giải.
    if v_type == "STATS" and v_items:
        tiles = "".join(
            f'<div class="tpl-stat-tile anim-item">'
            f'<div class="tpl-stat-val">{html.escape(item.get("label") or "")}</div>'
            f'<div class="tpl-stat-desc">{html.escape(item.get("detail") or "")}</div>'
            f"</div>"
            for item in v_items[:4]
        )
        return (
            "VISUAL_STATS",
            f"""
            <div class="tpl-stack">
              <div class="tpl-head anim-item">
                <div class="tpl-accent-line"></div>
                <h1 class="tpl-title">{heading}</h1>
                {f'<p class="tpl-sub">{v_title}</p>' if v_title else ''}
              </div>
              <div class="tpl-stats-row">{tiles}</div>
              {formula_card}
              {f'<ul class="tpl-bullets">{bullets_cards}</ul>' if bullets_cards else ''}
            </div>
            """,
        )

    # Template 5: SPLIT_SVG hoặc VISUAL_CARDS — bố cục 2 cột cân đối giữa nội dung và minh họa/thẻ khái niệm.
    if clean_svg is not None or (v_type == "CARDS" and v_items):
        if clean_svg is not None:
            caption_html = f'<div class="tpl-panel-caption">{v_title}</div>' if v_title else ""
            right_panel = (
                f'<div class="tpl-svg-frame anim-item">'
                f"{caption_html}"
                f'<div class="tpl-svg-canvas">{clean_svg}</div>'
                f"</div>"
            )
            tpl_name = "SPLIT_SVG"
        else:
            cards_html = "".join(
                f'<div class="tpl-concept-card anim-item">'
                f'<div class="tpl-concept-title">{html.escape(item.get("label") or "")}</div>'
                f'<div class="tpl-concept-desc">{html.escape(item.get("detail") or "")}</div>'
                f"</div>"
                for item in v_items[:4]
            )
            caption_html = f'<div class="tpl-panel-caption anim-item">{v_title}</div>' if v_title else ""
            right_panel = (
                f'<div class="tpl-cards-wrap">'
                f"{caption_html}"
                f'<div class="tpl-cards-grid">{cards_html}</div>'
                f"</div>"
            )
            tpl_name = "VISUAL_CARDS"
        return (
            tpl_name,
            f"""
            <div class="tpl-stack">
              <div class="tpl-head anim-item">
                <div class="tpl-accent-line"></div>
                <h1 class="tpl-title">{heading}</h1>
              </div>
              <div class="tpl-split">
                <div class="tpl-split-left">
                  {formula_card}
                  <ul class="tpl-bullets">{bullets_cards}</ul>
                </div>
                <div class="tpl-split-right">{right_panel}</div>
              </div>
            </div>
            """,
        )

    # Template 6: FORMULA_FOCUS — tập trung vào công thức lớn & các bước giải thích mạch lạc.
    return (
        "FORMULA_FOCUS",
        f"""
        <div class="tpl-stack">
          <div class="tpl-head anim-item">
            <div class="tpl-accent-line"></div>
            <h1 class="tpl-title">{heading}</h1>
          </div>
          {formula_card}
          <ul class="tpl-bullets">{bullets_cards}</ul>
        </div>
        """,
    )


# Dựng file sub-composition độc lập (compositions/slide_XX.html) với CSS cô lập & GSAP paused timeline riêng.
def build_slide_subcomposition(
    comp_id: str,
    lecture_title: str,
    slide: dict[str, Any],
    total_slides: int,
    slide_dur: float,
    width: int,
    height: int,
) -> tuple[str, str]:
    tpl_name, body_html = render_slide_template(slide, total_slides)
    idx = slide["index"]
    enter_dur = min(0.38, slide_dur * 0.22)
    exit_js = ""
    if idx < total_slides and slide_dur > 0.7:
        exit_dur = 0.22
        exit_at = max(enter_dur + 0.1, slide_dur - exit_dur)
        exit_js = (
            f'tl.to(rootEl, {{ opacity: 0, y: -10, duration: {exit_dur:.3f}, ease: "power2.in" }}, {exit_at:.3f});'
        )

    sub_html = f"""<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  .hf-slide-root {{
    position: relative;
    width: {width}px;
    height: {height}px;
    display: flex;
    flex-direction: column;
    padding: 24px 48px 26px 48px;
    color: var(--text);
    font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
    overflow: hidden;
  }}
  .host-topbar {{
    height: 40px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
  }}
  .host-pill {{
    font-size: 13px; font-weight: 700; color: var(--accent);
    background: var(--badge-bg); border: 1px solid var(--card-border);
    padding: 5px 15px; border-radius: 999px; max-width: 72%;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }}
  .host-right-meta {{ display: flex; align-items: center; gap: 14px; }}
  .host-eq {{ display: inline-flex; align-items: flex-end; gap: 3px; height: 18px; }}
  .host-eq span {{ width: 3px; border-radius: 99px; background: var(--accent); }}
  .host-eq span:nth-child(1) {{ height: 8px; }}
  .host-eq span:nth-child(2) {{ height: 16px; }}
  .host-eq span:nth-child(3) {{ height: 11px; }}
  .host-eq span:nth-child(4) {{ height: 17px; }}
  .host-counter {{ font-size: 13px; font-weight: 800; color: var(--muted); letter-spacing: 0.1em; }}
  .host-stage {{
    flex: 1; min-height: 0; overflow: hidden;
    padding: 16px 0 96px 0;
    display: flex; flex-direction: column; justify-content: center;
  }}
  .tpl-stack {{ display: flex; flex-direction: column; gap: 18px; height: 100%; justify-content: center; }}
  .tpl-head {{ display: flex; flex-direction: column; gap: 8px; }}
  .tpl-accent-line {{ width: 64px; height: 4px; border-radius: 99px; background: linear-gradient(90deg, var(--accent), var(--accent2)); }}
  .tpl-title {{ font-size: 36px; font-weight: 800; line-height: 1.18; letter-spacing: -0.02em; color: var(--text); }}
  .tpl-sub {{ font-size: 16px; font-weight: 600; color: var(--muted); }}
  .tpl-hero {{ display: flex; flex-direction: column; justify-content: center; gap: 18px; height: 100%; }}
  .tpl-kicker {{
    align-self: flex-start; font-size: 12px; font-weight: 800; letter-spacing: 0.12em;
    color: var(--accent); background: var(--badge-bg); border: 1px solid var(--card-border);
    padding: 6px 14px; border-radius: 999px;
  }}
  .tpl-hero-title {{ font-size: 46px; font-weight: 900; line-height: 1.14; letter-spacing: -0.025em; max-width: 92%; }}
  .tpl-hero-grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 4px; }}
  .tpl-hero-card {{
    display: flex; align-items: flex-start; gap: 14px; padding: 16px 18px; border-radius: 14px;
    background: var(--card); border: 1px solid var(--card-border);
  }}
  .tpl-hero-idx {{
    font-size: 13px; font-weight: 900; color: var(--accent); background: var(--badge-bg);
    padding: 4px 9px; border-radius: 8px; flex-shrink: 0;
  }}
  .tpl-hero-text {{ font-size: 18px; font-weight: 600; line-height: 1.4; color: var(--text); }}
  .tpl-formula {{
    display: flex; flex-direction: column; align-items: center; gap: 6px;
    background: var(--card); border: 1.5px solid var(--card-border); border-left: 5px solid var(--accent);
    border-radius: 14px; padding: 14px 22px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.16);
  }}
  .tpl-formula-badge {{
    align-self: flex-start; font-size: 11px; font-weight: 800; letter-spacing: 0.1em;
    color: var(--accent); opacity: 0.9;
  }}
  .tpl-formula-math {{ font-size: 27px; font-weight: 700; text-align: center; width: 100%; }}
  .tpl-bullets {{ list-style: none; display: flex; flex-direction: column; gap: 12px; }}
  .tpl-bullet {{
    display: flex; align-items: center; gap: 14px; padding: 14px 18px;
    border-radius: 13px; background: var(--card); border: 1px solid var(--card-border);
  }}
  .tpl-bullet-num {{
    width: 30px; height: 30px; border-radius: 9px; background: var(--accent); color: #0f172a;
    font-size: 13px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  }}
  .tpl-bullet-text {{ font-size: 19px; font-weight: 500; line-height: 1.4; color: var(--text); }}
  .tpl-flow-row {{ display: flex; align-items: stretch; gap: 10px; }}
  .tpl-flow-node {{
    flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px;
    padding: 18px 16px; border-radius: 14px; background: var(--card); border: 1px solid var(--card-border);
    border-top: 4px solid var(--accent);
  }}
  .tpl-flow-step {{ font-size: 11px; font-weight: 900; letter-spacing: 0.1em; color: var(--accent); }}
  .tpl-flow-label {{ font-size: 20px; font-weight: 800; line-height: 1.25; color: var(--text); }}
  .tpl-flow-detail {{ font-size: 15px; line-height: 1.45; color: var(--muted); }}
  .tpl-flow-arrow {{ display: flex; align-items: center; font-size: 24px; font-weight: 900; color: var(--accent); flex-shrink: 0; }}
  .tpl-chip-row {{ display: flex; flex-wrap: wrap; gap: 10px; }}
  .tpl-chip-bullet {{
    display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 10px;
    background: var(--badge-bg); border: 1px solid var(--card-border); font-size: 15px; font-weight: 600;
  }}
  .tpl-dot {{ width: 7px; height: 7px; border-radius: 50%; background: var(--accent); flex-shrink: 0; }}
  .tpl-compare-grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }}
  .tpl-compare-card {{
    padding: 20px 22px; border-radius: 15px; background: var(--card); border: 1px solid var(--card-border);
    display: flex; flex-direction: column; gap: 10px;
  }}
  .tpl-compare-card.tone-a {{ border-top: 4px solid var(--accent); }}
  .tpl-compare-card.tone-b {{ border-top: 4px solid var(--accent2); }}
  .tpl-compare-head {{ font-size: 22px; font-weight: 800; color: var(--text); }}
  .tpl-compare-body {{ font-size: 17px; line-height: 1.5; color: var(--muted); }}
  .tpl-takeaway {{
    display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-radius: 12px;
    background: var(--card-active); border: 1px solid var(--card-border); font-size: 17px; font-weight: 600;
  }}
  .tpl-takeaway-tag {{
    font-size: 11px; font-weight: 900; letter-spacing: 0.08em; padding: 4px 10px; border-radius: 7px;
    background: var(--accent); color: #0f172a; flex-shrink: 0;
  }}
  .tpl-stats-row {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }}
  .tpl-stat-tile {{
    padding: 18px 20px; border-radius: 15px; background: var(--card); border: 1px solid var(--card-border);
    display: flex; flex-direction: column; gap: 6px;
  }}
  .tpl-stat-val {{ font-size: 30px; font-weight: 900; color: var(--accent); letter-spacing: -0.02em; }}
  .tpl-stat-desc {{ font-size: 15px; line-height: 1.45; color: var(--muted); }}
  .tpl-split {{ display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 22px; align-items: stretch; flex: 1; min-height: 0; }}
  .tpl-split-left {{ display: flex; flex-direction: column; justify-content: center; gap: 14px; min-width: 0; }}
  .tpl-split-right {{ display: flex; flex-direction: column; justify-content: center; min-width: 0; }}
  .tpl-cards-wrap {{ display: flex; flex-direction: column; gap: 10px; }}
  .tpl-panel-caption {{ font-size: 13px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); }}
  .tpl-cards-grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }}
  .tpl-concept-card {{
    padding: 16px; border-radius: 13px; background: var(--card); border: 1px solid var(--card-border);
    display: flex; flex-direction: column; gap: 6px;
  }}
  .tpl-concept-title {{ font-size: 17px; font-weight: 800; color: var(--text); }}
  .tpl-concept-desc {{ font-size: 14px; line-height: 1.45; color: var(--muted); }}
  .tpl-svg-frame {{
    height: 100%; max-height: 390px; display: flex; flex-direction: column; gap: 10px;
    padding: 18px; border-radius: 16px; background: var(--card); border: 1px solid var(--card-border);
  }}
  .tpl-svg-canvas {{ flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }}
  .tpl-svg-canvas svg {{ width: 100%; height: 100%; max-height: 330px; display: block; }}
  .tpl-legacy {{ flex: 1; min-height: 0; display: flex; flex-direction: column; }}
  .katex-display {{ margin: 0.15em 0 !important; }}
</style>
</head>
<body>
  <div id="{comp_id}-root" data-composition-id="{comp_id}" data-width="{width}" data-height="{height}" class="hf-slide-root">
    <div class="host-topbar">
      <div class="host-pill">{html.escape(lecture_title)}</div>
      <div class="host-right-meta">
        <div class="host-eq"><span></span><span></span><span></span><span></span></div>
        <div class="host-counter">SLIDE {idx:02d} / {total_slides:02d}</div>
      </div>
    </div>
    <div class="host-stage">
      {body_html}
    </div>
  </div>
  <script>
    (function initSubComp() {{
      const rootEl = document.getElementById("{comp_id}-root");
      if (!rootEl) return;
      if (typeof window.__renderMathInStage === "function") {{
        window.__renderMathInStage(rootEl);
      }}
      window.__timelines = window.__timelines || {{}};
      const tl = gsap.timeline({{ paused: true }});
      tl.fromTo(rootEl, {{ opacity: 0, y: 14 }}, {{ opacity: 1, y: 0, duration: {enter_dur:.3f}, ease: "power3.out" }}, 0);
      const items = rootEl.querySelectorAll(".anim-item");
      if (items.length > 0) {{
        const stagger = Math.min(0.24, Math.max(0.08, ({slide_dur:.3f} * 0.42) / Math.max(1, items.length)));
        tl.fromTo(items, {{ opacity: 0, y: 16 }}, {{ opacity: 1, y: 0, duration: 0.36, stagger, ease: "power2.out" }}, 0.08);
      }}
      {exit_js}
      window.__timelines["{comp_id}"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    return tpl_name, sub_html


# Xây dựng thư mục project HyperFrames hoàn chỉnh (index.html + sub-compositions cô lập CSS + timeline GSAP + audio TTS + phụ đề + KaTeX offline).
def build_hyperframes_project(
    lecture_title: str,
    slides: list[dict[str, Any]],
    audio_paths: list[Path | None],
    audio_durations: list[float],
    slide_durations: list[float],
    theme: str,
    katex_dir: Path | None,
    width: int,
    height: int,
    fps: int,
    work_dir: Path,
    logger: logging.Logger,
) -> tuple[Path, float]:
    palette = {
        "dark": {
            "bg": "radial-gradient(circle at 12% 10%, #1e3a5f 0%, #0f172a 55%, #070b14 100%)",
            "card": "rgba(30, 41, 59, 0.80)",
            "card_active": "rgba(14, 165, 233, 0.20)",
            "card_border": "rgba(56, 189, 248, 0.30)",
            "text": "#f1f5f9",
            "muted": "#94a3b8",
            "accent": "#38bdf8",
            "accent2": "#a78bfa",
            "badge_bg": "rgba(56, 189, 248, 0.16)",
            "sub_bg": "rgba(2, 6, 23, 0.86)",
            "sub_text": "#f8fafc",
            "sub_border": "rgba(56, 189, 248, 0.30)",
        },
        "chalkboard": {
            "bg": "radial-gradient(circle at 18% 15%, #1d473a 0%, #133128 58%, #0b1e18 100%)",
            "card": "rgba(20, 56, 45, 0.80)",
            "card_active": "rgba(251, 191, 36, 0.18)",
            "card_border": "rgba(251, 191, 36, 0.36)",
            "text": "#f8fafc",
            "muted": "#cbd5e1",
            "accent": "#fbbf24",
            "accent2": "#34d399",
            "badge_bg": "rgba(251, 191, 36, 0.18)",
            "sub_bg": "rgba(6, 20, 16, 0.88)",
            "sub_text": "#fefce8",
            "sub_border": "rgba(251, 191, 36, 0.34)",
        },
        "light": {
            "bg": "linear-gradient(135deg, #f8fafc 0%, #eef2ff 52%, #f0f9ff 100%)",
            "card": "rgba(255, 255, 255, 0.96)",
            "card_active": "rgba(14, 165, 233, 0.12)",
            "card_border": "rgba(14, 165, 233, 0.28)",
            "text": "#0f172a",
            "muted": "#475569",
            "accent": "#0284c7",
            "accent2": "#7c3aed",
            "badge_bg": "rgba(2, 132, 199, 0.12)",
            "sub_bg": "rgba(15, 23, 42, 0.88)",
            "sub_text": "#f8fafc",
            "sub_border": "rgba(56, 189, 248, 0.32)",
        },
    }[theme]

    project_dir = work_dir / "hf_project"
    assets_dir = project_dir / "assets"
    comps_dir = project_dir / "compositions"
    assets_dir.mkdir(parents=True, exist_ok=True)
    comps_dir.mkdir(parents=True, exist_ok=True)

    # Nhúng GSAP cục bộ (ưu tiên offline) để timeline luôn ổn định và không phụ thuộc CDN.
    gsap_src = resolve_gsap_script()
    if gsap_src is not None:
        shutil.copy2(gsap_src, assets_dir / "gsap.min.js")
        gsap_tag = '<script src="assets/gsap.min.js"></script>'
    else:
        gsap_tag = '<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>'

    # Nhúng KaTeX cục bộ (CSS, JS, auto-render và toàn bộ font WOFF2) vào assets/katex.
    if katex_dir is not None:
        katex_target = assets_dir / "katex"
        katex_target.mkdir(parents=True, exist_ok=True)
        for rel in ("katex.min.css", "katex.min.js"):
            src_file = katex_dir / rel
            if src_file.is_file():
                shutil.copy2(src_file, katex_target / rel)
        contrib_src = katex_dir / "contrib" / "auto-render.min.js"
        if contrib_src.is_file():
            (katex_target / "contrib").mkdir(parents=True, exist_ok=True)
            shutil.copy2(contrib_src, katex_target / "contrib" / "auto-render.min.js")
        fonts_src = katex_dir / "fonts"
        if fonts_src.is_dir():
            shutil.copytree(fonts_src, katex_target / "fonts", dirs_exist_ok=True)
        katex_base = "assets/katex"
    else:
        katex_base = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist"

    katex_head = (
        f'<link rel="stylesheet" href="{katex_base}/katex.min.css" />\n'
        f'<script src="{katex_base}/katex.min.js"></script>\n'
        f'<script src="{katex_base}/contrib/auto-render.min.js"></script>'
    )

    total_slides = len(slides)
    total_duration = round(sum(slide_durations), 3)

    slide_mounts: list[str] = []
    audio_elements: list[str] = []
    subtitle_elements: list[str] = []
    timeline_js_lines: list[str] = []
    chosen_templates: list[str] = []

    cursor = 0.0
    for idx, (slide, aud_path, aud_dur, slide_dur) in enumerate(
        zip(slides, audio_paths, audio_durations, slide_durations), start=1
    ):
        comp_id = f"slide-{idx:02d}"
        comp_rel_path = f"compositions/slide_{idx:02d}.html"
        tpl_name, sub_html = build_slide_subcomposition(
            comp_id=comp_id,
            lecture_title=lecture_title,
            slide=slide,
            total_slides=total_slides,
            slide_dur=slide_dur,
            width=width,
            height=height,
        )
        chosen_templates.append(f"#{idx}:{tpl_name}")
        (project_dir / comp_rel_path).write_text(sub_html, encoding="utf-8")

        slide_mounts.append(
            f'    <div id="mount-{comp_id}" class="clip hf-slide-mount" data-composition-id="{comp_id}" '
            f'data-composition-src="{comp_rel_path}" data-start="{cursor:.3f}" data-duration="{slide_dur:.3f}" data-track-index="0"></div>'
        )

        # Chỉ gắn track audio khi TTS đang bật; bỏ qua hoàn toàn khi chạy chế độ test slide không tiếng (--tts-engine none).
        if aud_path is not None:
            ext = aud_path.suffix or ".mp3"
            audio_filename = f"slide_{idx:02d}{ext}"
            shutil.copy2(aud_path, assets_dir / audio_filename)
            audio_elements.append(
                f'    <audio class="clip" src="assets/{audio_filename}" data-start="{cursor:.3f}" data-duration="{aud_dur:.3f}" data-volume="1" data-fade-in="0.04" data-fade-out="0.08" data-track-index="1"></audio>'
            )

        # Tạo phụ đề HTML/CSS đồng bộ từng câu đọc ngay trong composition HyperFrames.
        cues = split_subtitle_cues(slide["narration"])
        speech_window = max(0.8, aud_dur)
        total_weight = sum(max(8, len(c)) for c in cues) or 1
        local_t = cursor + 0.06
        for cue_idx, cue in enumerate(cues, start=1):
            cue_dur = speech_window * (max(8, len(cue)) / total_weight)
            safe_cue_dur = max(0.35, min(cue_dur - 0.03, (cursor + slide_dur) - local_t))
            if safe_cue_dur > 0.15:
                sub_id = f"sub-{idx}-{cue_idx}"
                subtitle_elements.append(
                    f'    <div id="{sub_id}" class="clip hf-subtitle-wrap" data-start="{local_t:.3f}" data-duration="{safe_cue_dur:.3f}" data-track-index="2">'
                    f'<span class="hf-subtitle-pill">{html.escape(cue)}</span></div>'
                )
                timeline_js_lines.append(
                    f'tl.fromTo("#{sub_id}", {{ opacity: 0, y: 8 }}, {{ opacity: 1, y: 0, duration: 0.16, ease: "power2.out" }}, {local_t:.3f});'
                )
            local_t += cue_dur

        cursor += slide_dur

    timeline_js_lines.append(
        f'tl.fromTo("#global-progress-fill", {{ width: "0%" }}, {{ width: "100%", duration: {total_duration:.3f}, ease: "none" }}, 0);'
    )
    timeline_js_lines.append(
        f'tl.to("#host-orb-1", {{ x: 28, y: 20, scale: 1.08, duration: {max(1.0, total_duration / 2):.3f}, repeat: 1, yoyo: true, ease: "sine.inOut" }}, 0);'
    )
    timeline_js_lines.append(
        f'tl.to("#host-orb-2", {{ x: -24, y: -18, scale: 1.06, duration: {max(1.0, total_duration / 2):.3f}, repeat: 1, yoyo: true, ease: "sine.inOut" }}, 0);'
    )

    index_html = f"""<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width={width}, height={height}" />
{gsap_tag}
{katex_head}
<script>
{KATEX_RENDER_JS}
</script>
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
    --sub-bg: {palette['sub_bg']};
    --sub-text: {palette['sub_text']};
    --sub-border: {palette['sub_border']};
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
  #root {{
    position: relative;
    width: {width}px;
    height: {height}px;
    overflow: hidden;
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
  }}
  .host-orb-2 {{
    position: absolute; bottom: 70px; left: -110px; width: 360px; height: 360px; border-radius: 50%;
    background: var(--accent2); opacity: 0.10; filter: blur(62px); pointer-events: none;
  }}
  .clip {{
    position: absolute;
    inset: 0;
  }}
  .hf-slide-mount {{
    z-index: 2;
  }}
  .hf-subtitle-wrap {{
    top: auto;
    bottom: 24px;
    left: 48px;
    right: 48px;
    height: auto;
    z-index: 10;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    pointer-events: none;
  }}
  .hf-subtitle-pill {{
    display: inline-block;
    max-width: 88%;
    padding: 9px 20px;
    border-radius: 12px;
    background: var(--sub-bg);
    border: 1px solid var(--sub-border);
    color: var(--sub-text);
    font-size: 20px;
    font-weight: 600;
    line-height: 1.38;
    text-align: center;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  }}
  .host-progress-track {{
    position: absolute; left: 48px; right: 48px; bottom: 12px; z-index: 12;
    height: 5px; background: rgba(148, 163, 184, 0.24); border-radius: 999px; overflow: hidden;
  }}
  .host-progress-fill {{
    height: 100%; width: 0%;
    background: linear-gradient(90deg, var(--accent), var(--accent2));
    border-radius: 999px;
  }}
</style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{total_duration:.3f}" data-width="{width}" data-height="{height}" data-fps="{fps}">
    <div class="host-grid"></div>
    <div id="host-orb-1" class="host-orb-1"></div>
    <div id="host-orb-2" class="host-orb-2"></div>
{chr(10).join(slide_mounts)}
{chr(10).join(audio_elements)}
{chr(10).join(subtitle_elements)}
    <div class="host-progress-track"><div id="global-progress-fill" class="host-progress-fill"></div></div>
  </div>
  <script>
    window.__timelines = window.__timelines || {{}};
    const tl = gsap.timeline({{ paused: true }});
    {chr(10).join('    ' + line for line in timeline_js_lines)}
    window.__timelines["main"] = tl;
    tl.seek(0);
  </script>
</body>
</html>
"""

    (project_dir / "index.html").write_text(index_html, encoding="utf-8")
    (project_dir / "hyperframes.json").write_text(
        json.dumps(
            {
                "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
                "media": {"autoProxy": False},
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    logger.info(
        "Built HyperFrames project at %s (%d slides, %.2fs total, templates=%s)",
        project_dir,
        total_slides,
        total_duration,
        ", ".join(chosen_templates),
    )
    return project_dir, total_duration


# Script JS dùng chung hỗ trợ render KaTeX & tự bọc cụm LaTeX trần trong từng sub-composition.
KATEX_RENDER_JS = r"""
window.__renderMathInStage = function renderMathInStage(rootContainer) {
  if (!rootContainer) return;
  const latexCmdRe = /((?:[A-Za-z0-9_{}()[\]+\-*/=^]+\s*)?\\(?:in|notin|frac|sqrt|subset|subseteq|supset|cup|cap|leq|geq|neq|approx|pm|times|cdot|div|infty|sum|int|lim|to|rightarrow|Rightarrow|Leftrightarrow|forall|exists|emptyset|mathbb|alpha|beta|gamma|Delta|pi|theta)(?:\s*(?:\{[^{}]*\}|[A-Za-z0-9_^]+))*)/g;
  const walker = document.createTreeWalker(rootContainer, NodeFilter.SHOW_TEXT);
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
    renderMathInElement(rootContainer, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false }
      ],
      throwOnError: false
    });
  }
};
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


# Tính số worker HyperFrames tối ưu theo số nhân CPU (mặc định tối thiểu 2, tối đa 6).
def resolve_worker_count(explicit_workers: int) -> int:
    if explicit_workers > 0:
        return min(12, explicit_workers)
    cpu_count = os.cpu_count() or 4
    return min(6, max(2, cpu_count // 2))


# Gọi HyperFrames CLI để render toàn bộ composition (hình ảnh, GSAP, phụ đề và âm thanh TTS) ra file MP4 chuẩn từng frame.
def render_with_hyperframes(
    project_dir: Path,
    output_path: Path,
    fps: int,
    quality: str,
    workers: int,
    logger: logging.Logger,
) -> float:
    hf_bin = resolve_hyperframes_bin()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    effective_workers = resolve_worker_count(workers)
    cmd = [
        "node",
        str(hf_bin),
        "render",
        str(project_dir),
        "--output",
        str(output_path.resolve()),
        "--fps",
        str(fps),
        "--quality",
        quality,
        "--workers",
        str(effective_workers),
        "--frames-cache-dir",
        "off",
    ]
    emit_event(
        "progress",
        stage="rendering",
        percent=40,
        message=f"Đang render video bài giảng bằng HyperFrames ({fps} FPS, {effective_workers} luồng, {quality})...",
    )
    logger.info("Running HyperFrames CLI: %s", " ".join(cmd))

    env = dict(os.environ)
    env["HYPERFRAMES_RENDER_LOCK"] = "off"
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )
    tail_lines: list[str] = []
    last_emitted_pct = 40
    pct_re = re.compile(r"(\d{1,3})\s*%")

    assert proc.stdout is not None
    for raw_line in proc.stdout:
        line = raw_line.strip()
        if not line:
            continue
        logger.debug("[hyperframes] %s", line)
        tail_lines.append(line)
        if len(tail_lines) > 40:
            tail_lines.pop(0)
        match = pct_re.search(line)
        if match:
            raw_pct = min(100, max(0, int(match.group(1))))
            mapped_pct = 40 + int(raw_pct * 0.56)
            if mapped_pct > last_emitted_pct:
                last_emitted_pct = mapped_pct
                emit_event(
                    "progress",
                    stage="rendering",
                    percent=mapped_pct,
                    message=f"HyperFrames đang kết xuất video ({raw_pct}%)...",
                )

    return_code = proc.wait()
    if return_code != 0:
        detail = "\n".join(tail_lines[-10:]) or f"HyperFrames thoát với mã {return_code}"
        raise RuntimeError(f"HyperFrames render thất bại: {detail}")
    if not output_path.is_file() or output_path.stat().st_size == 0:
        raise RuntimeError("HyperFrames hoàn tất nhưng không tạo ra tệp MP4 hợp lệ.")

    emit_event(
        "progress",
        stage="finalize",
        percent=97,
        message="Đang kiểm tra tệp MP4 đầu ra...",
    )
    return round(probe_duration_seconds(output_path), 2)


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


# Điều phối toàn bộ quy trình render video bài giảng bằng HyperFrames từ tham số CLI.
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

        if args.tts_engine == "none":
            emit_event(
                "progress",
                stage="tts",
                percent=32,
                message="Đang bỏ qua TTS (chế độ test slide không âm thanh)...",
            )
            audio_paths: list[Path | None] = [None for _ in script["slides"]]
            used_tts_engine = "none"
            audio_durations = [
                round(max(3.5, min(6.5, len(slide["narration"].split()) * 0.14)), 3)
                for slide in script["slides"]
            ]
            slide_durations = [round(dur + 0.45, 3) for dur in audio_durations]
        else:
            raw_audio_paths, used_tts_engine = asyncio.run(
                synthesize_all_audio(script["slides"], args.voice, args.tts_engine, work_dir, logger)
            )
            audio_paths = list(raw_audio_paths)
            with ThreadPoolExecutor(max_workers=min(4, max(1, len(raw_audio_paths)))) as pool:
                audio_durations = list(pool.map(probe_duration_seconds, raw_audio_paths))
            slide_durations = [round(dur + 0.55, 3) for dur in audio_durations]

        emit_event(
            "progress",
            stage="slides",
            percent=36,
            message="Đang dựng composition HyperFrames (HTML5/GSAP + KaTeX + phụ đề)...",
        )
        project_dir, _planned_duration = build_hyperframes_project(
            lecture_title=script["title"],
            slides=script["slides"],
            audio_paths=audio_paths,
            audio_durations=audio_durations,
            slide_durations=slide_durations,
            theme=args.theme,
            katex_dir=katex_dir,
            width=args.width,
            height=args.height,
            fps=args.fps,
            work_dir=work_dir,
            logger=logger,
        )
        output_path = Path(args.output)
        duration_sec = render_with_hyperframes(
            project_dir=project_dir,
            output_path=output_path,
            fps=args.fps,
            quality=args.quality,
            workers=args.workers,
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
            renderEngine="hyperframes",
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
