import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer } from '@database';

/** One of the three installments of a contract; the amounts are frozen with the contract (spec RN-FIN-08). */
@Entity('installments')
export class InstallmentEntity {
  @PrimaryColumn({ name: 'proposal_id', type: 'text' })
  proposalId!: string;

  @PrimaryColumn({ type: 'integer' })
  n!: number;

  @Column({ type: 'integer' })
  percentage!: number;

  @Column({
    name: 'value_cents',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  valueCents!: number;

  @Column({
    name: 'released_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  releasedAt!: Date | null;

  @Column({
    name: 'paid_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  paidAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  method!: string | null;
}
