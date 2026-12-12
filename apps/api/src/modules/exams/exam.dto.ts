import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

/** Nội dung và đáp án sửa trong một đề nháp cụ thể. */
export class EditExamQuestionDto {
  @IsString() @MinLength(5) @MaxLength(20000) content!: string;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(5000, { each: true }) options!: string[];
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(10000, { each: true }) correctAnswers!: string[];
  @IsInt() @Min(1) expectedVersion!: number;
}

/** Ghi nhận xác nhận duyệt câu hỏi khi gửi đề. */
export class SubmitExamDto {
  @IsOptional() @IsBoolean() confirmQuestions?: boolean;
  @IsOptional() @IsBoolean() forcePublish?: boolean;
  @IsOptional() @IsInt() @Min(1) expectedVersion?: number;
}

/** Điểm tối đa của một câu trong đề. */
export class ExamScoreAllocationDto {
  @IsString() @IsNotEmpty() @MaxLength(191) questionId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) score!: number;
}

/** Cấu hình đề thi, danh sách câu theo thứ tự gốc và quy tắc mở/đóng/xáo trộn. */
export class CreateExamDto {
  @IsString() classId!: string;
  @IsString() @MinLength(3) title!: string;
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) questionIds!: string[];
  @IsInt() @Min(1) durationMinutes!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.25) @Max(1000) totalScore!: number;
  @IsDateString() openAt!: string;
  @IsDateString() closeAt!: string;
  @IsInt() @Min(1) @Max(10) attemptLimit!: number;
  @IsOptional() @IsBoolean() shuffleQuestions = false;
  @IsOptional() @IsBoolean() aiTutorEnabled = false;
  @IsOptional() @IsBoolean() showAnswersAfterSubmit = false;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(100) randomSeed?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamScoreAllocationDto)
  scoreAllocations?: ExamScoreAllocationDto[];
}

/** Toàn bộ dữ liệu chỉnh sửa đề nháp kèm version chống ghi đè đồng thời. */
export class UpdateExamDto extends CreateExamDto {
  @IsInt() @Min(1) expectedVersion!: number;
}
