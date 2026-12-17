import { IsString, MaxLength, MinLength } from 'class-validator';

const MESSAGE_MAX_LENGTH = 2000;

export class OutOfScopeDto {
  /** Sent to the client by e-mail (spec RN-PRO-02). */
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_MAX_LENGTH)
  message!: string;
}
