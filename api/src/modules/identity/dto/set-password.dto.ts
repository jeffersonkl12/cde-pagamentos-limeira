import { IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH } from '@domain';
import { IsAcceptablePassword } from './is-acceptable-password.decorator';

const TOKEN_MAX_LENGTH = 200;

export class SetPasswordDto {
  /** The token from the invitation link. */
  @IsString()
  @MinLength(1)
  @MaxLength(TOKEN_MAX_LENGTH)
  token!: string;

  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  @IsAcceptablePassword()
  password!: string;
}
