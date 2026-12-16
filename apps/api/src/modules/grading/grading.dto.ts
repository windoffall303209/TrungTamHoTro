import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

export class QuestionGradeDto {
  @IsString() @IsNotEmpty() @MaxLength(191) questionId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) score!: number;
}

export class GradeAttemptDto {
  @IsNumber() @Min(0) score!: number;
  @IsString() @MinLength(3) feedback!: string;
  @IsOptional()
  @IsString()
  @MaxLength(500)
  correctionReason?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionGradeDto)
  questionScores?: QuestionGradeDto[];
}
