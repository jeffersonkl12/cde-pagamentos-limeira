import type { MigrationInterface, QueryRunner } from 'typeorm';
import { makeAppendOnly } from '../append-only';

/**
 * Notices (the bell), their read marks, the reminders already sent and the
 * dead-letter mark of the outbox (spec 9.3, 9.5, section 10). Notices are
 * written once and never changed; who read what lives in its own table.
 */
export class Notifications1797000000007 implements MigrationInterface {
  name = 'Notifications1797000000007';

  async up(queryRunner: QueryRunner): Promise<void> {
    // A message that used every attempt waits here for an operator instead of being retried forever.
    await queryRunner.query(
      `ALTER TABLE outbox ADD COLUMN dead_at timestamptz`,
    );
    await queryRunner.query(`DROP INDEX outbox_pending_idx`);
    await queryRunner.query(
      `CREATE INDEX outbox_pending_idx ON outbox (available_at) WHERE processed_at IS NULL AND dead_at IS NULL`,
    );

    await queryRunner.query(
      `CREATE TABLE notices (
         id bigserial PRIMARY KEY,
         side text NOT NULL CHECK (side IN ('client', 'limeira')),
         client_id text REFERENCES clients (id),
         project_id text REFERENCES projects (id),
         event text NOT NULL,
         params jsonb NOT NULL DEFAULT '{}'::jsonb,
         roles text[] NOT NULL DEFAULT '{}',
         user_id uuid REFERENCES users (id),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         CHECK ((side = 'client') = (client_id IS NOT NULL)),
         CHECK (cardinality(roles) > 0 OR user_id IS NOT NULL)
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX notices_client_idx ON notices (client_id, id DESC) WHERE side = 'client'`,
    );
    await queryRunner.query(
      `CREATE INDEX notices_limeira_idx ON notices (id DESC) WHERE side = 'limeira'`,
    );
    await makeAppendOnly(queryRunner, 'notices');

    await queryRunner.query(
      `CREATE TABLE notices_read (
         notice_id bigint NOT NULL REFERENCES notices (id),
         user_id uuid NOT NULL REFERENCES users (id),
         read_at timestamptz(3) NOT NULL DEFAULT now(),
         PRIMARY KEY (notice_id, user_id)
       )`,
    );
    await makeAppendOnly(queryRunner, 'notices_read');

    // Each reminder is sent once: the key names the deadline and the moment (spec RN-PRZ-05).
    await queryRunner.query(
      `CREATE TABLE reminders_sent (
         scope text NOT NULL,
         key text NOT NULL,
         sent_at timestamptz(3) NOT NULL DEFAULT now(),
         PRIMARY KEY (scope, key)
       )`,
    );
    await makeAppendOnly(queryRunner, 'reminders_sent');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE reminders_sent');
    await queryRunner.query('DROP TABLE notices_read');
    await queryRunner.query('DROP TABLE notices');
    await queryRunner.query(`DROP INDEX outbox_pending_idx`);
    await queryRunner.query(
      `CREATE INDEX outbox_pending_idx ON outbox (available_at) WHERE processed_at IS NULL`,
    );
    await queryRunner.query('ALTER TABLE outbox DROP COLUMN dead_at');
  }
}
