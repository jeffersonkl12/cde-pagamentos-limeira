import type { Discipline } from '@domain';
import type { JsonValue } from '@common';
import type {
  OutOfScope,
  ProposalRequestEntity,
} from '../entities/proposal-request.entity';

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

  static from(
    request: ProposalRequestEntity,
    responseDueOn: string,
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
    return response;
  }
}
