import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class RubricScoreDto {
  @IsString() criterionId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000) score!: number;
}

/** Điểm theo từng tiêu chí cùng phản hồi chung của giảng viên. */
export class GradeAssignmentDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RubricScoreDto)
  rubricScores!: RubricScoreDto[];
  @IsOptional() @IsString() @MaxLength(5000) feedback?: string;
  @IsInt() @Min(1) expectedSubmissionRevision!: number;
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  correctionReason?: string;
}

/** Chỉ nhận phiên bản và ngôn ngữ; bài làm, rubric và model phải lấy từ hệ thống. */
export class GradingAiRequestDto {
  @IsInt() @Min(1) @Max(2_147_483_647) expectedSubmissionRevision!: number;
  @IsIn(["VI", "EN", "BILINGUAL"]) language!: "VI" | "EN" | "BILINGUAL";
}

/** Chuẩn hóa riêng số nguyên dạng chuỗi trong query đọc trạng thái, không nhận ép kiểu tùy ý. */
export class GradingAiStatusQueryDto extends GradingAiRequestDto {
  @Transform(({ value }: { value: unknown }) => typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : value)
  declare expectedSubmissionRevision: number;
}
