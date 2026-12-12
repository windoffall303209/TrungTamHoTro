import { redirect } from "next/navigation";

// Điều hành lớp học đã được hợp nhất vào không gian chi tiết lớp (/courses/classes/[classId]).
export default function ClassOperationsPage() {
  redirect("/courses");
}
