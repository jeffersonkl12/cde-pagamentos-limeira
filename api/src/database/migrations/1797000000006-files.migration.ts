import type { MigrationInterface, QueryRunner } from 'typeorm';
import { makeAppendOnly, revokeFromOtherRoles } from '../append-only';

/**
 * Files, project documents, the links from the other tables to files and the
 * project queries (spec 5.2 "Arquivos", "Projetos"). A file is never
 * overwritten and its content columns never change; only its link and scan
 * state do (spec RN-DOC-10).
 */
export class Files1797000000006 implements MigrationInterface {
  name = 'Files1797000000006';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE files (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         name text NOT NULL CHECK (length(name) BETWEEN 1 AND 150 AND name !~ '["<>\`]'),
         mime text NOT NULL,
         size bigint NOT NULL CHECK (size >= 0),
         sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
         purpose text NOT NULL CHECK (purpose IN ('model', 'sheet', 'document', 'receipt', 'contract', 'proposal_html')),
         client_id text NOT NULL REFERENCES clients (id),
         project_id text REFERENCES projects (id),
         proposal_id text REFERENCES proposals (id),
         link_type text,
         link_id text,
         label text,
         version integer,
         uploaded_by uuid NOT NULL REFERENCES users (id),
         uploaded_at timestamptz(3) NOT NULL DEFAULT now(),
         linked_at timestamptz(3),
         storage_key text NOT NULL UNIQUE,
         status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'linked', 'orphan')),
         scan_status text NOT NULL DEFAULT 'not_required' CHECK (scan_status IN ('not_required', 'pending', 'clean', 'infected')),
         CHECK (project_id IS NULL OR proposal_id IS NULL),
         CHECK ((status = 'linked') = (linked_at IS NOT NULL)),
         CHECK ((status = 'linked') = (link_type IS NOT NULL AND version IS NOT NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX files_project_idx ON files (project_id) WHERE project_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX files_proposal_idx ON files (proposal_id) WHERE proposal_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX files_link_idx ON files (link_type, link_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX files_pending_idx ON files (uploaded_at) WHERE status = 'pending'`,
    );
    // The same name in the same project or proposal is a new version, never an overwrite (spec RN-DOC-10).
    await queryRunner.query(
      `CREATE UNIQUE INDEX files_project_version_idx ON files (project_id, name, version)
         WHERE status = 'linked' AND project_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX files_proposal_version_idx ON files (proposal_id, name, version)
         WHERE status = 'linked' AND proposal_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE FUNCTION files_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE keep text[] := ARRAY['status', 'link_type', 'link_id', 'label', 'version', 'linked_at', 'scan_status'];
       BEGIN
         IF TG_OP = 'DELETE' THEN
           IF OLD.status = 'linked' THEN
             RAISE EXCEPTION 'a linked file cannot be deleted' USING ERRCODE = 'check_violation';
           END IF;
           RETURN OLD;
         END IF;
         IF (to_jsonb(NEW) - keep) IS DISTINCT FROM (to_jsonb(OLD) - keep) THEN
           RAISE EXCEPTION 'the content of a file cannot be changed' USING ERRCODE = 'check_violation';
         END IF;
         IF OLD.status = 'linked' AND (NEW.status <> 'linked' OR NEW.link_type IS DISTINCT FROM OLD.link_type
              OR NEW.link_id IS DISTINCT FROM OLD.link_id OR NEW.version IS DISTINCT FROM OLD.version) THEN
           RAISE EXCEPTION 'a linked file stays linked to the same thing' USING ERRCODE = 'check_violation';
         END IF;
         IF OLD.status = 'orphan' AND NEW.status <> 'orphan' THEN
           RAISE EXCEPTION 'an orphan file cannot be linked' USING ERRCODE = 'check_violation';
         END IF;
         IF OLD.scan_status = 'infected' AND NEW.scan_status <> 'infected' THEN
           RAISE EXCEPTION 'an infected file stays infected' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER files_guard BEFORE UPDATE OR DELETE ON files
         FOR EACH ROW EXECUTE FUNCTION files_guard()`,
    );
    await revokeFromOtherRoles(queryRunner, 'files', 'TRUNCATE');

    // The tables that already kept a file id now point at the files table.
    await queryRunner.query(
      `ALTER TABLE proposals ADD CONSTRAINT proposals_html_file_fkey FOREIGN KEY (html_file_id) REFERENCES files (id)`,
    );
    await queryRunner.query(
      `ALTER TABLE contract_versions ADD CONSTRAINT contract_versions_file_fkey FOREIGN KEY (file_id) REFERENCES files (id)`,
    );
    await queryRunner.query(
      `ALTER TABLE payment_receipts ADD CONSTRAINT payment_receipts_file_fkey FOREIGN KEY (file_id) REFERENCES files (id)`,
    );
    await queryRunner.query(
      `ALTER TABLE sheets ADD CONSTRAINT sheets_file_fkey FOREIGN KEY (file_id) REFERENCES files (id)`,
    );

    await queryRunner.query(
      `CREATE TABLE model_revision_files (
         revision_id uuid NOT NULL REFERENCES model_revisions (id),
         file_id uuid NOT NULL REFERENCES files (id),
         discipline text CHECK (discipline IN ('ARQ', 'EST', 'HID', 'ELE')),
         PRIMARY KEY (revision_id, file_id)
       )`,
    );
    await makeAppendOnly(queryRunner, 'model_revision_files');

    await queryRunner.query(
      `CREATE TABLE documents (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         project_id text NOT NULL REFERENCES projects (id),
         doc_group text NOT NULL CHECK (doc_group IN ('preliminary', 'complementary')),
         category text CHECK (category IN ('information_management', 'calculation_reports', 'descriptive_memorials',
           'material_lists', 'technical_specifications', 'technical_responsibility', 'reports', 'user_manual')),
         code text NOT NULL,
         name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200 AND name !~ '["<>\`]'),
         rev integer NOT NULL DEFAULT 1 CHECK (rev >= 1),
         side text NOT NULL CHECK (side IN ('limeira', 'client')),
         pending boolean NOT NULL,
         delivered_on date,
         author_id uuid REFERENCES users (id),
         author_name text,
         author_registration text,
         review text NOT NULL DEFAULT 'none' CHECK (review IN ('none', 'pending', 'approved', 'returned')),
         review_due_on date,
         reviewed_at timestamptz(3),
         reviewed_by uuid REFERENCES users (id),
         return_reason text,
         created_by uuid NOT NULL REFERENCES users (id),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         UNIQUE (project_id, code, rev),
         CHECK ((doc_group = 'complementary') = (category IS NOT NULL)),
         CHECK (pending = (delivered_on IS NULL)),
         CHECK ((side = 'client') = (review <> 'none')),
         CHECK ((review = 'returned') = (return_reason IS NOT NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX documents_project_idx ON documents (project_id, code, rev)`,
    );
    await queryRunner.query(
      `CREATE TABLE document_files (
         document_id uuid NOT NULL REFERENCES documents (id),
         file_id uuid NOT NULL REFERENCES files (id),
         PRIMARY KEY (document_id, file_id)
       )`,
    );
    await makeAppendOnly(queryRunner, 'document_files');
    // What identifies a document never changes; delivery and review do (spec RN-DOC-10, RN-APR-09).
    await queryRunner.query(
      `CREATE FUNCTION documents_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE keep text[] := ARRAY['pending', 'delivered_on', 'author_id', 'author_name', 'author_registration',
         'review', 'review_due_on', 'reviewed_at', 'reviewed_by', 'return_reason'];
       BEGIN
         IF (to_jsonb(NEW) - keep) IS DISTINCT FROM (to_jsonb(OLD) - keep) THEN
           RAISE EXCEPTION 'the identity of a document cannot be changed' USING ERRCODE = 'check_violation';
         END IF;
         IF OLD.pending = false AND NEW.pending = true THEN
           RAISE EXCEPTION 'a delivered document cannot become pending again' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER documents_guard BEFORE UPDATE ON documents
         FOR EACH ROW EXECUTE FUNCTION documents_guard()`,
    );
    await revokeFromOtherRoles(queryRunner, 'documents', 'DELETE, TRUNCATE');

    // What each person opened and downloaded of a project (spec RN-DOC-03).
    await queryRunner.query(
      `CREATE TABLE project_queries (
         project_id text NOT NULL REFERENCES projects (id),
         kind text NOT NULL CHECK (kind IN ('access', 'opened', 'downloaded')),
         key text NOT NULL CHECK (length(key) BETWEEN 1 AND 120 AND key !~ '["<>\`]'),
         user_id uuid NOT NULL REFERENCES users (id),
         at timestamptz(3) NOT NULL DEFAULT now(),
         PRIMARY KEY (project_id, kind, key, user_id)
       )`,
    );
    await makeAppendOnly(queryRunner, 'project_queries');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'project_queries',
      'document_files',
      'documents',
      'model_revision_files',
    ]) {
      await queryRunner.query(`DROP TABLE ${table}`);
    }
    await queryRunner.query(
      `ALTER TABLE sheets DROP CONSTRAINT sheets_file_fkey`,
    );
    await queryRunner.query(
      `ALTER TABLE payment_receipts DROP CONSTRAINT payment_receipts_file_fkey`,
    );
    await queryRunner.query(
      `ALTER TABLE contract_versions DROP CONSTRAINT contract_versions_file_fkey`,
    );
    await queryRunner.query(
      `ALTER TABLE proposals DROP CONSTRAINT proposals_html_file_fkey`,
    );
    await queryRunner.query('DROP TABLE files');
    await queryRunner.query('DROP FUNCTION documents_guard()');
    await queryRunner.query('DROP FUNCTION files_guard()');
  }
}
