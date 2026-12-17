import type { MigrationInterface, QueryRunner } from 'typeorm';
import { makeAppendOnly, revokeFromOtherRoles } from '../append-only';

/**
 * Projects, schedule, stages, replannings, model revisions, sheet sets and
 * notes (spec 5.2 "Projetos"). Timestamps keep millisecond precision.
 */
export class Projects1797000000005 implements MigrationInterface {
  name = 'Projects1797000000005';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE projects (
         id text PRIMARY KEY CHECK (id ~ '^[0-9]{3,6}$'),
         client_id text NOT NULL REFERENCES clients (id),
         proposal_id text NOT NULL UNIQUE,
         worksite text NOT NULL,
         location text NOT NULL,
         plan text NOT NULL CHECK (plan IN ('Lite', 'Full', 'Ultra')),
         area_hundredths integer NOT NULL CHECK (area_hundredths > 0),
         value_cents bigint NOT NULL CHECK (value_cents > 0),
         start_on date NOT NULL,
         weeks integer NOT NULL CHECK (weeks BETWEEN 4 AND 104),
         coord_limeira_id uuid NOT NULL REFERENCES users (id),
         cancelled jsonb,
         archived jsonb,
         full_delivery_at timestamptz(3),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         updated_at timestamptz(3) NOT NULL DEFAULT now(),
         version integer NOT NULL DEFAULT 1,
         UNIQUE (id, client_id),
         FOREIGN KEY (proposal_id, client_id) REFERENCES proposals (id, client_id),
         CHECK (cancelled IS NULL OR archived IS NOT NULL)
       )`,
    );
    await queryRunner.query(
      `ALTER TABLE proposals ADD CONSTRAINT proposals_project_fkey FOREIGN KEY (project_id) REFERENCES projects (id)`,
    );
    await queryRunner.query(
      `CREATE INDEX projects_client_idx ON projects (client_id, created_at DESC, id DESC)`,
    );
    // The Limeira coordinator is an active master or staff person, never a designer (spec RN-CAD-05).
    await queryRunner.query(
      `CREATE FUNCTION projects_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE person record;
       BEGIN
         SELECT side, role, active INTO person FROM users WHERE id = NEW.coord_limeira_id;
         IF person.side IS DISTINCT FROM 'limeira' OR person.role NOT IN ('master', 'staff') OR NOT person.active THEN
           RAISE EXCEPTION 'the Limeira coordinator must be an active master or staff person'
             USING ERRCODE = 'check_violation';
         END IF;
         IF TG_OP = 'UPDATE' AND (NEW.client_id <> OLD.client_id OR NEW.proposal_id <> OLD.proposal_id OR NEW.value_cents <> OLD.value_cents) THEN
           RAISE EXCEPTION 'client, proposal and value of a project never change' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER projects_guard BEFORE INSERT OR UPDATE ON projects
         FOR EACH ROW EXECUTE FUNCTION projects_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE project_assignments (
         project_id text NOT NULL REFERENCES projects (id),
         user_id uuid NOT NULL REFERENCES users (id),
         role text NOT NULL CHECK (role IN ('coord', 'ver')),
         PRIMARY KEY (project_id, user_id)
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX project_assignments_coord_idx ON project_assignments (project_id) WHERE role = 'coord'`,
    );
    // A client coordinator is an active master or staff person of the project's own client (spec RN-CAD-06).
    await queryRunner.query(
      `CREATE FUNCTION project_assignments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE person record; owner text;
       BEGIN
         SELECT side, role, active, client_id INTO person FROM users WHERE id = NEW.user_id;
         SELECT client_id INTO owner FROM projects WHERE id = NEW.project_id;
         IF person.side IS DISTINCT FROM 'client' OR person.client_id IS DISTINCT FROM owner OR NOT person.active THEN
           RAISE EXCEPTION 'only active people of the project client can be assigned' USING ERRCODE = 'check_violation';
         END IF;
         IF NEW.role = 'coord' AND person.role NOT IN ('master', 'staff') THEN
           RAISE EXCEPTION 'the client coordinator must be a master or staff person' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER project_assignments_guard BEFORE INSERT OR UPDATE ON project_assignments
         FOR EACH ROW EXECUTE FUNCTION project_assignments_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE project_responsibles (
         project_id text NOT NULL REFERENCES projects (id),
         discipline text NOT NULL CHECK (discipline IN ('ARQ', 'EST', 'HID', 'ELE')),
         user_id uuid NOT NULL REFERENCES users (id),
         name text NOT NULL,
         registration text,
         PRIMARY KEY (project_id, discipline)
       )`,
    );

    await queryRunner.query(
      `CREATE TABLE project_stages (
         project_id text NOT NULL REFERENCES projects (id),
         ord integer NOT NULL CHECK (ord BETWEEN 1 AND 5),
         phase text NOT NULL CHECK (phase IN ('preliminary', 'conceptual', 'basic', 'executive', 'delivery')),
         start_on date NOT NULL,
         end_on date NOT NULL,
         real_start_on date,
         real_end_on date,
         PRIMARY KEY (project_id, ord),
         UNIQUE (project_id, phase),
         CHECK (end_on >= start_on)
       )`,
    );
    // Planned dates change only through an approved replanning (spec RN-PRJ-02).
    await queryRunner.query(
      `CREATE FUNCTION project_stages_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF (NEW.start_on <> OLD.start_on OR NEW.end_on <> OLD.end_on)
            AND coalesce(current_setting('cde.replanning', true), '') <> 'on' THEN
           RAISE EXCEPTION 'planned dates change only by an approved replanning' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER project_stages_guard BEFORE UPDATE ON project_stages
         FOR EACH ROW EXECUTE FUNCTION project_stages_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE project_phases (
         project_id text NOT NULL REFERENCES projects (id),
         phase text NOT NULL CHECK (phase IN ('preliminary', 'conceptual', 'basic', 'executive')),
         approved_at timestamptz(3),
         approved_by uuid REFERENCES users (id),
         approval_due_on date,
         response_action text CHECK (response_action IN ('approve', 'refuse')),
         response_notes text,
         response_at timestamptz(3),
         response_by uuid REFERENCES users (id),
         PRIMARY KEY (project_id, phase)
       )`,
    );
    // An approval is never undone (spec RN-APR-04).
    await queryRunner.query(
      `CREATE FUNCTION project_phases_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF OLD.approved_at IS NOT NULL THEN
           RAISE EXCEPTION 'an approved phase is immutable' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER project_phases_guard BEFORE UPDATE ON project_phases
         FOR EACH ROW EXECUTE FUNCTION project_phases_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE project_log (
         id bigserial PRIMARY KEY,
         project_id text NOT NULL REFERENCES projects (id),
         at timestamptz(3) NOT NULL DEFAULT now(),
         side text NOT NULL CHECK (side IN ('limeira', 'client', 'system')),
         user_id uuid REFERENCES users (id),
         who text NOT NULL,
         kind text NOT NULL,
         text text NOT NULL
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX project_log_idx ON project_log (project_id, id DESC)`,
    );
    await makeAppendOnly(queryRunner, 'project_log');

    await queryRunner.query(
      `CREATE TABLE replannings (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         project_id text NOT NULL REFERENCES projects (id),
         status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'refused')),
         proposed_by uuid NOT NULL REFERENCES users (id),
         proposed_at timestamptz(3) NOT NULL DEFAULT now(),
         reason text NOT NULL,
         stages jsonb NOT NULL,
         decided_by uuid REFERENCES users (id),
         decided_at timestamptz(3),
         answer text,
         end_before date NOT NULL,
         end_after date NOT NULL,
         asks_acknowledgement boolean NOT NULL,
         acknowledgement jsonb,
         CHECK ((status = 'pending') = (decided_at IS NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX replannings_pending_idx ON replannings (project_id) WHERE status = 'pending'`,
    );

    await queryRunner.query(
      `CREATE TABLE model_revisions (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         project_id text NOT NULL REFERENCES projects (id),
         phase text NOT NULL CHECK (phase IN ('conceptual', 'basic')),
         code text NOT NULL CHECK (code ~ '^[PC][0-9]{2,}$'),
         shared_on date NOT NULL,
         state text NOT NULL CHECK (state IN ('shared', 'published')),
         for_approval boolean NOT NULL,
         origin_code text,
         items jsonb NOT NULL DEFAULT '[]'::jsonb,
         created_by uuid NOT NULL REFERENCES users (id),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         UNIQUE (project_id, phase, code),
         CHECK ((state = 'published') = (origin_code IS NOT NULL))
       )`,
    );
    // A published revision never changes; revisions are never deleted (spec 5.3 item 5).
    await queryRunner.query(
      `CREATE FUNCTION model_revisions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF OLD.state = 'published' THEN
           RAISE EXCEPTION 'a published revision is immutable' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER model_revisions_guard BEFORE UPDATE ON model_revisions
         FOR EACH ROW EXECUTE FUNCTION model_revisions_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE sheet_sets (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         project_id text NOT NULL REFERENCES projects (id),
         discipline text NOT NULL CHECK (discipline IN ('ARQ', 'EST', 'HID', 'ELE')),
         rev integer NOT NULL CHECK (rev >= 0),
         state text NOT NULL CHECK (state IN ('S3', 'A2')),
         issued_on date NOT NULL,
         responsible_name text NOT NULL,
         responsible_registration text,
         declaration jsonb,
         created_by uuid NOT NULL REFERENCES users (id),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         UNIQUE (project_id, discipline, rev),
         CHECK ((state = 'A2') = (declaration IS NOT NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE TABLE sheets (
         set_id uuid NOT NULL REFERENCES sheet_sets (id),
         code text NOT NULL,
         title text NOT NULL,
         file_id uuid,
         PRIMARY KEY (set_id, code)
       )`,
    );

    await queryRunner.query(
      `CREATE TABLE notes (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         project_id text NOT NULL REFERENCES projects (id),
         seq integer NOT NULL CHECK (seq > 0),
         code text NOT NULL UNIQUE,
         kind text NOT NULL CHECK (kind IN ('comment', 'question', 'issue')),
         title text NOT NULL,
         body text NOT NULL,
         author_id uuid NOT NULL REFERENCES users (id),
         author_name text NOT NULL,
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         from_limeira boolean NOT NULL,
         status text NOT NULL CHECK (status IN ('open', 'answered', 'sent', 'addressed', 'closed')),
         phase text NOT NULL CHECK (phase IN ('conceptual', 'basic', 'executive')),
         revision_code text,
         sheet_code text,
         sheet_title text,
         requested_at timestamptz(3),
         addressed_in_revision text,
         closed_at timestamptz(3),
         closed_by uuid REFERENCES users (id),
         view jsonb,
         UNIQUE (project_id, seq),
         CHECK ((phase = 'executive') = (sheet_code IS NOT NULL)),
         CHECK ((phase = 'executive') = (revision_code IS NULL)),
         CHECK ((status = 'closed') = (closed_at IS NOT NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX notes_project_idx ON notes (project_id, seq)`,
    );
    // The content of a note never changes; only its status and cycle fields do (spec RN-NOT-04).
    await queryRunner.query(
      `CREATE FUNCTION notes_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE keep text[] := ARRAY['status', 'requested_at', 'addressed_in_revision', 'closed_at', 'closed_by'];
       BEGIN
         IF (to_jsonb(NEW) - keep) IS DISTINCT FROM (to_jsonb(OLD) - keep) THEN
           RAISE EXCEPTION 'the content of a note cannot be changed' USING ERRCODE = 'check_violation';
         END IF;
         IF OLD.status = 'closed' THEN
           RAISE EXCEPTION 'a closed note cannot be changed' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER notes_guard BEFORE UPDATE ON notes
         FOR EACH ROW EXECUTE FUNCTION notes_guard()`,
    );
    await queryRunner.query(
      `CREATE TABLE note_replies (
         note_id uuid NOT NULL REFERENCES notes (id),
         ord integer NOT NULL CHECK (ord > 0),
         author_id uuid NOT NULL REFERENCES users (id),
         author_name text NOT NULL,
         at timestamptz(3) NOT NULL DEFAULT now(),
         text text NOT NULL,
         side text NOT NULL CHECK (side IN ('limeira', 'client')),
         PRIMARY KEY (note_id, ord)
       )`,
    );
    await makeAppendOnly(queryRunner, 'note_replies');

    for (const table of [
      'projects',
      'project_responsibles',
      'project_stages',
      'project_phases',
      'replannings',
      'model_revisions',
      'sheet_sets',
      'sheets',
      'notes',
    ]) {
      await revokeFromOtherRoles(queryRunner, table, 'DELETE, TRUNCATE');
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'note_replies',
      'notes',
      'sheets',
      'sheet_sets',
      'model_revisions',
      'replannings',
      'project_log',
      'project_phases',
      'project_stages',
      'project_responsibles',
      'project_assignments',
    ]) {
      await queryRunner.query(`DROP TABLE ${table}`);
    }
    await queryRunner.query(
      'ALTER TABLE proposals DROP CONSTRAINT proposals_project_fkey',
    );
    await queryRunner.query('DROP TABLE projects');
    for (const fn of [
      'notes_guard',
      'model_revisions_guard',
      'project_phases_guard',
      'project_stages_guard',
      'project_assignments_guard',
      'projects_guard',
    ]) {
      await queryRunner.query(`DROP FUNCTION ${fn}()`);
    }
  }
}
