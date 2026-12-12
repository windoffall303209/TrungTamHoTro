import { ArrayMinSize, IsArray, IsOptional, IsString, MaxLength, Matches, MinLength } from "class-validator";
import { Transform } from "class-transformer";
import { VALIDATION_MESSAGES } from "@wind-of-fall/contracts";
import { normalizeOptionalLabel } from "../../shared/validation/optional-label.js";

/** Dữ liệu tạo khóa học và phiên bản nội dung đầu tiên. */
export class CreateCourseDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{1,49}$/, { message: VALIDATION_MESSAGES.entityCodeInvalid })
  code!: string;
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString() @MinLength(3) @MaxLength(200) name!: string;
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString() @MinLength(10) description!: string;
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) grade?: string;
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) subject?: string;
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) outcomes!: string[];
}

export class UpdateCourseDto {
  @IsString() @MinLength(3) @MaxLength(200) name!: string;
  @IsString() @MinLength(10) description!: string;
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) grade?: string;
  @Transform(({ value }: { value: unknown }) => normalizeOptionalLabel(value))
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) subject?: string;
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) outcomes!: string[];
}

export class ArchiveCourseDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
