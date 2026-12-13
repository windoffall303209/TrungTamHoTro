import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { FileInterceptor } from "@nestjs/platform-express";
import { AuthService, type AuthenticatedSession } from "./auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequireAuthentication } from "../../core/decorators/require-permissions.decorator.js";
import {
  ChangePasswordDto,
  ConfirmEmailChangeDto,
  DisableMfaDto,
  DisableMfaEmailOtpDto,
  DisableMfaPasswordDto,
  EmailChangeOtpDto,
  MfaCodeDto,
  RegenerateRecoveryCodesDto,
  UpdateProfileDto,
  VerifyCurrentPasswordDto,
} from "./auth.dto.js";
import { USER_FILE_CSP } from "../../shared/validation/file-signature.js";

@ApiTags("Account")
@Controller("account")
@RequireAuthentication()
/** Cung cấp các thao tác tài khoản yêu cầu phiên hợp lệ: hồ sơ, avatar, mật khẩu, MFA và thiết bị. */
export class AccountController {
  constructor(private readonly auth: AuthService) {}

  @Get("avatar")
  @Header("Content-Security-Policy", USER_FILE_CSP)
  @Header("Cross-Origin-Resource-Policy", "cross-origin")
  @Header("Cache-Control", "private, max-age=86400, stale-while-revalidate=604800")
  /** Đọc ảnh đại diện từ object storage và stream đúng MIME để trình duyệt hiển thị nội tuyến. */
  async avatar(@CurrentSession() session: AuthenticatedSession): Promise<StreamableFile> {
    const avatar = await this.auth.readAvatar(session.user.id);
    return new StreamableFile(avatar.buffer, { type: avatar.mimeType, disposition: "inline", length: avatar.buffer.length });
  }

  @Get("users/:id/avatar")
  @Header("Content-Security-Policy", USER_FILE_CSP)
  @Header("Cross-Origin-Resource-Policy", "cross-origin")
  @Header("Cache-Control", "private, max-age=86400, stale-while-revalidate=604800")
  /** Cho phép tải ảnh đại diện của người dùng khác khi đã đăng nhập; CDN dùng chung không được cache (private). */
  async userAvatar(@Param("id") id: string): Promise<StreamableFile> {
    const avatar = await this.auth.readAvatar(id);
    return new StreamableFile(avatar.buffer, { type: avatar.mimeType, disposition: "inline", length: avatar.buffer.length });
  }

  @Post("avatar")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 3 * 1024 * 1024, files: 1 } }))
  /** Nhận duy nhất một ảnh tối đa 3 MB rồi giao AuthService kiểm tra chữ ký tệp và lưu trữ. */
  async updateAvatar(@CurrentSession() session: AuthenticatedSession, @UploadedFile() file?: { mimetype: string; size: number; buffer: Buffer }): Promise<object> {
    if (!file) throw new BadRequestException("Hãy chọn một ảnh đại diện.");
    return this.auth.updateAvatar(session.user.id, { mimeType: file.mimetype, size: file.size, buffer: file.buffer });
  }

  @Delete("avatar")
  /** Xóa liên kết avatar khỏi hồ sơ và dọn object cũ theo cơ chế best-effort. */
  async removeAvatar(@CurrentSession() session: AuthenticatedSession): Promise<object> {
    return this.auth.removeAvatar(session.user.id);
  }

  @Get("profile")
  /** Trả hồ sơ chi tiết của chính người dùng đang đăng nhập. */
  async profile(@CurrentSession() session: AuthenticatedSession): Promise<object> {
    return this.auth.getProfile(session.user.id);
  }

  @Patch("profile")
  /** Cập nhật các trường hồ sơ đã được DTO giới hạn. */
  async updateProfile(@CurrentSession() session: AuthenticatedSession, @Body() input: UpdateProfileDto): Promise<object> {
    return this.auth.updateProfile(session.user.id, input);
  }

  @Post("email/verify-password")
  @HttpCode(200)
  /** Xác thực mật khẩu hiện tại trước khi mở bước nhập địa chỉ email mới. */
  async verifyEmailChangePassword(@CurrentSession() session: AuthenticatedSession, @Body() input: VerifyCurrentPasswordDto): Promise<{ verified: true }> {
    return this.auth.verifyCurrentPassword(session.user.id, input.currentPassword);
  }

  @Post("email/otp")
  @HttpCode(200)
  /** Xác thực lại mật khẩu hiện tại rồi gửi mã OTP 6 chữ số tới địa chỉ email mới trước khi cập nhật tài khoản. */
  async sendEmailChangeOtp(@CurrentSession() session: AuthenticatedSession, @Body() input: EmailChangeOtpDto): Promise<object> {
    return this.auth.sendEmailChangeOtp(session.user.id, input.email, { currentPassword: input.currentPassword });
  }

  @Patch("email")
  /** Xác thực lại mật khẩu + TOTP, xác minh mã OTP và cập nhật email mới; các phiên khác bị đăng xuất. */
  async confirmEmailChange(@CurrentSession() session: AuthenticatedSession, @Body() input: ConfirmEmailChangeDto): Promise<object> {
    return this.auth.confirmEmailChange(session.user.id, input.challengeId, input.email, input.code, { currentPassword: input.currentPassword, mfaCode: input.mfaCode }, session.sessionId);
  }

  @Patch("password")
  /** Đổi mật khẩu sau khi xác thực mật khẩu hiện tại; thu hồi mọi phiên khác và giữ lại phiên đang thao tác. */
  async changePassword(@CurrentSession() session: AuthenticatedSession, @Body() input: ChangePasswordDto): Promise<object> {
    return this.auth.changePassword(session.user.id, session.sessionId, input.newPassword, { currentPassword: input.currentPassword });
  }

  @Get("sessions")
  /** Liệt kê thiết bị đăng nhập và đánh dấu phiên hiện tại cho giao diện. */
  async sessions(@CurrentSession() session: AuthenticatedSession): Promise<object> {
    return this.auth.listSessions(session.user.id, session.sessionId);
  }

  @Delete("sessions/:sessionId")
  @HttpCode(204)
  /** Thu hồi một phiên thuộc chính người dùng, ngoại trừ phiên đang thao tác. */
  async revoke(@CurrentSession() session: AuthenticatedSession, @Param("sessionId") sessionId: string): Promise<void> {
    await this.auth.revokeSession(session.user.id, session.sessionId, sessionId);
  }

  @Post("sessions/revoke-others")
  /** Thu hồi toàn bộ thiết bị khác nhưng giữ nguyên phiên hiện tại. */
  async revokeOthers(@CurrentSession() session: AuthenticatedSession): Promise<object> {
    return this.auth.revokeOtherSessions(session.user.id, session.sessionId);
  }

  @Post("verification-email")
  /** Gửi lại email xác minh cho tài khoản đang đăng nhập. */
  resendVerification(@CurrentSession() session: AuthenticatedSession): Promise<{ sent: boolean }> {
    return this.auth.resendVerification(session.user.id);
  }

  @Post("mfa/setup")
  /** Tạo bí mật và URI TOTP để người dùng quét bằng ứng dụng xác thực. */
  async setupMfa(@CurrentSession() session: AuthenticatedSession): Promise<{ secret: string; otpauthUri: string }> {
    return this.auth.startMfaSetup(session.user.id);
  }

  @Post("mfa/confirm")
  /** Xác nhận mã TOTP đầu tiên, bật MFA khi email đã xác minh và trả bộ mã khôi phục hiển thị một lần. */
  async confirmMfa(@CurrentSession() session: AuthenticatedSession, @Body() input: MfaCodeDto): Promise<{ enabled: true; recoveryCodes: string[] }> {
    return this.auth.confirmMfa(session.user.id, input.code);
  }

  @Post("mfa/recovery-codes")
  /** Xác thực lại bằng mật khẩu + TOTP rồi thay toàn bộ mã khôi phục cũ bằng bộ mã mới. */
  async regenerateRecoveryCodes(@CurrentSession() session: AuthenticatedSession, @Body() input: RegenerateRecoveryCodesDto): Promise<{ recoveryCodes: string[] }> {
    return this.auth.regenerateRecoveryCodes(session.user.id, { currentPassword: input.currentPassword, mfaCode: input.mfaCode });
  }

  @Post("mfa/disable-challenge")
  /** Kiểm tra mật khẩu hiện tại rồi phát token ngắn hạn cho bước tắt MFA. */
  async startDisableMfa(@CurrentSession() session: AuthenticatedSession, @Body() input: DisableMfaPasswordDto): Promise<{ challengeToken: string; expiresInSeconds: number }> {
    return this.auth.startDisableMfa(session.user.id, input.password);
  }

  @Post("mfa/disable/email-otp")
  @HttpCode(200)
  /** Gửi mã OTP 6 chữ số về email đã xác minh cho phiên tắt MFA khi người dùng quên 2FA và mã khôi phục. */
  async sendDisableMfaEmailOtp(@CurrentSession() session: AuthenticatedSession, @Body() input: DisableMfaEmailOtpDto): Promise<object> {
    return this.auth.sendDisableMfaEmailOtp(session.user.id, input.challengeToken);
  }

  @Delete("mfa")
  /** Xác minh TOTP, mã khôi phục hoặc mã OTP email rồi xóa bí mật MFA. */
  async disableMfa(@CurrentSession() session: AuthenticatedSession, @Body() input: DisableMfaDto): Promise<{ disabled: true }> {
    return this.auth.disableMfa(session.user.id, input.challengeToken, {
      code: input.code,
      challengeId: input.challengeId,
      recoveryCode: input.recoveryCode,
    });
  }
}
