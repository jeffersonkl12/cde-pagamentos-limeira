import { ConsoleLogger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { readMigrationEnvironment } from '@config';
import { MIGRATIONS } from './migration-list';

/** Arbitrary constant: all instances that migrate take the same advisory lock. */
const MIGRATION_LOCK_KEY = 7_204_001;

/**
 * One-shot migration entry point, run by the `migrate` service with the
 * migrator role (spec SEG-15, INF-09). An advisory lock makes concurrent runs
 * wait for each other instead of racing.
 */
export async function runMigrations(
  connectionUrl: string,
  logger: ConsoleLogger,
): Promise<number> {
  const dataSource = new DataSource({
    type: 'postgres',
    url: connectionUrl,
    migrations: MIGRATIONS,
    migrationsTableName: 'migrations',
    applicationName: 'cde-migrate',
  });
  await dataSource.initialize();
  const lockHolder = dataSource.createQueryRunner();
  try {
    await lockHolder.connect();
    await lockHolder.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    const applied = await dataSource.runMigrations();
    for (const migration of applied) {
      logger.log({ event: 'migration_applied', name: migration.name });
    }
    return applied.length;
  } finally {
    await lockHolder.query('SELECT pg_advisory_unlock($1)', [
      MIGRATION_LOCK_KEY,
    ]);
    await lockHolder.release();
    await dataSource.destroy();
  }
}

async function main(): Promise<void> {
  const logger = new ConsoleLogger('migrate', { json: true });
  const env = readMigrationEnvironment(process.env);
  const count = await runMigrations(env.DATABASE_MIGRATION_URL, logger);
  logger.log({ event: 'migrations_done', applied: count });
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const logger = new ConsoleLogger('migrate', { json: true });
    logger.error({
      event: 'migration_failed',
      error: error instanceof Error ? error.message : 'unknown error',
    });
    process.exit(1);
  });
}
