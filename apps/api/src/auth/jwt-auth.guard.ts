import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ACCESS_COOKIE } from './auth-cookies.js';
import type { AccessTokenPayload } from './auth.service.js';

export const AUTHENTICATION_REQUIRED = 'Authentication required';

/** What the guard attaches to the request for handlers (see @CurrentUserId). */
export interface AuthenticatedRequest extends Request {
  userId: string;
}

/** Lets a request through only with a valid, unexpired access token in its cookie. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = request.cookies?.[ACCESS_COOKIE];
    if (typeof token !== 'string' || token === '') {
      throw new UnauthorizedException(AUTHENTICATION_REQUIRED);
    }
    try {
      // Checks signature, algorithm and expiry.
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
      if (typeof payload.sub !== 'string') throw new Error('Missing subject');
      request.userId = payload.sub;
      return true;
    } catch {
      throw new UnauthorizedException(AUTHENTICATION_REQUIRED);
    }
  }
}
