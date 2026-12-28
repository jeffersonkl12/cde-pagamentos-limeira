import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Files sent along with a proposal request. A request has no project or proposal
 * yet, so these files carry only the client and, once linked, the request.
 */
export class RequestAttachments1797000000010 implements MigrationInterface {
  name = 'RequestAttachments1797000000010';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE files DROP CONSTRAINT files_purpose_check`,
    );
    await queryRunner.query(
      `ALTER TABLE files ADD CONSTRAINT files_purpose_check
         CHECK (purpose IN ('model', 'sheet', 'document', 'receipt', 'contract', 'proposal_html', 'thumbnail', 'bcf',
           'request_attachment'))`,
    );
  }

  // Fails while a request attachment exists: linked files are never deleted.
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE files DROP CONSTRAINT files_purpose_check`,
    );
    await queryRunner.query(
      `ALTER TABLE files ADD CONSTRAINT files_purpose_check
         CHECK (purpose IN ('model', 'sheet', 'document', 'receipt', 'contract', 'proposal_html', 'thumbnail', 'bcf'))`,
    );
  }
}
