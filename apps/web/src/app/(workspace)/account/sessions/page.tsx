import { redirect } from "next/navigation";

// Quản lý phiên đăng nhập đã được hợp nhất vào tab Bảo mật của trang Tài khoản.
export default function AccountSessionsPage() {
  redirect("/account?tab=security");
}
