import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsString,
} from "class-validator";
import { TaskStatus } from "@prisma/client";

export class ReorderTasksDto {
  @IsEnum(TaskStatus)
  status!: TaskStatus;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  taskIds!: string[];
}
