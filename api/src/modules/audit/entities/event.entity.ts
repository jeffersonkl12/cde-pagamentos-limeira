import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { JsonValue } from '@common';

/** Row of the append-only audit log (spec 5.2 `eventos`). Never updated or deleted. */
@Entity({ name: 'events' })
export class EventEntity {
  /** `bigint` comes back from the driver as text, so ids stay exact. */
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({
    name: 'occurred_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  occurredAt!: Date;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId!: string | null;

  @Column({ type: 'text' })
  type!: string;

  @Column({ type: 'text', nullable: true })
  entity!: string | null;

  @Column({ name: 'entity_id', type: 'text', nullable: true })
  entityId!: string | null;

  @Column({ name: 'client_id', type: 'text', nullable: true })
  clientId!: string | null;

  @Column({ type: 'text' })
  summary!: string;

  @Column({ type: 'jsonb' })
  details!: { [key: string]: JsonValue };

  @Column({ type: 'inet', nullable: true })
  ip!: string | null;

  @Column({ name: 'request_id', type: 'text', nullable: true })
  requestId!: string | null;
}
