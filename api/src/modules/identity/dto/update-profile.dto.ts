import { Type } from 'class-transformer';
import { IsBoolean, IsOptional, ValidateNested } from 'class-validator';
import { SafeText } from '@common';

const PHONE_MAX_LENGTH = 30;

export class NotificationPreferencesDto {
  @IsOptional() @IsBoolean() email?: boolean;
  @IsOptional() @IsBoolean() whats?: boolean;
  @IsOptional() @IsBoolean() pend?: boolean;
  @IsOptional() @IsBoolean() rev?: boolean;
  @IsOptional() @IsBoolean() resp?: boolean;
}

/** What a person may change about themselves (spec RN-CAD-09). */
export class UpdateProfileDto {
  @IsOptional()
  @SafeText(PHONE_MAX_LENGTH)
  phone?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationPreferencesDto)
  notificationPreferences?: NotificationPreferencesDto;
}
