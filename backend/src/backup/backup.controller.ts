import { Body, Controller, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";

import { BackupService } from "./backup.service";

@Controller("backup")
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  @Get()
  exportBackup() {
    return this.backupService.exportBackup();
  }

  @Post("restore")
  @HttpCode(HttpStatus.OK)
  restoreBackup(@Body() payload: unknown) {
    return this.backupService.restoreBackup(payload);
  }
}
