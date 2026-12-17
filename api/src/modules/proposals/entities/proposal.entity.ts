import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import type { JsonValue } from '@common';
import type { Plan, ProposalStatus } from '@domain';

/** Price per square metre in cents, for each plan. Keys are the plan names. */
export interface PricePerM2 {
  Lite: number;
  Full: number;
  Ultra: number;
}

export interface DoNotPester {
  at: string;
  by: string;
}

export interface ContractingCancelled {
  at: string;
  by: string;
  reason: string;
}

@Entity('proposals')
export class ProposalEntity {
  /** `PROP-2026-0032`. */
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'client_id', type: 'text' })
  clientId!: string;

  @Column({ name: 'request_id', type: 'text', nullable: true })
  requestId!: string | null;

  @Column({ type: 'text' })
  worksite!: string;

  @Column({ type: 'text' })
  location!: string;

  /** Area in hundredths of a square metre: integer arithmetic only (spec ADR-09). */
  @Column({ name: 'area_hundredths', type: 'integer' })
  areaHundredths!: number;

  @Column({ name: 'issued_on', type: 'date' })
  issuedOn!: string;

  @Column({ name: 'validity_days', type: 'integer' })
  validityDays!: number;

  @Column({ name: 'default_plan', type: 'text' })
  defaultPlan!: Plan;

  @Column({ name: 'price_per_m2_cents', type: 'jsonb' })
  pricePerM2Cents!: PricePerM2;

  /** 0 is the original issue; R01, R02… increment it. */
  @Column({ type: 'integer' })
  revision!: number;

  @Column({ type: 'text' })
  status!: ProposalStatus;

  @Column({ type: 'text', nullable: true })
  plan!: Plan | null;

  @Column({
    name: 'approved_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  approvedAt!: Date | null;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedBy!: string | null;

  @Column({ name: 'approval_notes', type: 'text', nullable: true })
  approvalNotes!: string | null;

  @Column({ name: 'adjustments_reason', type: 'text', nullable: true })
  adjustmentsReason!: string | null;

  @Column({
    name: 'adjustments_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  adjustmentsAt!: Date | null;

  @Column({ name: 'adjustments_by', type: 'uuid', nullable: true })
  adjustmentsBy!: string | null;

  /** Day by which Limeira owes a revised proposal after the client asked for adjustments. */
  @Column({ name: 'new_version_due', type: 'date', nullable: true })
  newVersionDue!: string | null;

  @Column({ name: 'do_not_pester', type: 'jsonb', nullable: true })
  doNotPester!: DoNotPester | null;

  @Column({ name: 'contracting_cancelled', type: 'jsonb', nullable: true })
  contractingCancelled!: ContractingCancelled | null;

  /** Set when the project starts (phase 3). */
  @Column({ name: 'project_id', type: 'text', nullable: true })
  projectId!: string | null;

  /** The proposal as its own HTML page, served isolated (spec RN-DOC-04). */
  @Column({ name: 'html_file_id', type: 'uuid', nullable: true })
  htmlFileId!: string | null;

  @Column({ type: 'jsonb' })
  content!: { [key: string]: JsonValue };

  @Column({ type: 'text', nullable: true })
  message!: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz', precision: 3 })
  updatedAt!: Date;

  @VersionColumn()
  version!: number;
}
