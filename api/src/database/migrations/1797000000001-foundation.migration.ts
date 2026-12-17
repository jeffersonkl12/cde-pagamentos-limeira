import type { MigrationInterface, QueryRunner } from 'typeorm';
import { makeAppendOnly, revokeFromOtherRoles } from '../append-only';

/**
 * Foundation: case-insensitive text, atomic sequences, the append-only audit
 * log (spec 5.2 `eventos`, `sequencias`; ADR-12) and the shared trigger
 * function that protects append-only tables.
 */
export class Foundation1797000000001 implements MigrationInterface {
  name = 'Foundation1797000000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS citext');

    await queryRunner.query(
      `CREATE FUNCTION forbid_modification() RETURNS trigger
       LANGUAGE plpgsql AS $$
       BEGIN
         RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME
           USING ERRCODE = 'integrity_constraint_violation';
       END $$`,
    );

    // The migrations bookkeeping table is not the application's business.
    await revokeFromOtherRoles(queryRunner, 'migrations', 'ALL');

    await queryRunner.query(
      `CREATE TABLE sequences (
         name text NOT NULL,
         year integer NOT NULL,
         last_value bigint NOT NULL DEFAULT 0,
         PRIMARY KEY (name, year)
       )`,
    );
    // Atomic increment: the row lock taken by the upsert serialises concurrent callers.
    await queryRunner.query(
      `CREATE FUNCTION next_sequence(p_name text, p_year integer) RETURNS bigint
       LANGUAGE sql AS $$
         INSERT INTO sequences (name, year, last_value) VALUES (p_name, p_year, 1)
         ON CONFLICT (name, year) DO UPDATE SET last_value = sequences.last_value + 1
         RETURNING last_value
       $$`,
    );

    await queryRunner.query(
      `CREATE TABLE events (
         id bigserial PRIMARY KEY,
         occurred_at timestamptz NOT NULL DEFAULT now(),
         user_id uuid,
         type text NOT NULL,
         entity text,
         entity_id text,
         client_id text,
         summary text NOT NULL,
         details jsonb NOT NULL DEFAULT '{}'::jsonb,
         ip inet,
         request_id text
       )`,
    );
    await queryRunner.query(
      'CREATE INDEX events_occurred_at_idx ON events (occurred_at)',
    );
    await queryRunner.query('CREATE INDEX events_type_idx ON events (type)');
    await queryRunner.query(
      'CREATE INDEX events_client_id_idx ON events (client_id)',
    );
    await makeAppendOnly(queryRunner, 'events');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE events');
    await queryRunner.query('DROP FUNCTION next_sequence(text, integer)');
    await queryRunner.query('DROP TABLE sequences');
    await queryRunner.query('DROP FUNCTION forbid_modification()');
  }
}
