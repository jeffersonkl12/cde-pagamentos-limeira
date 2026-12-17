import { IsBoolean, IsOptional } from 'class-validator';
import { EmailField, SafeText } from '@common';

export class UpdateDesignerDto {
  @IsOptional() @SafeText(120) name?: string;
  @IsOptional() @SafeText(120) training?: string;
  @IsOptional() @SafeText(60) registration?: string;
  @IsOptional() @EmailField() email?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
