import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import { DataSource } from 'typeorm';
import { configureApp } from '@common';
import { HealthService } from '@health';
import { Mailer, NoticesService, OutboxDispatcher } from '@notifications';
import type { MailMessage } from '@notifications';
import { AppModule } from '../src/app.module';
import { Cast, buildCast } from './support/commerce';
import { bodyOf, itemsOf, list, record } from './support/json';
import { World, unique } from './support/world';

interface Hook {
  readonly url: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

// This suite delivers the whole outbox, which also clears the invitation tokens other suites read, so
// `npm run test:e2e` runs it alone, after the others.
describe('Outbox delivery and the bell (e2e, M12)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let dispatcher: OutboxDispatcher;
  let cast: Cast;
  let hook: Server;
  const hooks: Hook[] = [];
  const sent: MailMessage[] = [];
  const mail = { sent, failFor: new Set<string>() };
  let hookStatus = 200;
  let hookRedirect: string | null = null;

  const fakeMailer = {
    enabled: true,
    send: (message: MailMessage): Promise<void> => {
      if (mail.failFor.has(message.to)) {
        return Promise.reject(new Error(`rejected ${message.to}`));
      }
      mail.sent.push(message);
      return Promise.resolve();
    },
  };

  beforeAll(async () => {
    hook = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        hooks.push({
          url: request.url ?? '',
          headers: request.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
        if (hookRedirect !== null) {
          response.statusCode = 302;
          response.setHeader('Location', hookRedirect);
          response.end();
          return;
        }
        response.statusCode = hookStatus;
        response.end('{}');
      });
    });
    await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
    const address = hook.address();
    const port =
      typeof address === 'object' && address !== null ? address.port : 0;
    process.env.N8N_WEBHOOK = `http://127.0.0.1:${port}/hook`;
    process.env.N8N_SECRET = 'a-secret-with-enough-length';

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Mailer)
      .useValue(fakeMailer)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    configureApp(app);
    await app.init();
    world = new World(app);
    dataSource = app.get(DataSource);
    dispatcher = app.get(OutboxDispatcher);
    cast = await buildCast(world);
  });

  beforeEach(async () => {
    await world.resetRateLimits();
    mail.sent.length = 0;
    mail.failFor.clear();
    hooks.length = 0;
    hookStatus = 200;
  });

  afterAll(async () => {
    await app.close();
    await new Promise<void>((resolve) => hook.close(() => resolve()));
  });

  /** Makes every message in the outbox due now, so a test does not wait for the backoff. */
  const dueNow = (): Promise<unknown> =>
    dataSource.query(
      `UPDATE outbox SET available_at = now() WHERE processed_at IS NULL AND dead_at IS NULL`,
    );

  /** Delivers everything pending, so a test starts from an empty queue. */
  const drain = async (): Promise<void> => {
    await dueNow();
    await dispatcher.dispatch(500);
    mail.sent.length = 0;
    hooks.length = 0;
  };

  describe('e-mail', () => {
    it('sends an invitation with the link, then clears the token from the outbox (SEG-17)', async () => {
      await drain();
      const email = `ana-${unique()}@${world.companyDomain}`;
      await cast.limeira
        .post('/api/v1/staff')
        .send({
          name: `Ana ${unique()}`,
          email,
          role: 'staff',
          canAddPeople: false,
        })
        .expect(201);
      const token = await world.invitationTokenFor(email);

      await dueNow();
      await dispatcher.dispatch(500);

      const message = mail.sent.find((item) => item.to === email.toLowerCase());
      expect(message?.subject).toBe('Defina sua senha no CDE Limeira');
      expect(message?.text).toContain(
        `/definir-senha?token=${encodeURIComponent(token)}`,
      );
      const rows: { payload: unknown; processed_at: Date | null }[] =
        await dataSource.query(
          `SELECT payload, processed_at FROM outbox WHERE kind = 'invitation.email' AND id = (SELECT max(id) FROM outbox WHERE kind = 'invitation.email')`,
        );
      expect(rows[0]?.processed_at).not.toBeNull();
      expect(rows[0]?.payload).toEqual({});
    });

    it('retries a failed message later and keeps the reason', async () => {
      await drain();
      const to = `fail-${unique()}@example.test`;
      await dataSource.query(
        `INSERT INTO outbox (kind, payload) VALUES ('project.email', $1::jsonb)`,
        [JSON.stringify({ event: 'note_created', to: [to], code: 'N-1' })],
      );
      mail.failFor.add(to);

      const first = await dispatcher.dispatch(500);

      expect(first.failed).toBe(1);
      const rows: { attempts: number; last_error: string; waits: boolean }[] =
        await dataSource.query(
          `SELECT attempts, last_error, available_at > now() + interval '20 seconds' AS waits
             FROM outbox WHERE payload->'to' @> $1::jsonb`,
          [JSON.stringify([to])],
        );
      expect(rows[0]).toMatchObject({ attempts: 1, waits: true });
      expect(rows[0]?.last_error).toContain(to);

      // Not due yet: nothing is sent again.
      expect((await dispatcher.dispatch(500)).sent).toBe(0);

      mail.failFor.clear();
      await dueNow();
      expect((await dispatcher.dispatch(500)).sent).toBe(1);
      expect(mail.sent.map((item) => item.to)).toEqual([to]);
    });

    it('retries only the recipients that did not get the message', async () => {
      await drain();
      const good = `good-${unique()}@example.test`;
      const bad = `bad-${unique()}@example.test`;
      await dataSource.query(
        `INSERT INTO outbox (kind, payload) VALUES ('contract.email', $1::jsonb)`,
        [JSON.stringify({ event: 'signed', to: [good, bad] })],
      );
      mail.failFor.add(bad);

      await dispatcher.dispatch(500);
      expect(mail.sent.map((item) => item.to)).toEqual([good]);

      mail.failFor.clear();
      mail.sent.length = 0;
      await dueNow();
      await dispatcher.dispatch(500);
      expect(mail.sent.map((item) => item.to)).toEqual([bad]);
    });

    it('gives up after 20 attempts and drops the token it was carrying', async () => {
      await drain();
      const to = `dead-${unique()}@example.test`;
      const inserted: { id: string }[] = await dataSource.query(
        `INSERT INTO outbox (kind, payload, attempts) VALUES ('invitation.email', $1::jsonb, 19) RETURNING id`,
        [JSON.stringify({ to, name: 'X', token: 'single-use-token' })],
      );
      mail.failFor.add(to);

      const report = await dispatcher.dispatch(500);

      expect(report.dead).toBe(1);
      const rows: { dead_at: Date | null; payload: Record<string, unknown> }[] =
        await dataSource.query(
          `SELECT dead_at, payload FROM outbox WHERE id = $1`,
          [inserted[0]?.id],
        );
      expect(rows[0]?.dead_at).not.toBeNull();
      expect(rows[0]?.payload.token).toBeUndefined();
      mail.failFor.clear();
      await dueNow();
      expect((await dispatcher.dispatch(500)).sent).toBe(0);
    });
  });

  describe('webhook to n8n', () => {
    it('posts the committed events, signed with the shared secret', async () => {
      await drain();
      const email = `hook-${unique()}@${world.companyDomain}`;
      await cast.limeira
        .post('/api/v1/staff')
        .send({
          name: 'Hook Person',
          email,
          role: 'staff',
          canAddPeople: false,
        })
        .expect(201);

      await dueNow();
      await dispatcher.dispatch(500);

      expect(hooks).toHaveLength(1);
      const [received] = hooks;
      expect(received?.headers['x-cde-segredo']).toBe(
        'a-secret-with-enough-length',
      );
      const expected = `sha256=${createHmac(
        'sha256',
        'a-secret-with-enough-length',
      )
        .update(received?.body ?? '')
        .digest('hex')}`;
      expect(received?.headers['x-cde-assinatura']).toBe(expected);
      const body = record(JSON.parse(received?.body ?? '{}'));
      expect(body.schema).toBe(1);
      const events = list(body.eventos).map(record);
      expect(events.map((event) => event.type)).toContain('staff.created');
      expect(events.every((event) => typeof event.id === 'number')).toBe(true);
      expect(
        events.some((event) => String(event.type).startsWith('login')),
      ).toBe(false);
    });

    it('does not follow a redirect, so the shared secret never travels to another address', async () => {
      await drain();
      await cast.limeira
        .post('/api/v1/staff')
        .send({
          name: 'Redirect Person',
          email: `redirect-${unique()}@${world.companyDomain}`,
          role: 'staff',
          canAddPeople: false,
        })
        .expect(201);
      hooks.length = 0;
      hookRedirect = '/elsewhere';

      try {
        const result = await dispatcher.dispatch(500);

        expect(result.failed).toBeGreaterThan(0);
        expect(hooks.map((hook) => hook.url)).toEqual(['/hook']);
      } finally {
        hookRedirect = null;
      }
    });

    it('keeps the events when n8n is down and sends them once it is back', async () => {
      await drain();
      await cast.limeira
        .post('/api/v1/staff')
        .send({
          name: 'Retry Person',
          email: `retry-${unique()}@${world.companyDomain}`,
          role: 'staff',
          canAddPeople: false,
        })
        .expect(201);
      hookStatus = 503;

      const failed = await dispatcher.dispatch(500);
      expect(failed.failed).toBeGreaterThan(0);

      hookStatus = 200;
      await dueNow();
      const ok = await dispatcher.dispatch(500);
      expect(ok.sent).toBeGreaterThan(0);
      const pending: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM outbox WHERE kind = 'n8n.event' AND processed_at IS NULL`,
      );
      expect(pending[0]?.n).toBe('0');
    });
  });

  describe('deep health', () => {
    it('reports the outbox and raises the alarm for something stuck or dead', async () => {
      await drain();
      await dataSource.query(`DELETE FROM outbox WHERE dead_at IS NOT NULL`);
      const calm = await app.get(HealthService).checkDeep();
      expect(calm.outbox).toMatchObject({ pending: 0, dead: 0, alarm: false });

      await dataSource.query(
        `INSERT INTO outbox (kind, payload, created_at) VALUES ('project.email', '{}'::jsonb, now() - interval '45 minutes')`,
      );
      const stuck = await app.get(HealthService).checkDeep();
      expect(stuck.outbox?.alarm).toBe(true);
      expect(stuck.outbox?.oldestMinutes).toBeGreaterThanOrEqual(45);
      await dataSource.query(
        `DELETE FROM outbox WHERE kind = 'project.email' AND payload = '{}'::jsonb`,
      );
    });
  });

  describe('the bell (spec 9.5)', () => {
    const publish = (
      side: 'client' | 'limeira',
      roles: string[],
      event: string,
    ): Promise<void> =>
      dataSource.transaction((manager) =>
        app.get(NoticesService).publish(manager, {
          side,
          ...(side === 'client' ? { clientId: cast.clientId } : {}),
          event,
          params: { n: 1 },
          roles,
        }),
      );

    it('shows a notice to the profiles it is addressed to, in its own company only', async () => {
      await publish('client', ['master', 'finance'], 'installment.released');

      const asMaster = await cast.master.agent
        .get('/api/v1/notices')
        .expect(200);
      expect(itemsOf(asMaster).map((item) => item.event)).toContain(
        'installment.released',
      );
      const asFinance = await cast.finance.get('/api/v1/notices').expect(200);
      expect(itemsOf(asFinance).map((item) => item.event)).toContain(
        'installment.released',
      );
      const asStaff = await cast.staff.agent.get('/api/v1/notices').expect(200);
      expect(itemsOf(asStaff).map((item) => item.event)).not.toContain(
        'installment.released',
      );
      const asOther = await cast.other.master
        .get('/api/v1/notices')
        .expect(200);
      expect(itemsOf(asOther)).toEqual([]);
      const asLimeira = await cast.limeira.get('/api/v1/notices').expect(200);
      expect(itemsOf(asLimeira).map((item) => item.event)).not.toContain(
        'installment.released',
      );
    });

    it('marks notices as read for one person only', async () => {
      await publish('client', ['master'], 'approval.by_other');
      const before = await cast.master.agent
        .get('/api/v1/notices/unread-count')
        .expect(200);
      expect(Number(bodyOf(before).unread)).toBeGreaterThan(0);
      const [first] = itemsOf(
        await cast.master.agent.get('/api/v1/notices?unread=true').expect(200),
      );
      const id = String(first?.id);

      await cast.master.agent.post(`/api/v1/notices/${id}/read`).expect(204);
      await cast.master.agent.post(`/api/v1/notices/${id}/read`).expect(204);

      const unread = itemsOf(
        await cast.master.agent.get('/api/v1/notices?unread=true').expect(200),
      );
      expect(unread.map((item) => item.id)).not.toContain(first?.id);
      const all = itemsOf(
        await cast.master.agent.get('/api/v1/notices').expect(200),
      );
      expect(all.find((item) => item.id === first?.id)?.read).toBe(true);
      // A notice from another company looks like one that does not exist.
      await cast.other.master.post(`/api/v1/notices/${id}/read`).expect(404);
      await cast.other.master.post('/api/v1/notices/abc/read').expect(404);
    });

    it('reads everything at once', async () => {
      await publish('client', ['master'], 'one');
      await publish('client', ['master'], 'two');

      await cast.master.agent.post('/api/v1/notices/read-all').expect(204);

      const count = await cast.master.agent
        .get('/api/v1/notices/unread-count')
        .expect(200);
      expect(bodyOf(count).unread).toBe(0);
    });
  });
});
