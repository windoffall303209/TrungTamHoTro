/** Biểu thức chuẩn cho họ và tên: chỉ chứa chữ cái (kể cả dấu tiếng Việt) và khoảng trắng đơn giữa các từ. */
export const FULL_NAME_REGEX = /^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u;

/** Biểu thức chuẩn cho số điện thoại: tùy chọn một dấu + ở đầu và từ 9 đến 15 chữ số. */
export const PHONE_REGEX = /^\+?\d{9,15}$/;

/** Biểu thức chuẩn cho tên tài khoản: 4–32 ký tự gồm chữ thường không dấu, số và . _ -, bắt đầu bằng chữ hoặc số. */
export const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{3,31}$/;

/** Biểu thức chuẩn cho định dạng địa chỉ email. */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Biểu thức chuẩn cho mã OTP / xác thực 2FA gồm đúng 6 chữ số. */
export const OTP_CODE_REGEX = /^\d{6}$/;

/** Biểu thức chuẩn cho mã khôi phục 2FA: chữ in hoa, số và dấu gạch ngang. */
export const RECOVERY_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{8,22}[A-Z0-9]$/;

/** Biểu thức chuẩn cho mã khóa học, mã lớp học: chữ hoa không dấu, số và . _ - (2–50 ký tự). */
export const ENTITY_CODE_REGEX = /^[A-Z0-9][A-Z0-9._-]{1,49}$/;

/** Biểu thức chuẩn cho học kỳ / niên khóa (ví dụ: 2026-2027, HK1 2026). */
export const TERM_REGEX = /^[\p{L}\p{M}0-9 ._-]{2,50}$/u;

/** Biểu thức chuẩn cho mật khẩu mạnh: 8–128 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt. */
export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

/** Biểu thức chuẩn cho tên thư mục hợp lệ, loại bỏ ký tự đặc biệt hệ thống tệp. */
export const FOLDER_NAME_REGEX = /^[^<>:"/\\|?*\u0000-\u001F\u007F]+$/;

const FULL_NAME_DISALLOWED_RE = /[^\p{L}\p{M} ]/gu;
const CONTROL_SINGLE_LINE_RE = /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g;
const CONTROL_MULTILINE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g;
const FOLDER_DISALLOWED_RE = /[<>:"/\\|?*\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g;
const EMAIL_DISALLOWED_RE = /[^A-Za-z0-9.!#$%&'*+/=?^_`{|}~@-]/g;
const LOGIN_ID_DISALLOWED_RE = /[^A-Za-z0-9._@+-]/g;
const TERM_DISALLOWED_RE = /[^\p{L}\p{M}0-9 ._-]/gu;

/** Bộ thông báo lỗi chuẩn dùng thống nhất giữa Frontend và Backend. */
export const VALIDATION_MESSAGES = {
  fullNameRequired: "Vui lòng nhập họ và tên.",
  fullNameInvalid: "Họ và tên chỉ được chứa chữ cái và khoảng trắng, từ 2 đến 150 ký tự.",
  phoneRequired: "Vui lòng nhập số điện thoại.",
  phoneInvalid: "Số điện thoại chỉ gồm chữ số (tùy chọn dấu + ở đầu) và dài từ 9 đến 15 chữ số.",
  usernameRequired: "Vui lòng nhập tên tài khoản.",
  usernameInvalid:
    "Tài khoản phải gồm 4–32 ký tự (chữ thường không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang) và bắt đầu bằng chữ hoặc số.",
  loginIdentifierRequired: "Vui lòng nhập tên tài khoản hoặc email.",
  loginIdentifierInvalid: "Tài khoản hoặc email phải có từ 4 đến 191 ký tự hợp lệ.",
  emailRequired: "Vui lòng nhập địa chỉ email.",
  emailInvalid: "Email không đúng định dạng (ví dụ: ten@example.com).",
  otpInvalid: "Mã xác thực phải gồm đúng 6 chữ số.",
  recoveryCodeInvalid: "Mã khôi phục chỉ gồm chữ in hoa, số và dấu gạch ngang (10–24 ký tự).",
  passwordRequired: "Vui lòng nhập mật khẩu.",
  passwordLength: "Mật khẩu phải có từ 8 đến 128 ký tự.",
  passwordStrength: "Mật khẩu cần từ 8–128 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.",
  passwordMismatch: "Mật khẩu xác nhận chưa khớp với mật khẩu mới.",
  entityCodeRequired: "Vui lòng nhập mã định danh.",
  entityCodeInvalid: "Mã chỉ được chứa chữ không dấu, số và ký tự . _ - (2–50 ký tự, bắt đầu bằng chữ hoặc số).",
  termInvalid: "Học kỳ chỉ gồm chữ, số, khoảng trắng và ký tự . _ - (2–50 ký tự).",
  folderNameInvalid: "Tên thư mục từ 1 đến 120 ký tự và không chứa ký tự đặc biệt đường dẫn.",
  urlRequired: "Vui lòng nhập đường dẫn URL.",
  urlInvalid: "Đường dẫn URL không đúng định dạng (cần bắt đầu bằng https:// hoặc http://).",
} as const;

/** Loại bỏ ngay số và ký tự đặc biệt khỏi ô Họ và tên, giữ chữ cái Unicode (có dấu) và khoảng trắng đơn. */
export function sanitizeFullNameInput(raw: string): string {
  return raw
    .replace(FULL_NAME_DISALLOWED_RE, "")
    .replace(/ {2,}/g, " ")
    .replace(/^ +/, "")
    .slice(0, 150);
}

/** Chuẩn hóa Họ và tên trước khi kiểm tra và lưu xuống cơ sở dữ liệu. */
export function normalizeFullName(raw: string): string {
  return sanitizeFullNameInput(raw).trim();
}

/** Chỉ giữ lại chữ số và tối đa một dấu + ở đầu cho ô Số điện thoại. */
export function sanitizePhoneInput(raw: string): string {
  const trimmed = raw.trimStart();
  const hasLeadingPlus = trimmed.startsWith("+");
  const digitsOnly = trimmed.replace(/\D/g, "").slice(0, 15);
  return hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
}

/** Chuẩn hóa Số điện thoại trước khi kiểm tra và lưu xuống cơ sở dữ liệu. */
export function normalizePhone(raw: string): string {
  return sanitizePhoneInput(raw.trim());
}

/** Chỉ giữ ký tự hợp lệ cho tên tài khoản (chữ thường không dấu, số và . _ -). */
export function sanitizeUsernameInput(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 32);
}

/** Chỉ giữ ký tự hợp lệ cho ô đăng nhập bằng tên tài khoản hoặc email. */
export function sanitizeLoginIdentifierInput(raw: string): string {
  return raw.replace(LOGIN_ID_DISALLOWED_RE, "").slice(0, 191);
}

/** Loại bỏ khoảng trắng và ký tự không hợp lệ cho ô Email. */
export function sanitizeEmailInput(raw: string): string {
  return raw.replace(EMAIL_DISALLOWED_RE, "").slice(0, 191);
}

/** Chỉ giữ chữ số và giới hạn tối đa 6 ký tự cho mã OTP/2FA. */
export function sanitizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

/** Chỉ giữ chữ in hoa, chữ số và dấu gạch ngang cho mã khôi phục 2FA. */
export function sanitizeRecoveryCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24);
}

/** Chỉ giữ chữ hoa không dấu, chữ số và . _ - cho mã khóa học hoặc mã lớp học. */
export function sanitizeEntityCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9._-]/g, "").slice(0, 50);
}

/** Chỉ giữ chữ, số, khoảng trắng và . _ - cho ô học kỳ / niên khóa. */
export function sanitizeTermInput(raw: string): string {
  return raw.replace(TERM_DISALLOWED_RE, "").replace(/ {2,}/g, " ").replace(/^ +/, "").slice(0, 50);
}

/** Chỉ giữ chữ số nguyên dương (chặn chữ cái, dấu âm, e/E và ký tự đặc biệt). */
export function sanitizeIntegerInput(raw: string, maxDigits = 7): string {
  return raw.replace(/\D/g, "").slice(0, maxDigits);
}

/** Chỉ giữ chữ số và tối đa một dấu chấm thập phân (tự đổi dấu phẩy sang dấu chấm). */
export function sanitizeDecimalInput(raw: string, maxDecimals = 2, maxLength = 10): string {
  const normalized = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const firstDot = normalized.indexOf(".");
  if (firstDot === -1) return normalized.slice(0, maxLength);
  const integerPart = normalized.slice(0, firstDot);
  const decimalPart = normalized
    .slice(firstDot + 1)
    .replace(/\./g, "")
    .slice(0, Math.max(0, maxDecimals));
  return `${integerPart}.${decimalPart}`.slice(0, maxLength);
}

/** Loại bỏ khoảng trắng và ký tự điều khiển trong ô đường dẫn URL. */
export function sanitizeUrlInput(raw: string, maxLength = 1000): string {
  return raw.replace(/[\s\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, "").slice(0, maxLength);
}

/** Loại bỏ ký tự đặc biệt đường dẫn trong tên thư mục. */
export function sanitizeFolderNameInput(raw: string, maxLength = 120): string {
  return raw.replace(FOLDER_DISALLOWED_RE, "").slice(0, maxLength);
}

/** Loại bỏ ký tự điều khiển và ký tự ẩn trên một dòng văn bản. */
export function sanitizeSingleLineInput(raw: string, maxLength = 255): string {
  return raw.replace(CONTROL_SINGLE_LINE_RE, "").slice(0, maxLength);
}

/** Loại bỏ ký tự điều khiển không an toàn nhưng giữ xuống dòng cho ô nhập nhiều dòng. */
export function sanitizeMultilineInput(raw: string, maxLength = 10_000): string {
  return raw.replace(CONTROL_MULTILINE_RE, "").slice(0, maxLength);
}

/** Kiểm tra tính hợp lệ của Họ và tên (bắt buộc, chỉ chữ cái và khoảng trắng, 2–150 ký tự). */
export function validateFullName(value: string): string {
  const normalized = value.trim().replace(/ {2,}/g, " ");
  if (!normalized) return VALIDATION_MESSAGES.fullNameRequired;
  if (normalized.length < 2 || normalized.length > 150 || !FULL_NAME_REGEX.test(normalized)) {
    return VALIDATION_MESSAGES.fullNameInvalid;
  }
  return "";
}

/** Kiểm tra tính hợp lệ của Số điện thoại (tùy chọn trống, nếu có phải gồm 9–15 chữ số, tùy chọn dấu + ở đầu). */
export function validatePhone(value: string, required = false): string {
  const trimmed = value.trim();
  if (!trimmed) return required ? VALIDATION_MESSAGES.phoneRequired : "";
  if (!PHONE_REGEX.test(trimmed)) return VALIDATION_MESSAGES.phoneInvalid;
  return "";
}

/** Kiểm tra tính hợp lệ của tên tài khoản. */
export function validateUsername(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return VALIDATION_MESSAGES.usernameRequired;
  if (!USERNAME_REGEX.test(trimmed)) return VALIDATION_MESSAGES.usernameInvalid;
  return "";
}

/** Kiểm tra tên tài khoản hoặc email khi đăng nhập. */
export function validateLoginIdentifier(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return VALIDATION_MESSAGES.loginIdentifierRequired;
  if (trimmed.length < 4 || trimmed.length > 191) return VALIDATION_MESSAGES.loginIdentifierInvalid;
  if (trimmed.includes("@")) {
    return EMAIL_REGEX.test(trimmed) ? "" : VALIDATION_MESSAGES.emailInvalid;
  }
  return /^[A-Za-z0-9][A-Za-z0-9._-]{3,190}$/.test(trimmed)
    ? ""
    : VALIDATION_MESSAGES.loginIdentifierInvalid;
}

/** Kiểm tra định dạng địa chỉ email. */
export function validateEmail(value: string, required = true): string {
  const trimmed = value.trim();
  if (!trimmed) return required ? VALIDATION_MESSAGES.emailRequired : "";
  if (trimmed.length > 191 || !EMAIL_REGEX.test(trimmed)) return VALIDATION_MESSAGES.emailInvalid;
  return "";
}

/** Kiểm tra mã OTP hoặc mã 2FA gồm đúng 6 chữ số. */
export function validateOtpCode(value: string): string {
  return OTP_CODE_REGEX.test(value.trim()) ? "" : VALIDATION_MESSAGES.otpInvalid;
}

/** Kiểm tra mã khôi phục 2FA. */
export function validateRecoveryCode(value: string): string {
  const normalized = value.trim().toUpperCase();
  return RECOVERY_CODE_REGEX.test(normalized) ? "" : VALIDATION_MESSAGES.recoveryCodeInvalid;
}

/** Kiểm tra mật khẩu mới đáp ứng độ mạnh tiêu chuẩn. */
export function validateStrongPassword(value: string): string {
  if (!value) return VALIDATION_MESSAGES.passwordRequired;
  if (!STRONG_PASSWORD_REGEX.test(value)) return VALIDATION_MESSAGES.passwordStrength;
  return "";
}

/** Kiểm tra mật khẩu xác nhận trùng khớp với mật khẩu mới. */
export function validateConfirmPassword(password: string, confirmPassword: string): string {
  if (!confirmPassword) return "Vui lòng nhập lại mật khẩu để xác nhận.";
  if (password !== confirmPassword) return VALIDATION_MESSAGES.passwordMismatch;
  return "";
}

/** Kiểm tra mã định danh (mã khóa học, mã lớp học). */
export function validateEntityCode(value: string, fieldLabel = "Mã"): string {
  const normalized = value.trim().toUpperCase();
  if (!normalized) return `Vui lòng nhập ${fieldLabel.toLowerCase()}.`;
  if (!ENTITY_CODE_REGEX.test(normalized)) {
    return `${fieldLabel} chỉ được chứa chữ không dấu, số và ký tự . _ - (2–50 ký tự, bắt đầu bằng chữ hoặc số).`;
  }
  return "";
}

/** Kiểm tra định dạng học kỳ / niên khóa. */
export function validateTerm(value: string): string {
  const normalized = value.trim();
  if (!normalized || !TERM_REGEX.test(normalized)) return VALIDATION_MESSAGES.termInvalid;
  return "";
}

/** Kiểm tra giá trị số nguyên nằm trong khoảng [min, max]. */
export function validateIntegerRange(
  raw: string | number,
  min: number,
  max: number,
  fieldLabel = "Giá trị",
): string {
  const text = typeof raw === "number" ? String(raw) : raw.trim();
  if (!text || !/^\d+$/.test(text)) {
    return `${fieldLabel} phải là số nguyên trong khoảng ${min}–${max}.`;
  }
  const num = Number(text);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return `${fieldLabel} phải là số nguyên trong khoảng ${min}–${max}.`;
  }
  return "";
}

/** Kiểm tra giá trị số thập phân nằm trong khoảng [min, max] với tối đa 2 chữ số thập phân. */
export function validateDecimalRange(
  raw: string | number,
  min: number,
  max: number,
  fieldLabel = "Giá trị",
): string {
  const text = typeof raw === "number" ? String(raw) : raw.trim().replace(",", ".");
  if (!text || !/^\d+(?:\.\d{1,2})?$/.test(text)) {
    return `${fieldLabel} phải là số hợp lệ trong khoảng ${min}–${max} (tối đa 2 chữ số thập phân).`;
  }
  const num = Number(text);
  if (!Number.isFinite(num) || num < min || num > max) {
    return `${fieldLabel} phải nằm trong khoảng ${min}–${max}.`;
  }
  return "";
}

/** Kiểm tra URL hợp lệ theo giao thức cho phép. */
export function validateUrl(
  value: string,
  options: { required?: boolean; allowHttpLocal?: boolean; fieldLabel?: string } = {},
): string {
  const { required = true, allowHttpLocal = true, fieldLabel = "Đường dẫn URL" } = options;
  const trimmed = value.trim();
  if (!trimmed) return required ? `Vui lòng nhập ${fieldLabel.toLowerCase()}.` : "";
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      allowHttpLocal &&
      parsed.protocol === "http:" &&
      ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    const isHttp = allowHttpLocal && parsed.protocol === "http:";
    if (!isHttps && !isLocalHttp && !isHttp) {
      return `${fieldLabel} phải bắt đầu bằng https:// hoặc http://.`;
    }
    return "";
  } catch {
    return `${fieldLabel} không đúng định dạng.`;
  }
}

/** Kiểm tra độ dài văn bản sau khi cắt khoảng trắng hai đầu. */
export function validateTextLength(
  value: string,
  min: number,
  max: number,
  fieldLabel = "Nội dung",
): string {
  const trimmed = value.trim();
  if (min > 0 && !trimmed) return `Vui lòng nhập ${fieldLabel.toLowerCase()}.`;
  if (trimmed.length < min || trimmed.length > max) {
    return `${fieldLabel} phải có từ ${min} đến ${max} ký tự.`;
  }
  return "";
}

/** Kiểm tra tên thư mục không trống và không chứa ký tự đặc biệt đường dẫn. */
export function validateFolderName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120 || !FOLDER_NAME_REGEX.test(trimmed)) {
    return VALIDATION_MESSAGES.folderNameInvalid;
  }
  return "";
}
