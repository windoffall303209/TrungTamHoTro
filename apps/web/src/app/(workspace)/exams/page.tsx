import { redirect } from "next/navigation";

// Đề thi và bài tập được quản lý trực tiếp bên trong từng lớp học.
export default function ExamsPage() {
  redirect("/courses");
}
