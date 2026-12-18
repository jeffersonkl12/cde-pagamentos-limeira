import { RequestMethod } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppConfig } from '@config';
import { serveReader } from './serve-reader';

export const API_PREFIX = 'api/v1';
/** Largest JSON body accepted outside file routes (spec SEG-19). */
const JSON_BODY_LIMIT = '2mb';
export const SESSION_COOKIE = 'cde_session';
const DOCS_PREFIX = '/docs';

/**
 * Shared HTTP setup, used by `main.ts` and by the e2e tests so both run the
 * same configuration. Create the app with `{ bodyParser: false }`.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(AppConfig);

  app.disable('x-powered-by');
  // Trust X-Forwarded-* only from the configured proxy (spec SEG-18).
  app.set('trust proxy', config.trustedProxies);
  const readerDir = config.readerDir;
  if (readerDir !== null) {
    serveReader(app, readerDir);
  }
  app.use(
    helmet({
      // The API answers JSON and files, never pages: nothing may load or run from its responses (spec SEG-05, D-15).
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          frameAncestors: ["'self'"],
        },
      },
      referrerPolicy: { policy: 'same-origin' },
      frameguard: { action: 'sameorigin' },
    }),
  );
  if (!config.isProduction) {
    // Swagger UI is a page with its own scripts; it exists only outside production.
    app.use(
      DOCS_PREFIX,
      (
        _req: unknown,
        res: { removeHeader(name: string): void },
        next: () => void,
      ) => {
        res.removeHeader('Content-Security-Policy');
        next();
      },
    );
  }
  app.use(
    (
      _req: unknown,
      res: { setHeader(name: string, value: string): void },
      next: () => void,
    ) => {
      res.setHeader(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()',
      );
      next();
    },
  );
  app.use(cookieParser());
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  // Liveness stays at the root so the container healthcheck needs no prefix.
  app.setGlobalPrefix(API_PREFIX, {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });
  app.enableShutdownHooks();
}

export function buildOpenApiDocument(
  app: NestExpressApplication,
): OpenAPIObject {
  const options = new DocumentBuilder()
    .setTitle('CDE Limeira API')
    .setDescription(
      'Back-end of the Limeira Engenharia CDE portal. Contract of /api/v1.',
    )
    .setVersion('1')
    .addCookieAuth(SESSION_COOKIE)
    .build();
  return SwaggerModule.createDocument(app, options);
}
