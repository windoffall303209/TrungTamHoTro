"use client";

/** Khung bố cục phẳng cho các trang quản trị (/admin/users, /admin/settings) sau khi đưa điều hướng lên thanh Header. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-5">
      <div className="min-w-0 w-full space-y-4">{children}</div>
    </div>
  );
}
