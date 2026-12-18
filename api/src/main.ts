import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { buildOpenApiDocument, configureApp, createJsonLogger } from '@common';
import { AppConfig } from '@config';
import { MetricsServer } from '@metrics';
import { AppModule } from './app.module';

const BIND_ADDRESS = '0.0.0.0';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    bufferLogs: true,
  });
  const config = app.get(AppConfig);
  app.useLogger(createJsonLogger(config.logLevel));
  configureApp(app);
  // The interactive docs stay off in production (spec 8.2).
  if (!config.isProduction) {
    SwaggerModule.setup('docs', app, buildOpenApiDocument(app));
  }
  await app.listen(config.port, BIND_ADDRESS);
  if (config.metricsPort !== null) {
    await app.get(MetricsServer).start(config.metricsPort);
  }
}

void bootstrap();
