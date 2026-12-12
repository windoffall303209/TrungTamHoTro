import { redirect } from "next/navigation";

// Hỗ trợ trao đổi trực tiếp được hợp nhất qua tính năng Tin nhắn.
export default function SupportPage() {
  redirect("/messages");
}
