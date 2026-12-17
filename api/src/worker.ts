import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { utimesSync, writeFileSync } from 'node:fs';
import { WorkerModule } from './worker.module';

const HEARTBEAT_FILE = '/tmp/worker-heartbeat';
const HEARTBEAT_EVERY_MS = 30_000;

/** The container health check reads the age of this file: it stops being touched if the process hangs. */
function startHeartbeat(): NodeJS.Timeout {
  writeFileSync(HEARTBEAT_FILE, '');
  return setInterval(() => {
    const now = new Date();
    utimesSync(HEARTBEAT_FILE, now, now);
  }, HEARTBEAT_EVERY_MS);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['log', 'error', 'warn'],
  });
  app.enableShutdownHooks();
  const heartbeat = startHeartbeat();
  heartbeat.unref();
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(
    `worker failed to start: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
