import { Test } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../../src/app.module.js";
import { PrismaService } from "../../../src/core/database/prisma.service.js";
import { LearningRuntimeModule } from "../../../src/core/learning/learning-runtime.module.js";
import { LearningService } from "../../fixtures/learning.service.js";
import { deleteTestAuditLogs } from "../../fixtures/audit-maintenance.js";

const suffix = `${process.pid}-${Date.now().toString(36)}`;

describe("material governance and folder integration", () => {
  let prisma: PrismaService;
  let learning: LearningService;
  const createdClassIds: string[] = [];
  const createdMaterialIds: string[] = [];
  const createdUserIds: string[] = [];
  let instructorRoleId = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, LearningRuntimeModule],
      providers: [LearningService],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    learning = moduleRef.get(LearningService);

    const role = await prisma.role.findUniqueOrThrow({ where: { code: "INSTRUCTOR" } });
    instructorRoleId = role.id;

    for (const [key, name] of [
      ["co", "Giảng viên Đồng phụ trách"],
      ["outsider", "Giảng viên Ngoài lớp"],
    ] as const) {
      const userId = `usr-mat-${key}-${suffix}`;
      await prisma.user.create({
        data: {
          id: userId,
          username: `mat-${key}-${suffix}`,
          email: `mat-${key}-${suffix}@wind.test`,
          displayName: name,
          status: "ACTIVE",
        },
      });
      await prisma.userRole.create({
        data: { userId, roleId: instructorRoleId },
      });
      createdUserIds.push(userId);
    }
  });

  afterAll(async () => {
    for (const materialId of createdMaterialIds) {
      await prisma.material.deleteMany({ where: { id: materialId } });
    }
    for (const classId of createdClassIds) {
      await prisma.classInstructor.deleteMany({ where: { classId } });
      await prisma.learningClass.deleteMany({ where: { id: classId } });
    }
    // audit_logs.actor_id dùng ON DELETE RESTRICT nên dọn nhật ký của tài khoản kiểm thử trước khi xóa tài khoản.
    if (createdUserIds.length) await deleteTestAuditLogs(prisma, { actorId: { in: createdUserIds } });
    for (const userId of createdUserIds) {
      await prisma.userRole.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
  });

  it("enforces class_instructors (PRIMARY & CO_INSTRUCTOR) permissions and removes owner-only/admin write bypass", async () => {
    const coId = createdUserIds[0]!;
    const outsiderId = createdUserIds[1]!;

    const classA = await learning.createClass({
      courseId: "course-web",
      code: `MAT-PERM-A-${suffix}`,
      name: "Lớp kiểm quyền học liệu A",
      term: "2027-HK1",
      startAt: "2027-01-01T00:00:00.000Z",
      endAt: "2027-06-01T00:00:00.000Z",
      capacity: 30,
    }, "usr-manager");
    const classB = await learning.createClass({
      courseId: "course-web",
      code: `MAT-PERM-B-${suffix}`,
      name: "Lớp kiểm quyền học liệu B",
      term: "2027-HK2",
      startAt: "2027-01-01T00:00:00.000Z",
      endAt: "2027-06-01T00:00:00.000Z",
      capacity: 30,
    }, "usr-manager");
    createdClassIds.push(classA.id, classB.id);

    await learning.assignInstructor(classA.id, "usr-instructor", "PRIMARY", "usr-manager");
    await learning.assignInstructor(classA.id, coId, "CO_INSTRUCTOR", "usr-manager");
    await learning.assignInstructor(classB.id, outsiderId, "PRIMARY", "usr-manager");

    // 1. Giảng viên chính và đồng giảng viên tạo học liệu hợp lệ trong classA
    const mat = await learning.createMaterial(
      classA.id,
      {
        name: "Tài liệu chung lớp A.pdf",
        mimeType: "application/pdf",
        sizeBytes: 120,
        folder: "Chuyên đề A",
        tags: ["MATERIAL"],
      },
      undefined,
      "usr-instructor",
      "INSTRUCTOR",
    );
    createdMaterialIds.push(mat.id);

    // 2. Đồng giảng viên cùng lớp sửa, thay tệp và cập nhật trạng thái thành công
    const coUpdated = await learning.updateMaterial(
      mat.id,
      { name: "Tài liệu đồng phụ trách sửa.pdf", visibility: "HIDDEN" },
      coId,
      "INSTRUCTOR",
    );
    expect(coUpdated).toMatchObject({ name: "Tài liệu đồng phụ trách sửa.pdf", visibility: "HIDDEN", scope: "CLASS" });

    // 3. Người ngoài lớp, admin hệ thống và quản lý trung tâm KHÔNG có quyền tạo/sửa/xóa trên classA
    await expect(
      learning.createMaterial(
        classA.id,
        { name: "Admin tạo.pdf", mimeType: "application/pdf", sizeBytes: 100, folder: "Chuyên đề A", tags: ["MATERIAL"] },
        undefined,
        "usr-admin",
        "SYSTEM_ADMIN",
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(
      learning.updateMaterial(mat.id, { name: "Admin sửa" }, "usr-admin", "SYSTEM_ADMIN"),
    ).rejects.toThrow(NotFoundException);
    await expect(
      learning.deleteMaterial(mat.id, outsiderId, "INSTRUCTOR"),
    ).rejects.toThrow(NotFoundException);

    // 4. Từ chối di chuyển sang lớp đích mà giảng viên không được phân công
    await expect(
      learning.updateMaterial(mat.id, { classId: classB.id, folder: "Tài liệu chung" }, coId, "INSTRUCTOR"),
    ).rejects.toThrow(NotFoundException);

    // 5. Khi người tải lên (ownerId) bị gỡ khỏi class_instructors, người đó cũng mất quyền sửa/xóa
    await prisma.classInstructor.deleteMany({ where: { classId: classA.id, instructorId: "usr-instructor" } });
    await expect(
      learning.updateMaterial(mat.id, { name: "Owner cũ sửa" }, "usr-instructor", "INSTRUCTOR"),
    ).rejects.toThrow(NotFoundException);
    await expect(
      learning.deleteMaterial(mat.id, "usr-instructor", "INSTRUCTOR"),
    ).rejects.toThrow(NotFoundException);

    // 6. Đồng giảng viên còn lại vẫn có quyền xóa sạch học liệu
    await expect(learning.deleteMaterial(mat.id, coId, "INSTRUCTOR")).resolves.toBeUndefined();
  });

  it("validates class_id and normalizes folder to Chung across uploads and updates", async () => {
    const classA = await learning.createClass({
      courseId: "course-web",
      code: `MAT-FLD-A-${suffix}`,
      name: "Lớp kiểm học liệu A",
      term: "2027-HK3",
      startAt: "2027-01-01T00:00:00.000Z",
      endAt: "2027-06-01T00:00:00.000Z",
      capacity: 25,
    }, "usr-manager");
    const classB = await learning.createClass({
      courseId: "course-web",
      code: `MAT-FLD-B-${suffix}`,
      name: "Lớp kiểm học liệu B",
      term: "2027-HK4",
      startAt: "2027-01-01T00:00:00.000Z",
      endAt: "2027-06-01T00:00:00.000Z",
      capacity: 25,
    }, "usr-manager");
    createdClassIds.push(classA.id, classB.id);
    await learning.assignInstructor(classA.id, "usr-instructor", "PRIMARY", "usr-manager");
    await learning.assignInstructor(classB.id, "usr-instructor", "PRIMARY", "usr-manager");

    // Thiếu class_id bị từ chối
    await expect(
      learning.createMaterial(null, { name: "Không lớp.pdf", mimeType: "application/pdf", sizeBytes: 100, folder: "Chung", tags: ["MATERIAL"] }, undefined, "usr-instructor", "INSTRUCTOR"),
    ).rejects.toThrow(BadRequestException);

    // Đúng lớp được chấp nhận và chuẩn hóa folder về "Chung"
    const okMat = await learning.createMaterial(classA.id, {
      name: "Tài liệu đúng chỗ.pdf",
      mimeType: "application/pdf",
      sizeBytes: 100,
      folder: "Thư mục cũ bất kỳ",
      tags: ["MATERIAL"],
    }, undefined, "usr-instructor", "INSTRUCTOR");
    createdMaterialIds.push(okMat.id);
    expect(okMat).toMatchObject({ classId: classA.id, folder: "Chung", scope: "CLASS" });

    // Không cho phép chuyển tệp ra khỏi lớp
    await expect(learning.updateMaterial(okMat.id, { classId: null }, "usr-instructor", "INSTRUCTOR")).rejects.toThrow(BadRequestException);

    // Di chuyển sang lớp B được phân công phải thành công và giữ folder "Chung"
    const moved = await learning.updateMaterial(okMat.id, { classId: classB.id }, "usr-instructor", "INSTRUCTOR");
    expect(moved).toMatchObject({ classId: classB.id, folder: "Chung", scope: "CLASS" });
  });
});
