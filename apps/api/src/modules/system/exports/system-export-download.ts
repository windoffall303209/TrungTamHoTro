import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Readable } from "node:stream";
import {
  parseByteRange,
  RangeNotSatisfiableException,
  type ByteRange,
} from "../../../infrastructure/storage/http-range-stream.js";
import { openVerifiedObjectStream } from "../../../infrastructure/storage/verified-download.js";
import type { SystemServiceContext } from "../system.context.js";

/** Mở luồng tải tệp export còn hạn có hỗ trợ HTTP Range và kiểm chứng checksum không nạp toàn tệp vào RAM. */
export async function downloadExportStream(
  serviceContext: SystemServiceContext,
  exportId: string,
  actorId: string,
  rangeHeader?: string,
): Promise<{
  stream: Readable;
  totalSize: number;
  range?: ByteRange;
  filename: string;
  mimeType: string;
}> {
  const prisma = serviceContext.database();
  if (prisma) {
    const row = await prisma.operationalJob.findUnique({
      where: { kind: "EXPORT", id: exportId },
    });
    // Bản xuất chứa dữ liệu toàn hệ thống: chỉ người đã tạo được tải, người khác nhận 404 như không tồn tại.
    if (!row || row.requestedBy !== actorId || row.status !== "COMPLETED" || !row.objectKey || !row.checksum)
      throw new NotFoundException("Không tìm thấy tệp export hoàn tất.");
    if (!row.expiresAt || row.expiresAt <= new Date())
      throw new BadRequestException(
        "Tệp export đã hết hạn; hãy tạo bản xuất mới.",
      );
    if (!serviceContext.objectStorage)
      throw new ServiceUnavailableException("Kho object chưa sẵn sàng.");
    const opened = await openVerifiedObjectStream({
      objectStorage: serviceContext.objectStorage,
      objectKey: row.objectKey,
      checksum: row.checksum,
      expectedSize: row.sizeBytes !== null ? Number(row.sizeBytes) : undefined,
      rangeHeader,
      mismatchError: () =>
        new ServiceUnavailableException("Checksum tệp export không hợp lệ."),
    });
    const format = row.format === "JSON" ? "JSON" : "CSV";
    try {
      await serviceContext.logDatabase(
        prisma,
        actorId,
        "EXPORT_DOWNLOADED",
        row.id,
        `Tải bản xuất ${row.category ?? ""} định dạng ${format}.`,
      );
    } catch (error) {
      opened.stream.destroy();
      throw error;
    }
    return {
      ...opened,
      filename: `${row.category!.toLowerCase()}-${row.id}.${format.toLowerCase()}`,
      mimeType:
        format === "JSON"
          ? "application/json; charset=utf-8"
          : "text/csv; charset=utf-8",
    };
  }
  const item = serviceContext.exports.find((entry) => entry.id === exportId);
  const buffer = serviceContext.exportFiles.get(exportId);
  if (!item || !buffer)
    throw new NotFoundException("Không tìm thấy tệp export.");
  if (new Date(item.expiresAt) <= new Date())
    throw new BadRequestException(
      "Tệp export đã hết hạn; hãy tạo bản xuất mới.",
    );
  const parsed = parseByteRange(rangeHeader, buffer.length);
  if (parsed.kind === "unsatisfiable") {
    throw new RangeNotSatisfiableException(parsed.totalSize);
  }
  const range = parsed.kind === "partial" ? parsed.range : undefined;
  const slice = range ? buffer.subarray(range.start, range.end + 1) : buffer;
  serviceContext.log(actorId, "EXPORT_DOWNLOADED", item.id, `Tải bản xuất ${item.category} định dạng ${item.format}.`);
  return {
    stream: Readable.from([slice]),
    totalSize: buffer.length,
    range,
    filename: `${item.category.toLowerCase()}-${item.id}.${item.format.toLowerCase()}`,
    mimeType:
      item.format === "JSON"
        ? "application/json; charset=utf-8"
        : "text/csv; charset=utf-8",
  };
}
