import { IsDateString, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateTimeEntryDto {
  @IsDateString()
  startAt!: string;

  @IsOptional()
  @IsDateString()
  endAt?: string;

  @IsOptional()
  @IsString()
  taskId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string;
}
