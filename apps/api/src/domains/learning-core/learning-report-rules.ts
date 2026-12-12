import { BadRequestException } from "@nestjs/common";

/** Parse khoảng báo cáo, áp dụng mặc định và từ chối ngày đảo ngược/không hợp lệ. */
export function reportingPeriod(
  fromInput?: string,
  toInput?: string,
): { from: Date; to: Date } {
  const to = toInput ? new Date(toInput) : new Date();
  const from = fromInput
    ? new Date(fromInput)
    : new Date(to.getTime() - 365 * 86_400_000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()))
    throw new BadRequestException("Khoảng thời gian báo cáo không hợp lệ.");
  if (from > to)
    throw new BadRequestException(
      "Ngày bắt đầu báo cáo phải trước ngày kết thúc.",
    );
  if (to.getTime() - from.getTime() > 5 * 365 * 86_400_000)
    throw new BadRequestException(
      "Khoảng thời gian báo cáo không được vượt quá 5 năm.",
    );
  return { from, to };
}

/** Dùng Intl kiểm tra tên múi giờ IANA trước khi lưu lớp. */
export function validateTimezone(timezone: string): void {
  try {
    new Intl.DateTimeFormat("vi-VN", { timeZone: timezone }).format(new Date());
  } catch {
    throw new BadRequestException("Múi giờ lớp học không hợp lệ.");
  }
}

/** Tính phần trăm làm tròn và tránh chia cho zero. */
export function percentage(numerator: number, denominator: number): number {
  return denominator > 0
    ? Math.round((numerator / denominator) * 10_000) / 100
    : 0;
}

/** Trả mốc ISO mới nhất hoặc undefined khi không có dữ liệu. */
export function latestDate(values: Date[]): string | undefined {
  if (!values.length) return undefined;
  const latest = values.reduce(
    (maximum, value) => Math.max(maximum, value.getTime()),
    -Infinity,
  );
  return new Date(latest).toISOString();
}
