import { IsArray, IsIn, IsInt, IsOptional, IsString, Min, MinLength } from "class-validator";

export class CreateMaterialDto {
  @IsString() @MinLength(2) name!: string;
  // Route JSON chỉ tạo bài giảng dạng liên kết; mọi tệp phải đi qua material-uploads để máy chủ đo dung lượng thật.
  @IsIn(["text/uri-list"], { message: "Học liệu dạng tệp phải được tải lên kèm nội dung." }) mimeType!: string;
  @IsInt() @Min(1) sizeBytes!: number;
  @IsOptional() @IsString() folder?: string;
  @IsArray() @IsString({ each: true }) tags!: string[];
  @IsOptional() @IsIn(["CLASS"]) scope?: "CLASS";
  @IsOptional() @IsIn(["PUBLISHED", "HIDDEN"]) visibility?: "PUBLISHED" | "HIDDEN";
}

/** Metadata đi kèm file upload học liệu; nội dung binary do interceptor cung cấp. */
export class UploadMaterialDto {
  @IsOptional() @IsString() folder?: string;
  @IsOptional() @IsString() tags = "";
  @IsOptional() @IsIn(["CLASS"]) scope?: "CLASS";
  @IsOptional() @IsIn(["PUBLISHED", "HIDDEN"]) visibility?: "PUBLISHED" | "HIDDEN";
}

// cho các tài liệu đã có
export class UpdateMaterialDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() classId?: string;
  @IsOptional() @IsString() folder?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsIn(["CLASS"]) scope?: "CLASS";
  // Cài đặt hiển thị hoặc ẩn học liệu.
  @IsOptional() @IsIn(["PUBLISHED", "HIDDEN", "DRAFT"]) visibility?: "PUBLISHED" | "HIDDEN" | "DRAFT";
}
