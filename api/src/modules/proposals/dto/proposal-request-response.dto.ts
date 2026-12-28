import type { Discipline } from '@domain';
import type { JsonValue } from '@common';
import type {
  OutOfScope,
  ProposalRequestEntity,
} from '../entities/proposal-request.entity';

/** A file sent with the request; its content is read at `GET /files/{id}`. */
export class RequestAttachmentResponse {
  id!: string;
  name!: string;
  /** In bytes. */
  size!: number;
}

export class ProposalRequestResponse {
  id!: string;
  clientId!: string;
  createdAt!: string;
  disciplines!: Discipline[];
  answers!: { [key: string]: JsonValue };
  proposalId!: string | null;
  outOfScope!: OutOfScope | null;
  /** Last business day for Limeira to answer (spec RN-PRO-02). */
  responseDueOn!: string;
  files!: RequestAttachmentResponse[];

  static from(
    request: ProposalRequestEntity,
    responseDueOn: string,
    files: RequestAttachmentResponse[],
  ): ProposalRequestResponse {
    const response = new ProposalRequestResponse();
    response.id = request.id;
    response.clientId = request.clientId;
    response.createdAt = request.createdAt.toISOString();
    response.disciplines = request.disciplines;
    response.answers = request.answers;
    response.proposalId = request.proposalId;
    response.outOfScope = request.outOfScope;
    response.responseDueOn = responseDueOn;
    response.files = files;
    return response;
  }
}
