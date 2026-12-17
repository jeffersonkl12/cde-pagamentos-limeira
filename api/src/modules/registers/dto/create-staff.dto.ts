import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { EmailField, SafeText } from '@common';

export const STAFF_ROLES = ['master', 'manager', 'staff'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const PHONE_MAX_LENGTH = 30;
const REGISTRATION_MAX_LENGTH = 60;

export class CreateStaffDto {
  @SafeText(120)
  name!: string;

  /** Must belong to the company domain (spec RN-CAD-04). */
  @EmailField()
  email!: string;

  @IsIn(STAFF_ROLES)
  role!: StaffRole;

  /** Only a manager can hold it (spec 4.2). */
  @IsOptional()
  @IsBoolean()
  canAddPeople?: boolean;

  @IsOptional()
  @SafeText(PHONE_MAX_LENGTH)
  phone?: string;

  /** CAU or CREA number, printed next to the author's name on documents (spec RN-CAD-10). */
  @IsOptional()
  @SafeText(REGISTRATION_MAX_LENGTH)
  professionalRegistration?: string;
}
