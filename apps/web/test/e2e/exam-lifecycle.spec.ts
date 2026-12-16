import { expect, test, type APIRequestContext } from "@playwright/test";
import type { LearningClass, Question } from "../../src/lib/learning-types";

const apiBase = "http://localhost:4400/api/v1";

/** Đăng nhập fixture và trả CSRF cho thao tác ghi trong database kiểm thử riêng. */
async function authenticate(api: APIRequestContext, username: string) {
  const password = process.env.SEED_DEFAULT_PASSWORD;
  if (!password) throw new Error("Thiếu mật khẩu seed cho E2E.");
  const response = await api.post(`${apiBase}/auth/login`, { data: { username, password, rememberMe: false } });
  expect(response.ok()).toBe(true);
  return (await response.json()).data.csrfToken as string;
}

test("học viên làm bài, lưu đáp án, nộp và nhận điểm thật", async ({ page, playwright }) => {
  const instructor = await playwright.request.newContext();
  try {
    const instructorCsrf = await authenticate(instructor, "instructor@wind.edu.vn");
    await authenticate(page.request, "learner@wind.edu.vn");
    const teacherHeaders = { "x-role-code": "INSTRUCTOR", "x-csrf-token": instructorCsrf };
    const classResponse = await instructor.get(`${apiBase}/classes`, { headers: teacherHeaders });
    const learnerResponse = await page.request.get(`${apiBase}/classes`, { headers: { "x-role-code": "LEARNER" } });
    const questionResponse = await instructor.get(`${apiBase}/instructor/question-bank/questions?status=PUBLISHED`, { headers: teacherHeaders });
    expect(classResponse.ok() && learnerResponse.ok() && questionResponse.ok()).toBe(true);
    const classes: LearningClass[] = (await classResponse.json()).data;
    const learnerClasses: LearningClass[] = (await learnerResponse.json()).data;
    const questions: Question[] = (await questionResponse.json()).data;
    const selected = classes.find((item) => item.status === "ACTIVE" && learnerClasses.some((learnerClass) => learnerClass.id === item.id)
      && questions.some((question) => question.courseId === item.courseId && question.type === "SINGLE_CHOICE"));
    expect(selected).toBeDefined();
    const question = questions.find((item) => item.courseId === selected!.courseId && item.type === "SINGLE_CHOICE")!;
    const title = `E2E vòng đời đề ${Date.now()}`;
    const created = await instructor.post(`${apiBase}/instructor/exams`, { headers: teacherHeaders, data: {
      classId: selected!.id, title, questionIds: [question.id], durationMinutes: 30,
      totalScore: 10, attemptLimit: 1, shuffleQuestions: false, randomSeed: "e2e",
      openAt: new Date(Date.now() - 60_000).toISOString(), closeAt: new Date(Date.now() + 3_600_000).toISOString(),
      scoreAllocations: [{ questionId: question.id, score: 10 }],
    } });
    expect(created.ok()).toBe(true);
    // Tạo đề qua API đã kiểm tra hợp lệ và công bố ngay (route /publish riêng đã gỡ).
    const exam = (await created.json()).data;
    expect(exam.status).toBe("PUBLISHED");
    // Đề thi nay nằm trong tab Bài tập của lớp (trang /exams riêng đã gỡ ngày 12/12/2026).
    await page.goto(`/courses/classes/${encodeURIComponent(selected!.id)}?tab=assignments`);
    await page.getByText(title, { exact: true }).first().click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Làm bài", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Xác nhận bắt đầu làm bài" })).toBeVisible();
    await page.getByRole("button", { name: "Bắt đầu làm bài", exact: true }).click();
    const saved = page.waitForResponse((response) => response.url().endsWith("/answers") && response.request().method() === "PATCH");
    // Lựa chọn đáp án hiện là khối bấm được (chưa có vai trò radio), nên chọn theo nội dung đáp án.
    await page.getByText(question.correctAnswers[0]!, { exact: true }).click();
    expect((await saved).ok()).toBe(true);
    const submitted = page.waitForResponse((response) => response.url().endsWith("/submit") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Nộp bài", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Xác nhận nộp bài thi" })).toBeVisible();
    await page.getByRole("button", { name: "Nộp bài ngay", exact: true }).click();
    const result = await submitted;
    expect(result.ok()).toBe(true);
    expect((await result.json()).data.score).toBe(10);
    await expect(page.getByText("Bài làm đã được ghi nhận và có kết quả chấm điểm.")).toBeVisible();
    await expect(page.getByText("Kết quả bài thi", { exact: true })).toBeVisible();
  } finally {
    await instructor.dispose();
  }
});
