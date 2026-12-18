import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { HealthService } from '@health';
import { createTestApp, writeHeaders } from './support/create-test-app';
import { httpServer } from './support/http-server';

describe('Foundation (e2e)', () => {
  let app: NestExpressApplication;
  let origin: string;

  beforeAll(async () => {
    app = await createTestApp();
    origin = app.get(AppConfig).publicOrigin;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('HTTP surface', () => {
    it('answers the liveness probe without authentication or prefix', async () => {
      const response = await request(httpServer(app))
        .get('/health')
        .expect(200);

      expect(response.body).toEqual({ status: 'ok' });
    });

    it('returns a request id and the security headers on every response', async () => {
      const response = await request(httpServer(app)).get('/health');

      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['referrer-policy']).toBe('same-origin');
      expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(response.headers['permissions-policy']).toContain('camera=()');
      // Strict policy (SEG-05): the API answers data, so nothing may load or run from it.
      expect(response.headers['content-security-policy']).toContain(
        "default-src 'none'",
      );
      expect(response.headers['content-security-policy']).toContain(
        "frame-ancestors 'self'",
      );
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('echoes a well-formed X-Request-Id and replaces a malformed one', async () => {
      const kept = await request(httpServer(app))
        .get('/health')
        .set('X-Request-Id', 'trace-1234567890');
      const replaced = await request(httpServer(app))
        .get('/health')
        .set('X-Request-Id', 'bad id with spaces');

      expect(kept.headers['x-request-id']).toBe('trace-1234567890');
      expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('answers unknown routes with the standard error body', async () => {
      const response = await request(httpServer(app))
        .get('/api/v1/does-not-exist')
        .expect(404);

      expect(response.body).toEqual({
        error: { code: 'not_found', message: 'Não encontrado ou sem acesso.' },
      });
    });

    it('rejects writes without the CSRF header or with a foreign origin (SEG-04)', async () => {
      const missingHeader = await request(httpServer(app))
        .post('/api/v1/anything')
        .set('Origin', origin)
        .send({});
      const foreignOrigin = await request(httpServer(app))
        .post('/api/v1/anything')
        .set({ 'X-CDE': '1', Origin: 'https://evil.example' })
        .send({});

      for (const response of [missingHeader, foreignOrigin]) {
        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({
          error: { code: 'csrf_rejected', rule: 'SEG-04' },
        });
      }
    });

    it('lets a write with the right headers reach the router', async () => {
      await request(httpServer(app))
        .post('/api/v1/anything')
        .set(writeHeaders(origin))
        .send({})
        .expect(404);
    });

    it('rejects malformed JSON with 400 and oversized bodies with 413 (SEG-19)', async () => {
      const malformed = await request(httpServer(app))
        .post('/api/v1/anything')
        .set(writeHeaders(origin))
        .set('Content-Type', 'application/json')
        .send('{"broken":');
      const oversized = await request(httpServer(app))
        .post('/api/v1/anything')
        .set(writeHeaders(origin))
        .send({ blob: 'x'.repeat(3 * 1024 * 1024) });

      expect(malformed.status).toBe(400);
      expect(malformed.body).toMatchObject({
        error: { code: 'malformed_request' },
      });
      expect(oversized.status).toBe(413);
      expect(oversized.body).toMatchObject({
        error: { code: 'payload_too_large' },
      });
    });
  });

  describe('Database', () => {
    it('is reachable and reported as up by the deep health check', async () => {
      const health = await app.get(HealthService).checkDatabase();

      expect(health.status).toBe('up');
    });

    it('runs the application with a role that has no DDL rights (SEG-15)', async () => {
      const dataSource = app.get(DataSource);

      await expect(
        dataSource.query('CREATE TABLE should_not_exist (id int)'),
      ).rejects.toThrow(/permission denied/);
    });

    it('keeps the audit log append-only for the application role (SEG-09)', async () => {
      const dataSource = app.get(DataSource);
      await dataSource.query(
        `INSERT INTO events (type, summary) VALUES ('test.append', 'inserted by the test')`,
      );

      await expect(
        dataSource.query(`UPDATE events SET summary = 'changed'`),
      ).rejects.toThrow(/permission denied/);
      await expect(dataSource.query('DELETE FROM events')).rejects.toThrow(
        /permission denied/,
      );
      await expect(dataSource.query('TRUNCATE events')).rejects.toThrow(
        /permission denied/,
      );
    });

    it('hands out unique, gap-free sequence numbers under concurrency (RNF-06)', async () => {
      const dataSource = app.get(DataSource);
      const calls = 40;

      const rows = await Promise.all(
        Array.from({ length: calls }, () =>
          dataSource.query<{ value: string }[]>(
            `SELECT next_sequence('CONC', 2026)::text AS value`,
          ),
        ),
      );

      const values = rows
        .map((result) => Number(result[0].value))
        .sort((a, b) => a - b);
      expect(values).toEqual(
        Array.from({ length: calls }, (_, index) => index + 1),
      );
    });
  });
});
