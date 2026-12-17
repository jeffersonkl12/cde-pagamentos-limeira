import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { isIP } from 'node:net';
import {
  Authorize,
  CurrentActor,
  Public,
  SESSION_COOKIE,
  readSessionCookie,
} from '@common';
import { AppConfig } from '@config';
import type { Actor } from '@domain';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { MeResponse } from './dto/me-response.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import { AuthService, RequestMeta, SignedIn } from './services/auth.service';

function metaOf(request: Request): RequestMeta {
  const ip = request.ip;
  return {
    ip: ip !== undefined && isIP(ip) !== 0 ? ip : undefined,
    userAgent: request.header('user-agent'),
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfig,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse> {
    const signedIn = await this.auth.login(
      body.email,
      body.password,
      metaOf(request),
    );
    return this.startSession(response, signedIn);
  }

  @Authorize('self.access')
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readSessionCookie(request);
    if (token !== undefined) {
      await this.auth.logout(token);
    }
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Authorize('self.access')
  @Get('me')
  me(@CurrentActor() actor: Actor): Promise<MeResponse> {
    return this.auth.me(actor.id);
  }

  @Public()
  @Post('password')
  @HttpCode(200)
  async setPassword(
    @Body() body: SetPasswordDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse> {
    const signedIn = await this.auth.setPassword(
      body.token,
      body.password,
      metaOf(request),
    );
    return this.startSession(response, signedIn);
  }

  @Public()
  @Post('forgot')
  @HttpCode(200)
  async forgot(
    @Body() body: ForgotPasswordDto,
    @Req() request: Request,
  ): Promise<Record<string, never>> {
    await this.auth.forgotPassword(body.email, metaOf(request));
    return {};
  }

  private startSession(response: Response, signedIn: SignedIn): MeResponse {
    response.cookie(SESSION_COOKIE, signedIn.session.token, {
      ...this.cookieOptions(),
      expires: signedIn.session.expiresAt,
    });
    return signedIn.me;
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: '/',
    };
  }
}
