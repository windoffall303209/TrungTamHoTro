import { BadRequestException } from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client.js";
import type { LiveSession } from "../../shared/types/learning.types.js";
import type { LearningServiceContext } from "../../core/learning/learning.context.js";

/** Ánh xạ buổi học trực tuyến và metadata provider/recording sang API. */
export function mapSession(
  serviceContext: LearningServiceContext,
  row: Prisma.LiveSessionGetPayload<Record<string, never>>,
): LiveSession {
  if (!serviceContext.isLiveProvider(row.provider))
    throw new BadRequestException(
      `Nhà cung cấp lớp trực tuyến ${row.provider} không được hỗ trợ.`,
    );
  return {
    id: row.id,
    classId: row.classId,
    hostId: row.hostId,
    title: row.title,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    provider: row.provider,
    requestedProvider: serviceContext.isLiveProvider(row.requestedProvider)
      ? row.requestedProvider
      : row.provider,
    fallbackUsed: row.fallbackUsed,
    provisioningAttempts: row.provisioningAttempts,
    status: row.status,
    hostUrl: row.hostUrl,
    attendeeUrl: row.attendeeUrl,
    recordingUrl: row.recordingUrl ?? undefined,
    recordingStatus:
      row.recordingExpiresAt &&
      row.recordingExpiresAt <= new Date() &&
      row.recordingStatus === "READY"
        ? "EXPIRED"
        : (row.recordingStatus as LiveSession["recordingStatus"]),
    recordingReadyAt: row.recordingReadyAt?.toISOString(),
    recordingExpiresAt: row.recordingExpiresAt?.toISOString(),
    recordingError: row.recordingError ?? undefined,
    timezone: row.timezone,
    changeReason: row.changeReason ?? undefined,
    cancellationReason: row.cancellationReason ?? undefined,
  };
}
