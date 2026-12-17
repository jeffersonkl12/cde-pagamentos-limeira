import type { QueryRunner } from 'typeorm';

/**
 * Makes a table append-only (spec SEG-09, section 5.3): removes UPDATE, DELETE
 * and TRUNCATE from every role except the owner, and adds a trigger that
 * rejects UPDATE and DELETE even for the owner. Call it in the migration that
 * creates the table. The `forbid_modification` function comes from the
 * foundation migration.
 *
 * The role names are not hard-coded: the privileges are removed from whoever
 * was granted them by the default privileges set up in `infra/postgres/init`.
 */
export async function makeAppendOnly(
  queryRunner: QueryRunner,
  table: string,
): Promise<void> {
  await revokeFromOtherRoles(queryRunner, table, 'UPDATE, DELETE, TRUNCATE');
  await queryRunner.query(
    `CREATE TRIGGER ${table}_append_only
       BEFORE UPDATE OR DELETE ON ${table}
       FOR EACH ROW EXECUTE FUNCTION forbid_modification()`,
  );
}

/** Revokes the given privileges on a table from every role that is not the current (owner) role. */
export async function revokeFromOtherRoles(
  queryRunner: QueryRunner,
  table: string,
  privileges: string,
): Promise<void> {
  await queryRunner.query(
    `DO $$
     DECLARE grantee_name text;
     BEGIN
       FOR grantee_name IN
         SELECT DISTINCT grantee FROM information_schema.role_table_grants
         WHERE table_schema = 'public'
           AND table_name = '${table}'
           AND grantee <> current_user
           AND grantee <> 'PUBLIC'
       LOOP
         EXECUTE format('REVOKE ${privileges} ON TABLE %I FROM %I', '${table}', grantee_name);
       END LOOP;
     END $$`,
  );
}
