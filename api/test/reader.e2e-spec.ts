import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createTestApp } from './support/create-test-app';
import { httpServer } from './support/http-server';

describe('Reader assets (e2e, INF-14, SEG-05)', () => {
  let app: NestExpressApplication;
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'reader-'));
    await mkdir(join(directory, 'assets'));
    await mkdir(join(directory, 'wasm'));
    await writeFile(
      join(directory, 'index.html'),
      '<!doctype html><title>reader</title>',
    );
    await writeFile(
      join(directory, 'assets', 'index-3f9a1c2b.js'),
      'export {};',
    );
    await writeFile(join(directory, 'assets', 'main.js'), 'export {};');
    await writeFile(
      join(directory, 'wasm', 'web-ifc.wasm'),
      Buffer.from([0, 0x61, 0x73, 0x6d]),
    );
    process.env.READER_DIR = directory;
    app = await createTestApp();
  });

  afterAll(async () => {
    delete process.env.READER_DIR;
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });

  const get = (path: string): request.Test =>
    request(httpServer(app)).get(path);

  it('serves the page with no cache and a policy that lets the same site frame it', async () => {
    const page = await get('/leitor/').expect(200);

    expect(page.headers['cache-control']).toBe('no-cache');
    expect(page.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(page.headers['x-content-type-options']).toBe('nosniff');
    expect(page.headers['content-security-policy']).toContain(
      "frame-ancestors 'self'",
    );
    expect(page.headers['content-security-policy']).toContain(
      "'wasm-unsafe-eval'",
    );
    expect(page.text).toContain('<title>reader</title>');
  });

  it('caches hashed scripts for good and revalidates the rest', async () => {
    const hashed = await get('/leitor/assets/index-3f9a1c2b.js').expect(200);
    expect(hashed.headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );

    const plain = await get('/leitor/assets/main.js').expect(200);
    expect(plain.headers['cache-control']).toBe(
      'public, max-age=0, must-revalidate',
    );

    const wasm = await get('/leitor/wasm/web-ifc.wasm').expect(200);
    expect(wasm.headers['cache-control']).toBe('no-cache');
    expect(wasm.headers['content-type']).toBe('application/wasm');
  });

  it('does not reach outside the folder and leaves the API as it was', async () => {
    await get('/leitor/..%2f..%2fetc/passwd').expect(404);
    await get('/leitor/.env').expect(404);
    const health = await get('/health').expect(200);
    expect(health.headers['content-security-policy']).not.toContain(
      'wasm-unsafe-eval',
    );
  });
});
