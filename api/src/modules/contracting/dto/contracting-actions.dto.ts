import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

const TEXT_MAX_LENGTH = 2000;

/** First delivery of the contract; the PDF is optional (the `manual` signing mode may happen outside). */
export class SendContractDto {
  @IsOptional()
  @IsUUID()
  fileId?: string;
}

/** Limeira sends the contract again, answering a change request or fixing the signatories (spec RN-CTR-05). */
export class ResendContractDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  reason!: string;

  @IsOptional()
  @IsUUID()
  fileId?: string;
}

export class RequestContractChangeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  text!: string;
}

export class CancelContractingDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  reason!: string;
}

export class SubmitReceiptDto {
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_MAX_LENGTH)
  note?: string;

  /** The proof of payment, uploaded before with the purpose `receipt`. */
  @IsOptional()
  @IsUUID()
  fileId?: string;
}

export class ReturnReceiptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  reason!: string;
}
