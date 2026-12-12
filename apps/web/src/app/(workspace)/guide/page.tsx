import { redirect } from "next/navigation";

// Trang hướng dẫn tĩnh đã được gỡ bỏ để tinh gọn hệ thống.
export default function GuidePage() {
  redirect("/courses");
}
