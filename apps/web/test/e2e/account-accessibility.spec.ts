import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loginAsSeed } from "./navigation";

test("mở hồ sơ tài khoản và không có lỗi accessibility nghiêm trọng", async ({ page }) => {
  // Hai lượt quét axe trên trình duyệt Firefox và Next dev cần thời gian hơn thao tác E2E thông thường.
  test.setTimeout(90_000);
  await loginAsSeed(page, "learner");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const dashboardAudit = await new AxeBuilder({ page }).exclude("[data-nextjs-dev-tools-button]").analyze();
  expect(dashboardAudit.violations.filter((violation) => ["critical", "serious"].includes(violation.impact ?? ""))).toEqual([]);

  await page.goto("/account");
  // Trang tài khoản không còn tiêu đề riêng (bỏ header thừa ngày 12/12); mở thẳng tab Thông tin cá nhân.
  await expect(page.getByRole("heading", { name: "Ảnh đại diện" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^Tên tài khoản đăng nhập/ })).toHaveValue("learner@wind.edu.vn");
  const accountAudit = await new AxeBuilder({ page }).exclude("[data-nextjs-dev-tools-button]").analyze();
  expect(accountAudit.violations.filter((violation) => ["critical", "serious"].includes(violation.impact ?? ""))).toEqual([]);
});

test("dữ liệu rỗng hiển thị đúng và điều hướng dùng được bằng bàn phím trên mobile", async ({ page }, testInfo) => {
  await loginAsSeed(page, "empty.learner");
  // Trang lớp học mở đầu bằng lời chào theo tên người dùng.
  await expect(page.getByRole("heading", { level: 1, name: /^Chào/ })).toBeVisible();
  await expect(page.getByText("Chưa có dữ liệu phù hợp")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).not.toHaveJSProperty("tagName", "BODY");

  if (testInfo.project.name === "chromium-mobile") {
    await expect(page.getByRole("button", { name: "Mở menu điều hướng", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const menuButton = page.getByRole("button", { name: "Mở menu điều hướng", exact: true });
    await menuButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".fixed.inset-0.z-50 nav")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".fixed.inset-0.z-50 nav")).not.toBeVisible();
  }

  const emptyStateAudit = await new AxeBuilder({ page }).exclude("[data-nextjs-dev-tools-button]").analyze();
  expect(emptyStateAudit.violations.filter((violation) => ["critical", "serious"].includes(violation.impact ?? ""))).toEqual([]);
});
