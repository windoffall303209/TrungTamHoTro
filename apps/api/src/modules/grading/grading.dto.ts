import {
  IsArray,
  IsIn,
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

export class RequestRegradeDto {
  @IsString() @MinLength(10) reason!: string;
}

export class ResolveRegradeDto {
  @IsIn(["APPROVE", "REJECT"]) decision!: "APPROVE" | "REJECT";
  @IsString() @MinLength(5) @MaxLength(1_000) resolution!: string;
  @IsOptional() @IsNumber() @Min(0) score?: number;
  @IsOptional() @IsString() @MinLength(3) feedback?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionGradeDto)
  questionScores?: QuestionGradeDto[];
}
