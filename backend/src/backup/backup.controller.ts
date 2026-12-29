import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from "@nestjs/common";

import {
  CurrentUser,
  type AuthenticatedUser,
} from "../auth/auth.types";
import { BackupService } from "./backup.service";

@Controller("backup")
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  @Get()
  exportBackup(@CurrentUser() user: AuthenticatedUser) {
    return this.backupService.exportBackup(user.id);
  }

  @Post("restore")
  @HttpCode(HttpStatus.OK)
  restoreBackup(
    @CurrentUser() user: AuthenticatedUser,
    @Body() payload: unknown,
  ) {
    return this.backupService.restoreBackup(user.id, payload);
  }
}
