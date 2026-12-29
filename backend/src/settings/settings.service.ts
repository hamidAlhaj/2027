import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateSettingsDto } from "./dto/update-settings.dto";

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings() {
    return this.prisma.setting.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        theme: "light",
        year: 2027,
      },
    });
  }

  async updateSettings(dto: UpdateSettingsDto) {
    return this.prisma.setting.upsert({
      where: { id: "default" },
      update: {
        ...(dto.theme !== undefined && { theme: dto.theme }),
        ...(dto.year !== undefined && { year: dto.year }),
      },
      create: {
        id: "default",
        theme: dto.theme ?? "light",
        year: dto.year ?? 2027,
      },
    });
  }
}
