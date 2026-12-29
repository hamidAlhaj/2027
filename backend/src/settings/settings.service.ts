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
        language: "en",
        year: 2027,
      },
    });
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    return this.prisma.setting.upsert({
      where: { userId },
      update: {
        ...(dto.theme !== undefined && { theme: dto.theme }),
        ...(dto.language !== undefined && { language: dto.language }),
        ...(dto.year !== undefined && { year: dto.year }),
      },
      create: {
        userId,
        theme: dto.theme ?? "light",
        language: dto.language ?? "en",
        year: dto.year ?? 2027,
      },
    });
  }
}
