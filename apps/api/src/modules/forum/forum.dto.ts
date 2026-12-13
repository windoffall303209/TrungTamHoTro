import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateTopicDto {
  @IsString() @MinLength(3) title!: string;
  @IsString() @MinLength(5) body!: string;
  @IsArray() @IsString({ each: true }) tags!: string[];
  @IsOptional() @IsBoolean() isPinned = false;
}

export class CreatePostDto {
  @IsString() @MinLength(2) body!: string;
  @IsOptional() @IsString() parentId?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  attachmentIds: string[] = [];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  mentionedUserIds: string[] = [];
}

export class UpdatePostDto {
  @IsString() @MinLength(2) body!: string;
}

export class ModerateTopicDto {
  @IsOptional() @IsBoolean() isLocked?: boolean;
  @IsOptional() @IsBoolean() isPinned?: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
