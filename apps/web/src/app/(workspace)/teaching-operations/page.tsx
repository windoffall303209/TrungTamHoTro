import { redirect } from "next/navigation";

// Nghiệp vụ giảng dạy được tổ chức trực tiếp trong từng lớp học và ngân hàng câu hỏi.
export default function TeachingOperationsPage() {
  redirect("/courses");
}
