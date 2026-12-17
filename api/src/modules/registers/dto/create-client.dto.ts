import { Transform } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { SafeText } from '@common';
import { IsCnpj } from './is-cnpj.decorator';

const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const DOMAIN_MAX_LENGTH = 100;

export function lowerCaseTrimmed(params: TransformFnParams): unknown {
  const raw: unknown = params.value;
  return typeof raw === 'string'
    ? raw.trim().toLowerCase().replace(/^@/, '')
    : raw;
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
}
