import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";

/** Nội dung phiếu hỗ trợ và mức ưu tiên do người dùng gửi. */
export class CreateTicketDto {
  @IsUUID() clientRequestId!: string;
  @IsString() category!: string;
  @IsIn(["P0", "P1", "P2", "P3"]) severity!: "P0" | "P1" | "P2" | "P3";
  @IsString() @MinLength(10) description!: string;
  @IsOptional() @IsString() @MaxLength(191) contextId?: string;
}

export class UpdateTicketDto {
  @IsOptional() @IsIn(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]) status?:
    | "OPEN"
    | "IN_PROGRESS"
    | "RESOLVED"
    | "CLOSED";
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsString() resolution?: string;
  @IsDateString() expectedUpdatedAt!: string;
}

export class CreateTicketCommentDto {
  @IsString() @MinLength(2) body!: string;
}
