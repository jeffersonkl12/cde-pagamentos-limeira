import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { configureApp } from '@common';
import { AppModule } from '../../src/app.module';

/** Boots the whole application exactly as `main.ts` does, minus the network listener. */
export async function createTestApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: false,
  });
  configureApp(app);
  await app.init();
  return app;
}

/** Headers every browser write must carry (spec SEG-04). The origin matches `PUBLIC_URL`. */
export function writeHeaders(origin: string): Record<string, string> {
  return { 'X-CDE': '1', Origin: origin };
}
