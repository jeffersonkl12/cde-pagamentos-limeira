import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The author of a discipline may be a designer, who has no account (spec 5.1,
 * `usuario_id` or `projetista_id`). Exactly one of the two is set.
 */
export class ResponsibleDesigners1797000000011 implements MigrationInterface {
  name = 'ResponsibleDesigners1797000000011';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE project_responsibles
         ADD COLUMN designer_id uuid REFERENCES designers (id),
         ALTER COLUMN user_id DROP NOT NULL,
         ADD CONSTRAINT project_responsibles_author_check CHECK (num_nonnulls(user_id, designer_id) = 1)`,
    );
  }

  // Fails while a designer is responsible for a discipline: the link has nowhere else to go.
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE project_responsibles
         DROP CONSTRAINT project_responsibles_author_check,
         ALTER COLUMN user_id SET NOT NULL,
         DROP COLUMN designer_id`,
    );
  }
}
