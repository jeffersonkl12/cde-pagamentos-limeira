import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { buildOpenApiDocument, configureApp } from '@common';
import { AppModule } from '../app.module';

/**
 * Prints the OpenAPI document of `/api/v1` to stdout (spec 8.2: generated and
 * versioned). It boots the application, so it needs the same environment as
 * the API; run it from the compiled build so the Swagger plugin has produced
 * the schemas:
 *
 *   docker compose run --rm -T api node dist/cli/export-openapi.js > api/docs/openapi.json
 */
async function main(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: ['error'],
  });
  try {
    configureApp(app);
    await app.init();
    process.stdout.write(
      `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `export-openapi failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
