import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FileMaintenanceService } from '@files';
import { AppModule } from '../app.module';

/**
 * Operator command (the scheduler of phase 6 will call the same service):
 * removes uploads that were never linked after 24 hours (spec RN-DOC-09).
 *
 *   docker compose run --rm api node dist/cli/collect-orphans.js
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const report = await app.get(FileMaintenanceService).collectOrphans();
    process.stdout.write(`${JSON.stringify(report)}\n`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `collect-orphans failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
