import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { isIP } from 'node:net';
import {
  AllowSetupOnly,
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
import {
  MfaChallengeResponse,
  MfaCodeDto,
  MfaDisableDto,
  MfaRecoveryCodesResponse,
  MfaSetupResponse,
  MfaVerifyDto,
} from './dto/mfa.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import {
  AuthService,
  PendingMfa,
  RequestMeta,
  SignInResult,
  SignedIn,
} from './services/auth.service';
import { MfaService } from './services/mfa.service';
import { SessionService } from './services/session.service';

function metaOf(request: Request): RequestMeta {
  const ip = request.ip;
  return {
    ip: ip !== undefined && isIP(ip) !== 0 ? ip : undefined,
    userAgent: request.header('user-agent'),
  };
}

@ApiExtraModels(MeResponse, MfaChallengeResponse)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  @Public()
  @ApiOkResponse({
    description:
      'The person, with the session cookie set; or, when a second factor is set up, a challenge to answer at /auth/mfa/verify (no cookie).',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(MeResponse) },
        { $ref: getSchemaPath(MfaChallengeResponse) },
      ],
    },
  })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse | MfaChallengeResponse> {
    const result = await this.auth.login(
      body.email,
      body.password,
      metaOf(request),
    );
    return this.answer(response, result);
  }

  /**
   * Second step of a sign-in with a second factor: the challenge from the login
   * answer plus a six-digit code or a recovery code (spec SEG-16).
   */
  @Public()
  @Post('mfa/verify')
  @HttpCode(200)
  async verifyMfa(
    @Body() body: MfaVerifyDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse> {
    const signedIn = await this.auth.completeMfa(
      body.challenge,
      {
        ...(body.code === undefined ? {} : { code: body.code }),
        ...(body.recoveryCode === undefined
          ? {}
          : { recoveryCode: body.recoveryCode }),
      },
      metaOf(request),
    );
    return this.startSession(response, signedIn);
  }

  /** A new secret to put in an authenticator app; it counts once a code from the app confirms it. */
  @Authorize('self.access')
  @AllowSetupOnly()
  @Post('mfa/setup')
  @HttpCode(200)
  setupMfa(@CurrentActor() actor: Actor): Promise<MfaSetupResponse> {
    return this.mfa.beginSetup(actor.id);
  }

  /** Turns the second factor on with the first code; answers the recovery codes, shown only this once. */
  @Authorize('self.access')
  @AllowSetupOnly()
  @Post('mfa/confirm')
  @HttpCode(200)
  async confirmMfa(
    @CurrentActor() actor: Actor,
    @Body() body: MfaCodeDto,
    @Req() request: Request,
  ): Promise<MfaRecoveryCodesResponse> {
    const codes = await this.mfa.confirm(actor.id, body.code);
    const token = readSessionCookie(request);
    if (token !== undefined) {
      await this.sessions.completeSetup(token);
    }
    return codes;
  }

  /** Only for people the rule does not oblige: needs the password and a code. */
  @Authorize('self.access')
  @Post('mfa/disable')
  @HttpCode(204)
  async disableMfa(
    @CurrentActor() actor: Actor,
    @Body() body: MfaDisableDto,
  ): Promise<void> {
    await this.mfa.disable(actor.id, body.password, body.code);
  }

  @Authorize('self.access')
  @Post('mfa/recovery-codes')
  @HttpCode(200)
  regenerateRecoveryCodes(
    @CurrentActor() actor: Actor,
    @Body() body: MfaCodeDto,
  ): Promise<MfaRecoveryCodesResponse> {
    return this.mfa.regenerateRecoveryCodes(actor.id, body.code);
  }

  @Authorize('self.access')
  @AllowSetupOnly()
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
  @AllowSetupOnly()
  @Get('me')
  me(@CurrentActor() actor: Actor): Promise<MeResponse> {
    return this.auth.me(actor.id);
  }

  @Public()
  @ApiOkResponse({
    description:
      'The person, with the session cookie set; or, when a second factor is set up, a challenge to answer at /auth/mfa/verify (no cookie).',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(MeResponse) },
        { $ref: getSchemaPath(MfaChallengeResponse) },
      ],
    },
  })
  @Post('password')
  @HttpCode(200)
  async setPassword(
    @Body() body: SetPasswordDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse | MfaChallengeResponse> {
    const result = await this.auth.setPassword(
      body.token,
      body.password,
      metaOf(request),
    );
    return this.answer(response, result);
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

  /** A session cookie with the person, or the challenge to answer when a second factor is set up. */
  private answer(
    response: Response,
    result: SignInResult,
  ): MeResponse | MfaChallengeResponse {
    if ('session' in result) {
      return this.startSession(response, result);
    }
    return this.challengeOf(result);
  }

  private challengeOf(pending: PendingMfa): MfaChallengeResponse {
    const answer = new MfaChallengeResponse();
    answer.mfaRequired = true;
    answer.challenge = pending.challenge.token;
    answer.expiresAt = pending.challenge.expiresAt.toISOString();
    return answer;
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
