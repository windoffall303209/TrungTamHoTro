import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, Matches } from "class-validator";
import { FULL_NAME_REGEX, VALIDATION_MESSAGES } from "@wind-of-fall/contracts";

/** Dữ liệu đăng nhập; lớp validation chặn dữ liệu sai trước khi AuthService kiểm tra thông tin bí mật. */
export class LoginDto {
  @IsString()
  @Length(4, 191, { message: "Tài khoản phải có từ 4 đến 191 ký tự." })
  username!: string;

  @IsString()
  @Length(8, 128, { message: "Mật khẩu phải có từ 8 đến 128 ký tự." })
  password!: string;

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

/** Email nhận mã OTP ở bước đầu xác thực tài khoản được cấp bằng mật khẩu tạm. */
export class AccountSetupOtpDto {
  @IsString()
  @Length(32, 512, { message: "Phiên xác thực tài khoản không hợp lệ." })
  setupToken!: string;

  @IsEmail({}, { message: "Email không đúng định dạng." })
  @Length(3, 191, { message: "Email không được vượt quá 191 ký tự." })
  email!: string;
}

/** Dữ liệu hoàn tất xác thực: mã OTP đã gửi tới email, tên tài khoản và mật khẩu mới thay mật khẩu tạm. */
export class CompleteAccountSetupDto extends AccountSetupOtpDto {
  @IsString()
  @Length(20, 64, { message: "Mã OTP không còn hiệu lực. Hãy nhận mã OTP mới." })
  challengeId!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã OTP phải gồm 6 chữ số." })
  code!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{3,31}$/, { message: "Tài khoản phải có 4–32 ký tự hợp lệ." })
  username!: string;

  @IsString()
  @Length(8, 128, { message: "Mật khẩu mới phải có từ 8 đến 128 ký tự." })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, {
    message: "Mật khẩu mới cần có chữ hoa, chữ thường, số và ký tự đặc biệt.",
  })
  newPassword!: string;
}

/** Các trường hồ sơ người dùng được phép tự cập nhật trực tiếp (không bao gồm tên đăng nhập và email chưa xác minh). */
export class UpdateProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim().replace(/ {2,}/g, " ") : value,
  )
  @IsString()
  @Length(2, 150, { message: VALIDATION_MESSAGES.fullNameInvalid })
  @Matches(FULL_NAME_REGEX, { message: VALIDATION_MESSAGES.fullNameInvalid })
  displayName!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @Length(0, 16, { message: VALIDATION_MESSAGES.phoneInvalid })
  @Matches(/^$|^\+?\d{9,15}$/, { message: VALIDATION_MESSAGES.phoneInvalid })
  phone?: string;

  @IsOptional()
  @IsIn(["Asia/Bangkok", "Asia/Ho_Chi_Minh", "UTC"], { message: "Múi giờ chưa được hỗ trợ." })
  timezone?: string;

  @IsOptional()
  @IsIn(["vi-VN", "en-US"], { message: "Ngôn ngữ chưa được hỗ trợ." })
  locale?: string;
}

/** Mật khẩu hiện tại để xác thực lại chủ tài khoản trước thao tác nhạy cảm; bỏ trống khi tài khoản chưa có mật khẩu. */
class CurrentPasswordDto {
  @IsOptional()
  @IsString()
  @Length(1, 128, { message: "Mật khẩu hiện tại không hợp lệ." })
  currentPassword?: string;
}

/** Kiểm tra mật khẩu hiện tại trước khi chuyển sang bước nhập email mới trong hộp thoại đổi email. */
export class VerifyCurrentPasswordDto {
  @IsString()
  @Length(1, 128, { message: "Mật khẩu hiện tại không hợp lệ." })
  currentPassword!: string;
}

/** Dữ liệu đổi mật khẩu trực tiếp: mật khẩu hiện tại (nếu tài khoản có mật khẩu) và mật khẩu mới đủ mạnh. */
export class ChangePasswordDto extends CurrentPasswordDto {
  @IsString()
  @Length(8, 128, { message: "Mật khẩu mới phải có từ 8 đến 128 ký tự." })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, {
    message: "Mật khẩu mới cần có chữ hoa, chữ thường, số và ký tự đặc biệt.",
  })
  newPassword!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: "Email không đúng định dạng." })
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @Length(32, 512, { message: "Liên kết đặt lại mật khẩu không hợp lệ." })
  token!: string;

  @IsString()
  @Length(8, 128, { message: "Mật khẩu mới phải có từ 8 đến 128 ký tự." })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, {
    message: "Mật khẩu mới cần có chữ hoa, chữ thường, số và ký tự đặc biệt.",
  })
  newPassword!: string;
}

export class VerifyEmailDto {
  @IsString()
  @Length(32, 512, { message: "Liên kết xác minh email không hợp lệ." })
  token!: string;
}

export class VerifyEmailCodeDto {
  @IsString()
  @Length(20, 64, { message: "Phiên xác minh email không hợp lệ." })
  verificationId!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã xác minh phải gồm 6 chữ số." })
  code!: string;
}

export class ResendVerificationDto {
  @IsString()
  @Length(4, 191, { message: "Thông tin tài khoản không hợp lệ." })
  identifier!: string;

  @IsOptional()
  @IsString()
  @Length(20, 64, { message: "Phiên xác minh email không hợp lệ." })
  verificationId?: string;
}

export class VerificationStatusDto {
  @IsString()
  @Length(20, 64, { message: "Phiên xác minh email không hợp lệ." })
  verificationId!: string;
}

/** Kiểm tra mật khẩu hiện tại trước khi cho nhập email mới ở màn hình xác minh email. */
export class VerifyPendingEmailPasswordDto {
  @IsString()
  @Length(20, 64, { message: "Phiên xác minh email không hợp lệ." })
  verificationId!: string;

  @IsString()
  @Length(1, 128, { message: "Mật khẩu hiện tại không hợp lệ." })
  password!: string;
}

export class ChangeVerificationEmailDto {
  @IsString()
  @Length(20, 64, { message: "Phiên xác minh email không hợp lệ." })
  verificationId!: string;

  @IsEmail({}, { message: "Email mới không đúng định dạng." })
  @Length(3, 191, { message: "Email mới không được vượt quá 191 ký tự." })
  newEmail!: string;

  @IsString()
  @Length(1, 128, { message: "Mật khẩu hiện tại không hợp lệ." })
  password!: string;
}

/** Mã TOTP sáu chữ số dùng chung cho các bước xác nhận MFA. */
export class MfaCodeDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã xác thực phải gồm 6 chữ số." })
  code!: string;
}

export class MfaLoginDto extends MfaCodeDto {
  @IsString()
  @Length(32, 512, { message: "Phiên xác thực hai bước không hợp lệ." })
  challengeToken!: string;

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class DisableMfaPasswordDto {
  @IsOptional()
  @IsString()
  @Length(1, 128, { message: "Mật khẩu hiện tại không hợp lệ." })
  password?: string;
}

/** Yêu cầu gửi mã OTP qua email đã xác minh trong phiên tắt xác thực hai bước. */
export class DisableMfaEmailOtpDto {
  @IsString()
  @Length(32, 512, { message: "Phiên tắt xác thực hai bước không hợp lệ." })
  challengeToken!: string;
}

/** Xác nhận tắt xác thực hai bước bằng mã TOTP, mã khôi phục hoặc mã OTP gửi về email. */
export class DisableMfaDto {
  @IsString()
  @Length(32, 512, { message: "Phiên tắt xác thực hai bước không hợp lệ." })
  challengeToken!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã xác thực phải gồm 6 chữ số." })
  code?: string;

  @IsOptional()
  @IsString()
  @Length(20, 64, { message: "Mã OTP không còn hiệu lực. Hãy nhận mã OTP mới." })
  challengeId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\s-]{8,22}[A-Za-z0-9]$/, { message: "Mã khôi phục không đúng định dạng." })
  recoveryCode?: string;
}

/** Yêu cầu gửi mã OTP về email đã xác minh khi quên cả ứng dụng 2FA và mã khôi phục lúc đăng nhập. */
export class MfaEmailRequestDto {
  @IsString()
  @Length(32, 512, { message: "Phiên xác thực hai bước không hợp lệ." })
  challengeToken!: string;
}

/** Hoàn tất đăng nhập hai bước bằng mã OTP 6 chữ số đã gửi về email đã xác minh của tài khoản. */
export class MfaEmailVerifyDto extends MfaLoginDto {
  @IsString()
  @Length(20, 64, { message: "Mã OTP không còn hiệu lực. Hãy nhận mã OTP mới." })
  challengeId!: string;
}

/** Hoàn tất đăng nhập hai bước bằng một mã khôi phục dùng một lần khi không truy cập được ứng dụng xác thực. */
export class MfaRecoveryLoginDto {
  @IsString()
  @Length(32, 512, { message: "Phiên xác thực hai bước không hợp lệ." })
  challengeToken!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\s-]{8,22}[A-Za-z0-9]$/, { message: "Mã khôi phục không đúng định dạng." })
  recoveryCode!: string;

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

/** Xác thực lại bằng mật khẩu và TOTP trước khi phát bộ mã khôi phục mới. */
export class RegenerateRecoveryCodesDto extends CurrentPasswordDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã xác thực phải gồm 6 chữ số." })
  mfaCode!: string;
}

/** Yêu cầu gửi mã OTP xác minh địa chỉ email mới cho tài khoản đang đăng nhập; cần nhập lại mật khẩu hiện tại. */
export class EmailChangeOtpDto extends CurrentPasswordDto {
  @IsEmail({}, { message: "Email mới không đúng định dạng." })
  @Length(3, 191, { message: "Email mới không được vượt quá 191 ký tự." })
  email!: string;
}

/** Xác nhận mã OTP 6 chữ số kèm mật khẩu hiện tại và TOTP (nếu đã bật) để cập nhật địa chỉ email tài khoản. */
export class ConfirmEmailChangeDto extends EmailChangeOtpDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã xác thực phải gồm 6 chữ số." })
  mfaCode?: string;

  @IsString()
  @Length(20, 64, { message: "Phiên xác minh email không hợp lệ." })
  challengeId!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: "Mã xác minh phải gồm 6 chữ số." })
  code!: string;
}
