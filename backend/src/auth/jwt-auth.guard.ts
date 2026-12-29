import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";

import { getAccessTokenSecret } from "./auth.config";
import { IS_PUBLIC_KEY, type AuthenticatedUser } from "./auth.types";

interface RequestWithAuth {
  headers: { authorization?: string };
  user?: AuthenticatedUser;
}

interface AccessTokenPayload {
  sub?: unknown;
  email?: unknown;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authorization = request.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Authentication required");
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (!token) {
      throw new UnauthorizedException("Authentication required");
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        token,
        { secret: getAccessTokenSecret(this.config) },
      );

      if (typeof payload.sub !== "string" || payload.sub.length === 0) {
        throw new UnauthorizedException("Invalid access token");
      }

      request.user = {
        id: payload.sub,
        email: typeof payload.email === "string" ? payload.email : "",
      };

      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
  }
}
