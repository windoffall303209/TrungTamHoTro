"use client";
import { hasPermission } from "@/lib/access-control";
import { apiRequest } from "@/lib/api-client";
import { useApp } from "@/providers/app-provider";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AiProvider,
  Backup,
  Health,
  Integration,
  ModelCatalog,
  Settings,
  StorageOverview,
} from "./settings.shared";

/** Quản lý trạng thái, tải dữ liệu và hành động của màn hình cấu hình hệ thống; giữ nguyên thứ tự hook. */
export function useSettingsModel() {
  const { session, notify } = useApp();

  const router = useRouter();

  const searchParams = useSearchParams();

  const canConfigure =
    session.roleCode === "SYSTEM_ADMIN" &&
    hasPermission(session, "system:configure");

  const [settings, setSettings] = useState<Settings | null>(null);

  const [integrations, setIntegrations] = useState<Integration[]>([]);

  const [backups, setBackups] = useState<Backup[]>([]);

  const [health, setHealth] = useState<Health | null>(null);

  const [storage, setStorage] = useState<StorageOverview | null>(null);

  const [aiProviders, setAiProviders] = useState<AiProvider[]>([]);

  const [modelCatalog, setModelCatalog] = useState<ModelCatalog>({
    GEMINI: [],
    NVIDIA_NIM: [],
    OPENAI: [],
  });

  const [saving, setSaving] = useState(false);

  const [configuring, setConfiguring] = useState<Integration | null>(null);

  const [integrationForm, setIntegrationForm] = useState({
    credentialReference: "",
    webhookUrl: "",
  });
  const loadRequestId = useRef(0);

  /** Nạp cấu hình hệ thống, tích hợp và nhà cung cấp AI theo quyền quản trị. */
  const load = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    if (!canConfigure) return;
    try {
      const [a, b, c, d, e, g, h] = await Promise.all([
        apiRequest<Settings>("/system/settings", {
          roleCode: session.roleCode,
        }),
        apiRequest<Integration[]>("/system/integrations", {
          roleCode: session.roleCode,
        }),
        apiRequest<Backup[]>("/system/backups", { roleCode: session.roleCode }),
        apiRequest<Health>("/system/health-overview", {
          roleCode: session.roleCode,
        }),
        apiRequest<StorageOverview>("/system/storage-overview", {
          roleCode: session.roleCode,
        }),
        apiRequest<AiProvider[]>("/system/ai-providers", {
          roleCode: session.roleCode,
        }),
        apiRequest<ModelCatalog>("/system/ai-providers/catalog", {
          roleCode: session.roleCode,
        }),
      ]);
      if (requestId !== loadRequestId.current) return;
      setSettings(a);
      setIntegrations(b);
      setBackups(c);
      setHealth(d);
      setStorage(e);
      setAiProviders(g);
      setModelCatalog(h);
    } catch (error) {
      if (requestId === loadRequestId.current) {
        notify(
          error instanceof Error ? error.message : "Không tải được cấu hình.",
          "error",
        );
      }
    }
  }, [canConfigure, notify, session.roleCode]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      loadRequestId.current += 1;
    };
  }, [load]);

  /** Lưu quy định vận hành chung sau khi chuẩn hóa các trường danh sách và giới hạn. */
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      setSettings(
        await apiRequest<Settings>("/system/settings", {
          method: "PATCH",
          roleCode: session.roleCode,
          body: JSON.stringify({
            centerName: settings.centerName,
            timezone: settings.timezone,
            locale: settings.locale,
            maxFileSizeMb: settings.maxFileSizeMb,
            storageQuotaMb: settings.storageQuotaMb,
            allowedMimeTypes: settings.allowedMimeTypes,
            notificationSender: settings.notificationSender,
            maintenanceMode: settings.maintenanceMode,
            learnerEmailNotificationsEnabled:
              settings.learnerEmailNotificationsEnabled,
            aiTutorMaxPerQuestion: settings.aiTutorMaxPerQuestion,
            aiTutorMaxPerExam: settings.aiTutorMaxPerExam,
            aiMaterialQaMaxPerMaterial: settings.aiMaterialQaMaxPerMaterial,
            aiMaterialQaMaxPerDay: settings.aiMaterialQaMaxPerDay,
            aiLectureQaMaxPerLecture: settings.aiLectureQaMaxPerLecture,
            aiLectureQaMaxPerDay: settings.aiLectureQaMaxPerDay,
          }),
        }),
      );
      notify("Đã lưu cấu hình hệ thống.");
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không lưu được cấu hình.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  /** Kiểm tra và lưu toàn bộ hạn mức hỏi đáp AI (bài tập, tài liệu và bài giảng) ngay từ trang quản trị AI. */
  const saveAiTutorQuota = async () => {
    if (!settings) return;
    const perQuestion = Math.trunc(Number(settings.aiTutorMaxPerQuestion));
    const perExam = Math.trunc(Number(settings.aiTutorMaxPerExam));
    const perMaterial = Math.trunc(Number(settings.aiMaterialQaMaxPerMaterial));
    const materialPerDay = Math.trunc(Number(settings.aiMaterialQaMaxPerDay));
    const perLecture = Math.trunc(Number(settings.aiLectureQaMaxPerLecture));
    const lecturePerDay = Math.trunc(Number(settings.aiLectureQaMaxPerDay));
    if (!Number.isInteger(perQuestion) || perQuestion < 1 || perQuestion > 20) {
      notify("Giới hạn hỏi AI mỗi câu phải từ 1 đến 20 lượt.", "error");
      return;
    }
    if (!Number.isInteger(perExam) || perExam < 1 || perExam > 200) {
      notify("Giới hạn hỏi AI mỗi đề phải từ 1 đến 200 lượt.", "error");
      return;
    }
    if (perExam < perQuestion) {
      notify("Giới hạn hỏi AI mỗi đề không được nhỏ hơn giới hạn của một câu hỏi.", "error");
      return;
    }
    if (!Number.isInteger(perMaterial) || perMaterial < 1 || perMaterial > 100) {
      notify("Giới hạn hỏi đáp AI mỗi tài liệu phải từ 1 đến 100 lượt.", "error");
      return;
    }
    if (!Number.isInteger(materialPerDay) || materialPerDay < 1 || materialPerDay > 500) {
      notify("Giới hạn hỏi đáp AI tài liệu mỗi ngày phải từ 1 đến 500 lượt.", "error");
      return;
    }
    if (materialPerDay < perMaterial) {
      notify(
        "Giới hạn hỏi đáp AI tài liệu mỗi ngày không được nhỏ hơn giới hạn của một tài liệu.",
        "error",
      );
      return;
    }
    if (!Number.isInteger(perLecture) || perLecture < 1 || perLecture > 100) {
      notify("Giới hạn hỏi đáp AI mỗi bài giảng phải từ 1 đến 100 lượt.", "error");
      return;
    }
    if (!Number.isInteger(lecturePerDay) || lecturePerDay < 1 || lecturePerDay > 500) {
      notify("Giới hạn hỏi đáp AI bài giảng mỗi ngày phải từ 1 đến 500 lượt.", "error");
      return;
    }
    if (lecturePerDay < perLecture) {
      notify(
        "Giới hạn hỏi đáp AI bài giảng mỗi ngày không được nhỏ hơn giới hạn của một bài giảng.",
        "error",
      );
      return;
    }
    setSaving(true);
    try {
      const updated = await apiRequest<Settings>("/system/settings", {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({
          aiTutorMaxPerQuestion: perQuestion,
          aiTutorMaxPerExam: perExam,
          aiMaterialQaMaxPerMaterial: perMaterial,
          aiMaterialQaMaxPerDay: materialPerDay,
          aiLectureQaMaxPerLecture: perLecture,
          aiLectureQaMaxPerDay: lecturePerDay,
        }),
      });
      setSettings(updated);
      notify("Đã lưu hạn mức hỏi đáp AI.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không lưu được hạn mức hỏi đáp AI.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  /** Bật/tắt một tích hợp hiện có và tải lại trạng thái thực từ API. */
  const toggle = async (item: Integration) => {
    try {
      await apiRequest(`/system/integrations/${item.id}`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ enabled: !item.enabled }),
      });
      notify("Đã cập nhật tích hợp.");
      await load();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Không cập nhật được tích hợp.",
        "error",
      );
    }
  };

  /** Lưu thông tin kết nối; bí mật chỉ được gửi khi người dùng nhập giá trị mới. */
  const configure = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!configuring) return;
    try {
      await apiRequest("/system/integrations/configure", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({
          provider: configuring.provider,
          ...integrationForm,
        }),
      });
      notify("Đã lưu tham chiếu credential; cần health check trước khi bật.");
      setConfiguring(null);
      setIntegrationForm({ credentialReference: "", webhookUrl: "" });
      await load();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Không cấu hình được tích hợp.",
        "error",
      );
    }
  };

  /** Yêu cầu máy chủ kiểm tra kết nối tích hợp mà không thay đổi cấu hình. */
  const testIntegration = async (item: Integration) => {
    try {
      await apiRequest(`/system/integrations/${item.id}/test`, {
        method: "POST",
        roleCode: session.roleCode,
      });
      notify("Kiểm tra kết nối tích hợp thành công.");
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Kiểm tra kết nối thất bại.",
        "error",
      );
      await load();
    }
  };

  /** Đặt tích hợp làm lựa chọn mặc định duy nhất cho loại dịch vụ tương ứng. */
  const setDefault = async (item: Integration) => {
    try {
      await apiRequest(`/system/integrations/${item.id}/default`, {
        method: "POST",
        roleCode: session.roleCode,
      });
      notify("Đã đặt provider mặc định.");
      await load();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Không đặt được provider mặc định.",
        "error",
      );
    }
  };

  /** Tạo cuộc họp thử để xác minh cả xác thực và quyền của nhà cung cấp. */
  const testMeeting = async (item: Integration) => {
    try {
      const result = await apiRequest<{ attendeeUrl: string }>(
        `/system/integrations/${item.id}/test-meeting`,
        { method: "POST", roleCode: session.roleCode },
      );
      notify(`Phòng thử đã sẵn sàng: ${result.attendeeUrl}`, "info");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không tạo được phòng thử.",
        "error",
      );
    }
  };

  /** Khởi chạy sao lưu thủ công và hiển thị kết quả cho quản trị viên. */
  const backup = async () => {
    try {
      await apiRequest("/system/backups", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({ type: "FULL" }),
      });
      notify("Sao lưu toàn bộ đã hoàn tất và có checksum.");
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Sao lưu thất bại.",
        "error",
      );
    }
  };

  /** Bật hoặc tắt việc gửi thông báo qua email tới học viên qua Resend. */
  const saveLearnerEmailNotifications = async (enabled: boolean) => {
    if (!settings || settings.learnerEmailNotificationsEnabled === enabled) return;
    setSaving(true);
    try {
      const updated = await apiRequest<Settings>("/system/settings", {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ learnerEmailNotificationsEnabled: enabled }),
      });
      setSettings(updated);
      notify(
        enabled
          ? "Đã bật gửi thông báo qua email cho học viên."
          : "Đã tắt gửi thông báo qua email cho học viên.",
      );
      await load();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Không đổi được cài đặt thông báo email.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  /** Gọi phép thử ngắn để xác nhận endpoint, model và khóa AI hoạt động. */
  const testAiProvider = async (item: AiProvider) => {
    try {
      await apiRequest(`/system/ai-providers/${item.id}/test`, {
        method: "POST",
        roleCode: session.roleCode,
      });
      notify(`Kết nối ${item.name} hoạt động.`);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Kiểm tra kết nối AI thất bại.",
        "error",
      );
    } finally {
      await load();
    }
  };

  /** Xóa cấu hình nhà cung cấp AI sau xác nhận và làm mới danh sách. */
  const removeAiProvider = async (item: AiProvider) => {
    try {
      await apiRequest(`/system/ai-providers/${item.id}`, {
        method: "DELETE",
        roleCode: session.roleCode,
      });
      notify(`Đã xóa cấu hình ${item.name}.`);
      await load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Không xóa được cấu hình AI.",
        "error",
      );
    }
  };
  return {
    router,
    searchParams,
    canConfigure,
    settings,
    setSettings,
    integrations,
    backups,
    health,
    storage,
    aiProviders,
    modelCatalog,
    saving,
    configuring,
    setConfiguring,
    integrationForm,
    setIntegrationForm,
    save,
    toggle,
    configure,
    testIntegration,
    setDefault,
    testMeeting,
    backup,
    saveLearnerEmailNotifications,
    saveAiTutorQuota,
    testAiProvider,
    removeAiProvider,
    reload: load,
  };
}
