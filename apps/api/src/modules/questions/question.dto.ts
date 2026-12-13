import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import type { LearningQuestion } from "../../shared/types/learning.types.js";

/** Nội dung câu hỏi đa môn, hỗ trợ rich text/LaTeX, đáp án, độ khó và ảnh tùy chọn. */
export class CreateQuestionDto {
  @IsString() @IsNotEmpty() @MaxLength(191) courseId!: string;
  @IsIn([
    "SINGLE_CHOICE",
    "MULTIPLE_CHOICE",
    "TRUE_FALSE",
    "SHORT_ANSWER",
    "ESSAY",
  ])
  type!: LearningQuestion["type"];
  @IsString() @MinLength(5) @MaxLength(20_000) content!: string;
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(5_000, { each: true })
  options!: string[];
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(5_000, { each: true })
  correctAnswers!: string[];
  @IsInt() @Min(1) @Max(3) difficulty!: 1 | 2 | 3;
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  tags!: string[];
}

export class UpdateQuestionDto extends CreateQuestionDto {}

export class ImportQuestionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateQuestionDto)
  questions!: CreateQuestionDto[];
}
