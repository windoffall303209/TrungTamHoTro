import { describe, expect, it } from "vitest";
import {
  normalizeFullName,
  normalizePhone,
  sanitizeDecimalInput,
  sanitizeEmailInput,
  sanitizeEntityCodeInput,
  sanitizeFolderNameInput,
  sanitizeFullNameInput,
  sanitizeIntegerInput,
  sanitizeLoginIdentifierInput,
  sanitizeOtpInput,
  sanitizePhoneInput,
  sanitizeRecoveryCodeInput,
  sanitizeTermInput,
  sanitizeUrlInput,
  sanitizeUsernameInput,
  validateConfirmPassword,
  validateDecimalRange,
  validateEmail,
  validateEntityCode,
  validateFolderName,
  validateFullName,
  validateIntegerRange,
  validateLoginIdentifier,
  validateOtpCode,
  validatePhone,
  validateRecoveryCode,
  validateStrongPassword,
  validateTerm,
  validateTextLength,
  validateUrl,
  validateUsername,
} from "@wind-of-fall/contracts";

describe("bộ lọc ký tự thời gian thực và kiểm tra dữ liệu đầu vào dùng chung", () => {
  it("chỉ giữ chữ cái (bao gồm tiếng Việt có dấu) và khoảng trắng cho Họ và tên, chặn số và ký tự đặc biệt", () => {
    expect(sanitizeFullNameInput("Nguyễn Văn 123@!# An")).toBe("Nguyễn Văn An");
    expect(sanitizeFullNameInput("   Trần   Thị   Hương   ")).toBe("Trần Thị Hương ");
    expect(normalizeFullName("   Lê   Hoàng   Nam99!  ")).toBe("Lê Hoàng Nam");

    expect(validateFullName("Nguyễn Thị Ánh Tuyết")).toBe("");
    expect(validateFullName("Wind Of Fall")).toBe("");
    expect(validateFullName("")).not.toBe("");
    expect(validateFullName("A")).not.toBe("");
    expect(validateFullName("Nguyễn Văn 123")).not.toBe("");
    expect(validateFullName("Nguyễn @@@")).not.toBe("");
    expect(validateFullName("A".repeat(151))).not.toBe("");
  });

  it("chỉ giữ chữ số và dấu + ở đầu cho Số điện thoại, chặn chữ cái và ký tự đặc biệt", () => {
    expect(sanitizePhoneInput("090abc123-4567!@#")).toBe("0901234567");
    expect(sanitizePhoneInput("+84 901 234 567")).toBe("+84901234567");
    expect(sanitizePhoneInput("++84+901234567")).toBe("+84901234567");
    expect(normalizePhone("  0987654321  ")).toBe("0987654321");

    expect(validatePhone("")).toBe("");
    expect(validatePhone("", true)).not.toBe("");
    expect(validatePhone("0901234567")).toBe("");
    expect(validatePhone("+84901234567")).toBe("");
    expect(validatePhone("12345")).not.toBe("");
    expect(validatePhone("090abc1234")).not.toBe("");
    expect(validatePhone("0".repeat(16))).not.toBe("");
  });

  it("lọc và kiểm tra tên tài khoản, định danh đăng nhập, email, OTP và mã khôi phục", () => {
    expect(sanitizeUsernameInput("Admin.User_01!@# TiếngViệt")).toBe("admin.user_01tingvit");
    expect(validateUsername("student_01")).toBe("");
    expect(validateUsername("ab")).not.toBe("");
    expect(validateUsername(".abc1")).not.toBe("");

    expect(sanitizeLoginIdentifierInput("  User.Name@Wind.edu.vn  ! ")).toBe("User.Name@Wind.edu.vn");
    expect(validateLoginIdentifier("admin@wind.edu.vn")).toBe("");
    expect(validateLoginIdentifier("admin_01")).toBe("");
    expect(validateLoginIdentifier("bad@email")).not.toBe("");

    expect(sanitizeEmailInput("  Test.User@Example.COM  ")).toBe("Test.User@Example.COM");
    expect(validateEmail("user@example.com")).toBe("");
    expect(validateEmail("invalid-email")).not.toBe("");

    expect(sanitizeOtpInput("12ab34cd5678")).toBe("123456");
    expect(validateOtpCode("123456")).toBe("");
    expect(validateOtpCode("12345")).not.toBe("");

    expect(sanitizeRecoveryCodeInput("abcde-12345!@#")).toBe("ABCDE-12345");
    expect(validateRecoveryCode("ABCDE-12345")).toBe("");
    expect(validateRecoveryCode("SHORT")).not.toBe("");
  });

  it("lọc và kiểm tra số nguyên, số thập phân, mã lớp/khóa học, học kỳ, URL, mật khẩu và tên thư mục", () => {
    expect(sanitizeIntegerInput("12e-3a4.5", 4)).toBe("1234");
    expect(validateIntegerRange("45", 1, 600, "Thời lượng")).toBe("");
    expect(validateIntegerRange("0", 1, 600, "Thời lượng")).not.toBe("");
    expect(validateIntegerRange("abc", 1, 600, "Thời lượng")).not.toBe("");

    expect(sanitizeDecimalInput("9,758abc-e")).toBe("9.75");
    expect(sanitizeDecimalInput("10.2.5")).toBe("10.25");
    expect(validateDecimalRange("9.75", 0, 10, "Điểm")).toBe("");
    expect(validateDecimalRange("10.5", 0, 10, "Điểm")).not.toBe("");

    expect(sanitizeEntityCodeInput("lop-10a1 @#!")).toBe("LOP-10A1");
    expect(validateEntityCode("LOP-10A1", "Mã lớp")).toBe("");
    expect(validateEntityCode("A", "Mã lớp")).not.toBe("");

    expect(sanitizeTermInput("2026-2027 <>")).toBe("2026-2027 ");
    expect(validateTerm("2026-2027")).toBe("");
    expect(validateTerm("?")).not.toBe("");

    expect(sanitizeUrlInput(" https://meet.google.com/abc-defg-hij ")).toBe(
      "https://meet.google.com/abc-defg-hij",
    );
    expect(validateUrl("https://meet.google.com/abc-defg-hij")).toBe("");
    expect(validateUrl("javascript:alert(1)")).not.toBe("");

    expect(sanitizeFolderNameInput("Tuần 1 <script> / \\")).toBe("Tuần 1 script  ");
    expect(validateFolderName("Tuần 1 - Đại số")).toBe("");
    expect(validateFolderName("   ")).not.toBe("");

    expect(validateStrongPassword("StrongPass#2026")).toBe("");
    expect(validateStrongPassword("weakpass")).not.toBe("");
    expect(validateConfirmPassword("StrongPass#2026", "StrongPass#2026")).toBe("");
    expect(validateConfirmPassword("StrongPass#2026", "OtherPass#2026")).not.toBe("");
    expect(validateTextLength("   ab   ", 3, 50, "Tiêu đề")).not.toBe("");
    expect(validateTextLength("Tiêu đề hợp lệ", 3, 50, "Tiêu đề")).toBe("");
  });
});
