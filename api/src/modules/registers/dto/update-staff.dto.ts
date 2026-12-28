import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { SafeText } from '@common';
import { STAFF_ROLES } from './create-staff.dto';
import type { StaffRole } from './create-staff.dto';

const PHONE_MAX_LENGTH = 30;
const REGISTRATION_MAX_LENGTH = 60;

/** Name and e-mail are absent on purpose: they never change after registration (spec RN-CAD-04). */
export class UpdateStaffDto {
  @IsOptional() @IsIn(STAFF_ROLES) role?: StaffRole;
  @IsOptional() @IsBoolean() canAddPeople?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @SafeText(PHONE_MAX_LENGTH) phone?: string;
  /** An empty text clears it. */
  @IsOptional()
  @SafeText(REGISTRATION_MAX_LENGTH, 0)
  professionalRegistration?: string;
}
