import { SetMetadata, createParamDecorator, type ExecutionContext } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";

export function Public() {
  return SetMetadata(IS_PUBLIC_KEY, true);
}

export interface AuthenticatedUser {
  id: string;
  email: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  createdAt: Date;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
    }>();

    return request.user!;
  },
);
