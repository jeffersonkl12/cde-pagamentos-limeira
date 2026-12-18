import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { addBusinessDays, addDays, toBusinessDate } from '@domain';
import { Test } from '@nestjs/testing';
import { configureApp } from '@common';
import {
  ApprovalRemindersService,
  JobRunner,
  JobsModule,
  JobsService,
} from '@jobs';
import { AppModule } from '../src/app.module';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import { publishPreliminaryStudy } from './support/files';
import { bodyOf, itemsOf, list, record, text } from './support/json';
import { World } from './support/world';

describe('Scheduled jobs, reminders and pendings (e2e, M12)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let cast: Cast;
  let runner: JobRunner;
  let reminders: ApprovalRemindersService;

  beforeAll(async () => {
    // The jobs module without the scheduler: nothing runs by itself, the tests call the jobs.
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, JobsModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    configureApp(app);
    await app.init();
    world = new World(app);
    dataSource = app.get(DataSource);
    runner = app.get(JobRunner);
    reminders = app.get(ApprovalRemindersService);
    cast = await buildCast(world);
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  const today = (): string => toBusinessDate(new Date());

  /** A project whose conceptual revision was shared: the client has to approve it. */
  const sharedConceptual = async (): Promise<StartedProject> => {
    const project = await startedProject(cast, { startOn: today() });
    await publishPreliminaryStudy(cast, project);
    await cast.limeiraStaff.agent
      .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
      .send({})
      .expect(201);
    return project;
  };

  const dueOf = async (project: StartedProject): Promise<string> => {
    const rows: { due: string }[] = await dataSource.query(
      `SELECT approval_due_on::text AS due FROM project_phases WHERE project_id = $1 AND phase = 'conceptual'`,
      [project.id],
    );
    return text(rows[0]?.due);
  };

  const reminderEvents = async (project: StartedProject): Promise<string[]> => {
    const rows: { event: string }[] = await dataSource.query(
      `SELECT payload->>'event' AS event FROM outbox
        WHERE kind = 'project.email' AND payload->>'projectId' = $1 AND payload->>'event' LIKE 'approval_reminder%'
        ORDER BY id`,
      [project.id],
    );
    return rows.map((row) => row.event);
  };

  describe('approval reminders (RN-PRZ-05)', () => {
    it('reminds two business days ahead, on the day and every 3 business days late, once each', async () => {
      const project = await sharedConceptual();
      const due = await dueOf(project);

      const twoBefore = subtractBusinessDays(due, 2);
      await reminders.run(twoBefore);
      await reminders.run(twoBefore);
      await reminders.run(due);
      await reminders.run(addBusinessDays(due, 3));
      await reminders.run(addBusinessDays(due, 3));

      expect(await reminderEvents(project)).toEqual([
        'approval_reminder_ahead',
        'approval_reminder_due',
        'approval_reminder_overdue',
      ]);
      const recipients: { to: string[] }[] = await dataSource.query(
        `SELECT payload->'to' AS to FROM outbox WHERE kind = 'project.email' AND payload->>'event' = 'approval_reminder_due' AND payload->>'projectId' = $1`,
        [project.id],
      );
      expect(recipients[0]?.to).toHaveLength(2);
    });

    it("puts the reminder in the bell of the client master and the coordinator, and the late one in the Limeira coordinator's", async () => {
      const project = await sharedConceptual();
      const due = await dueOf(project);

      await reminders.run(addBusinessDays(due, 3));

      const master = itemsOf(
        await cast.master.agent.get('/api/v1/notices').expect(200),
      );
      expect(
        master.some(
          (item) =>
            item.event === 'approval.reminder' && item.projectId === project.id,
        ),
      ).toBe(true);
      const coordinator = itemsOf(
        await cast.staff.agent.get('/api/v1/notices').expect(200),
      );
      expect(
        coordinator.some(
          (item) =>
            item.event === 'approval.reminder' && item.projectId === project.id,
        ),
      ).toBe(true);
      const limeira = itemsOf(
        await cast.limeiraStaff.agent.get('/api/v1/notices').expect(200),
      );
      expect(
        limeira.some(
          (item) =>
            item.event === 'approval.overdue' && item.projectId === project.id,
        ),
      ).toBe(true);
      const other = itemsOf(
        await cast.other.master.get('/api/v1/notices').expect(200),
      );
      expect(other.some((item) => item.projectId === project.id)).toBe(false);
    });

    it('does not press the client while a note waits for Limeira', async () => {
      const project = await sharedConceptual();
      const due = await dueOf(project);
      await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/notes`)
        .send({
          kind: 'issue',
          title: 'Door',
          body: 'Too narrow',
          phase: 'conceptual',
        })
        .expect(201);

      await reminders.run(due);

      expect(await reminderEvents(project)).toEqual([]);
    });

    it('stays quiet once the phase is approved', async () => {
      const project = await sharedConceptual();
      const due = await dueOf(project);
      await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/conceptual/approve`)
        .send({})
        .expect(200);

      await reminders.run(due);

      expect(await reminderEvents(project)).toEqual([]);
    });
  });

  describe('job runner', () => {
    it('records each run and does not relay it to n8n', async () => {
      const outcome = await runner.run('test_job', () =>
        Promise.resolve({ done: 3 }),
      );

      expect(outcome).toEqual({ ran: true, result: { done: 3 } });
      const rows: { type: string; details: Record<string, unknown> }[] =
        await dataSource.query(
          `SELECT type, details FROM events WHERE entity = 'job' AND entity_id = 'test_job' ORDER BY id DESC LIMIT 1`,
        );
      expect(rows[0]?.type).toBe('job.completed');
      expect(record(rows[0]?.details).result).toEqual({ done: 3 });
    });

    it('records a failure and keeps going', async () => {
      const outcome = await runner.run('test_failure', () =>
        Promise.reject(new Error('boom')),
      );

      expect(outcome).toEqual({ ran: false, reason: 'failed' });
      const rows: { type: string; details: Record<string, unknown> }[] =
        await dataSource.query(
          `SELECT type, details FROM events WHERE entity_id = 'test_failure' ORDER BY id DESC LIMIT 1`,
        );
      expect(rows[0]?.type).toBe('job.failed');
      expect(rows[0]?.details.error).toBe('boom');
    });

    it('lets only one worker run a job at a time', async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const first = runner.run('test_lock', async () => {
        await gate;
        return {};
      });
      await new Promise((resolve) => setTimeout(resolve, 100));

      const second = await runner.run('test_lock', () => Promise.resolve({}));
      release();
      const done = await first;

      expect(second).toEqual({ ran: false, reason: 'locked' });
      expect(done.ran).toBe(true);
      const again = await runner.run('test_lock', () => Promise.resolve({}));
      expect(again.ran).toBe(true);
    });
  });

  describe('clean up', () => {
    it('removes expired sessions and keeps the live ones', async () => {
      const before: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM sessions WHERE expires_at > now()`,
      );
      await dataSource.query(
        `INSERT INTO sessions (id, user_id, expires_at) SELECT 'expired-' || id::text, id, now() - interval '1 day' FROM users LIMIT 2`,
      );

      const outcome = await app.get(JobsService).cleanUp();

      expect(outcome.ran).toBe(true);
      const expired: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM sessions WHERE expires_at < now()`,
      );
      expect(expired[0]?.n).toBe('0');
      const after: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM sessions WHERE expires_at > now()`,
      );
      expect(after[0]?.n).toBe(before[0]?.n);
    });

    it('forgets login attempts older than the longest window and keeps recent ones', async () => {
      await dataSource.query('DELETE FROM rate_limit_hits');
      await dataSource.query(
        `INSERT INTO rate_limit_hits (bucket, key, hit_at) VALUES
           ('login:pair:day', 'old', now() - interval '3 days'),
           ('login:pair:day', 'recent', now() - interval '20 hours')`,
      );

      await app.get(JobsService).cleanUp();

      const left: { key: string }[] = await dataSource.query(
        `SELECT key FROM rate_limit_hits`,
      );
      expect(left.map((row) => row.key)).toEqual(['recent']);
    });
  });

  describe('schedule: the client wait (spec 18.3.4)', () => {
    it('counts an approval the client let expire as the client wait, not as Limeira delay', async () => {
      const project = await sharedConceptual();
      const url = `/api/v1/projects/${project.id}/schedule`;
      const onTime = await cast.master.agent.get(url).expect(200);
      expect(bodyOf(onTime).clientWaitBusinessDays).toBe(0);
      await dataSource.query(
        `UPDATE project_phases SET approval_due_on = $2 WHERE project_id = $1 AND phase = 'conceptual'`,
        [project.id, addDays(today(), -14)],
      );

      const late = await cast.master.agent.get(url).expect(200);

      expect(bodyOf(late).paused).toBe(false);
      expect(bodyOf(late).clientWaitBusinessDays).toBeGreaterThan(0);
    });
  });

  describe('pendings (RN-PRJ-08)', () => {
    const pendings = async (
      agent: Cast['limeira'],
      project: StartedProject,
    ): Promise<{
      client: Record<string, unknown>[];
      limeira: Record<string, unknown>[];
    }> => {
      const body = bodyOf(
        await agent.get(`/api/v1/projects/${project.id}/pendings`).expect(200),
      );
      return {
        client: list(body.client).map(record),
        limeira: list(body.limeira).map(record),
      };
    };

    it("puts the approval in the client's turn, with the deadline, and the revision in Limeira's before sharing", async () => {
      const project = await startedProject(cast, { startOn: today() });
      await publishPreliminaryStudy(cast, project);
      const before = await pendings(cast.master.agent, project);
      expect(before.limeira.map((item) => item.kind)).toContain(
        'share_revision',
      );
      expect(before.client.map((item) => item.kind)).not.toContain('approval');

      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
        .send({})
        .expect(201);

      const after = await pendings(cast.master.agent, project);
      const approval = after.client.find((item) => item.kind === 'approval');
      expect(approval).toMatchObject({ phase: 'conceptual' });
      expect(approval?.dueOn).toBe(await dueOf(project));
    });

    it('follows a note from one side to the other, and drops it when closed', async () => {
      const project = await sharedConceptual();
      const created = bodyOf(
        await cast.staff.agent
          .post(`/api/v1/projects/${project.id}/notes`)
          .send({
            kind: 'issue',
            title: 'Door',
            body: 'Too narrow',
            phase: 'conceptual',
          })
          .expect(201),
      );
      const id = text(created.id);
      const code = text(created.code);
      const notes = (side: Record<string, unknown>[]): unknown[] =>
        side
          .filter((item) => item.kind === 'note')
          .map((item) => item.reference);

      let state = await pendings(cast.limeira, project);
      expect(notes(state.limeira)).toEqual([code]);
      expect(notes(state.client)).toEqual([]);

      await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'Checking' })
        .expect(201);
      state = await pendings(cast.limeira, project);
      expect(notes(state.client)).toEqual([code]);
      expect(notes(state.limeira)).toEqual([]);

      await cast.staff.agent.post(`/api/v1/notes/${id}/close`).expect(200);
      state = await pendings(cast.limeira, project);
      expect(notes(state.client)).toEqual([]);
      expect(notes(state.limeira)).toEqual([]);
    });

    it('shows a released installment to the client and its receipt to Limeira', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await dataSource.query(
        `UPDATE installments SET released_at = now() WHERE proposal_id = $1 AND n = 2`,
        [project.proposalId],
      );
      await dataSource.query(
        `INSERT INTO charges (id, proposal_id, installment_n, value_cents, due_on)
         VALUES ('COB-9999-' || lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'), $1, 2, 100, current_date + 3)`,
        [project.proposalId],
      );

      let state = await pendings(cast.staff.agent, project);
      expect(
        state.client.find((item) => item.kind === 'payment'),
      ).toMatchObject({ reference: '2' });

      await dataSource.query(
        `INSERT INTO payment_receipts (proposal_id, installment_n, submitted_by) VALUES ($1, 2, $2)`,
        [project.proposalId, cast.master.id],
      );
      state = await pendings(cast.staff.agent, project);
      expect(state.client.some((item) => item.kind === 'payment')).toBe(false);
      expect(
        state.limeira.find((item) => item.kind === 'receipt_review'),
      ).toMatchObject({ reference: '2' });
    });

    it('is hidden from other companies', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await cast.other.master
        .get(`/api/v1/projects/${project.id}/pendings`)
        .expect(404);
    });
  });
});

/** The business day `count` days before `date` (the domain only counts forwards). */
function subtractBusinessDays(date: string, count: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  let remaining = count;
  while (remaining > 0) {
    day.setUTCDate(day.getUTCDate() - 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) {
      remaining -= 1;
    }
  }
  return day.toISOString().slice(0, 10);
}
