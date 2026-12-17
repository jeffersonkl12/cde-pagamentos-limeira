import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

@Entity('clients')
export class ClientEntity {
  /** Business id, `CLI-000001` style, from the `client` sequence. */
  @PrimaryColumn({ type: 'text' })
  id!: string;

  /** 14 alphanumeric characters, no mask. Immutable (a trigger enforces it). */
  @Column({ type: 'text' })
  cnpj!: string;

  @Column({ name: 'legal_name', type: 'text' })
  legalName!: string;

  @Column({ name: 'trade_name', type: 'text' })
  tradeName!: string;

  @Column({ type: 'text', nullable: true })
  city!: string | null;

  @Column({ name: 'email_domain', type: 'citext' })
  emailDomain!: string;

  /** Calendar date (America/Sao_Paulo) the client was registered. */
  @Column({ type: 'date' })
  since!: string;

  @Column({ type: 'boolean' })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @VersionColumn()
  version!: number;
}
