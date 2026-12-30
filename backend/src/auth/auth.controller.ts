import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Throttle } from "@nestjs/throttler";

import { AuthService, type AuthSession } from "./auth.service";
import { CurrentUser, Public, type AuthUserDto, type AuthenticatedUser } from "./auth.types";
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from "./cookies";
import { LoginDto } from "./dto/login.dto";
import { LogoutDto } from "./dto/logout.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RegisterDto } from "./dto/register.dto";

interface AuthRequestLike {
  headers: {
    authorization?: string;
    cookie?: string;
    "x-client-platform"?: string | string[];
    "x-forwarded-proto"?: string | string[];
  };
  secure?: boolean;
  body?: unknown;
}

interface CookieResponseLike {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
  clearCookie(name: string, options: Record<string, unknown>): unknown;
}

interface SessionPayload {
  user: AuthUserDto;
  accessToken: string;
  refreshToken?: string;
}

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private isMobileClient(request: AuthRequestLike): boolean {
    const header = request.headers["x-client-platform"];
    const value = Array.isArray(header) ? header[0] : header;
    return value?.toLowerCase() === "mobile";
  }

  private respondWithSession(
    request: AuthRequestLike,
    response: CookieResponseLike,
    session: AuthSession,
  ): SessionPayload {
    if (this.isMobileClient(request)) {
      return session;
    }

    setRefreshCookie(response, session.refreshToken, this.config, request);

    return {
      user: session.user,
      accessToken: session.accessToken,
    };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("register")
  register(
    @Body() dto: RegisterDto,
    @Req() request: AuthRequestLike,
    @Res({ passthrough: true }) response: CookieResponseLike,
  ) {
    return this.authService
      .register(dto)
      .then((session) => this.respondWithSession(request, response, session));
  }

  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("login")
  login(
    @Body() dto: LoginDto,
    @Req() request: AuthRequestLike,
    @Res({ passthrough: true }) response: CookieResponseLike,
  ) {
    return this.authService
      .login(dto)
      .then((session) => this.respondWithSession(request, response, session));
  }

  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post("refresh")
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() request: AuthRequestLike,
    @Res({ passthrough: true }) response: CookieResponseLike,
  ): Promise<SessionPayload> {
    const bodyToken = dto.refreshToken?.trim();
    const cookieToken = readRefreshCookie(request);
    const rawToken = bodyToken || cookieToken;

    if (!rawToken) {
      throw new UnauthorizedException("Session expired. Please sign in again.");
    }

    const session = await this.authService.refresh(rawToken);

    if (bodyToken || this.isMobileClient(request)) {
      return session;
    }

    setRefreshCookie(response, session.refreshToken, this.config, request);

    return {
      user: session.user,
      accessToken: session.accessToken,
    };
  }

  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post("logout")
  async logout(
    @Body() dto: LogoutDto,
    @Req() request: AuthRequestLike,
    @Res({ passthrough: true }) response: CookieResponseLike,
  ) {
    const rawToken =
      dto.refreshToken?.trim() || readRefreshCookie(request) || null;
    const result = await this.authService.logout(rawToken);
    clearRefreshCookie(response, this.config, request);
    return result;
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.me(user.id);
  }
}
