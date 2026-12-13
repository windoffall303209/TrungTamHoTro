import type {
  AccountProfile,
  AccountSession,
  AuthenticatedSession,
} from "@wind-of-fall/contracts";

export type { AccountProfile, AccountSession, AuthenticatedSession };
export interface SessionContext { ipAddress?: string; userAgent?: string }
export interface SessionIssue { token: string; csrfToken: string; maxAgeMs: number; session: AuthenticatedSession }
export interface AccountSetupRequired { requiresAccountSetup: true; setupToken: string; username: string }
export type LoginResult = SessionIssue | { requiresMfa: true; challengeToken: string } | AccountSetupRequired;
export interface RegistrationResult { verificationRequired: true; verificationId: string; email: string; verificationEmailSent: boolean }
export interface EmailOtpChallenge { challengeId: string; email: string; expiresInSeconds: number; resendAfterSeconds: number }
export interface AccountSetupInput { setupToken: string; challengeId: string; email: string; code: string; username: string; newPassword: string }

/** Nhân tố xác thực lại do người dùng nhập trước thao tác nhạy cảm trên tài khoản. */
export interface StepUpInput { currentPassword?: string; mfaCode?: string }
/** Yếu tố xác nhận ở bước cuối tắt xác thực hai bước: TOTP, mã khôi phục hoặc mã OTP email. */
export interface DisableMfaVerifyInput { code?: string; challengeId?: string; recoveryCode?: string }
