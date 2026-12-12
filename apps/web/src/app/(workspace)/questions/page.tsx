import { redirect } from "next/navigation";

// Ngân hàng câu hỏi được quản lý trực tiếp bên trong từng lớp học.
export default function QuestionsPage() {
  redirect("/courses");
}
