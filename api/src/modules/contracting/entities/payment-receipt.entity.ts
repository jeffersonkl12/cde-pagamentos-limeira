import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type ReceiptStatus = 'sent' | 'confirmed' | 'returned';

@Entity('payment_receipts')
export class PaymentReceiptEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'proposal_id', type: 'text' })
  proposalId!: string;

  @Column({ name: 'installment_n', type: 'integer' })
  installmentN!: number;

  /** The uploaded file; files arrive in a later phase. */
  @Column({ name: 'file_id', type: 'uuid', nullable: true })
  fileId!: string | null;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @Column({ name: 'submitted_by', type: 'uuid' })
  submittedBy!: string;

  @CreateDateColumn({ name: 'submitted_at', type: 'timestamptz', precision: 3 })
  submittedAt!: Date;

  @Column({ type: 'text' })
  status!: ReceiptStatus;

  @Column({
    name: 'decided_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  decidedAt!: Date | null;

  @Column({ name: 'decided_by', type: 'uuid', nullable: true })
  decidedBy!: string | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;
}
