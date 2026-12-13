import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from "class-validator";
import { Transform, Type } from "class-transformer";

/** Dữ liệu lên lịch buổi học trực tuyến và gắn liên kết Google Meet. */
export class CreateSessionDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MinLength(3, { message: "Tên buổi học cần ít nhất 3 ký tự." })
  @MaxLength(255)
  title!: string;

  @IsDateString() startsAt!: string;

  @IsDateString() endsAt!: string;

  @IsOptional()
  @IsIn(["GOOGLE_MEET", "ZOOM", "JITSI"])
  provider: "GOOGLE_MEET" | "ZOOM" | "JITSI" = "GOOGLE_MEET";

  @ValidateIf(
    (object: CreateSessionDto) =>
      object.meetingUrl !== undefined ||
      !object.provider ||
      object.provider === "GOOGLE_MEET",
  )
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString({ message: "Vui lòng nhập link Google Meet." })
  @IsNotEmpty({ message: "Vui lòng nhập link Google Meet." })
  @MaxLength(1000)
  meetingUrl?: string;
}

export class UpdateSessionDto extends CreateSessionDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CancelSessionDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class TransitionSessionDto {
  @IsIn(["LIVE", "COMPLETED", "CANCELLED"]) status!:
    | "LIVE"
    | "COMPLETED"
    | "CANCELLED";
}

export class AttachRecordingDto {
  @IsUrl({ require_tld: false }) recordingUrl!: string;
}

export class CompleteRecordingDto {
  @IsIn(["READY", "FAILED"]) status!: "READY" | "FAILED";
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(3650) retentionDays =
    90;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(500) errorMessage?: string;
}
