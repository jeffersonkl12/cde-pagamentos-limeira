import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH } from '@domain';

const CODE_PATTERN = /^\d{6}$/;
const CHALLENGE_MAX_LENGTH = 100;
const RECOVERY_MAX_LENGTH = 24;

/** The six digits an authenticator app shows. */
export class MfaCodeDto {
  @Matches(CODE_PATTERN)
  code!: string;
}

export class MfaDisableDto extends MfaCodeDto {
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

/** Second step of a sign-in: the challenge from the login answer plus a code or a recovery code. */
export class MfaVerifyDto {
  @IsString()
  @MaxLength(CHALLENGE_MAX_LENGTH)
  challenge!: string;

  @IsOptional()
  @Matches(CODE_PATTERN)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(RECOVERY_MAX_LENGTH)
  recoveryCode?: string;
}

export class MfaSetupResponse {
  /** Base32, for typing into an app by hand. */
  secret!: string;
  /** The `otpauth://` link the front draws as a QR code. */
  otpauthUri!: string;
}

export class MfaRecoveryCodesResponse {
  /** Shown once; each works one time. */
  recoveryCodes!: string[];
}

/** The answer to a password that is right, when a second step is still due. */
export class MfaChallengeResponse {
  mfaRequired!: true;
  challenge!: string;
  expiresAt!: string;
}

export class MfaStatusResponse {
  /** The person has a confirmed second factor. */
  enabled!: boolean;
  /** The role must have one (Limeira master and managers). */
  mandatory!: boolean;
  /** The grace period is over and the session can only set the factor up. */
  setupRequired!: boolean;
  /** End of the grace period; null when it has not started or does not apply. */
  graceEndsAt!: string | null;
}
