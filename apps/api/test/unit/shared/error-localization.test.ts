import { describe, expect, it } from "vitest";
import { localizeErrorMessage, resolveRequestLocale } from "../../../src/shared/utils/error-localization.js";

describe("error localization", () => {
  it("keeps actionable English messages for rejected submission sources", () => {
    expect(localizeErrorMessage("Tệp bài nộp không khớp bản đã lưu. Không thể sử dụng nội dung; hãy liên hệ quản trị viên.", "en-US")).toContain("contact an administrator");
    expect(localizeErrorMessage("Bài nộp hoặc tệp đã thay đổi trong lúc tải. Hãy mở lại bài nộp.", "en-US")).toContain("Reopen the submission");
  });
  it("nhận diện ưu tiên tiếng Anh từ Accept-Language", () => {
    expect(resolveRequestLocale("en-US,en;q=0.9,vi;q=0.8")).toBe("en-US");
    expect(resolveRequestLocale("vi-VN,vi;q=0.9")).toBe("vi-VN");
  });

  it("dịch lỗi nghiệp vụ đã kiểm kê và giữ nguyên tiếng Việt", () => {
    const message = "Tài khoản hoặc mật khẩu không chính xác.";
    expect(localizeErrorMessage(message, "en-US")).toMatch(/account|password/i);
    expect(localizeErrorMessage(message, "vi-VN")).toBe(message);
  });

  it("không làm lộ lỗi nội bộ chưa có trong catalog tiếng Anh", () => {
    expect(localizeErrorMessage("Lỗi nội bộ bí mật", "en-US")).toBe("The request could not be completed. Please review the information and try again.");
  });

  it("dịch các thông báo validation DTO đơn lẻ và dạng ghép nhiều trường", () => {
    expect(localizeErrorMessage("Email không được vượt quá 191 ký tự.", "en-US")).toBe("Email must not exceed 191 characters.");
    expect(localizeErrorMessage("Họ tên phải có từ 2 đến 150 ký tự.; Email không đúng định dạng.", "en-US")).toBe(
      "Full name must be between 2 and 150 characters.; Invalid email address.",
    );
    expect(localizeErrorMessage("Email không đúng định dạng.; Lỗi nội bộ bí mật", "en-US")).toBe(
      "The request could not be completed. Please review the information and try again.",
    );
  });

  it("dịch các thông báo lỗi API có tham số động mà vẫn bảo vệ lỗi lạ", () => {
    expect(localizeErrorMessage("Vai trò STUDENT không có quyền: exam.publish", "en-US")).toBe(
      "Role STUDENT lacks required permission: exam.publish",
    );
    expect(localizeErrorMessage("Tham số limit không hợp lệ.", "en-US")).toBe("Invalid parameter: limit.");
    expect(localizeErrorMessage("Ảnh câu hỏi không an toàn: EICAR", "en-US")).toBe(
      "Question image failed security scan: EICAR",
    );
    expect(localizeErrorMessage("Không thể kết nối Gemini để tạo đề.", "en-US")).toBe(
      "Unable to connect to Gemini while generating the exam.",
    );
    expect(localizeErrorMessage("Provider từ chối dữ liệu khi hỏi đáp tài liệu (400). Kiểm tra model và định dạng request.", "en-US")).toBe(
      "Provider rejected the payload while running document Q&A (400). Check the model and request format.",
    );
    expect(localizeErrorMessage("Provider đã hết hạn mức khi hỏi đáp dẫn dắt bài tập (429). Hãy thử lại sau hoặc đổi model.", "en-US")).toBe(
      "Provider quota exceeded while running Socratic tutor guidance (429). Try again later or switch models.",
    );
    expect(localizeErrorMessage("Giảng viên không bật tính năng hỏi đáp AI cho đề này.", "en-US")).toBe(
      "The instructor has not enabled AI tutor Q&A for this exam.",
    );
    expect(localizeErrorMessage("Resend từ chối yêu cầu gửi email (validation_error).", "en-US")).toBe(
      "Resend rejected the email request (validation_error).",
    );
    expect(localizeErrorMessage("Cloudinary trả về lỗi tải tệp (502).", "en-US")).toBe(
      "Cloudinary returned a file upload error (502).",
    );
  });

  it("trả về bản dịch tiếng Anh chuẩn ngữ cảnh giáo dục cho các lỗi nghiệp vụ cốt lõi", () => {
    expect(localizeErrorMessage("Chỉ lớp đã đóng mới có thể mở lại.", "en-US")).toBe(
      "Only closed classes can be reopened.",
    );
    expect(localizeErrorMessage("Bài đã chấm không thể nộp lại.", "en-US")).toBe(
      "Graded submissions cannot be resubmitted.",
    );
    expect(localizeErrorMessage("Lớp đã lưu trữ và chỉ cho phép đọc.", "en-US")).toBe(
      "This class is archived and read-only.",
    );
    expect(localizeErrorMessage("Không thể nạp tài khoản sau đăng nhập Google.", "en-US")).toBe(
      "Unable to load the account after Google sign-in.",
    );
    expect(localizeErrorMessage("Không thể duyệt tệp đang bị cách ly.", "en-US")).toBe(
      "Cannot approve a quarantined file.",
    );
    expect(localizeErrorMessage("Chỉ được nhắc thành viên đang thuộc lớp.", "en-US")).toBe(
      "You can only mention members belonging to this class.",
    );
    expect(localizeErrorMessage("Chỉ người đang xử lý mới có thể trả yêu cầu phúc khảo chưa kết thúc về hàng đợi.", "en-US")).toBe(
      "Only the current reviewer can return an unfinished regrade request to the queue.",
    );
  });
});
