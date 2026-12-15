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
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  materialId?: string;

  @IsOptional()
  @IsIn(["CONCISE", "DETAILED"])
  detailLevel?: LectureVideoDetailLevel;

  @IsOptional()
  @IsIn(["VI", "EN"])
  language?: LectureVideoLanguage;
}

export class LectureVideoVisualItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  detail?: string;
}

export class LectureVideoVisualDto {
  @IsIn(["FLOW", "CARDS", "COMPARE", "STATS", "NONE"])
  type!: "FLOW" | "CARDS" | "COMPARE" | "STATS" | "NONE";

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => LectureVideoVisualItemDto)
  items?: LectureVideoVisualItemDto[];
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

  @IsOptional()
  @ValidateNested()
  @Type(() => LectureVideoVisualDto)
  visual?: LectureVideoVisualDto;

  @IsOptional()
  @IsString()
  @MaxLength(16000)
  htmlContent?: string;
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

export class AssistLectureSlideDto {
  @IsIn(["CREATE", "REFINE"])
  mode!: "CREATE" | "REFINE";

  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  instruction!: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  lectureTitle?: string;

  @IsOptional()
  @IsIn(["VI", "EN"])
  language?: LectureVideoLanguage;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  existingHeadings?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => LectureVideoSlideDto)
  targetSlide?: LectureVideoSlideDto;
}
