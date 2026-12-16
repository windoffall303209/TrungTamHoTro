import { expect, test } from "@playwright/test";
import { gotoWorkspace, loginAsSeed } from "./navigation";

// Màn hình đề thi riêng (/exams) và tính năng giữ bản nháp đề đã được gỡ ngày 12/12/2026;
// kịch bản phục hồi lỗi mạng chuyển sang bảng tin lớp, nơi có nút Thử lại khi tải thất bại.
const isClassFeed = (url: URL) => url.pathname.endsWith("/api/v1/classes/class-web-01/feed");

test("lỗi tải bảng tin lớp có thông báo và thử lại lấy được dữ liệu thật", async ({ page }) => {
  await loginAsSeed(page, "instructor");
  await page.route(isClassFeed, (route) => route.fulfill({
    status: 503, contentType: "application/json",
    body: JSON.stringify({ error: { message: "Dịch vụ tạm thời không khả dụng" } }),
  }));
  await gotoWorkspace(page, "/courses/classes/class-web-01?tab=feed");
  const retry = page.getByRole("button", { name: "Thử lại", exact: true });
  await expect(retry).toBeVisible();
  await expect(page.getByText("Dịch vụ tạm thời không khả dụng").first()).toBeVisible();
  await page.unroute(isClassFeed);
  const response = page.waitForResponse((item) => isClassFeed(new URL(item.url())) && item.status() === 200);
  await retry.click();
  await response;
  await expect(retry).not.toBeVisible();
});

test("giới hạn tần suất kiểm tra phiên không chuyển nhầm về đăng nhập", async ({ page }) => {
  await loginAsSeed(page, "instructor");
  await page.route("**/api/v1/auth/session", (route) => route.fulfill({
    status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "Too many requests" } }),
  }));
  await gotoWorkspace(page, "/courses");
  await expect(page.getByText("Chưa kiểm tra được phiên làm việc. Vui lòng thử lại.")).toBeVisible();
  await expect(page).toHaveURL(/\/courses$/);
  await page.unroute("**/api/v1/auth/session");
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Chào/ })).toBeVisible();
});
