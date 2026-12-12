"use client";

import { Tabs } from "@/shared/ui/ui";

export type OperationsView = "monitoring" | "data" | "ai";

const sections: Array<{
  value: OperationsView;
  label: string;
}> = [
  { value: "monitoring", label: "Giám sát & Nhật ký" },
  { value: "data", label: "Sao lưu & Dữ liệu" },
  { value: "ai", label: "Đối soát AI" },
];

/** Chuyển nhóm công việc vận hành bằng thanh tab phẳng chuẩn thay cho 3 thẻ card lớn. */
export function OperationsNavigation({
  value,
  onChange,
}: {
  value: OperationsView;
  onChange: (value: OperationsView) => void;
}) {
  return (
    <Tabs
      className="mb-5"
      items={sections}
      label="Nhóm công việc vận hành"
      onChange={onChange}
      value={value}
    />
  );
}
