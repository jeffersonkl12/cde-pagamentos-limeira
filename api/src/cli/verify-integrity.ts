import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FileMaintenanceService } from '@files';
import { AppModule } from '../app.module';

/**
 * Operator command: re-checks the SHA-256 of a random sample of stored files
 * and exits with code 1 when one diverges (spec RN-DOC-10).
 *
 *   docker compose run --rm api node dist/cli/verify-integrity.js [sample]
 */
async function main(): Promise<void> {
  const requested = Number(process.argv[2]);
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const report = await app
      .get(FileMaintenanceService)
      .verifyIntegrity(
        Number.isInteger(requested) && requested > 0 ? requested : undefined,
      );
    process.stdout.write(`${JSON.stringify(report)}\n`);
    if (report.divergent.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `verify-integrity failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
