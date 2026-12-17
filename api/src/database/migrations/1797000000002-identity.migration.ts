import type { MigrationInterface, QueryRunner } from 'typeorm';
import { makeAppendOnly } from '../append-only';

/** Domains of free e-mail providers: never valid as a company domain (spec 5.2, RN-CAD-02). Seed copied from the pilot. */
const FREE_EMAIL_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'hotmail.com.br',
  'outlook.com',
  'outlook.com.br',
  'live.com',
  'live.com.br',
  'msn.com',
  'yahoo.com',
  'yahoo.com.br',
  'ymail.com',
  'rocketmail.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'uol.com.br',
  'bol.com.br',
  'terra.com.br',
  'ig.com.br',
  'globo.com',
  'globomail.com',
  'zipmail.com.br',
  'r7.com',
  'oi.com.br',
  'protonmail.com',
  'proton.me',
  'pm.me',
  'gmx.com',
  'gmx.net',
  'mail.com',
  'zoho.com',
  'yandex.com',
  'tutanota.com',
  'tuta.io',
  'hey.com',
  'fastmail.com',
];

/**
 * Identity and registers (spec 5.2 "Identidade e cadastros"): clients, users
 * of both sides, designers, sessions, contract e-mails, terms acceptances and
 * the table behind the database-backed rate limiter.
 */
export class Identity1797000000002 implements MigrationInterface {
  name = 'Identity1797000000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE free_email_domains (domain citext PRIMARY KEY)`,
    );
    const values = FREE_EMAIL_DOMAINS.map((domain) => `('${domain}')`).join(
      ', ',
    );
    await queryRunner.query(
      `INSERT INTO free_email_domains (domain) VALUES ${values}`,
    );

    await queryRunner.query(
      `CREATE TABLE clients (
         id text PRIMARY KEY,
         cnpj text NOT NULL UNIQUE CHECK (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
         legal_name text NOT NULL,
         trade_name text NOT NULL,
         city text,
         email_domain citext NOT NULL UNIQUE,
         since date NOT NULL,
         active boolean NOT NULL DEFAULT true,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now(),
         version integer NOT NULL DEFAULT 1
       )`,
    );
    await queryRunner.query(
      `CREATE FUNCTION clients_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF EXISTS (SELECT 1 FROM free_email_domains WHERE domain = NEW.email_domain) THEN
           RAISE EXCEPTION 'free e-mail domain % cannot identify a company', NEW.email_domain
             USING ERRCODE = 'check_violation';
         END IF;
         IF TG_OP = 'UPDATE' AND NEW.cnpj <> OLD.cnpj THEN
           RAISE EXCEPTION 'cnpj is immutable' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER clients_guard BEFORE INSERT OR UPDATE ON clients
         FOR EACH ROW EXECUTE FUNCTION clients_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE users (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         side text NOT NULL CHECK (side IN ('limeira', 'client')),
         client_id text REFERENCES clients (id),
         name text NOT NULL,
         email citext NOT NULL UNIQUE,
         phone text,
         photo_file_id uuid,
         role text NOT NULL,
         active boolean NOT NULL DEFAULT true,
         can_add_people boolean NOT NULL DEFAULT false,
         professional_registration text,
         notification_preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
         password_hash text,
         invitation_hash text,
         invitation_expires_at timestamptz,
         last_login_at timestamptz,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now(),
         version integer NOT NULL DEFAULT 1,
         CHECK ((side = 'client') = (client_id IS NOT NULL)),
         CHECK (
           (side = 'limeira' AND role IN ('master', 'manager', 'staff')) OR
           (side = 'client' AND role IN ('master', 'manager', 'finance', 'staff'))
         ),
         CHECK ((invitation_hash IS NULL) = (invitation_expires_at IS NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX users_invitation_hash_idx ON users (invitation_hash)
         WHERE invitation_hash IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX users_client_id_idx ON users (client_id)`,
    );
    // Staff names are unique (RN-CAD-04); client people may share a name.
    await queryRunner.query(
      `CREATE UNIQUE INDEX users_limeira_name_idx ON users (lower(name))
         WHERE side = 'limeira'`,
    );
    // A client person's e-mail must belong to the client's domain (RN-CAD-03).
    await queryRunner.query(
      `CREATE FUNCTION users_guard() RETURNS trigger LANGUAGE plpgsql AS $$
       DECLARE client_domain citext;
       BEGIN
         IF NEW.side = 'client' THEN
           SELECT email_domain INTO client_domain FROM clients WHERE id = NEW.client_id;
           IF split_part(NEW.email::text, '@', 2)::citext IS DISTINCT FROM client_domain THEN
             RAISE EXCEPTION 'e-mail of a client person must belong to the client domain'
               USING ERRCODE = 'check_violation';
           END IF;
         END IF;
         IF TG_OP = 'UPDATE' AND (NEW.side <> OLD.side OR NEW.client_id IS DISTINCT FROM OLD.client_id) THEN
           RAISE EXCEPTION 'side and client of a user are immutable' USING ERRCODE = 'check_violation';
         END IF;
         RETURN NEW;
       END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER users_guard BEFORE INSERT OR UPDATE ON users
         FOR EACH ROW EXECUTE FUNCTION users_guard()`,
    );

    await queryRunner.query(
      `CREATE TABLE designers (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         name text NOT NULL,
         training text NOT NULL,
         registration text NOT NULL,
         email citext,
         active boolean NOT NULL DEFAULT true,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now(),
         version integer NOT NULL DEFAULT 1
       )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX designers_name_idx ON designers (lower(name))`,
    );

    await queryRunner.query(
      `CREATE TABLE sessions (
         id text PRIMARY KEY,
         user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
         created_at timestamptz NOT NULL DEFAULT now(),
         expires_at timestamptz NOT NULL,
         ip inet,
         user_agent text
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX sessions_user_id_idx ON sessions (user_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX sessions_expires_at_idx ON sessions (expires_at)`,
    );

    await queryRunner.query(
      `CREATE TABLE contract_emails (
         client_id text NOT NULL REFERENCES clients (id),
         name text NOT NULL,
         email citext NOT NULL,
         PRIMARY KEY (client_id, email)
       )`,
    );

    await queryRunner.query(
      `CREATE TABLE terms_acceptances (
         id bigserial PRIMARY KEY,
         user_id uuid NOT NULL REFERENCES users (id),
         version text NOT NULL,
         accepted_at timestamptz NOT NULL DEFAULT now(),
         ip inet,
         UNIQUE (user_id, version)
       )`,
    );
    await makeAppendOnly(queryRunner, 'terms_acceptances');

    // Counters live in the database, never in memory (spec 2.3): several instances share them.
    await queryRunner.query(
      `CREATE TABLE rate_limit_hits (
         id bigserial PRIMARY KEY,
         bucket text NOT NULL,
         key text NOT NULL,
         hit_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX rate_limit_hits_lookup_idx ON rate_limit_hits (bucket, key, hit_at)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'rate_limit_hits',
      'terms_acceptances',
      'contract_emails',
      'sessions',
      'designers',
      'users',
      'clients',
      'free_email_domains',
    ]) {
      await queryRunner.query(`DROP TABLE ${table}`);
    }
    await queryRunner.query('DROP FUNCTION users_guard()');
    await queryRunner.query('DROP FUNCTION clients_guard()');
  }
}
