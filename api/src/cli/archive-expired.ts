import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DeliveryService } from '@projects';
import { AppModule } from '../app.module';

/**
 * Operator command (the scheduler of phase 6 will call the same service):
 * archives the projects whose final delivery is 60 days old and queues the
 * reminder e-mail (spec RN-ARQ-02).
 *
 *   docker compose run --rm api node dist/cli/archive-expired.js
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const archived = await app.get(DeliveryService).archiveExpired();
    process.stdout.write(`${JSON.stringify({ archived })}\n`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `archive-expired failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
