import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  VersionColumn,
} from 'typeorm';
import { bigintTransformer } from '@database';

export interface ChangeRequest {
  at: string;
  by: string;
  text: string;
}

export type ContractMode = 'manual' | 'provider' | 'simulated';

/** One contract per approved proposal (spec 5.2 `contratos`). */
@Entity('contracts')
export class ContractEntity {
  @PrimaryColumn({ name: 'proposal_id', type: 'text' })
  proposalId!: string;

  /** Frozen at approval, in cents (spec RN-PRO-10). */
  @Column({
    name: 'value_cents',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  valueCents!: number;

  @Column({ type: 'integer', array: true })
  percentages!: number[];

  @Column({ name: 'send_due_on', type: 'date' })
  sendDueOn!: string;

  @Column({
    name: 'sent_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  sentAt!: Date | null;

  @Column({ name: 'signature_due_on', type: 'date', nullable: true })
  signatureDueOn!: string | null;

  @Column({
    name: 'signed_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  signedAt!: Date | null;

  /** A change the client asked for and Limeira has not answered yet. */
  @Column({ name: 'change_request', type: 'jsonb', nullable: true })
  changeRequest!: ChangeRequest | null;

  @Column({ type: 'text' })
  mode!: ContractMode;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', precision: 3 })
  createdAt!: Date;

  @VersionColumn()
  version!: number;
}
