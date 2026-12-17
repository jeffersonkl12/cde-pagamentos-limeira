import { DataSource } from 'typeorm';
// Relative imports on purpose: Jest does not apply `moduleNameMapper` to `globalSetup`.
import { MIGRATIONS } from '../src/database/migration-list';

/** Tables whose rows come from migrations (reference data) and must survive the cleanup. */
const KEPT_TABLES = ['migrations', 'free_email_domains'];

/**
 * Runs once before the e2e suites: applies the migrations with the migrator
 * role (the same migrations production uses) and empties every table that
 * holds test data, so each run starts from a known state. Only ever points at
 * the dedicated test database.
 */
export default async function globalSetup(): Promise<void> {
  const url = process.env.DATABASE_MIGRATION_URL;
  if (url === undefined) {
    throw new Error(
      'DATABASE_MIGRATION_URL is not set. Run the e2e tests with: docker compose --profile test run --rm test',
    );
  }
  const dataSource = new DataSource({
    type: 'postgres',
    url,
    migrations: MIGRATIONS,
    migrationsTableName: 'migrations',
  });
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
    const rows: { tablename: string }[] = await dataSource.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> ALL($1)`,
      [KEPT_TABLES],
    );
    if (rows.length > 0) {
      const names = rows.map((row) => `"${row.tablename}"`).join(', ');
      await dataSource.query(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await dataSource.destroy();
  }
}
