import { ArrayMaxSize, IsArray, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

/** Đáp án tạm thời của một câu trong lượt thi đang làm. */
export class SaveAnswerDto {
  @IsString() @IsNotEmpty() @MaxLength(191) questionId!: string;
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(20_000, { each: true })
  answers!: string[];
}

/** Nộp bài kèm (tùy chọn) toàn bộ đáp án mới nhất để client không phải gửi N lệnh PATCH trước khi nộp. */
export class SubmitAttemptDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => SaveAnswerDto)
  answers?: SaveAnswerDto[];
}
