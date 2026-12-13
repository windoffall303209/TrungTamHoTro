import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import type {
  LectureVideoDetailLevel,
  LectureVideoLanguage,
  LectureVideoTheme,
  LectureVideoVoice,
} from "./lecture-video.types.js";

export class GenerateLectureVideoScriptDto {
  @IsOptional()
  @IsIn(["CONCISE", "DETAILED"])
  detailLevel?: LectureVideoDetailLevel;

  @IsOptional()
  @IsIn(["VI", "EN"])
  language?: LectureVideoLanguage;
}

export class LectureVideoSlideDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  heading!: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  formula?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(350, { each: true })
  bullets?: string[];

  @IsString()
  @MinLength(1)
  @MaxLength(1600)
  narration!: string;
}

export class RenderLectureVideoDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => LectureVideoSlideDto)
  slides!: LectureVideoSlideDto[];

  @IsOptional()
  @IsIn(["vi-VN-HoaiMyNeural", "vi-VN-NamMinhNeural", "en-US-AriaNeural", "en-US-GuyNeural"])
  voice?: LectureVideoVoice;

  @IsOptional()
  @IsIn(["dark", "light", "chalkboard"])
  theme?: LectureVideoTheme;

  @IsOptional()
  @IsIn(["PUBLISHED", "HIDDEN"])
  visibility?: "PUBLISHED" | "HIDDEN";

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  attachedAssignmentIds?: string[];
}
