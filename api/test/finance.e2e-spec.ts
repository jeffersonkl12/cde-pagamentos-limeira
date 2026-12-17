import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { toBusinessDate } from '@domain';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import { bodyOf, errorRule, list, record, text } from './support/json';
import { World } from './support/world';

describe('Payment milestones, charges and reports (e2e, M10)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let cast: Cast;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);
    cast = await buildCast(world);
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  const today = (): string => toBusinessDate(new Date());

  /** A started project whose first installment is unpaid and billed `daysAgo` days ago (due date `daysAgo` days in the past). */
  const unpaidFirst = async (
    from: Cast,
    daysLate: number,
  ): Promise<StartedProject> => {
    const project = await startedProject(from, { startOn: today() });
    await dataSource.query(
      `UPDATE installments SET paid_at = NULL, method = NULL WHERE proposal_id = $1 AND n = 1`,
      [project.proposalId],
    );
    await dataSource.query(
      `UPDATE charges SET due_on = current_date - $2::int WHERE proposal_id = $1`,
      [project.proposalId, daysLate],
    );
    return project;
  };

  const installments = async (
    agent: Cast['limeira'],
    project: StartedProject,
  ): Promise<Record<string, unknown>[]> =>
    list(
      (
        await agent
          .get(`/api/v1/projects/${project.id}/installments`)
          .expect(200)
      ).body,
    ).map(record);

  describe('installments of a project', () => {
    it('shows the three milestones, with the first paid and the others waiting', async () => {
      const project = await startedProject(cast, { startOn: today() });

      const rows = await installments(cast.master.agent, project);

      expect(rows.map((row) => row.milestone)).toEqual([
        'contract_signed',
        'basic_approved',
        'executive_approved',
      ]);
      expect(rows.map((row) => row.status)).toEqual([
        'paid',
        'planned',
        'planned',
      ]);
      expect(rows.map((row) => row.percentage)).toEqual([40, 30, 30]);
      expect(rows.every((row) => row.projectId === project.id)).toBe(true);
      const contract = await cast.master.agent
        .get(`/api/v1/proposals/${project.proposalId}/contract`)
        .expect(200);
      const total = rows.reduce<number>(
        (sum, row) => sum + Number(row.valueCents),
        0,
      );
      expect(total).toBe(Number(bodyOf(contract).valueCents));
    });

    it('is shown to the Limeira master, the client master and finance only (RN-FIN-07)', async () => {
      const project = await startedProject(cast, { startOn: today() });
      const url = `/api/v1/projects/${project.id}/installments`;

      await cast.limeira.get(url).expect(200);
      await cast.master.agent.get(url).expect(200);
      await cast.finance.get(url).expect(200);
      await cast.manager.get(url).expect(403);
      await cast.staff.agent.get(url).expect(403);
      await cast.limeiraManager.agent.get(url).expect(403);
      await cast.limeiraStaff.agent.get(url).expect(403);
      await cast.other.master.get(url).expect(404);
    });
  });

  describe('status of an installment', () => {
    it('is overdue after the due date, and counts the calendar days late', async () => {
      const project = await unpaidFirst(cast, 7);

      const [first] = await installments(cast.finance, project);

      expect(first?.status).toBe('overdue');
      expect(first?.daysOverdue).toBe(7);
      expect(first?.chargeId).toEqual(
        expect.stringMatching(/^COB-\d{4}-\d{4}$/),
      );
      expect(first?.paidAt).toBeNull();
    });

    it('follows the receipt: sent, returned (overdue again) and paid', async () => {
      const project = await unpaidFirst(cast, 2);
      const base = `/api/v1/proposals/${project.proposalId}/installments/1`;

      await cast.finance
        .post(`${base}/receipts`)
        .send({ note: 'paid by PIX' })
        .expect(201);
      expect((await installments(cast.finance, project))[0]?.status).toBe(
        'receipt_sent',
      );

      const contract = await cast.limeira
        .get(`/api/v1/proposals/${project.proposalId}/contract`)
        .expect(200);
      const receipt = record(
        list(record(list(bodyOf(contract).installments)[0]).receipts)[0],
      );
      await cast.limeira
        .post(`${base}/receipts/${text(receipt.id)}/return`)
        .send({ reason: 'payment not found' })
        .expect(200);
      expect((await installments(cast.finance, project))[0]?.status).toBe(
        'overdue',
      );

      await cast.limeira.post(`${base}/mark-paid`).expect(200);
      const [paid] = await installments(cast.finance, project);
      expect(paid?.status).toBe('paid');
      expect(paid?.daysOverdue).toBe(0);
      expect(paid?.method).toBe('manual');
    });
  });

  describe('new charge (RN-FIN-03)', () => {
    it('replaces an overdue charge, keeps the old one and the pause it caused', async () => {
      const project = await unpaidFirst(cast, 7);
      const url = `/api/v1/proposals/${project.proposalId}/installments/1/charge`;
      const before = await cast.master.agent
        .get(`/api/v1/projects/${project.id}/schedule`)
        .expect(200);
      expect(bodyOf(before).paused).toBe(true);
      const waited = Number(bodyOf(before).clientWaitBusinessDays);
      expect(waited).toBeGreaterThan(0);
      const oldCharge = text(
        (await installments(cast.master.agent, project))[0]?.chargeId,
      );

      const response = await cast.limeira.post(url).expect(200);

      const charge = record(
        record(list(bodyOf(response).installments)[0]).charge,
      );
      expect(text(charge.id)).not.toBe(oldCharge);
      expect(text(charge.dueOn) > today()).toBe(true);
      const [first] = await installments(cast.master.agent, project);
      expect(first?.status).toBe('charged');
      expect(first?.reissues).toBe(1);
      const rows: {
        id: string;
        cancelled_at: Date | null;
        replaces_id: string | null;
      }[] = await dataSource.query(
        `SELECT id, cancelled_at, replaces_id FROM charges WHERE proposal_id = $1 AND installment_n = 1 ORDER BY id`,
        [project.proposalId],
      );
      expect(rows).toHaveLength(2);
      expect(
        rows.find((row) => row.id === oldCharge)?.cancelled_at,
      ).not.toBeNull();
      expect(rows.find((row) => row.id === text(charge.id))?.replaces_id).toBe(
        oldCharge,
      );
      const after = await cast.master.agent
        .get(`/api/v1/projects/${project.id}/schedule`)
        .expect(200);
      expect(bodyOf(after).paused).toBe(false);
      expect(
        Number(bodyOf(after).clientWaitBusinessDays),
      ).toBeGreaterThanOrEqual(waited);
      const events: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM events WHERE type = 'charge.reissued' AND entity_id = $1`,
        [`${project.proposalId}/1`],
      );
      expect(Number(events[0]?.n)).toBe(1);
    });

    it('refuses while the charge is still on time, while a receipt waits, or for an installment not released', async () => {
      const onTime = await unpaidFirst(cast, 0);
      const early = await cast.limeira
        .post(`/api/v1/proposals/${onTime.proposalId}/installments/1/charge`)
        .expect(409);
      expect(errorRule(early)).toBe('RN-FIN-03');

      const waiting = await unpaidFirst(cast, 5);
      await cast.finance
        .post(`/api/v1/proposals/${waiting.proposalId}/installments/1/receipts`)
        .send({ note: 'sent' })
        .expect(201);
      await cast.limeira
        .post(`/api/v1/proposals/${waiting.proposalId}/installments/1/charge`)
        .expect(409);

      const planned = await startedProject(cast, { startOn: today() });
      await cast.limeira
        .post(`/api/v1/proposals/${planned.proposalId}/installments/2/charge`)
        .expect(409);
      await cast.limeira
        .post(`/api/v1/proposals/${planned.proposalId}/installments/9/charge`)
        .expect(404);
    });

    it('is Limeira master only', async () => {
      const project = await unpaidFirst(cast, 4);
      const url = `/api/v1/proposals/${project.proposalId}/installments/1/charge`;

      await cast.master.agent.post(url).expect(403);
      await cast.finance.post(url).expect(403);
      await cast.limeiraManager.agent.post(url).expect(403);
      await cast.other.master.post(url).expect(403);
    });
  });

  describe('dashboard and report', () => {
    let own: Cast;
    let overdue: StartedProject;
    let paid: StartedProject;

    beforeAll(async () => {
      own = await buildCast(world);
      overdue = await unpaidFirst(own, 40);
      paid = await startedProject(own, { startOn: today() });
    });

    it('lists the milestones of the company, the oldest due date first, with filters and pages', async () => {
      const all = await own.master.agent
        .get('/api/v1/finance/milestones')
        .expect(200);
      const items = list(bodyOf(all).items).map(record);
      expect(items).toHaveLength(6);
      expect(items.every((item) => item.clientId === own.clientId)).toBe(true);
      expect(items[0]?.status).toBe('overdue');
      expect(items[0]?.proposalId).toBe(overdue.proposalId);

      const late = await own.finance
        .get('/api/v1/finance/milestones?status=overdue')
        .expect(200);
      expect(list(bodyOf(late).items)).toHaveLength(1);
      const ofProject = await own.master.agent
        .get(`/api/v1/finance/milestones?projectId=${paid.id}`)
        .expect(200);
      expect(
        list(bodyOf(ofProject).items)
          .map(record)
          .map((item) => item.status),
      ).toEqual(['paid', 'planned', 'planned']);

      const first = await own.master.agent
        .get('/api/v1/finance/milestones?limit=4')
        .expect(200);
      const cursor = text(bodyOf(first).nextCursor);
      const second = await own.master.agent
        .get(`/api/v1/finance/milestones?limit=4&cursor=${cursor}`)
        .expect(200);
      const keys = [
        ...list(bodyOf(first).items),
        ...list(bodyOf(second).items),
      ].map(
        (item) => `${text(record(item).proposalId)}/${String(record(item).n)}`,
      );
      expect(keys).toHaveLength(6);
      expect(new Set(keys).size).toBe(6);
      expect(bodyOf(second).nextCursor).toBeUndefined();
      await own.master.agent
        .get('/api/v1/finance/milestones?status=nope')
        .expect(422);
    });

    it('keeps each company to its own milestones and only the money roles in', async () => {
      const other = await own.other.master
        .get('/api/v1/finance/milestones')
        .expect(200);
      expect(
        list(bodyOf(other).items)
          .map(record)
          .every((item) => item.clientId !== own.clientId),
      ).toBe(true);
      await own.master.agent
        .get(`/api/v1/finance/milestones?clientId=${cast.clientId}`)
        .expect(403);
      const limeira = await own.limeira
        .get(`/api/v1/finance/milestones?clientId=${own.clientId}`)
        .expect(200);
      expect(list(bodyOf(limeira).items)).toHaveLength(6);

      for (const agent of [
        own.manager,
        own.staff.agent,
        own.limeiraManager.agent,
        own.limeiraStaff.agent,
      ]) {
        await agent.get('/api/v1/finance/milestones').expect(403);
        await agent.get('/api/v1/finance/report').expect(403);
      }
    });

    it('totals what is contracted, paid, open, overdue and planned', async () => {
      const response = await own.master.agent
        .get('/api/v1/finance/report')
        .expect(200);
      const report = bodyOf(response);

      expect(report.asOf).toBe(today());
      const contracted = Number(report.contractedCents);
      expect(contracted).toBeGreaterThan(0);
      const paidCents = Number(report.paidCents);
      const openCents = Number(report.openCents);
      const plannedCents = Number(report.plannedCents);
      expect(paidCents + openCents + plannedCents).toBe(contracted);
      expect(Number(report.overdueCents)).toBeGreaterThan(0);
      expect(Number(report.overdueCents)).toBeLessThanOrEqual(openCents);
      const statuses = list(report.byStatus).map(record);
      expect(statuses.map((row) => row.status)).toEqual([
        'planned',
        'charged',
        'overdue',
        'receipt_sent',
        'receipt_returned',
        'paid',
      ]);
      expect(
        statuses.reduce<number>((sum, row) => sum + Number(row.count), 0),
      ).toBe(6);
      const aging = list(report.aging).map(record);
      expect(aging.map((row) => [row.bucket, row.count])).toEqual([
        ['1-7', 0],
        ['8-30', 0],
        ['31+', 1],
      ]);
      const clients = list(report.byClient).map(record);
      expect(clients).toHaveLength(1);
      expect(clients[0]?.clientId).toBe(own.clientId);
      expect(Number(clients[0]?.contractedCents)).toBe(contracted);
    });

    it('counts payments by month inside the period asked', async () => {
      const month = today().slice(0, 7);
      const within = await own.master.agent
        .get(`/api/v1/finance/report?from=${month}-01&to=${today()}`)
        .expect(200);
      const months = list(bodyOf(within).paidByMonth).map(record);
      expect(months).toHaveLength(1);
      expect(months[0]?.month).toBe(month);
      expect(months[0]?.count).toBe(1);

      const outside = await own.master.agent
        .get('/api/v1/finance/report?from=2000-01-01&to=2000-12-31')
        .expect(200);
      expect(list(bodyOf(outside).paidByMonth)).toHaveLength(0);
      await own.master.agent
        .get('/api/v1/finance/report?from=yesterday')
        .expect(422);
    });

    it('lets Limeira look at every company, or at one', async () => {
      const everyone = await own.limeira
        .get('/api/v1/finance/report')
        .expect(200);
      expect(list(bodyOf(everyone).byClient).length).toBeGreaterThanOrEqual(1);
      const one = await own.limeira
        .get(`/api/v1/finance/report?clientId=${own.clientId}`)
        .expect(200);
      expect(list(bodyOf(one).byClient)).toHaveLength(1);
      await own.master.agent
        .get(`/api/v1/finance/report?clientId=${cast.clientId}`)
        .expect(403);
    });
  });
});
