import { createHash, randomBytes } from "node:crypto";
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Prisma, PrismaClient } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import {
  getAccessTokenSecret,
  getAccessTokenTtlSeconds,
  getRefreshTokenTtlDays,
} from "./auth.config";
import type { AuthUserDto } from "./auth.types";
import { normalizeEmail } from "./email";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { hashPassword, verifyPassword } from "./password.service";

export interface AuthSession {
  user: AuthUserDto;
  accessToken: string;
  refreshToken: string;
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

function toAuthUser(user: {
  id: string;
  email: string;
  createdAt: Date;
}): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  private getRefreshExpiry(): Date {
    const days = getRefreshTokenTtlDays(this.config);
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private async signAccessToken(user: AuthUserDto): Promise<string> {
    return this.jwtService.signAsync(
      { sub: user.id, email: user.email },
      {
        secret: getAccessTokenSecret(this.config),
        expiresIn: getAccessTokenTtlSeconds(this.config),
      },
    );
  }

  private createRefreshRecordData(userId: string) {
    const refreshToken = generateRefreshToken();

    return {
      refreshToken,
      data: {
        userId,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: this.getRefreshExpiry(),
      },
    };
  }

  private async createSession(user: {
    id: string;
    email: string;
    createdAt: Date;
  }): Promise<AuthSession> {
    const authUser = toAuthUser(user);
    const { refreshToken, data } = this.createRefreshRecordData(user.id);

    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({
        where: {
          userId: user.id,
          expiresAt: { lt: new Date() },
        },
      }),
      this.prisma.refreshToken.create({ data }),
    ]);

    const accessToken = await this.signAccessToken(authUser);

    return { user: authUser, accessToken, refreshToken };
  }

  async register(dto: RegisterDto): Promise<AuthSession> {
    const email = normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }

    const passwordHash = await hashPassword(dto.password);

    let user: { id: string; email: string; createdAt: Date };

    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          setting: {
            create: {
              theme: "light",
              year: 2027,
            },
          },
        },
        select: { id: true, email: true, createdAt: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "An account with this email already exists",
        );
      }

      throw error;
    }

    return this.createSession(user);
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const email = normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, createdAt: true, passwordHash: true },
    });

    const passwordValid = await verifyPassword(
      dto.password,
      user?.passwordHash,
    );

    if (!user || !passwordValid) {
      throw new UnauthorizedException("Invalid email or password");
    }

    return this.createSession(user);
  }

  async refresh(rawRefreshToken: string): Promise<AuthSession> {
    if (!rawRefreshToken || rawRefreshToken.trim().length === 0) {
      throw new UnauthorizedException("Session expired. Please sign in again.");
    }

    const tokenHash = hashRefreshToken(rawRefreshToken.trim());
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, email: true, createdAt: true },
        },
      },
    });

    if (!existing || !existing.user) {
      throw new UnauthorizedException("Invalid or expired session");
    }

    if (existing.revokedAt) {
      // A rotated/revoked token was replayed: revoke every active session
      // belonging to this user so stolen tokens cannot keep refreshing.
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException("Invalid or expired session");
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException("Session expired. Please sign in again.");
    }

    const user = toAuthUser(existing.user);
    const { refreshToken, data } = this.createRefreshRecordData(user.id);

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (revoked.count !== 1) {
        throw new UnauthorizedException("Invalid or expired session");
      }

      await tx.refreshToken.create({ data });
    });

    const accessToken = await this.signAccessToken(user);

    return { user, accessToken, refreshToken };
  }

  async logout(rawRefreshToken?: string | null): Promise<{ success: true }> {
    if (rawRefreshToken && rawRefreshToken.trim().length > 0) {
      const tokenHash = hashRefreshToken(rawRefreshToken.trim());

      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return { success: true };
  }

  async me(userId: string): Promise<AuthUserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, createdAt: true },
    });

    if (!user) {
      throw new UnauthorizedException("Account no longer exists");
    }

    return toAuthUser(user);
  }
}
