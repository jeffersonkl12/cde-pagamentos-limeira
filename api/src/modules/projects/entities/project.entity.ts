import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { bigintTransformer } from '@database';
import type { Plan } from '@domain';

export interface ProjectCancellation {
  at: string;
  by: string;
  byName: string;
  reason: string;
}

export interface ProjectArchive {
  at: string;
  reason: 'deadline' | 'downloads' | 'cancelled';
  by: string;
}

/** A project, created when the contracting starts it (spec RN-CTR-10). Its code is 3 to 6 digits. */
@Entity('projects')
export class ProjectEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'client_id', type: 'text' })
  clientId!: string;

  @Column({ name: 'proposal_id', type: 'text' })
  proposalId!: string;

  @Column({ type: 'text' })
  worksite!: string;

  @Column({ type: 'text' })
  location!: string;

  @Column({ type: 'text' })
  plan!: Plan;

  @Column({ name: 'area_hundredths', type: 'integer' })
  areaHundredths!: number;

  @Column({
    name: 'value_cents',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  valueCents!: number;

  @Column({ name: 'start_on', type: 'date' })
  startOn!: string;

  @Column({ type: 'integer' })
  weeks!: number;

  @Column({ name: 'coord_limeira_id', type: 'uuid' })
  coordLimeiraId!: string;

  @Column({ type: 'jsonb', nullable: true })
  cancelled!: ProjectCancellation | null;

  @Column({ type: 'jsonb', nullable: true })
  archived!: ProjectArchive | null;

  /** Set by the server when the final delivery is complete (spec RN-ARQ-01). */
  @Column({
    name: 'full_delivery_at',
    type: 'timestamptz',
    precision: 3,
    nullable: true,
  })
  fullDeliveryAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz', precision: 3 })
  updatedAt!: Date;

  @VersionColumn()
  version!: number;
}
