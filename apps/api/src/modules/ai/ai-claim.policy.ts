import { randomUUID } from "node:crypto";

export const aiClaimStates = ["RETRY_AUTHORIZED", "GENERATING", "READY", "UNCERTAIN"] as const;
export type AiClaimState = (typeof aiClaimStates)[number];

export const AI_GENERATION_LEASE_MS = 180_000;
export const AI_CLAIM_LEASE_OPTIONS = Symbol("AI_CLAIM_LEASE_OPTIONS");

export interface AiClaimLeaseOptions {
  leaseMs?: number;
  now?: () => Date;
}

export interface AiClaimLease {
  leaseToken: string;
  leaseExpiresAt: Date;
}

// Giữ trạng thái đã biết của tác vụ AI, coi giá trị lạ là chưa xác định.
export function normalizeAiClaimState(state: string): AiClaimState {
  return aiClaimStates.find((known) => known === state) ?? "UNCERTAIN";
}

// Lấy thời điểm hiện tại theo clock cấu hình để các store và test dùng chung mốc kiểm tra lease.
export function currentAiClaimTime(options?: AiClaimLeaseOptions): Date {
  return options?.now ? options.now() : new Date();
}

// Tạo fencing token duy nhất và mốc hết hạn lease cho một lượt xử lý AI đang ở trạng thái GENERATING.
export function createAiClaimLease(options?: AiClaimLeaseOptions): AiClaimLease {
  const leaseMs = options?.leaseMs ?? AI_GENERATION_LEASE_MS;
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 1) {
    throw new Error("Thời lượng lease xử lý AI phải là số nguyên dương tính theo mili giây.");
  }
  const startedAt = currentAiClaimTime(options);
  return {
    leaseToken: randomUUID(),
    leaseExpiresAt: new Date(startedAt.getTime() + leaseMs),
  };
}

// Xác định lease của tác vụ GENERATING đã hết hạn chưa; bản ghi cũ không có hạn lease không tự hết hạn.
export function isAiLeaseExpired(leaseExpiresAt: Date | string | null | undefined, now: Date): boolean {
  if (!leaseExpiresAt) return false;
  const parsed = leaseExpiresAt instanceof Date ? leaseExpiresAt : new Date(leaseExpiresAt);
  if (!Number.isFinite(parsed.getTime())) return false;
  return parsed.getTime() <= now.getTime();
}
