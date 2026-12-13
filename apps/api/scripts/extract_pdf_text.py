#!/usr/bin/env python3
"""Trích xuất văn bản theo từng trang từ file PDF cục bộ (dùng PyMuPDF hoặc pypdf)."""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path
from typing import Any


# Cấu hình logging ra stderr để stdout chỉ chứa dữ liệu JSON đầu ra.
def configure_logging(verbose: bool, debug: bool) -> logging.Logger:
    level = logging.DEBUG if debug else (logging.INFO if verbose else logging.WARNING)
    logging.basicConfig(level=level, format="%(asctime)s [%(levelname)s] %(message)s", stream=sys.stderr)
    return logging.getLogger("extract_pdf_text")


# Phân tích tham số dòng lệnh cho tiện ích trích xuất văn bản PDF.
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Trích xuất văn bản theo trang từ tệp PDF cục bộ.")
    parser.add_argument("--input", required=True, help="Đường dẫn tới tệp PDF đầu vào.")
    parser.add_argument("--max-pages", type=int, default=60, help="Số trang tối đa được đọc (mặc định: 60).")
    parser.add_argument("--verbose", action="store_true", help="Ghi log chi tiết ra stderr.")
    parser.add_argument("--debug", action="store_true", help="Bật chế độ debug.")
    return parser.parse_args(argv)


# Đọc từng trang PDF bằng PyMuPDF (ưu tiên) hoặc pypdf làm dự phòng.
def extract_pages(pdf_path: Path, max_pages: int, logger: logging.Logger) -> list[dict[str, Any]]:
    if not pdf_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy tệp PDF: {pdf_path}")
    pages: list[dict[str, Any]] = []
    try:
        import fitz  # type: ignore

        logger.info("Extracting PDF via PyMuPDF (fitz): %s", pdf_path)
        with fitz.open(str(pdf_path)) as doc:
            limit = min(len(doc), max_pages)
            for idx in range(limit):
                text = (doc[idx].get_text("text") or "").strip()
                pages.append({"page": idx + 1, "text": text})
        return pages
    except ImportError:
        logger.info("PyMuPDF unavailable; falling back to pypdf")

    from pypdf import PdfReader  # type: ignore

    reader = PdfReader(str(pdf_path))
    limit = min(len(reader.pages), max_pages)
    for idx in range(limit):
        text = (reader.pages[idx].extract_text() or "").strip()
        pages.append({"page": idx + 1, "text": text})
    return pages


# Chạy CLI và in kết quả JSON các trang đã trích xuất ra stdout.
def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    args = parse_args(argv)
    logger = configure_logging(args.verbose, args.debug)
    try:
        pages = extract_pages(Path(args.input), max(1, min(args.max_pages, 200)), logger)
        non_empty_chars = sum(len(p["text"]) for p in pages)
        sys.stdout.write(
            json.dumps(
                {"ok": True, "pageCount": len(pages), "totalChars": non_empty_chars, "pages": pages},
                ensure_ascii=False,
            )
            + "\n"
        )
        return 0
    except Exception as exc:
        logger.exception("PDF extraction failed")
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False) + "\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
