import { Transform, Type } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { EmailField, SafeText } from '@common';
import { IsCnpj } from './is-cnpj.decorator';

const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const DOMAIN_MAX_LENGTH = 100;

export function lowerCaseTrimmed(params: TransformFnParams): unknown {
  const raw: unknown = params.value;
  return typeof raw === 'string'
    ? raw.trim().toLowerCase().replace(/^@/, '')
    : raw;
}

export class ClientMasterDto {
  @SafeText(120)
  name!: string;

  /** Must belong to the e-mail domain of the company (spec RN-CAD-03). */
  @EmailField()
  email!: string;

  @IsOptional()
  @SafeText(30)
  phone?: string;
}

export class CreateClientDto {
  @IsCnpj()
  cnpj!: string;

  @SafeText(200)
  legalName!: string;

  @SafeText(120)
  tradeName!: string;

  @IsOptional()
  @SafeText(100)
  city?: string;

  /** The e-mail domain of the company, such as `acme.com.br`. Free providers are refused. */
  @Transform(lowerCaseTrimmed)
  @IsString()
  @MaxLength(DOMAIN_MAX_LENGTH)
  @Matches(DOMAIN_PATTERN)
  emailDomain!: string;

  /** The first master of the company, registered and invited in the same transaction. */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ClientMasterDto)
  master?: ClientMasterDto;
}
