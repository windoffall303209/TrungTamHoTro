import { createHash, randomBytes, scryptSync } from "node:crypto";
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { buildDatabaseUrl } from "../src/core/config/database-connection.js";
import { seedDemoData } from "./demo-data.mjs";

config({ path: new URL("../../../.env", import.meta.url) });

const production = process.env.NODE_ENV === "production";
const defaultPassword = process.env.SEED_DEFAULT_PASSWORD;
// Production không bao giờ dùng mật khẩu mẫu chung: chỉ bootstrap quyền/vai trò và một admin tạm khi chưa có admin.
if (production && defaultPassword) throw new Error("Không dùng SEED_DEFAULT_PASSWORD trên production; hãy gỡ biến này trước khi chạy seed.");
if (!production && (!defaultPassword || defaultPassword.length < 12)) throw new Error("SEED_DEFAULT_PASSWORD phải có ít nhất 12 ký tự.");

const adapter = new PrismaPg({ connectionString: buildDatabaseUrl(process.env), max: 4 });
const prisma = new PrismaClient({ adapter });

/** Băm mật khẩu bằng scrypt với salt ngẫu nhiên riêng cho từng tài khoản, cùng định dạng với src/modules/auth/password.ts. */
function hashSeedPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
/** Mỗi lần gọi trả một hash mới của mật khẩu mẫu để hai tài khoản không bao giờ chung hash. */
const passwordHashFor = () => hashSeedPassword(defaultPassword);
/** Chuẩn hóa nội dung rồi tạo mã băm để nhận diện câu hỏi mẫu trùng nhau. */
const questionHash = (content) => createHash("sha256").update(content.trim().replace(/\s+/g, " ").toLowerCase()).digest("hex");

const permissions = ["user:view", "user:create", "user:update", "user:suspend", "role:view", "role:update", "course:view", "course:manage", "class:view", "class:manage", "material:view", "material:manage", "question:view", "question:manage", "exam:view", "exam:manage", "forum:view", "forum:post", "forum:moderate", "session:view", "session:manage", "report:view", "support:create", "support:manage", "system:configure"];
const roleMatrix = {
  SYSTEM_ADMIN: permissions,
  CENTER_MANAGER: ["user:view", "user:create", "user:update", "user:suspend", "course:view", "course:manage", "class:view", "class:manage", "material:view", "exam:view", "forum:view", "forum:moderate", "session:view", "report:view", "support:manage"],
  INSTRUCTOR: ["course:view", "class:view", "material:view", "material:manage", "question:view", "question:manage", "exam:view", "exam:manage", "forum:view", "forum:post", "forum:moderate", "session:view", "session:manage", "report:view", "support:create"],
  LEARNER: ["course:view", "class:view", "material:view", "exam:view", "forum:view", "forum:post", "session:view", "support:create"],
};
const roleNames = { SYSTEM_ADMIN: "Quản trị hệ thống", CENTER_MANAGER: "Quản lý trung tâm", INSTRUCTOR: "Giảng viên", LEARNER: "Học viên" };

/**
 * Production chỉ tạo một tài khoản quản trị tạm ở trạng thái PENDING khi hệ thống chưa có admin nào; mật khẩu tạm
 * ngẫu nhiên in ra một lần và người nhận phải xác thực email + đặt mật khẩu mới ở lần đăng nhập đầu tiên.
 */
async function bootstrapProductionAdmin() {
  const existingAdmin = await prisma.user.findFirst({ where: { roles: { some: { role: { code: "SYSTEM_ADMIN" } } } }, select: { id: true } });
  if (existingAdmin) {
    console.log("Đã có tài khoản SYSTEM_ADMIN; seed production không tạo hay sửa tài khoản nào.");
    return;
  }
  const temporaryPassword = `${randomBytes(18).toString("base64url")}!9a`;
  const role = await prisma.role.findUniqueOrThrow({ where: { code: "SYSTEM_ADMIN" } });
  const username = `admin-${randomBytes(4).toString("hex")}`;
  await prisma.user.create({ data: { username, displayName: username, status: "PENDING", passwordHash: hashSeedPassword(temporaryPassword), roles: { create: { roleId: role.id } } } });
  console.log(`Đã tạo tài khoản quản trị tạm: ${username}`);
  console.log(`Mật khẩu tạm (chỉ hiển thị một lần, hãy đăng nhập và hoàn tất xác thực ngay): ${temporaryPassword}`);
}

/** Khởi tạo quyền, vai trò, tài khoản và dữ liệu nền trong cơ sở dữ liệu đã cấu hình. */
async function seed() {
  for (const code of permissions) await prisma.permission.upsert({ where: { code }, update: {}, create: { code, description: `Quyền ${code}` } });
  for (const [code, name] of Object.entries(roleNames)) {
    const existing = await prisma.role.findUnique({ where: { code }, select: { id: true } });
    const role = await prisma.role.upsert({ where: { code }, update: { name }, create: { code, name, description: `Vai trò ${name}` } });
    // Production giữ nguyên ma trận quyền quản trị viên đã chỉnh; chỉ vai trò mới tạo nhận ma trận mặc định.
    if (production && existing) continue;
    const permissionRows = await prisma.permission.findMany({ where: { code: { in: roleMatrix[code] } }, select: { id: true } });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({ data: permissionRows.map(({ id }) => ({ roleId: role.id, permissionId: id })) });
  }
  if (production) {
    await bootstrapProductionAdmin();
    return;
  }
  const users = [
    { id: "usr-admin", username: "admin@wind.edu.vn", email: "admin@wind.edu.vn", displayName: "Wind Of Fall", role: "SYSTEM_ADMIN" },
    { id: "usr-manager", username: "manager@wind.edu.vn", email: "manager@wind.edu.vn", displayName: "Nguyễn Minh Anh", role: "CENTER_MANAGER" },
    { id: "usr-instructor", username: "instructor@wind.edu.vn", email: "instructor@wind.edu.vn", displayName: "Trần Thu Hà", role: "INSTRUCTOR" },
    { id: "usr-learner", username: "learner@wind.edu.vn", email: "learner@wind.edu.vn", displayName: "Lê Hoàng Nam", role: "LEARNER" },
  ];
  for (const input of users) {
    // Chạy lại seed không đặt lại mật khẩu/trạng thái của tài khoản đã có (không mở khóa admin bị khóa).
    const user = await prisma.user.upsert({ where: { email: input.email }, update: { username: input.username, displayName: input.displayName }, create: { id: input.id, username: input.username, email: input.email, displayName: input.displayName, emailVerifiedAt: new Date(), passwordHash: passwordHashFor() } });
    const role = await prisma.role.findUniqueOrThrow({ where: { code: input.role } });
    await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, update: {}, create: { userId: user.id, roleId: role.id } });
  }
  let course = await prisma.course.findFirst({ where: { OR: [{ code: "WEB-FULLSTACK" }, { id: "course-web" }] } });
  if (course) {
    course = await prisma.course.update({ where: { id: course.id }, data: { code: "WEB-FULLSTACK", status: "PUBLISHED" } });
  } else {
    course = await prisma.course.create({ data: { id: "course-web", code: "WEB-FULLSTACK", name: "Phát triển Web Full-stack", description: "Xây dựng ứng dụng web hiện đại từ giao diện đến API.", outcomes: ["Thiết kế giao diện responsive", "Xây dựng REST API", "Thiết kế cơ sở dữ liệu"], status: "PUBLISHED", ownerId: "usr-manager" } });
  }

  let courseData = await prisma.course.findFirst({ where: { OR: [{ code: "DATA-FOUNDATION" }, { id: "course-data" }] } });
  if (courseData) {
    courseData = await prisma.course.update({ where: { id: courseData.id }, data: { code: "DATA-FOUNDATION" } });
  } else {
    courseData = await prisma.course.create({ data: { id: "course-data", code: "DATA-FOUNDATION", name: "Nền tảng dữ liệu", description: "Tổ chức, phân tích và trực quan hóa dữ liệu.", outcomes: ["Làm sạch dữ liệu", "Mô hình hóa dữ liệu"], status: "DRAFT", ownerId: "usr-manager" } });
  }

  let learningClass = await prisma.learningClass.findFirst({ where: { OR: [{ code: "WEB-K01", term: "2026-HK1" }, { id: "class-web-01" }] } });
  if (learningClass) {
    learningClass = await prisma.learningClass.update({ where: { id: learningClass.id }, data: { status: "ACTIVE" } });
  } else {
    learningClass = await prisma.learningClass.create({ data: { id: "class-web-01", courseId: course.id, courseVersion: 1, code: "WEB-K01", name: "Web Full-stack K01", term: "2026-HK1", startAt: new Date("2026-08-18T01:00:00.000Z"), endAt: new Date("2026-12-20T10:00:00.000Z"), capacity: 40, status: "ACTIVE" } });
  }
  await prisma.classInstructor.upsert({ where: { classId_instructorId: { classId: learningClass.id, instructorId: "usr-instructor" } }, update: {}, create: { classId: learningClass.id, instructorId: "usr-instructor" } });
  await prisma.classEnrollment.upsert({ where: { classId_learnerId: { classId: learningClass.id, learnerId: "usr-learner" } }, update: { status: "ACTIVE" }, create: { classId: learningClass.id, learnerId: "usr-learner", status: "ACTIVE" } });
  const defaultClassFolders = [
    { kind: "materials", name: "Tài liệu chung" },
    { kind: "materials", name: "Tài liệu" },
    { kind: "materials", name: "Bài tập tự luận" },
    { kind: "materials", name: "Tuần 1" },
    { kind: "materials", name: "Tuần 2" },
    { kind: "lectures", name: "Bài giảng chung" },
    { kind: "lectures", name: "Bài giảng" },
  ];
  await prisma.classFolder.createMany({
    data: defaultClassFolders.map((folder) => ({ classId: learningClass.id, ...folder })),
    skipDuplicates: true,
  });
  const seededMaterials = [
    await prisma.material.upsert({ where: { objectKey: "seed/web/architecture.pdf" }, update: { scope: "CLASS" }, create: { id: "mat-web-intro", classId: learningClass.id, courseId: learningClass.courseId, ownerId: "usr-instructor", name: "01 — Tổng quan kiến trúc Web.pdf", objectKey: "seed/web/architecture.pdf", mimeType: "application/pdf", sizeBytes: 2420000n, checksum: "sha256:seed-architecture", folder: "Tuần 1", tags: ["kiến trúc", "bắt đầu"], visibility: "PUBLISHED", scope: "CLASS" } }),
    await prisma.material.upsert({ where: { objectKey: "seed/web/rest-api.pdf" }, update: { scope: "CLASS" }, create: { id: "mat-api-guide", classId: learningClass.id, courseId: learningClass.courseId, ownerId: "usr-instructor", name: "02 — Thiết kế REST API.pdf", objectKey: "seed/web/rest-api.pdf", mimeType: "application/pdf", sizeBytes: 3180000n, checksum: "sha256:seed-rest-api", folder: "Tuần 2", tags: ["api", "backend"], visibility: "PUBLISHED", scope: "CLASS", version: 2 } }),
  ];
  void seededMaterials;
  const questionOne = await prisma.question.upsert({ where: { id: "q-rest-01" }, update: {}, create: { id: "q-rest-01", familyId: "q-rest-01", contentHash: questionHash("HTTP method nào phù hợp để cập nhật một phần tài nguyên?"), courseId: course.id, authorId: "usr-instructor", type: "SINGLE_CHOICE", content: "HTTP method nào phù hợp để cập nhật một phần tài nguyên?", options: ["GET", "POST", "PATCH", "DELETE"], correctAnswers: ["PATCH"], difficulty: 1, tags: ["http", "api"], status: "PUBLISHED" } });
  const questionTwo = await prisma.question.upsert({ where: { id: "q-db-01" }, update: {}, create: { id: "q-db-01", familyId: "q-db-01", contentHash: questionHash("Khóa ngoại giúp duy trì tính toàn vẹn tham chiếu."), courseId: course.id, authorId: "usr-instructor", type: "TRUE_FALSE", content: "Khóa ngoại giúp duy trì tính toàn vẹn tham chiếu.", options: ["Đúng", "Sai"], correctAnswers: ["Đúng"], difficulty: 1, tags: ["database"], status: "PUBLISHED" } });
  const exam = await prisma.exam.upsert({ where: { id: "exam-mid-web" }, update: {}, create: { id: "exam-mid-web", classId: learningClass.id, title: "Kiểm tra giữa kỳ Web Full-stack", durationMinutes: 45, totalScore: 10, openAt: new Date("2026-08-20T00:00:00.000Z"), closeAt: new Date("2026-12-30T23:59:00.000Z"), attemptLimit: 2, status: "PUBLISHED" } });
  for (const [position, question] of [questionOne, questionTwo].entries()) await prisma.examQuestion.upsert({ where: { examId_questionId: { examId: exam.id, questionId: question.id } }, update: { position: position + 1 }, create: { examId: exam.id, questionId: question.id, position: position + 1, score: 5 } });
  const topic = await prisma.forumTopic.upsert({ where: { id: "topic-rest" }, update: {}, create: { id: "topic-rest", classId: learningClass.id, authorId: "usr-instructor", title: "Thảo luận: REST hay GraphQL?", body: "Chia sẻ trường hợp bạn sẽ chọn REST hoặc GraphQL và lý do.", tags: ["api", "thảo luận"], isPinned: true } });
  await prisma.forumPost.upsert({ where: { id: "post-rest-01" }, update: {}, create: { id: "post-rest-01", topicId: topic.id, authorId: "usr-learner", body: "Em chọn REST cho hệ thống CRUD vì dễ cache và theo dõi.", status: "PUBLISHED" } });
  await prisma.liveSession.upsert({ where: { id: "session-web-01" }, update: {}, create: { id: "session-web-01", classId: learningClass.id, hostId: "usr-instructor", title: "Thiết kế API có version", startsAt: new Date("2026-08-26T02:00:00.000Z"), endsAt: new Date("2026-08-26T03:30:00.000Z"), provider: "JITSI", requestedProvider: "JITSI", hostUrl: "https://meet.jit.si/wind-web-01-host", attendeeUrl: "https://meet.jit.si/wind-web-01", status: "SCHEDULED" } });
  await prisma.systemSetting.upsert({ where: { key: "platform" }, update: {}, create: { key: "platform", value: { centerName: "Trung tâm hỗ trợ giảng dạy Wind EDU", timezone: "Asia/Bangkok", locale: "vi-VN", maxFileSizeMb: 50, storageQuotaMb: 10240, allowedMimeTypes: ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "video/mp4", "image/png", "image/jpeg"], notificationSender: "Wind EDU", maintenanceMode: false, learnerEmailNotificationsEnabled: false }, updatedBy: "usr-admin" } });
  for (const [index, provider] of ["GOOGLE_MEET", "ZOOM", "JITSI"].entries()) await prisma.integrationProvider.upsert({ where: { provider }, update: {}, create: { id: `int-${index + 1}`, provider, enabled: provider !== "ZOOM", credentialRef: provider === "JITSI" ? null : `secret://${provider.toLowerCase()}` } });
  await prisma.operationalJob.upsert({ where: { id: "backup-seed" }, update: {}, create: { kind: "BACKUP", id: "backup-seed", type: "FULL", status: "COMPLETED", checksum: "sha256:9e151f", sizeBytes: 18400000n, completedAt: new Date() } });
  const baselineAudit = await prisma.auditLog.findFirst({ where: { action: "DATABASE_SEEDED", entityType: "platform", entityId: "wind-edu" } });
  if (!baselineAudit) await prisma.auditLog.create({ data: { actorId: "usr-admin", action: "DATABASE_SEEDED", entityType: "platform", entityId: "wind-edu", context: { courseCode: course.code, classCode: learningClass.code } } });

  const summary = await seedDemoData({ prisma, passwordHashFor, questionHash });
  console.table(summary);
}

seed().then(() => console.log("Seed PostgreSQL hoàn tất.")).catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
