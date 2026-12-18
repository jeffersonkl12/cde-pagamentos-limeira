import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ServerResponse } from 'node:http';
import { extname } from 'node:path';

const ONE_YEAR_SECONDS = 31_536_000;
const READER_PREFIX = '/leitor/';
/** Files the bundler names after their content (`index-3f9a1c.js`): they never change under the same name. */
const HASHED_ASSET = /-[A-Za-z0-9_-]{6,}\.(js|css|mjs)$/;

/**
 * Content policy of the reader: it runs its own scripts, workers and WebAssembly
 * from this origin, draws on canvases and reads the models from the API. It
 * may sit in a frame of the same site only (spec SEG-05, INF-14, Annex 18.7).
 */
const READER_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

function cacheControl(path: string): string {
  const extension = extname(path).toLowerCase();
  if (extension === '.html' || extension === '.wasm') {
    return 'no-cache';
  }
  if (HASHED_ASSET.test(path)) {
    return `public, max-age=${ONE_YEAR_SECONDS}, immutable`;
  }
  return 'public, max-age=0, must-revalidate';
}

/**
 * Serves the built reader under `/leitor/`. It is registered before the global
 * security middleware, so it sets every header itself.
 */
export function serveReader(
  app: NestExpressApplication,
  directory: string,
): void {
  app.useStaticAssets(directory, {
    prefix: READER_PREFIX,
    index: 'index.html',
    dotfiles: 'ignore',
    redirect: true,
    setHeaders: (response: ServerResponse, path: string): void => {
      response.setHeader('Cache-Control', cacheControl(path));
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('X-Frame-Options', 'SAMEORIGIN');
      response.setHeader('Referrer-Policy', 'same-origin');
      response.setHeader('Content-Security-Policy', READER_POLICY);
      response.setHeader(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()',
      );
    },
  });
}
