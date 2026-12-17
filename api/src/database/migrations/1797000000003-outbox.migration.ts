import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The outbox (spec ADR-12): e-mails and webhooks are written in the same
 * transaction as the change that causes them and delivered later by a job.
 * Also ties audit events to users now that the `users` table exists.
 */
export class Outbox1797000000003 implements MigrationInterface {
  name = 'Outbox1797000000003';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE outbox (
         id bigserial PRIMARY KEY,
         kind text NOT NULL,
         payload jsonb NOT NULL,
         created_at timestamptz NOT NULL DEFAULT now(),
         available_at timestamptz NOT NULL DEFAULT now(),
         attempts integer NOT NULL DEFAULT 0,
         processed_at timestamptz,
         last_error text
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX outbox_pending_idx ON outbox (available_at) WHERE processed_at IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE events ADD CONSTRAINT events_user_id_fkey
         FOREIGN KEY (user_id) REFERENCES users (id)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE events DROP CONSTRAINT events_user_id_fkey',
    );
    await queryRunner.query('DROP TABLE outbox');
  }
}
