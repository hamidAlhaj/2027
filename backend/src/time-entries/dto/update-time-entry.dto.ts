import { IsDateString, IsOptional, IsString, MaxLength } from "class-validator";

export class UpdateTimeEntryDto {
  @IsOptional()
  @IsDateString()
  startAt?: string;

  @IsOptional()
  @IsDateString()
  endAt?: string | null;

  @IsOptional()
  @IsString()
  taskId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string | null;
}
