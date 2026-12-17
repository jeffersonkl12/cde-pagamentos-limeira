import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { EmailField, SafeText } from '@common';

export const PERSON_ROLES = ['master', 'manager', 'finance', 'staff'] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

const PHONE_MAX_LENGTH = 30;

export class CreatePersonDto {
  @SafeText(120)
  name!: string;

  /** Must belong to the client's e-mail domain (spec RN-CAD-03). */
  @EmailField()
  email!: string;

  @IsIn(PERSON_ROLES)
  role!: PersonRole;

  @IsOptional()
  @IsBoolean()
  canAddPeople?: boolean;

  @IsOptional()
  @SafeText(PHONE_MAX_LENGTH)
  phone?: string;
}
