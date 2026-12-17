import { Transform } from 'class-transformer';
import { IsEmail, MaxLength } from 'class-validator';

const EMAIL_MAX_LENGTH = 254;

export class ForgotPasswordDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;
}
