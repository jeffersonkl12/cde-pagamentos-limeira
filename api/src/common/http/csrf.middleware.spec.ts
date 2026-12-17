import { Test } from '@nestjs/testing';
import express from 'express';
import request from 'supertest';
import { AppConfig } from '@config';
import { DomainError } from '../errors/domain-error';
import { CsrfMiddleware } from './csrf.middleware';

const ORIGIN = 'https://cde.limeira.eng.br';

/** A tiny real Express app: the middleware sees genuine request objects. */
async function createServer(): Promise<express.Express> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      CsrfMiddleware,
      { provide: AppConfig, useValue: { publicOrigin: ORIGIN } },
    ],
  }).compile();
  const middleware = moduleRef.get(CsrfMiddleware);

  const server = express();
  server.use((req, res, next) => {
    try {
      middleware.use(req, res, next);
    } catch (error) {
      const code = error instanceof DomainError ? error.code : 'unexpected';
      res.status(403).json({ code });
    }
  });
  server.all('/{*path}', (_req, res) => {
    res.sendStatus(204);
  });
  return server;
}

describe('CsrfMiddleware', () => {
  it.each(['get', 'head', 'options'] as const)(
    'lets %s through without any header',
    async (method) => {
      await request(await createServer())
        [method]('/api/v1/clients')
        .expect(204);
    },
  );

  it('lets a write through with the header and a matching Origin', async () => {
    await request(await createServer())
      .post('/api/v1/clients')
      .set({ 'X-CDE': '1', Origin: ORIGIN })
      .expect(204);
  });

  it('falls back to the Referer when there is no Origin', async () => {
    await request(await createServer())
      .post('/api/v1/clients')
      .set({ 'X-CDE': '1', Referer: `${ORIGIN}/projetos/1` })
      .expect(204);
  });

  it.each([
    ['no X-CDE header', { Origin: ORIGIN }],
    ['a wrong X-CDE value', { 'X-CDE': '0', Origin: ORIGIN }],
    ['no Origin or Referer', { 'X-CDE': '1' }],
    ['a foreign Origin', { 'X-CDE': '1', Origin: 'https://evil.example' }],
    ['an unparsable Origin', { 'X-CDE': '1', Origin: 'not a url' }],
  ])('refuses a write with %s', async (_label, headers) => {
    const response = await request(await createServer())
      .delete('/api/v1/clients')
      .set(headers);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ code: 'csrf_rejected' });
  });

  it('skips provider webhooks, which are authenticated by HMAC', async () => {
    await request(await createServer())
      .post('/api/v1/webhooks/payment')
      .expect(204);
  });
});
