import { IsOptional } from 'class-validator';
import { EmailField, SafeText } from '@common';

export class CreateDesignerDto {
  @SafeText(120)
  name!: string;

  /** Academic training, such as "Arquiteta e Urbanista". */
  @SafeText(120)
  training!: string;

  /** CAU or CREA number. */
  @SafeText(60)
  registration!: string;

  @IsOptional()
  @EmailField()
  email?: string;
}
