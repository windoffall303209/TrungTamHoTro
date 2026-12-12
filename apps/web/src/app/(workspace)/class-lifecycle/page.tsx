import { redirect } from "next/navigation";

// Vòng đời lớp học (kích hoạt, đóng lớp) đã được hợp nhất vào chi tiết lớp học.
export default function ClassLifecyclePage() {
  redirect("/courses");
}
