import { redirect } from "next/navigation";

// Bài tập và lịch học được quản lý trực tiếp trong từng lớp học và trang Lịch học.
export default function AcademicPage() {
  redirect("/courses");
}
