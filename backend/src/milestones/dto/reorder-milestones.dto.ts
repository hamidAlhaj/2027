import { ArrayNotEmpty, IsArray, IsString, ArrayUnique } from "class-validator";

export class ReorderMilestonesDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  milestoneIds!: string[];
}
