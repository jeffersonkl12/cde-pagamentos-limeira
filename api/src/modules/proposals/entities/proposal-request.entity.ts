import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import type { JsonValue } from '@common';
import type { Discipline } from '@domain';

export interface OutOfScope {
  at: string;
  by: string;
  message: string;
}

/** A client's request for a proposal. Immutable once sent (spec RN-PRO-01). */
@Entity('proposal_requests')
export class ProposalRequestEntity {
  /** `PED-2026-0008`, from the server (spec RN-PRO-11). */
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'client_id', type: 'text' })
  clientId!: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', precision: 3 })
  createdAt!: Date;

  @Column({ type: 'text', array: true })
  disciplines!: Discipline[];

  /** The questionnaire, as the client filled it in. */
  @Column({ type: 'jsonb' })
  answers!: { [key: string]: JsonValue };

  @Column({ name: 'proposal_id', type: 'text', nullable: true })
  proposalId!: string | null;

  @Column({ name: 'out_of_scope', type: 'jsonb', nullable: true })
  outOfScope!: OutOfScope | null;
}
