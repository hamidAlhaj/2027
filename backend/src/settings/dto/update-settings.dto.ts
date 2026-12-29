import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

export class UpdateSettingsDto {
  @IsOptional()
  @IsIn(["light", "dark"])
  theme?: string;

  @IsOptional()
  @IsIn(["en", "ar"])
  language?: string;

  @IsOptional()
  @IsInt()
  @Min(2027)
  @Max(2100)
  year?: number;
}
