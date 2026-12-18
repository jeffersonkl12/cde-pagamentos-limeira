import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * IFC on the server (spec phase 7): the technical content of a note and where
 * it came from (BCF import), thumbnails and BCF files as file purposes, and
 * the queue of IFC to `.frag` conversions.
 */
export class Ifc1797000000008 implements MigrationInterface {
  name = 'Ifc1797000000008';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE notes ADD COLUMN origin jsonb`);
    await queryRunner.query(
      `ALTER TABLE files DROP CONSTRAINT files_purpose_check`,
    );
    await queryRunner.query(
      `ALTER TABLE files ADD CONSTRAINT files_purpose_check
         CHECK (purpose IN ('model', 'sheet', 'document', 'receipt', 'contract', 'proposal_html', 'thumbnail', 'bcf'))`,
    );
    await queryRunner.query(
      `CREATE TABLE model_conversions (
         file_id uuid PRIMARY KEY REFERENCES files (id),
         status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'done', 'failed')),
         attempts integer NOT NULL DEFAULT 0,
         available_at timestamptz(3) NOT NULL DEFAULT now(),
         started_at timestamptz(3),
         finished_at timestamptz(3),
         last_error text,
         frag_key text UNIQUE,
         frag_size bigint,
         frag_sha256 text CHECK (frag_sha256 ~ '^[0-9a-f]{64}$'),
         CHECK ((status = 'done') = (frag_key IS NOT NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX model_conversions_queue_idx ON model_conversions (available_at) WHERE status IN ('pending', 'running')`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE model_conversions');
    await queryRunner.query(
      `ALTER TABLE files DROP CONSTRAINT files_purpose_check`,
    );
    await queryRunner.query(
      `ALTER TABLE files ADD CONSTRAINT files_purpose_check
         CHECK (purpose IN ('model', 'sheet', 'document', 'receipt', 'contract', 'proposal_html'))`,
    );
    await queryRunner.query('ALTER TABLE notes DROP COLUMN origin');
  }
}
