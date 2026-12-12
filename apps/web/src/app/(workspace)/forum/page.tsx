import { redirect } from "next/navigation";

// Trao đổi lớp học đã được hợp nhất vào Bảng tin trong từng lớp học.
export default function ForumPage() {
  redirect("/courses");
}
