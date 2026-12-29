import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateSettingsDto } from "./dto/update-settings.dto";

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(userId: string) {
    return this.prisma.setting.upsert({
      where: { userId },
      update: {},
      create: {
        userId,
        theme: "light",
        year: 2027,
      },
    });
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    return this.prisma.setting.upsert({
      where: { userId },
      update: {
        ...(dto.theme !== undefined && { theme: dto.theme }),
        ...(dto.year !== undefined && { year: dto.year }),
      },
      create: {
        userId,
        theme: dto.theme ?? "light",
        year: dto.year ?? 2027,
      },
    });
  }
}
