import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer } from '@database';

/** A charge issued for an installment: `COB-2026-0007` (spec 5.2 `cobrancas`). */
@Entity('charges')
export class ChargeEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'proposal_id', type: 'text' })
  proposalId!: string;

  @Column({ name: 'installment_n', type: 'integer' })
  installmentN!: number;

  @Column({
    name: 'value_cents',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  valueCents!: number;

  @Column({ name: 'issued_at', type: 'timestamptz', precision: 3 })
  issuedAt!: Date;

  @Column({ name: 'due_on', type: 'date' })
  dueOn!: string;

  @Column({ type: 'text', nullable: true })
  pix!: string | null;

  @Column({ type: 'text', nullable: true })
  boleto!: string | null;

  @Column({ name: 'provider_ref', type: 'text', nullable: true })
  providerRef!: string | null;

  @Column({ name: 'replaces_id', type: 'text', nullable: true })
  replacesId!: string | null;

  @Column({
    name: 'cancelled_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  cancelledAt!: Date | null;
}
