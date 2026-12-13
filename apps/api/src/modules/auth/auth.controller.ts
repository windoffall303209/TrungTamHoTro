import { Body, Controller, Get, Headers, HttpCode, Post, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service.js";
import { AuthRateLimit } from "./auth-rate-limit.js";
import {
  AccountSetupOtpDto,
  ChangeVerificationEmailDto,
  CompleteAccountSetupDto,
  ForgotPasswordDto,
  LoginDto,
  MfaEmailRequestDto,
  MfaEmailVerifyDto,
  MfaLoginDto,
  MfaRecoveryLoginDto,
  ResendVerificationDto,
  ResetPasswordDto,
  VerificationStatusDto,
  VerifyEmailCodeDto,
  VerifyEmailDto,
  VerifyPendingEmailPasswordDto,
} from "./auth.dto.js";
import { AllowDuringMaintenance } from "../../core/decorators/allow-during-maintenance.decorator.js";

@ApiTags("Authentication")
@Controller("auth")
/** Chuyển các luồng đăng nhập công khai thành cookie phiên an toàn và phản hồi cho web. */
export class SessionController {
  constructor(private readonly auth: AuthService) {}

  @Post("login") @AllowDuringMaintenance()
  @AuthRateLimit()
  @HttpCode(200)
  @ApiOperation({ summary: "Đăng nhập bằng tên tài khoản và mật khẩu" })
  /** Xác thực mật khẩu; nếu không cần MFA hay xác thực tài khoản tạm thì phát cookie phiên và CSRF token. */
  async login(@Body() input: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const result = await this.auth.login(input.username, input.password, input.rememberMe, this.context(request));
    if ("requiresMfa" in result || "requiresAccountSetup" in result) return result;
    this.setSessionCookie(response, result.token, result.maxAgeMs);
    return { ...result.session, csrfToken: result.csrfToken };
  }

  @Post("account-setup/otp")
  @AuthRateLimit()
  @HttpCode(200)
  /** Gửi hoặc gửi lại mã OTP tới email người dùng nhập ở trang xác thực tài khoản. */
  sendAccountSetupOtp(@Body() input: AccountSetupOtpDto): Promise<object> {
    return this.auth.sendAccountSetupOtp(input.setupToken, input.email);
  }

  @Post("account-setup/complete")
  @AuthRateLimit()
  @HttpCode(200)
  /** Hoàn tất xác thực tài khoản tạm bằng mã OTP, tên tài khoản và mật khẩu mới. */
  completeAccountSetup(@Body() input: CompleteAccountSetupDto): Promise<object> {
    return this.auth.completeAccountSetup(input);
  }

  @Post("mfa/verify") @AllowDuringMaintenance()
  @AuthRateLimit()
  @HttpCode(200)
  /** Hoàn tất bước TOTP sau đăng nhập mật khẩu và phát phiên đăng nhập. */
  async verifyMfa(@Body() input: MfaLoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const result = await this.auth.completeMfaLogin(input.challengeToken, input.code, input.rememberMe, this.context(request));
    this.setSessionCookie(response, result.token, result.maxAgeMs);
    return { ...result.session, csrfToken: result.csrfToken };
  }

  @Post("mfa/recovery") @AllowDuringMaintenance()
  @AuthRateLimit()
  @HttpCode(200)
  /** Hoàn tất đăng nhập hai bước bằng một mã khôi phục dùng một lần khi không truy cập được ứng dụng xác thực. */
  async verifyMfaRecovery(@Body() input: MfaRecoveryLoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const result = await this.auth.completeMfaRecoveryLogin(input.challengeToken, input.recoveryCode, input.rememberMe, this.context(request));
    this.setSessionCookie(response, result.token, result.maxAgeMs);
    return { ...result.session, csrfToken: result.csrfToken };
  }

  @Post("mfa/email/send") @AllowDuringMaintenance()
  @AuthRateLimit()
  @HttpCode(200)
  /** Gửi mã OTP 6 chữ số về email đã xác minh khi người dùng quên 2FA và quên mã khôi phục. */
  sendMfaEmailOtp(@Body() input: MfaEmailRequestDto): Promise<object> {
    return this.auth.sendMfaLoginOtp(input.challengeToken);
  }

  @Post("mfa/email/verify") @AllowDuringMaintenance()
  @AuthRateLimit()
  @HttpCode(200)
  /** Hoàn tất đăng nhập hai bước bằng mã OTP đã gửi về email đã xác minh của tài khoản. */
  async verifyMfaEmailOtp(@Body() input: MfaEmailVerifyDto, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const result = await this.auth.completeMfaEmailLogin(input.challengeToken, input.challengeId, input.code, input.rememberMe, this.context(request));
    this.setSessionCookie(response, result.token, result.maxAgeMs);
    return { ...result.session, csrfToken: result.csrfToken };
  }

  @Post("forgot-password") @AllowDuringMaintenance()
  @AuthRateLimit()
  @HttpCode(202)
  /** Yêu cầu email đặt lại mật khẩu nhưng luôn trả accepted để tránh lộ tài khoản tồn tại. */
  requestPasswordReset(@Body() input: ForgotPasswordDto): Promise<{ accepted: true }> {
    return this.auth.requestPasswordReset(input.email);
  }

  @Post("reset-password") @AllowDuringMaintenance()
  @AuthRateLimit()
  /** Tiêu thụ token đặt lại và chuyển mật khẩu mới cho AuthService. */
  resetPassword(@Body() input: ResetPasswordDto): Promise<{ reset: true }> {
    return this.auth.resetPassword(input.token, input.newPassword);
  }

  @Post("verify-email")
  /** Xác minh email bằng token trong liên kết gửi qua thư. */
  verifyEmail(@Body() input: VerifyEmailDto): Promise<{ verified: true; verificationId: string }> {
    return this.auth.verifyEmail(input.token);
  }

  @Post("verify-email/code")
  @AuthRateLimit()
  /** Xác minh email bằng mã sáu chữ số gắn với verificationId. */
  verifyEmailCode(@Body() input: VerifyEmailCodeDto): Promise<{ verified: true; verificationId: string }> {
    return this.auth.verifyEmailCode(input.verificationId, input.code);
  }

  @Post("verification-email/resend")
  @AuthRateLimit()
  @HttpCode(202)
  /** Gửi lại xác minh theo luồng công khai mà không tiết lộ trạng thái tài khoản. */
  resendPublicVerification(@Body() input: ResendVerificationDto): Promise<{ accepted: true; verificationId?: string }> {
    return this.auth.resendPublicVerification(input.identifier, input.verificationId);
  }

  @Post("verification-email/verify-password")
  @AuthRateLimit()
  @HttpCode(200)
  /** Kiểm tra mật khẩu hiện tại trước khi chuyển sang bước nhập email mới trong luồng xác minh email. */
  verifyPendingVerificationPassword(@Body() input: VerifyPendingEmailPasswordDto): Promise<{ verified: true }> {
    return this.auth.verifyPendingVerificationPassword(input.verificationId, input.password);
  }

  @Post("verification-email/change")
  @AuthRateLimit()
  @HttpCode(200)
  /** Đổi email của tài khoản chưa xác minh sau khi kiểm tra mật khẩu và phiên xác minh. */
  changeVerificationEmail(@Body() input: ChangeVerificationEmailDto): Promise<object> {
    return this.auth.changePendingVerificationEmail(input.verificationId, input.password, input.newEmail);
  }

  @Get("verification-status")
  /** Tra cứu trạng thái phiên xác minh để giao diện điều hướng người dùng. */
  verificationStatus(@Query() input: VerificationStatusDto): Promise<{ verified: boolean; expired: boolean }> {
    return this.auth.verificationStatus(input.verificationId);
  }

  @Get("session")
  @ApiOperation({ summary: "Lấy phiên đăng nhập hiện tại" })
  /** Khôi phục phiên và cấp CSRF token mới cho ứng dụng web. */
  async getSession(@Headers("cookie") cookies?: string, @Headers("x-role-code") roleCode?: string): Promise<object> {
    const session = await this.auth.resolve(this.auth.readToken(cookies), roleCode, true);
    return { ...session, csrfToken: await this.auth.issueCsrf(session.sessionId) };
  }

  @Post("logout") @AllowDuringMaintenance()
  @HttpCode(204)
  @ApiOperation({ summary: "Đăng xuất và thu hồi phiên" })
  /** Thu hồi session phía máy chủ và xóa cookie trên trình duyệt. */
  async logout(@Headers("cookie") cookies: string | undefined, @Res({ passthrough: true }) response: Response): Promise<void> {
    await this.auth.logout(this.auth.readToken(cookies));
    // Thuộc tính phải khớp lúc đặt cookie (kể cả Secure) thì trình duyệt mới xóa đúng cookie phiên.
    response.clearCookie(this.auth.cookieName(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  }

  /** Ghi session token vào cookie HttpOnly, chỉ bật Secure trong môi trường production. */
  private setSessionCookie(response: Response, token: string, maxAge: number): void {
    response.cookie(this.auth.cookieName(), token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge,
    });
  }

  /** Trích IP và user-agent để lưu dấu vết phiên/audit mà không truyền toàn bộ request vào service. */
  private context(request: Request): { ipAddress?: string; userAgent?: string } {
    return { ipAddress: request.ip, userAgent: request.header("user-agent") ?? undefined };
  }
}
