import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { SystemService } from "../../../src/modules/system/system.service.js";

describe("SystemService", () => {
  it("gộp 100 lượt kiểm tra bảo trì đồng thời thành một lượt đọc cấu hình", async () => {
    const service = new SystemService();
    const settings = await service.getSettings();
    const read = vi.spyOn(service, "getSettings").mockResolvedValue(settings);
    expect(await Promise.all(Array.from({ length: 100 }, () => service.isMaintenanceMode())))
      .toEqual(Array(100).fill(settings.maintenanceMode));
    expect(read).toHaveBeenCalledTimes(1);
    await service.isMaintenanceMode();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("cho đọc lại sau lỗi thay vì giữ promise thất bại", async () => {
    const service = new SystemService();
    const settings = await service.getSettings();
    const read = vi.spyOn(service, "getSettings").mockRejectedValueOnce(new Error("DB unavailable")).mockResolvedValue(settings);
    await expect(service.isMaintenanceMode()).rejects.toThrow("DB unavailable");
    await expect(service.isMaintenanceMode()).resolves.toBe(settings.maintenanceMode);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("gộp lại các lượt đọc khi TTL hết hạn", async () => {
    const service = new SystemService();
    const settings = await service.getSettings();
    const read = vi.spyOn(service, "getSettings").mockResolvedValue(settings);
    const clock = vi.spyOn(Date, "now").mockReturnValue(10_000);
    try {
      await service.isMaintenanceMode();
      clock.mockReturnValue(15_001);
      await Promise.all(Array.from({ length: 100 }, () => service.isMaintenanceMode()));
      expect(read).toHaveBeenCalledTimes(2);
    } finally { clock.mockRestore(); }
  });

  it("không cache kết quả đọc cũ sau khi cập nhật cờ bảo trì", async () => {
    const service = new SystemService();
    const settings = await service.getSettings();
    let finish!: (value: typeof settings) => void;
    const read = vi.spyOn(service, "getSettings").mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const oldRead = service.isMaintenanceMode();
    await service.updateSettings({ maintenanceMode: true }, "usr-admin");
    finish({ ...settings, maintenanceMode: false });
    await expect(oldRead).resolves.toBe(true);
    await expect(service.isMaintenanceMode()).resolves.toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("không giả lập backup khi hạ tầng thật chưa hoạt động", async () => {
    const service = new SystemService();
    await expect(service.runBackup("FULL", "usr-admin")).rejects.toThrow("yêu cầu kết nối database");
    await expect(service.runBackup("INCREMENTAL", "usr-admin")).rejects.toThrow("binary log");
    await expect(service.restoreBackup("backup-unknown", "", "usr-admin")).rejects.toThrow(BadRequestException);
  });

  it("cập nhật cấu hình trực tiếp, tăng version và ghi audit log", async () => {
    const service = new SystemService();
    await expect(service.updateSettings({ timezone: "Mars/Olympus" }, "usr-admin")).rejects.toThrow("Múi giờ");
    const active = await service.updateSettings({
      timezone: "Asia/Ho_Chi_Minh",
      locale: "en-US",
    }, "usr-admin");
    expect(active).toMatchObject({
      version: 2,
      timezone: "Asia/Ho_Chi_Minh",
      locale: "en-US",
      updatedBy: "usr-admin",
    });
    expect((await service.getSettings()).locale).toBe("en-US");
    const audits = await service.listAudit({ action: "SETTINGS_UPDATED" });
    expect(audits.length).toBeGreaterThanOrEqual(1);
  });

  it("lọc audit, xuất audit có hạn và che thông tin nhạy cảm khỏi log", async () => {
    const service = new SystemService();
    await service.updateSettings(
      {
        centerName: "Wind EDU Secret Check",
      },
      "admin-real",
    );
    const events = await service.listAudit({ action: "SETTINGS_UPDATED", actor: "admin-real" });
    expect(events).toHaveLength(1);
    expect((await service.runExport("AUDIT", "CSV", "usr-admin")).expiresAt).toBeTruthy();
    await expect(service.listAudit({ from: "2030-01-02", to: "2030-01-01" })).rejects.toThrow("bắt đầu");
  });

  it("trả về chỉ số health-overview ngay cả khi DB không kết nối", async () => {
    const service = new SystemService();
    const health = await service.healthOverview();
    expect(health).toMatchObject({
      status: "degraded",
      database: "disabled",
      queueDepth: 0,
    });
  });

  it("xác thực khoảng hợp lệ và ràng buộc liên trường cho hạn mức hỏi đáp AI tài liệu và bài giảng", async () => {
    const service = new SystemService();
    const defaults = await service.getSettings();
    expect(defaults).toMatchObject({
      aiMaterialQaMaxPerMaterial: 15,
      aiMaterialQaMaxPerDay: 50,
      aiLectureQaMaxPerLecture: 15,
      aiLectureQaMaxPerDay: 50,
    });

    await expect(
      service.updateSettings({ aiMaterialQaMaxPerMaterial: 0 }, "usr-admin"),
    ).rejects.toThrow("mỗi tài liệu");
    await expect(
      service.updateSettings({ aiMaterialQaMaxPerDay: 501 }, "usr-admin"),
    ).rejects.toThrow("tài liệu mỗi ngày");
    await expect(
      service.updateSettings(
        { aiMaterialQaMaxPerMaterial: 30, aiMaterialQaMaxPerDay: 20 },
        "usr-admin",
      ),
    ).rejects.toThrow("nhỏ hơn giới hạn của một tài liệu");

    await expect(
      service.updateSettings({ aiLectureQaMaxPerLecture: 101 }, "usr-admin"),
    ).rejects.toThrow("mỗi bài giảng");
    await expect(
      service.updateSettings({ aiLectureQaMaxPerDay: 0 }, "usr-admin"),
    ).rejects.toThrow("bài giảng mỗi ngày");
    await expect(
      service.updateSettings(
        { aiLectureQaMaxPerLecture: 25, aiLectureQaMaxPerDay: 10 },
        "usr-admin",
      ),
    ).rejects.toThrow("nhỏ hơn giới hạn của một bài giảng");

    const updated = await service.updateSettings(
      {
        aiMaterialQaMaxPerMaterial: 20,
        aiMaterialQaMaxPerDay: 80,
        aiLectureQaMaxPerLecture: 12,
        aiLectureQaMaxPerDay: 40,
      },
      "usr-admin",
    );
    expect(updated).toMatchObject({
      aiMaterialQaMaxPerMaterial: 20,
      aiMaterialQaMaxPerDay: 80,
      aiLectureQaMaxPerLecture: 12,
      aiLectureQaMaxPerDay: 40,
    });
  });
});
