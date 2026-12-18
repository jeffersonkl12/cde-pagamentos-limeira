import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Second factor (spec SEG-16): the encrypted TOTP secret, recovery codes,
 * the short-lived challenge between password and code, and the flag of a
 * session that may only set the second factor up.
 */
export class Mfa1797000000009 implements MigrationInterface {
  name = 'Mfa1797000000009';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN mfa_grace_until timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE sessions ADD COLUMN setup_only boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE TABLE user_mfa (
         user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
         secret_enc text NOT NULL,
         confirmed_at timestamptz,
         last_step bigint NOT NULL DEFAULT 0,
         created_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    await queryRunner.query(
      `CREATE TABLE mfa_recovery_codes (
         user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         code_hash text NOT NULL,
         used_at timestamptz,
         PRIMARY KEY (user_id, code_hash)
       )`,
    );
    await queryRunner.query(
      `CREATE TABLE mfa_challenges (
         id text PRIMARY KEY,
         user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         expires_at timestamptz NOT NULL,
         created_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX mfa_challenges_expires_idx ON mfa_challenges (expires_at)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE mfa_challenges');
    await queryRunner.query('DROP TABLE mfa_recovery_codes');
    await queryRunner.query('DROP TABLE user_mfa');
    await queryRunner.query('ALTER TABLE sessions DROP COLUMN setup_only');
    await queryRunner.query('ALTER TABLE users DROP COLUMN mfa_grace_until');
  }
}
