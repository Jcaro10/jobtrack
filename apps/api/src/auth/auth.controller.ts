import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { clearSessionCookies, REFRESH_COOKIE, setSessionCookies } from './auth-cookies.js';
import { AuthService, type Session } from './auth.service.js';
import { CurrentUserId } from './current-user-id.decorator.js';
import { LoginDto, RegisterDto } from './dto/credentials.dto.js';
import { AUTHENTICATION_REQUIRED } from './jwt-auth.guard.js';
import { Public } from './public.decorator.js';
import type { PublicUser } from './user.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  async register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicUser> {
    return withCookies(response, await this.auth.register(body.email, body.password));
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicUser> {
    return withCookies(response, await this.auth.login(body.email, body.password));
  }

  // Public: it runs exactly when the access token has expired.
  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicUser> {
    try {
      return withCookies(response, await this.auth.refresh(refreshTokenOf(request)));
    } catch (error) {
      // A dead session should not linger in the browser.
      clearSessionCookies(response);
      throw error;
    }
  }

  // Public: logging out must work with an expired access token too.
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(refreshTokenOf(request));
    clearSessionCookies(response);
  }

  @Get('me')
  async me(@CurrentUserId() userId: string): Promise<PublicUser> {
    const user = await this.auth.findUser(userId);
    if (!user) throw new UnauthorizedException(AUTHENTICATION_REQUIRED);
    return user;
  }
}

function withCookies(response: Response, session: Session): PublicUser {
  setSessionCookies(response, session);
  return session.user;
}

function refreshTokenOf(request: Request): string | undefined {
  const token: unknown = request.cookies?.[REFRESH_COOKIE];
  return typeof token === 'string' && token !== '' ? token : undefined;
}
