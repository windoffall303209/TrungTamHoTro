import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

/** Một tiêu chí rubric và số điểm tối đa dùng khi tạo bài tập. */
export class RubricCriterionDto {
  @IsString() @MinLength(2) @MaxLength(120) title!: string;
  @IsString() @MinLength(2) @MaxLength(500) description!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.25) @Max(1000) maxPoints!: number;
}

/** Hợp đồng tạo bài tập gồm lịch hạn, thang điểm và rubric. */
export class CreateAssignmentDto {
  @IsOptional() @IsBoolean() hidden?: boolean;
  @IsString() @MinLength(3) @MaxLength(255) title!: string;
  @IsString() @MinLength(10) @MaxLength(5000) description!: string;
  @IsString() @MinLength(5) @MaxLength(10_000) instructions!: string;
  @IsOptional() @IsString() @MaxLength(191) sourceMaterialId?: string;
  @IsDateString() dueAt!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.25) @Max(1000) maxScore!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RubricCriterionDto)
  rubric!: RubricCriterionDto[];
}

/** Hợp đồng sửa bài nháp giữ khóa phiên bản lạc quan. */
export class UpdateAssignmentDto extends CreateAssignmentDto {
  @IsInt() @Min(1) expectedVersion!: number;
}

/** Hợp đồng gia hạn bài đã công bố và lý do bắt buộc. */
export class WorkVersionDto {
  @IsInt() @Min(1) expectedVersion!: number;
}

export class AssignmentVisibilityDto extends WorkVersionDto {
  @IsBoolean() hidden!: boolean;
}

export class ExtendAssignmentDto {
  @IsDateString() dueAt!: string;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsInt() @Min(1) expectedVersion!: number;
}

/** Hợp đồng đóng bài sớm kèm khóa phiên bản. */
export class CloseAssignmentDto {
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsInt() @Min(1) expectedVersion!: number;
}

export class CreateAnnouncementDto {
  @IsString() @MinLength(3) @MaxLength(255) title!: string;
  @IsString() @MinLength(5) @MaxLength(10_000) body!: string;
}

export class AcademicQueryDto {
  @IsOptional() @IsString() @MaxLength(191) classId?: string;
}
