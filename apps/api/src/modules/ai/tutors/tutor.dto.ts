import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
  ValidateNested,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import type { AiTutorPresetKey, MaterialAiPresetKey } from "../../../shared/types/learning.types.js";

/** Biểu thức kiểm tra khóa câu hỏi mẫu tài liệu gốc hoặc đường dẫn nhánh gợi ý nối tiếp tối đa 20 tầng. */
export const MATERIAL_AI_PRESET_KEY_PATTERN =
  /^(?:OVERVIEW_SUMMARY|KEY_CONCEPTS|PRACTICAL_TAKEAWAYS|SELF_CHECK_QUESTIONS)(?:\.F[1-3]){0,19}$/;

/** Biểu thức kiểm tra ảnh đính kèm dạng Data URL (PNG/JPEG/WebP, base64) cho khung chat AI. */
export const AI_CHAT_IMAGE_DATA_URL_PATTERN =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Yêu cầu hỏi đáp hội thoại AI trên tài liệu học tập (hỗ trợ cả câu hỏi mẫu có cache CSDL và câu hỏi tự nhập kèm ảnh). */
export class AskMaterialAiTutorDto {
  @IsOptional()
  @IsString()
  @MaxLength(191)
  @Matches(MATERIAL_AI_PRESET_KEY_PATTERN, {
    message: "Câu hỏi gợi ý mẫu tài liệu không hợp lệ.",
  })
  presetKey?: MaterialAiPresetKey;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(1_000)
  message?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6_000_000)
  @Matches(AI_CHAT_IMAGE_DATA_URL_PATTERN, {
    message: "Ảnh đính kèm phải là PNG, JPEG hoặc WebP hợp lệ (tối đa 4 MB).",
  })
  imageDataUrl?: string;

  @IsOptional()
  @IsIn(["VI", "EN", "BILINGUAL"])
  language: "VI" | "EN" | "BILINGUAL" = "VI";
}

/** Biểu thức kiểm tra khóa câu hỏi mẫu gốc hoặc đường dẫn nhánh gợi ý nối tiếp tối đa 20 tầng. */
export const AI_TUTOR_PRESET_KEY_PATTERN =
  /^(?:CONCEPT_HINT|FIRST_STEP|KEY_CLUES|APPROACH_STRATEGY)(?:\.F[1-3]){0,19}$/;

/** Yêu cầu hỏi đáp dẫn dắt AI cho một câu hỏi trong lượt làm bài đang mở. */
export class AskExamTutorDto {
  @IsOptional()
  @IsString()
  @MaxLength(191)
  @Matches(AI_TUTOR_PRESET_KEY_PATTERN, {
    message: "Câu hỏi gợi ý mẫu không hợp lệ.",
  })
  presetKey?: AiTutorPresetKey;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(1_000)
  message?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  draftAnswer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6_000_000)
  @Matches(AI_CHAT_IMAGE_DATA_URL_PATTERN, {
    message: "Ảnh đính kèm phải là PNG, JPEG hoặc WebP hợp lệ (tối đa 4 MB).",
  })
  imageDataUrl?: string;

  @IsOptional()
  @IsIn(["VI", "EN", "BILINGUAL"])
  language: "VI" | "EN" | "BILINGUAL" = "VI";
}

/** Một lượt hội thoại trước đó của phiên làm thử giảng viên gửi kèm để giữ mạch gợi mở Socratic. */
export class TutorPriorTurnDto {
  @IsString() @IsNotEmpty() @MaxLength(1_000) userPrompt!: string;
  @IsString() @IsNotEmpty() @MaxLength(4_000) aiReply!: string;
}

/** Yêu cầu hỏi đáp gia sư AI trong chế độ làm thử của giảng viên (không lưu vào lịch sử thi học viên). */
export class AskInstructorPreviewTutorDto extends AskExamTutorDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => TutorPriorTurnDto)
  priorTurns?: TutorPriorTurnDto[];
}
