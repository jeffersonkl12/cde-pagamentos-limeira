import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BootstrapService } from '@identity';
import { createTestApp } from './support/create-test-app';
import { bodyOf, errorCode, itemsOf, numeric } from './support/json';
import { httpServer } from './support/http-server';
import { STRONG_PASSWORD, World, unique } from './support/world';

describe('Identity and access (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('invitation, password and session', () => {
    it('lets a person create a password from the invitation, once, and signs them in', async () => {
      const email = `ana-${unique()}@${world.companyDomain}`;
      await app.get(BootstrapService).createMaster('Ana Souza', email);
      const token = await world.invitationTokenFor(email);
      const browser = world.browser();

      const first = await browser
        .post('/api/v1/auth/password')
        .send({ token, password: STRONG_PASSWORD })
        .expect(200);

      expect(first.body).toMatchObject({
        email,
        role: 'master',
        side: 'limeira',
        client: null,
      });
      expect(first.body).not.toHaveProperty('passwordHash');
      const cookie = first.headers['set-cookie']?.[0] ?? '';
      expect(cookie).toContain('cde_session=');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');

      await browser.get('/api/v1/auth/me').expect(200);
      // The link is single use.
      const reuse = await world
        .browser()
        .post('/api/v1/auth/password')
        .send({ token, password: STRONG_PASSWORD })
        .expect(410);
      expect(errorCode(reuse)).toBe('gone');
    });

    it('rejects weak passwords without echoing them', async () => {
      const { email } = await world.limeiraMaster();
      const other = `weak-${unique()}@${world.companyDomain}`;
      await app.get(BootstrapService).createMaster('Weak Pass', other);
      const token = await world.invitationTokenFor(other);

      const response = await world
        .browser()
        .post('/api/v1/auth/password')
        .send({ token, password: 'curta1' })
        .expect(422);

      expect(errorCode(response)).toBe('validation_failed');
      expect(JSON.stringify(response.body)).not.toContain('curta1');
      expect(email).toBeDefined();
    });

    it('rejects an unknown token with the same answer as an expired one', async () => {
      const response = await world
        .browser()
        .post('/api/v1/auth/password')
        .send({ token: 'not-a-real-token', password: STRONG_PASSWORD })
        .expect(410);

      expect(errorCode(response)).toBe('gone');
    });

    it('ends the session on logout and refuses the cookie afterwards', async () => {
      const { agent } = await world.limeiraMaster();
      await agent.get('/api/v1/auth/me').expect(200);

      await agent.post('/api/v1/auth/logout').expect(204);

      const after = await agent.get('/api/v1/auth/me').expect(401);
      expect(errorCode(after)).toBe('unauthenticated');
    });

    it('stores only a hash of the session token (spec SEG-02)', async () => {
      const { email } = await world.limeiraMaster();
      const signedIn = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: STRONG_PASSWORD })
        .expect(200);
      const cookie = signedIn.headers['set-cookie']?.[0] ?? '';
      const token = /cde_session=([^;]+)/.exec(cookie)?.[1] ?? '';
      const rows: { id: string }[] = await app
        .get(DataSource)
        .query('SELECT id FROM sessions');

      expect(token.length).toBeGreaterThanOrEqual(40);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.id).toMatch(/^[0-9a-f]{64}$/);
        expect(row.id).not.toBe(token);
      }
    });

    it('replaces every session when the password is reset (spec SEG-02)', async () => {
      const { agent, email } = await world.limeiraMaster();
      await agent.get('/api/v1/auth/me').expect(200);

      await world
        .browser()
        .post('/api/v1/auth/forgot')
        .send({ email })
        .expect(200);
      const newPassword = 'Outra-Senha-2026';
      await world.signInWithInvitation(world.browser(), email, newPassword);

      await agent.get('/api/v1/auth/me').expect(401);
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: STRONG_PASSWORD })
        .expect(401);
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: newPassword })
        .expect(200);
    });
  });

  describe('login', () => {
    it('answers identically for an unknown e-mail and a wrong password (spec SEG-06)', async () => {
      const { email } = await world.limeiraMaster();

      const wrongPassword = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: 'Senha-Errada-1' })
        .expect(401);
      const unknown = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({
          email: `nobody-${unique()}@example.com`,
          password: 'Senha-Errada-1',
        })
        .expect(401);

      expect(unknown.body).toEqual(wrongPassword.body);
      expect(errorCode(unknown)).toBe('invalid_credentials');
    });

    it('is case-insensitive on the e-mail', async () => {
      const { email } = await world.limeiraMaster();

      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email: email.toUpperCase(), password: STRONG_PASSWORD })
        .expect(200);
    });

    it('blocks after 5 wrong passwords for the same e-mail and address, even with the right one (RF-ACE-03)', async () => {
      const { email } = await world.limeiraMaster();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await world
          .browser()
          .post('/api/v1/auth/login')
          .send({ email, password: 'Errada-123456' })
          .expect(401);
      }

      const blocked = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: STRONG_PASSWORD })
        .expect(429);

      expect(errorCode(blocked)).toBe('rate_limited');
    });

    it('keeps a pair out for longer the more it fails (progressive block, SEG-06)', async () => {
      const { email } = await world.limeiraMaster();
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: 'Errada-123456' })
        .expect(401);
      const dataSource = app.get(DataSource);
      const hits: { key: string }[] = await dataSource.query(
        `SELECT key FROM rate_limit_hits WHERE bucket = 'login:pair' AND key LIKE $1`,
        [`${email.toLowerCase()}|%`],
      );
      // Ten failures spread over the last hour: the 15-minute window is clear, the hourly one is not.
      await dataSource.query(
        `INSERT INTO rate_limit_hits (bucket, key, hit_at)
         SELECT 'login:pair:hour', $1, now() - interval '30 minutes' FROM generate_series(1, 10)`,
        [hits[0]?.key],
      );

      const blocked = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: STRONG_PASSWORD })
        .expect(429);

      expect(errorCode(blocked)).toBe('rate_limited');
    });

    it('does not let attempts against one person lock out another (spec G-17)', async () => {
      const victim = await world.limeiraMaster();
      const other = await world.limeiraMaster();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await world
          .browser()
          .post('/api/v1/auth/login')
          .send({ email: victim.email, password: 'Errada-123456' })
          .expect(401);
      }

      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email: other.email, password: STRONG_PASSWORD })
        .expect(200);
    });

    it('refuses a deactivated person and ends their sessions (RF-ACE-06)', async () => {
      const { agent: master } = await world.limeiraMaster();
      const person = await world.limeiraPerson(master, 'staff');
      await person.agent.get('/api/v1/auth/me').expect(200);

      const current = await master.get('/api/v1/staff?limit=200').expect(200);
      const row = itemsOf(current).find((item) => item.id === person.id);
      await master
        .patch(`/api/v1/staff/${person.id}`)
        .set('If-Match', String(numeric(row?.version)))
        .send({ active: false })
        .expect(200);

      await person.agent.get('/api/v1/auth/me').expect(401);
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email: person.email, password: STRONG_PASSWORD })
        .expect(401);
    });
  });

  describe('forgot password', () => {
    it('answers 200 with the same body and a similar duration whether or not the e-mail exists (spec SEG-06)', async () => {
      const { email } = await world.limeiraMaster();

      const startedKnown = Date.now();
      const known = await world
        .browser()
        .post('/api/v1/auth/forgot')
        .send({ email })
        .expect(200);
      const knownMs = Date.now() - startedKnown;
      const startedUnknown = Date.now();
      const unknown = await world
        .browser()
        .post('/api/v1/auth/forgot')
        .send({ email: `ghost-${unique()}@example.com` })
        .expect(200);
      const unknownMs = Date.now() - startedUnknown;

      expect(unknown.body).toEqual(known.body);
      expect(knownMs).toBeGreaterThanOrEqual(350);
      expect(unknownMs).toBeGreaterThanOrEqual(350);
    });

    it('limits requests to 5 per hour per e-mail (spec SEG-06)', async () => {
      const email = `limit-${unique()}@example.com`;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await world
          .browser()
          .post('/api/v1/auth/forgot')
          .send({ email })
          .expect(200);
      }

      const sixth = await world
        .browser()
        .post('/api/v1/auth/forgot')
        .send({ email })
        .expect(429);

      expect(errorCode(sixth)).toBe('rate_limited');
    });
  });

  describe('deny by default (spec SEG-07)', () => {
    it.each([
      ['GET', '/api/v1/auth/me'],
      ['GET', '/api/v1/clients'],
      ['GET', '/api/v1/staff'],
      ['GET', '/api/v1/designers'],
      ['GET', '/api/v1/health/deep'],
      ['PATCH', '/api/v1/me/preferences'],
    ])('answers 401 to %s %s without a session', async (method, path) => {
      const browser = world.browser();
      const call =
        method === 'GET' ? browser.get(path) : browser.patch(path).send({});

      const response = await call.expect(401);

      expect(errorCode(response)).toBe('unauthenticated');
    });

    it('lets only the Limeira master read the deep health check', async () => {
      const { agent: master } = await world.limeiraMaster();
      const staff = await world.limeiraPerson(master, 'staff');

      const allowed = await master.get('/api/v1/health/deep').expect(200);
      await staff.agent.get('/api/v1/health/deep').expect(403);

      expect(bodyOf(allowed).status).toBe('up');
    });
  });

  describe('own profile (RN-CAD-09)', () => {
    it('lets a person change their phone and notification preferences only', async () => {
      const { agent } = await world.limeiraMaster();

      const updated = await agent
        .patch('/api/v1/me/preferences')
        .send({
          phone: '(11) 99999-0000',
          notificationPreferences: { email: false, rev: true },
        })
        .expect(200);
      expect(bodyOf(updated).phone).toBe('(11) 99999-0000');
      expect(bodyOf(updated).notificationPreferences).toEqual({
        email: false,
        rev: true,
      });

      const merged = await agent
        .patch('/api/v1/me/preferences')
        .send({ notificationPreferences: { pend: true } })
        .expect(200);
      expect(bodyOf(merged).notificationPreferences).toEqual({
        email: false,
        rev: true,
        pend: true,
      });

      await agent
        .patch('/api/v1/me/preferences')
        .send({ role: 'master' })
        .expect(422);
      await agent
        .patch('/api/v1/me/preferences')
        .send({ email: 'x@y.com' })
        .expect(422);
    });
  });

  describe('audit', () => {
    it('records sign-ins, failures and password events without secrets (spec SEG-17)', async () => {
      const { email } = await world.limeiraMaster();
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: 'Errada-123456' })
        .expect(401);
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: STRONG_PASSWORD })
        .expect(200);

      const rows: { type: string; summary: string; details: unknown }[] =
        await app.get(DataSource).query(
          `SELECT e.type, e.summary, e.details FROM events e
             JOIN users u ON u.id = e.user_id WHERE u.email = $1`,
          [email],
        );

      const types = rows.map((row) => row.type);
      expect(types).toEqual(
        expect.arrayContaining(['password.created', 'login.failed', 'login']),
      );
      expect(JSON.stringify(rows)).not.toContain(STRONG_PASSWORD);
    });
  });

  it('answers requests with the standard JSON content type', async () => {
    const response = await request(httpServer(app)).get('/health').expect(200);

    expect(response.headers['content-type']).toContain('application/json');
  });
});
