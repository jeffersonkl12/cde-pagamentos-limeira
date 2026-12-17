import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { SafeText } from '@common';
import { PERSON_ROLES } from './create-person.dto';
import type { PersonRole } from './create-person.dto';

const PHONE_MAX_LENGTH = 30;

/** The e-mail is absent on purpose: it identifies the account. */
export class UpdatePersonDto {
  @IsOptional() @SafeText(120) name?: string;
  @IsOptional() @IsIn(PERSON_ROLES) role?: PersonRole;
  @IsOptional() @IsBoolean() canAddPeople?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @SafeText(PHONE_MAX_LENGTH) phone?: string;
}
