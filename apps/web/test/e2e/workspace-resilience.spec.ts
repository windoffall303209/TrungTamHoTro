import { expect, test } from "@playwright/test";
import { gotoWorkspace, loginAsSeed } from "./navigation";

// Màn hình /exams, /academic, /materials, /class-operations riêng đã được gộp vào trang lớp học ngày 12/12/2026.
test("tab Bài tập của lớp tải đề qua API phân trang theo lớp và hiển thị đúng dữ liệu", async ({ page }) => {
  await loginAsSeed(page, "manager");
  const initial = page.waitForResponse((response) => response.url().includes("/exams/page?")
    && new URL(response.url()).searchParams.get("classId") === "class-web-01");
  await gotoWorkspace(page, "/courses/classes/class-web-01?tab=assignments");
  const first = (await (await initial).json()).data as { page: number; pageSize: number; total: number; items: Array<{ id: string; title: string; classId: string }> };
  expect(first.page).toBe(1);
  expect(first.total).toBeGreaterThan(0);
  expect(first.items.length).toBeLessThanOrEqual(first.pageSize);
  expect(first.items.every((item) => item.classId === "class-web-01")).toBe(true);
  for (const item of first.items.slice(0, 3)) {
    await expect(page.getByText(item.title, { exact: true }).first()).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

for (const [account, routes] of Object.entries({
  admin: ["/admin/users", "/admin/settings"],
  manager: ["/courses", "/courses/classes/class-web-01"],
  instructor: ["/courses", "/live-classes", "/messages"],
  learner: ["/courses", "/live-classes", "/messages"],
})) {
  test(`giao diện có dữ liệu thật theo vai trò ${account}`, async ({
    page,
  }, testInfo) => {
    await loginAsSeed(page, account);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const route of routes) {
      await gotoWorkspace(page, route);
      // Trang quản trị không còn tiêu đề h1 riêng nên chỉ yêu cầu vùng nội dung chính hiển thị.
      await expect(page.getByRole("main")).toBeVisible();
      await expect
        .poll(() => page.locator('[aria-label="Đang đồng bộ dữ liệu"]').count())
        .toBe(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(route.replaceAll("/", "-") + ".png"),
        fullPage: true,
      });
    }
    expect(errors).toEqual([]);
  });
}
