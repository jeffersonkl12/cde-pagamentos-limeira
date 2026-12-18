import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { base32Decode, hotp, totpStep } from '@domain';
import { MfaService } from '@identity';
import { createTestApp } from './support/create-test-app';
import { bodyOf, errorCode, list, record, text } from './support/json';
import { Agent, STRONG_PASSWORD, World } from './support/world';

describe('Second factor (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  /** The code an authenticator app would show now; `shift` moves it by whole steps. */
  function codeFor(secret: string, shift = 0): string {
    const bytes = base32Decode(secret);
    if (bytes === null) {
      throw new Error('The secret is not base32');
    }
    return hotp(bytes, totpStep(Date.now()) + shift);
  }

  /** A code is good once: tests that use several in a row clear the memory of the last one. */
  async function forgetUsedCodes(): Promise<void> {
    await dataSource.query('UPDATE user_mfa SET last_step = 0');
  }

  async function enable(
    agent: Agent,
  ): Promise<{ secret: string; recoveryCodes: string[] }> {
    const setup = await agent.post('/api/v1/auth/mfa/setup').expect(200);
    const secret = text(bodyOf(setup).secret);
    expect(text(bodyOf(setup).otpauthUri)).toMatch(/^otpauth:\/\/totp\//);
    const confirmed = await agent
      .post('/api/v1/auth/mfa/confirm')
      .send({ code: codeFor(secret) })
      .expect(200);
    const recoveryCodes = list(bodyOf(confirmed).recoveryCodes).map(text);
    return { secret, recoveryCodes };
  }

  async function challengeFor(email: string): Promise<string> {
    const response = await world
      .browser()
      .post('/api/v1/auth/login')
      .send({ email, password: STRONG_PASSWORD })
      .expect(200);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(bodyOf(response).mfaRequired).toBe(true);
    return text(bodyOf(response).challenge);
  }

  describe('turning it on', () => {
    it('confirms with a code from the app, hands out ten recovery codes and shows it in /me', async () => {
      const staff = await staffPerson();

      const { recoveryCodes } = await enable(staff.agent);

      expect(recoveryCodes).toHaveLength(10);
      const me = await staff.agent.get('/api/v1/auth/me').expect(200);
      expect(bodyOf(me).mfa).toMatchObject({
        enabled: true,
        mandatory: false,
        setupRequired: false,
      });
    });

    it('keeps the secret encrypted in the database', async () => {
      const staff = await staffPerson();
      const { secret } = await enable(staff.agent);

      const rows: { secret_enc: string }[] = await dataSource.query(
        'SELECT secret_enc FROM user_mfa WHERE user_id = $1',
        [staff.id],
      );

      expect(rows[0]?.secret_enc).toMatch(/^v1\./);
      expect(rows[0]?.secret_enc).not.toContain(secret);
    });

    it('refuses a wrong code and does not turn it on', async () => {
      const staff = await staffPerson();
      const setup = await staff.agent
        .post('/api/v1/auth/mfa/setup')
        .expect(200);
      const secret = text(bodyOf(setup).secret);

      const wrong = await staff.agent
        .post('/api/v1/auth/mfa/confirm')
        .send({ code: codeFor(secret, 5) })
        .expect(401);

      expect(errorCode(wrong)).toBe('invalid_mfa_code');
      const me = await staff.agent.get('/api/v1/auth/me').expect(200);
      expect(bodyOf(me).mfa).toMatchObject({ enabled: false });
    });
  });

  describe('signing in', () => {
    it('answers a challenge instead of a session, then gives the session for a right code', async () => {
      const staff = await staffPerson();
      const { secret } = await enable(staff.agent);
      await forgetUsedCodes();
      const challenge = await challengeFor(staff.email);
      const browser = world.browser();

      const done = await browser
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge, code: codeFor(secret) })
        .expect(200);

      expect(bodyOf(done)).toMatchObject({ email: staff.email });
      expect(done.headers['set-cookie']?.[0]).toContain('cde_session=');
      await browser.get('/api/v1/auth/me').expect(200);
    });

    it('does not accept the same code twice (replay)', async () => {
      const staff = await staffPerson();
      const { secret } = await enable(staff.agent);
      await forgetUsedCodes();
      const code = codeFor(secret);
      await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge: await challengeFor(staff.email), code })
        .expect(200);

      const again = await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge: await challengeFor(staff.email), code })
        .expect(401);

      expect(errorCode(again)).toBe('invalid_mfa_code');
    });

    it('burns the challenge after five wrong tries', async () => {
      const staff = await staffPerson();
      const { secret } = await enable(staff.agent);
      await forgetUsedCodes();
      const challenge = await challengeFor(staff.email);
      const wrong = codeFor(secret, 7);

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await world
          .browser()
          .post('/api/v1/auth/mfa/verify')
          .send({ challenge, code: wrong })
          .expect(401);
      }
      const blocked = await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge, code: codeFor(secret) })
        .expect(429);

      expect(errorCode(blocked)).toBe('rate_limited');
    });

    it('answers "gone" for a challenge that never existed', async () => {
      const gone = await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge: 'nothing', code: '123456' })
        .expect(410);

      expect(errorCode(gone)).toBe('gone');
    });

    it('lets a recovery code in once', async () => {
      const staff = await staffPerson();
      const { recoveryCodes } = await enable(staff.agent);
      const recoveryCode = recoveryCodes[0] ?? '';

      await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge: await challengeFor(staff.email), recoveryCode })
        .expect(200);
      const again = await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge: await challengeFor(staff.email), recoveryCode })
        .expect(401);

      expect(errorCode(again)).toBe('invalid_mfa_code');
    });

    it('records the events without any secret', async () => {
      const staff = await staffPerson();
      await enable(staff.agent);
      await world
        .browser()
        .post('/api/v1/auth/mfa/verify')
        .send({ challenge: await challengeFor(staff.email), code: '000000' })
        .expect(401);

      const rows: { type: string; details: unknown }[] = await dataSource.query(
        `SELECT type, details FROM events WHERE user_id = $1`,
        [staff.id],
      );

      expect(rows.map((row) => row.type)).toEqual(
        expect.arrayContaining(['mfa.enabled', 'mfa.failed']),
      );
      expect(JSON.stringify(rows)).not.toMatch(/secret|recovery/i);
    });
  });

  describe('turning it off', () => {
    it('needs the password and a code, and works for roles it is optional for', async () => {
      const staff = await staffPerson();
      const { secret } = await enable(staff.agent);
      await forgetUsedCodes();

      const wrongPassword = await staff.agent
        .post('/api/v1/auth/mfa/disable')
        .send({ password: 'not-the-password-1', code: codeFor(secret) })
        .expect(401);
      expect(errorCode(wrongPassword)).toBe('invalid_mfa_code');
      await staff.agent
        .post('/api/v1/auth/mfa/disable')
        .send({ password: STRONG_PASSWORD, code: codeFor(secret) })
        .expect(204);

      const me = await staff.agent.get('/api/v1/auth/me').expect(200);
      expect(bodyOf(me).mfa).toMatchObject({ enabled: false });
    });
  });

  describe('mandatory for the Limeira master and managers (SEG-16)', () => {
    it('starts a grace period at the first sign-in', async () => {
      const master = await world.limeiraMaster();

      const me = await master.agent.get('/api/v1/auth/me').expect(200);

      expect(bodyOf(me).mfa).toMatchObject({
        enabled: false,
        mandatory: true,
        setupRequired: false,
      });
      expect(typeof record(bodyOf(me).mfa).graceEndsAt).toBe('string');
    });

    it('after the grace period, allows only the setup until a factor is confirmed', async () => {
      const master = await world.limeiraMaster();
      await dataSource.query(
        `UPDATE users SET mfa_grace_until = now() - interval '1 day' WHERE email = $1`,
        [master.email],
      );
      const browser = world.browser();
      await browser
        .post('/api/v1/auth/login')
        .send({ email: master.email, password: STRONG_PASSWORD })
        .expect(200);

      const blocked = await browser.get('/api/v1/clients').expect(403);
      expect(errorCode(blocked)).toBe('mfa_setup_required');
      const me = await browser.get('/api/v1/auth/me').expect(200);
      expect(bodyOf(me).mfa).toMatchObject({ setupRequired: true });

      await enable(browser);

      await browser.get('/api/v1/clients').expect(200);
    });

    it('does not let a mandatory role turn it off', async () => {
      const master = await world.limeiraMaster();
      const { secret } = await enable(master.agent);
      await forgetUsedCodes();

      const refused = await master.agent
        .post('/api/v1/auth/mfa/disable')
        .send({ password: STRONG_PASSWORD, code: codeFor(secret) })
        .expect(403);

      expect(errorCode(refused)).toBe('forbidden');
    });
  });

  describe('operator reset', () => {
    it('removes the factor and ends the sessions of a person who lost the device', async () => {
      const staff = await staffPerson();
      await enable(staff.agent);

      const found = await app.get(MfaService).resetByOperator(staff.email);

      expect(found).toBe(true);
      await staff.agent.get('/api/v1/auth/me').expect(401);
      const login = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email: staff.email, password: STRONG_PASSWORD })
        .expect(200);
      expect(bodyOf(login).mfaRequired).toBeUndefined();
      expect(login.headers['set-cookie']?.[0]).toContain('cde_session=');
      const events: { type: string }[] = await dataSource.query(
        `SELECT type FROM events WHERE user_id = $1 AND type = 'mfa.reset'`,
        [staff.id],
      );
      expect(events).toHaveLength(1);
    });

    it('answers false for an address nobody has', async () => {
      await expect(
        app.get(MfaService).resetByOperator(`ghost-${Date.now()}@example.com`),
      ).resolves.toBe(false);
    });
  });

  async function staffPerson(): Promise<{
    agent: Agent;
    email: string;
    id: string;
  }> {
    const master = await world.limeiraMaster();
    return world.limeiraPerson(master.agent, 'staff');
  }
});
