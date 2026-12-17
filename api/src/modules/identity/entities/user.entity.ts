import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import type { Role, Side } from '@domain';

/** What a person wants to be told about (spec RF-CAD-04). A missing key means "not set yet". */
export interface NotificationPreferences {
  email?: boolean;
  whats?: boolean;
  pend?: boolean;
  rev?: boolean;
  resp?: boolean;
}

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  side!: Side;

  @Column({ name: 'client_id', type: 'text', nullable: true })
  clientId!: string | null;

  @Column({ type: 'text' })
  name!: string;

  @Column({ type: 'citext' })
  email!: string;

  @Column({ type: 'text', nullable: true })
  phone!: string | null;

  @Column({ type: 'text' })
  role!: Role;

  @Column({ type: 'boolean' })
  active!: boolean;

  @Column({ name: 'can_add_people', type: 'boolean' })
  canAddPeople!: boolean;

  @Column({ name: 'professional_registration', type: 'text', nullable: true })
  professionalRegistration!: string | null;

  @Column({ name: 'notification_preferences', type: 'jsonb' })
  notificationPreferences!: NotificationPreferences;

  @Column({ name: 'password_hash', type: 'text', nullable: true })
  passwordHash!: string | null;

  @Column({ name: 'invitation_hash', type: 'text', nullable: true })
  invitationHash!: string | null;

  @Column({
    name: 'invitation_expires_at',
    type: 'timestamptz',
    nullable: true,
  })
  invitationExpiresAt!: Date | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  /** Incremented by TypeORM on every update; clients echo it in `If-Match` (spec 8.2). */
  @VersionColumn()
  version!: number;
}
