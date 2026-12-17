import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FileScanService } from '@files';
import { AppModule } from '../app.module';

/**
 * Operator command (the scheduler of phase 6 will call the same service):
 * sends the files in quarantine to ClamAV (spec D-12). It does nothing when
 * `CLAMAV_ENABLED` is false and exits with code 1 when a file is infected or
 * could not be scanned.
 *
 *   docker compose --profile scan run --rm api node dist/cli/scan-files.js
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const report = await app.get(FileScanService).scanPending();
    process.stdout.write(`${JSON.stringify(report)}\n`);
    if (report.infected > 0 || report.failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `scan-files failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
