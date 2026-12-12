import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
} from "class-validator";
import { Transform } from "class-transformer";
import { TERM_REGEX, VALIDATION_MESSAGES } from "@wind-of-fall/contracts";
import { normalizeOptionalLabel } from "../../shared/validation/optional-label.js";

/** Dữ liệu mở lớp học theo Khối và Môn (hoặc từ phiên bản khóa học có sẵn) cùng quy mô và lịch vận hành. */
export class CreateClassDto {
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(191) courseId?: string;
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{1,49}$/, { message: VALIDATION_MESSAGES.entityCodeInvalid })
  code!: string;
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString() @Matches(TERM_REGEX, { message: VALIDATION_MESSAGES.termInvalid }) term!: string;
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) grade?: string;
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) subject?: string;
  @IsDateString() startAt!: string;
  @IsDateString() endAt!: string;
  @IsInt() @Min(1) @Max(1000) capacity!: number;
  @IsOptional() @IsString() timezone = "Asia/Bangkok";
  @IsOptional() @IsBoolean() allowPeerGradeViewing = false;
  @IsOptional() @IsBoolean() allowLearnerFeedPosting = true;
}

/** Dữ liệu cập nhật thông tin và cài đặt lớp học. */
export class UpdateClassDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) name?: string;
  @IsOptional() @IsInt() @Min(1) @Max(1000) capacity?: number;
  @IsOptional() @IsBoolean() allowPeerGradeViewing?: boolean;
  @IsOptional() @IsBoolean() allowLearnerFeedPosting?: boolean;
}

export class AssignUserDto {
  @IsString() @IsNotEmpty() userId!: string;
}

export class DirectoryQueryDto {
  @IsIn(["INSTRUCTOR", "LEARNER"]) role!: "INSTRUCTOR" | "LEARNER";
  @IsOptional() @IsString() @MaxLength(100) q = "";
  @IsOptional() @IsString() @MaxLength(191) classId?: string;
}

export class AssignInstructorDto extends AssignUserDto {
  @IsOptional() @IsIn(["PRIMARY", "CO_INSTRUCTOR"]) role?:
    | "PRIMARY"
    | "CO_INSTRUCTOR";
}

/** Bàn giao giảng viên chính với người nguồn kỳ vọng. */
export class TransferPrimaryInstructorDto {
  @IsString() @IsNotEmpty() newPrimaryId!: string;
  @IsString() @IsNotEmpty() expectedPrimaryId!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class RemoveMemberDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class BulkEnrollmentDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  userIds!: string[];
}

export class CloseClassDto {
  @IsOptional() @IsString() @MaxLength(500) closeReason?: string;
  @IsIn(["STANDARD_RETENTION", "LONG_TERM_RETENTION"]) archivePolicy!:
    | "STANDARD_RETENTION"
    | "LONG_TERM_RETENTION";
}

export class ReopenClassDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
