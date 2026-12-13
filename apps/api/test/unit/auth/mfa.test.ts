import { describe, expect, it } from "vitest";
import { createMfaSecret, decryptMfaSecret, encryptMfaSecret, matchTotpStep } from "../../../src/modules/auth/mfa.js";

describe("MFA TOTP", () => {
  it("xác minh mã TOTP theo vector chuẩn và từ chối mã sai", () => {
    const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(matchTotpStep(rfcSecret, "287082", 59_000)).not.toBeNull();
    expect(matchTotpStep(rfcSecret, "000000", 59_000)).toBeNull();
  });

  it("mã hóa bí mật MFA có xác thực và giải mã đúng khóa", async () => {
    const secret = createMfaSecret();
    const key = "test-auth-encryption-secret-at-least-32-characters";
    const encrypted = await encryptMfaSecret(secret, key);
    expect(encrypted).not.toContain(secret);
    expect(await decryptMfaSecret(encrypted, key)).toBe(secret);
    await expect(decryptMfaSecret(encrypted, `${key}-wrong`)).rejects.toThrow();
  });

});
