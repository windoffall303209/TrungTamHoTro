import { Transform } from "class-transformer";
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class SubmitAssignmentDto {
  @IsOptional() @IsString() @MaxLength(20_000) content?: string;
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  expectedRevision!: number;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.startsWith("[")) {
        try {
          return JSON.parse(trimmed) as unknown;
        } catch {
          return trimmed;
        }
      }
      return [trimmed];
    }
    return value;
  })
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(191, { each: true })
  keepAttachmentIds?: string[];
}

/** Khóa phiên bản cho thao tác sửa tệp bài nộp. */
export class SubmissionRevisionQueryDto {
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  expectedRevision!: number;
}
