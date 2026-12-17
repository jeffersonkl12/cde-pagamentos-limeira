import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { SafeText } from '@common';
import { lowerCaseTrimmed } from './create-client.dto';

const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const DOMAIN_MAX_LENGTH = 100;

/** The CNPJ is absent on purpose: it never changes (spec RN-CAD-02). Unknown fields are rejected. */
export class UpdateClientDto {
  @IsOptional() @SafeText(200) legalName?: string;
  @IsOptional() @SafeText(120) tradeName?: string;
  @IsOptional() @SafeText(100) city?: string;

  @IsOptional()
  @Transform(lowerCaseTrimmed)
  @IsString()
  @MaxLength(DOMAIN_MAX_LENGTH)
  @Matches(DOMAIN_PATTERN)
  emailDomain?: string;

  @IsOptional() @IsBoolean() active?: boolean;
}
