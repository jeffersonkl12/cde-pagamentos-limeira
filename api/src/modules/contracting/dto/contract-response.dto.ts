import type { ContractingStage, Turn } from '@domain';
import type { ChangeRequest } from '../entities/contract.entity';

export class SignatoryResponse {
  id!: string;
  name!: string;
  email!: string;
  side!: string;
  signedAt!: string | null;
  /** False when the person is no longer an active master of the client (spec RN-CTR-06). */
  valid!: boolean;
}

export class ChargeResponse {
  id!: string;
  valueCents!: number;
  issuedAt!: string;
  dueOn!: string;
  cancelledAt!: string | null;
}

export class ReceiptResponse {
  id!: string;
  status!: string;
  note!: string | null;
  submittedAt!: string;
  decidedAt!: string | null;
  reason!: string | null;
  fileId!: string | null;
}

export class InstallmentResponse {
  n!: number;
  percentage!: number;
  valueCents!: number;
  releasedAt!: string | null;
  paidAt!: string | null;
  method!: string | null;
  charge!: ChargeResponse | null;
  receipts!: ReceiptResponse[];
}

export class ContractResponse {
  proposalId!: string;
  valueCents!: number;
  stage!: ContractingStage;
  /** Who has to act next; null once the contracting is over. */
  turn!: Turn | null;
  sendDueOn!: string;
  sentAt!: string | null;
  signatureDueOn!: string | null;
  signedAt!: string | null;
  changeRequest!: ChangeRequest | null;
  /** Current version number; 0 until the contract is sent. */
  currentVersion!: number;
  /** The PDF of the current version, when one was attached. */
  currentFileId!: string | null;
  mode!: string;
  cancelled!: { at: string; by: string; reason: string } | null;
  signatories!: SignatoryResponse[];
  installments!: InstallmentResponse[];
}
