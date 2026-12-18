import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConverterModule } from './converter.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(ConverterModule, {
    logger: ['log', 'error', 'warn'],
  });
  app.enableShutdownHooks();
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(
    `converter failed to start: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
