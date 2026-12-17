import type { MigrationInterface, QueryRunner } from 'typeorm';
import { makeAppendOnly, revokeFromOtherRoles } from '../append-only';

/** Columns that may still change on an approved proposal (spec RN-PRO-09). */
const UNFROZEN_COLUMNS =
  "ARRAY['contracting_cancelled', 'do_not_pester', 'project_id', 'updated_at', 'version']";

/**
 * Proposal requests, proposals, contracts, installments, charges and payment
 * receipts (spec 5.2 "Comercial e contratação"). Timestamps use millisecond
 * precision so cursors built from a JavaScript `Date` compare exactly.
 */
export class Commercial1797000000004 implements MigrationInterface {
  name = 'Commercial1797000000004';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE proposal_requests (
         id text PRIMARY KEY,
         client_id text NOT NULL REFERENCES clients (id),
         created_by uuid NOT NULL REFERENCES users (id),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         disciplines text[] NOT NULL,
         answers jsonb NOT NULL,
         proposal_id text,
         out_of_scope jsonb,
         UNIQUE (id, client_id),
         CHECK (cardinality(disciplines) BETWEEN 1 AND 4 AND disciplines <@ ARRAY['ARQ', 'EST', 'HID', 'ELE']),
         CHECK (out_of_scope IS NULL OR proposal_id IS NULL)
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX proposal_requests_client_idx ON proposal_requests (client_id, created_at DESC, id DESC)`,
    );
    // A request never changes after it is sent; only the answer to it is recorded (spec 5.2).
    await queryRunner.query(
      `CREATE FUNCTION proposal_requests_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF (to_jsonb(NEW) - ARRAY['proposal_id', 'out_of_scope'])
              IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['proposal_id', 'out_of_scope']) THEN
           RAISE EXCEPTION 'a proposal request cannot be changed after it is sent'
             USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER proposal_requests_immutable BEFORE UPDATE ON proposal_requests
         FOR EACH ROW EXECUTE FUNCTION proposal_requests_immutable()`,
    );

    await queryRunner.query(
      `CREATE TABLE proposals (
         id text PRIMARY KEY,
         client_id text NOT NULL REFERENCES clients (id),
         request_id text UNIQUE,
         worksite text NOT NULL,
         location text NOT NULL,
         area_hundredths integer NOT NULL CHECK (area_hundredths > 0),
         issued_on date NOT NULL,
         validity_days integer NOT NULL CHECK (validity_days BETWEEN 1 AND 365),
         default_plan text NOT NULL CHECK (default_plan IN ('Lite', 'Full', 'Ultra')),
         price_per_m2_cents jsonb NOT NULL,
         revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
         status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'revision', 'approved')),
         plan text CHECK (plan IN ('Lite', 'Full', 'Ultra')),
         approved_at timestamptz(3),
         approved_by uuid REFERENCES users (id),
         approval_notes text,
         adjustments_reason text,
         adjustments_at timestamptz(3),
         adjustments_by uuid REFERENCES users (id),
         new_version_due date,
         do_not_pester jsonb,
         contracting_cancelled jsonb,
         project_id text UNIQUE,
         html_file_id uuid,
         content jsonb NOT NULL DEFAULT '{}'::jsonb,
         message text,
         created_by uuid NOT NULL REFERENCES users (id),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         updated_at timestamptz(3) NOT NULL DEFAULT now(),
         version integer NOT NULL DEFAULT 1,
         UNIQUE (id, client_id),
         FOREIGN KEY (request_id, client_id) REFERENCES proposal_requests (id, client_id),
         CHECK ((status = 'approved') = (plan IS NOT NULL AND approved_at IS NOT NULL AND approved_by IS NOT NULL)),
         CHECK (
           jsonb_typeof(price_per_m2_cents -> 'Lite') = 'number' AND
           jsonb_typeof(price_per_m2_cents -> 'Full') = 'number' AND
           jsonb_typeof(price_per_m2_cents -> 'Ultra') = 'number'
         )
       )`,
    );
    await queryRunner.query(
      `ALTER TABLE proposal_requests ADD CONSTRAINT proposal_requests_proposal_fkey
         FOREIGN KEY (proposal_id) REFERENCES proposals (id)`,
    );
    await queryRunner.query(
      `CREATE INDEX proposals_client_idx ON proposals (client_id, created_at DESC, id DESC)`,
    );
    await queryRunner.query(
      `CREATE FUNCTION proposals_freeze() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF OLD.status = 'approved' AND
            (to_jsonb(NEW) - ${UNFROZEN_COLUMNS}) IS DISTINCT FROM (to_jsonb(OLD) - ${UNFROZEN_COLUMNS}) THEN
           RAISE EXCEPTION 'an approved proposal is frozen' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER proposals_freeze BEFORE UPDATE ON proposals
         FOR EACH ROW EXECUTE FUNCTION proposals_freeze()`,
    );

    await queryRunner.query(
      `CREATE TABLE proposal_revisions (
         proposal_id text NOT NULL REFERENCES proposals (id),
         revision integer NOT NULL,
         issued_at timestamptz(3) NOT NULL DEFAULT now(),
         issued_by uuid NOT NULL REFERENCES users (id),
         changes text NOT NULL,
         adjustment_addressed boolean NOT NULL,
         snapshot jsonb NOT NULL,
         PRIMARY KEY (proposal_id, revision)
       )`,
    );
    await makeAppendOnly(queryRunner, 'proposal_revisions');
    await queryRunner.query(
      `CREATE TABLE proposal_renewals (
         id bigserial PRIMARY KEY,
         proposal_id text NOT NULL REFERENCES proposals (id),
         renewed_at timestamptz(3) NOT NULL DEFAULT now(),
         renewed_by uuid NOT NULL REFERENCES users (id),
         expired_on date NOT NULL,
         previous_issued_on date NOT NULL,
         previous_validity_days integer NOT NULL,
         message text
       )`,
    );
    await makeAppendOnly(queryRunner, 'proposal_renewals');

    await queryRunner.query(
      `CREATE TABLE contracts (
         proposal_id text PRIMARY KEY REFERENCES proposals (id),
         value_cents bigint NOT NULL CHECK (value_cents > 0),
         percentages integer[] NOT NULL CHECK (cardinality(percentages) = 3 AND percentages[1] + percentages[2] + percentages[3] = 100),
         send_due_on date NOT NULL,
         sent_at timestamptz(3),
         signature_due_on date,
         signed_at timestamptz(3),
         change_request jsonb,
         mode text NOT NULL DEFAULT 'manual' CHECK (mode IN ('manual', 'provider', 'simulated')),
         created_at timestamptz(3) NOT NULL DEFAULT now(),
         version integer NOT NULL DEFAULT 1
       )`,
    );
    await queryRunner.query(
      `CREATE TABLE contract_versions (
         proposal_id text NOT NULL REFERENCES contracts (proposal_id),
         n integer NOT NULL,
         file_id uuid,
         sent_at timestamptz(3) NOT NULL,
         sent_by uuid NOT NULL REFERENCES users (id),
         reason text,
         current boolean NOT NULL DEFAULT true,
         PRIMARY KEY (proposal_id, n)
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX contract_versions_current_idx ON contract_versions (proposal_id) WHERE current`,
    );
    await queryRunner.query(
      `CREATE TABLE contract_signatories (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         proposal_id text NOT NULL,
         version_n integer NOT NULL,
         user_id uuid NOT NULL REFERENCES users (id),
         name text NOT NULL,
         email citext NOT NULL,
         side text NOT NULL CHECK (side IN ('limeira', 'client')),
         signed_at timestamptz(3),
         FOREIGN KEY (proposal_id, version_n) REFERENCES contract_versions (proposal_id, n),
         UNIQUE (proposal_id, version_n, user_id)
       )`,
    );
    await queryRunner.query(
      `CREATE TABLE contract_replies (
         id bigserial PRIMARY KEY,
         proposal_id text NOT NULL REFERENCES contracts (proposal_id),
         change_request jsonb NOT NULL,
         replied_at timestamptz(3) NOT NULL DEFAULT now(),
         replied_by uuid NOT NULL REFERENCES users (id),
         text text NOT NULL
       )`,
    );
    await makeAppendOnly(queryRunner, 'contract_replies');

    await queryRunner.query(
      `CREATE TABLE installments (
         proposal_id text NOT NULL REFERENCES contracts (proposal_id),
         n integer NOT NULL CHECK (n BETWEEN 1 AND 3),
         percentage integer NOT NULL CHECK (percentage BETWEEN 0 AND 100),
         value_cents bigint NOT NULL CHECK (value_cents >= 0),
         released_at timestamptz(3),
         paid_at timestamptz(3),
         method text,
         PRIMARY KEY (proposal_id, n)
       )`,
    );
    // The three installments always add up to the contract value (spec 5.3 item 6); checked at commit.
    await queryRunner.query(
      `CREATE FUNCTION installments_sum_check() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE total bigint; contract_value bigint; parts integer;
       BEGIN
         SELECT sum(value_cents), count(*) INTO total, parts FROM installments WHERE proposal_id = NEW.proposal_id;
         SELECT value_cents INTO contract_value FROM contracts WHERE proposal_id = NEW.proposal_id;
         IF parts <> 3 OR total <> contract_value THEN
           RAISE EXCEPTION 'installments must be three and add up to the contract value'
             USING ERRCODE = 'check_violation';
         END IF;
         RETURN NULL;
       END $$`,
    );
    await queryRunner.query(
      `CREATE CONSTRAINT TRIGGER installments_sum_check AFTER INSERT OR UPDATE ON installments
         DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION installments_sum_check()`,
    );
    await queryRunner.query(
      `CREATE TABLE charges (
         id text PRIMARY KEY,
         proposal_id text NOT NULL,
         installment_n integer NOT NULL,
         value_cents bigint NOT NULL CHECK (value_cents >= 0),
         issued_at timestamptz(3) NOT NULL DEFAULT now(),
         due_on date NOT NULL,
         pix text,
         boleto text,
         provider_ref text,
         replaces_id text REFERENCES charges (id),
         cancelled_at timestamptz(3),
         FOREIGN KEY (proposal_id, installment_n) REFERENCES installments (proposal_id, n)
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX charges_active_idx ON charges (proposal_id, installment_n) WHERE cancelled_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE payment_receipts (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         proposal_id text NOT NULL,
         installment_n integer NOT NULL,
         file_id uuid,
         note text,
         submitted_by uuid NOT NULL REFERENCES users (id),
         submitted_at timestamptz(3) NOT NULL DEFAULT now(),
         status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'confirmed', 'returned')),
         decided_at timestamptz(3),
         decided_by uuid REFERENCES users (id),
         reason text,
         FOREIGN KEY (proposal_id, installment_n) REFERENCES installments (proposal_id, n)
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX payment_receipts_pending_idx ON payment_receipts (proposal_id, installment_n) WHERE status = 'sent'`,
    );

    // Commercial records are never deleted (spec 5.3); corrections are new records.
    for (const table of [
      'proposal_requests',
      'proposals',
      'contracts',
      'contract_versions',
      'contract_signatories',
      'installments',
      'charges',
      'payment_receipts',
    ]) {
      await revokeFromOtherRoles(queryRunner, table, 'DELETE, TRUNCATE');
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'payment_receipts',
      'charges',
      'installments',
      'contract_replies',
      'contract_signatories',
      'contract_versions',
      'contracts',
      'proposal_renewals',
      'proposal_revisions',
    ]) {
      await queryRunner.query(`DROP TABLE ${table}`);
    }
    await queryRunner.query(
      'ALTER TABLE proposal_requests DROP CONSTRAINT proposal_requests_proposal_fkey',
    );
    await queryRunner.query('DROP TABLE proposals');
    await queryRunner.query('DROP TABLE proposal_requests');
    for (const fn of [
      'installments_sum_check',
      'proposals_freeze',
      'proposal_requests_immutable',
    ]) {
      await queryRunner.query(`DROP FUNCTION ${fn}()`);
    }
  }
}
