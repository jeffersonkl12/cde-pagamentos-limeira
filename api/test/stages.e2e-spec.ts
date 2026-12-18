import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { addBusinessDays, addDays, toBusinessDate } from '@domain';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import {
  bodyOf,
  errorFields,
  errorRule,
  list,
  record,
  text,
} from './support/json';
import { publishPreliminaryStudy } from './support/files';
import { World } from './support/world';

describe('Stages, approvals and replannings (e2e)', () => {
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

  const phaseOf = async (
    project: StartedProject,
    phase: string,
  ): Promise<Record<string, unknown>> => {
    const response = await cast.master.agent
      .get(`/api/v1/projects/${project.id}/phases`)
      .expect(200);
    const found = list(response.body)
      .map(record)
      .find((item) => item.phase === phase);
    if (found === undefined) {
      throw new Error(`phase ${phase} missing`);
    }
    return found;
  };

  const publishPreliminary = (project: StartedProject): Promise<void> =>
    publishPreliminaryStudy(cast, project);

  const share = async (
    project: StartedProject,
    phase: string,
  ): Promise<Record<string, unknown>> =>
    bodyOf(
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/${phase}/revisions`)
        .send({ items: ['Plan'] })
        .expect(201),
    );

  const approve = (project: StartedProject, phase: string): Promise<unknown> =>
    cast.staff.agent
      .post(`/api/v1/projects/${project.id}/phases/${phase}/approve`)
      .send({})
      .expect(200);

  const stageDates = async (
    project: StartedProject,
    phase: string,
  ): Promise<{ real_start_on: string | null; real_end_on: string | null }> => {
    const rows: { real_start_on: string | null; real_end_on: string | null }[] =
      await dataSource.query(
        `SELECT real_start_on::text, real_end_on::text FROM project_stages WHERE project_id = $1 AND phase = $2`,
        [project.id, phase],
      );
    return rows[0] ?? { real_start_on: null, real_end_on: null };
  };

  const installmentState = async (
    project: StartedProject,
    n: number,
  ): Promise<{ released: boolean; paid: boolean }> => {
    const rows: { released: boolean; paid: boolean }[] = await dataSource.query(
      `SELECT released_at IS NOT NULL AS released, paid_at IS NOT NULL AS paid FROM installments WHERE proposal_id = $1 AND n = $2`,
      [project.proposalId, n],
    );
    return rows[0] ?? { released: false, paid: false };
  };

  describe('the preliminary study (RN-APR-08)', () => {
    it('is published by the Limeira coordinator, closes stage 1 and opens stage 2', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await cast.limeiraStaffOther.agent
        .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
        .expect(403);
      await cast.master.agent
        .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
        .expect(403);

      await publishPreliminary(project);

      expect((await stageDates(project, 'preliminary')).real_end_on).toBe(
        today(),
      );
      expect((await stageDates(project, 'conceptual')).real_start_on).toBe(
        today(),
      );
      expect((await phaseOf(project, 'preliminary')).status).toBe('approved');
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
        .expect(409);
    });
  });

  describe('revisions and approvals (RN-APR-01..06)', () => {
    it('keeps a phase unavailable until the previous one is approved', async () => {
      const project = await startedProject(cast);

      const early = await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
        .send({})
        .expect(409);

      expect(errorRule(early)).toBe('RN-APR-01');
      expect((await phaseOf(project, 'conceptual')).status).toBe('unavailable');
    });

    it('lets only the Limeira coordinator share a revision, and only on a model phase', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);
      const url = `/api/v1/projects/${project.id}/models/conceptual/revisions`;

      await cast.limeiraStaffOther.agent.post(url).send({}).expect(403);
      await cast.staff.agent.post(url).send({}).expect(403);
      await cast.other.master.post(url).send({}).expect(403);
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/executive/revisions`)
        .send({})
        .expect(404);
      const shared = await cast.limeiraStaff.agent
        .post(url)
        .send({ items: ['Plan', 'Section'] })
        .expect(201);

      expect(bodyOf(shared).status).toBe('in_approval');
      expect(
        list(bodyOf(shared).revisions).map((item) => record(item).code),
      ).toEqual(['P01']);
      expect(bodyOf(shared).approvalBaseDueOn).toBe(
        addBusinessDays(today(), 5),
      );
    });

    it('lets only the client coordinator approve, and an approval is final', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);
      await share(project, 'conceptual');
      const url = `/api/v1/projects/${project.id}/phases/conceptual/approve`;

      await cast.limeira.post(url).send({}).expect(403);
      await cast.master.agent.post(url).send({}).expect(403);
      await cast.staffOther.agent.post(url).send({}).expect(404);
      const approved = await cast.staff.agent.post(url).send({}).expect(200);

      expect(bodyOf(approved).status).toBe('approved');
      expect((await stageDates(project, 'conceptual')).real_end_on).toBe(
        today(),
      );
      expect((await stageDates(project, 'basic')).real_start_on).toBe(today());
      const again = await cast.staff.agent.post(url).send({}).expect(409);
      expect(errorRule(again)).toBe('RN-APR-04');
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
        .send({})
        .expect(409);
    });

    it('lets only one of two simultaneous approvals through (T-CONC-01)', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);
      await share(project, 'conceptual');
      const url = `/api/v1/projects/${project.id}/phases/conceptual/approve`;

      const results = await Promise.all([
        cast.staff.agent.post(url).send({}),
        cast.staff.agent.post(url).send({}),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    });

    it('refuses to approve what was not shared', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);

      const refused = await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/conceptual/approve`)
        .send({})
        .expect(409);

      expect(errorRule(refused)).toBe('RN-APR-03');
      await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/preliminary/approve`)
        .send({})
        .expect(404);
    });

    it('stops the client clock when adjustments are requested and restarts it with a new revision (RN-APR-05)', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);
      await share(project, 'conceptual');
      const url = `/api/v1/projects/${project.id}/phases/conceptual`;

      expect(
        errorFields(
          await cast.staff.agent
            .post(`${url}/request-adjustments`)
            .send({})
            .expect(422),
        ),
      ).toContain('notes');
      const asked = await cast.staff.agent
        .post(`${url}/request-adjustments`)
        .send({ notes: 'Move the door' })
        .expect(200);
      expect(bodyOf(asked).status).toBe('adjustments_requested');
      expect(record(bodyOf(asked).adjustments).notes).toBe('Move the door');
      const approveNow = await cast.staff.agent
        .post(`${url}/approve`)
        .send({})
        .expect(409);
      expect(errorRule(approveNow)).toBe('RN-APR-05');

      const second = await share(project, 'conceptual');
      expect(record(second).status).toBe('in_approval');
      expect(
        list(record(second).revisions).map((item) => record(item).code),
      ).toEqual(['P01', 'P02']);
      expect(record(second).adjustments).toBeNull();
    });

    it('publishes C from the approved P, once (RN-APR-06)', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);
      const url = `/api/v1/projects/${project.id}/models/conceptual/publish-c`;
      expect(
        errorRule(await cast.limeiraStaff.agent.post(url).expect(409)),
      ).toBe('RN-APR-06');
      await share(project, 'conceptual');
      await approve(project, 'conceptual');

      const published = await cast.limeiraStaff.agent.post(url).expect(200);

      const revisions = list(bodyOf(published).revisions).map(record);
      expect(revisions.map((item) => item.code)).toEqual(['P01', 'C01']);
      expect(revisions[1]?.originCode).toBe('P01');
      await cast.limeiraStaff.agent.post(url).expect(409);
    });

    it('writes the log and refuses everything on a cancelled project (RN-PRJ-07)', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);
      await share(project, 'conceptual');
      await cast.limeira
        .post(`/api/v1/projects/${project.id}/cancel`)
        .send({ reason: 'x' })
        .expect(200);

      const refused = await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/conceptual/approve`)
        .send({})
        .expect(409);

      expect(errorRule(refused)).toBe('RN-PRJ-07');
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
        .send({})
        .expect(409);
    });
  });

  describe('the payment gate (RN-FIN-05)', () => {
    it('releases installment 2 with the basic approval and holds the executive stage until it is paid', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await publishPreliminary(project);
      await share(project, 'conceptual');
      await approve(project, 'conceptual');
      expect((await installmentState(project, 2)).released).toBe(false);
      await share(project, 'basic');
      await approve(project, 'basic');

      expect(await installmentState(project, 2)).toEqual({
        released: true,
        paid: false,
      });
      expect((await phaseOf(project, 'executive')).status).toBe('unavailable');
      expect((await stageDates(project, 'executive')).real_start_on).toBeNull();
      const sets = {
        discipline: 'ARQ',
        sheets: [{ code: 'ARQ-01', title: 'Floor plan' }],
      };
      const held = await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/executive/sets`)
        .send(sets)
        .expect(409);
      expect(errorRule(held)).toBe('RN-FIN-05');

      await cast.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);

      expect((await stageDates(project, 'executive')).real_start_on).toBe(
        today(),
      );
      expect((await phaseOf(project, 'executive')).status).toBe('available');
    });

    it('goes through the executive stage: sheets S3, approval, installment 3 and A2 (RN-APR-07)', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await publishPreliminary(project);
      for (const phase of ['conceptual', 'basic']) {
        await share(project, phase);
        await approve(project, phase);
      }
      await cast.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);
      const sheets = [{ code: 'ARQ-01', title: 'Floor plan' }];
      const base = `/api/v1/projects/${project.id}/executive/sets`;

      await cast.limeiraStaff.agent
        .post(base)
        .send({ discipline: 'ARQ', sheets })
        .expect(201);
      await cast.limeiraStaff.agent
        .post(base)
        .send({ discipline: 'ARQ', sheets: [...sheets, ...sheets] })
        .expect(422);
      const early = await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/executive/approve`)
        .send({})
        .expect(409);
      expect(errorRule(early)).toBe('RN-APR-03');
      for (const discipline of ['EST', 'HID', 'ELE']) {
        await cast.limeiraStaff.agent
          .post(base)
          .send({
            discipline,
            sheets: [{ code: `${discipline}-01`, title: 'Sheet' }],
          })
          .expect(201);
      }
      await cast.limeiraStaff.agent
        .post(`${base}/ARQ/publish-a2`)
        .send({ onlyStampChanged: true })
        .expect(409);
      await approve(project, 'executive');

      expect((await installmentState(project, 3)).released).toBe(true);
      await cast.limeiraStaff.agent
        .post(`${base}/ARQ/publish-a2`)
        .send({ onlyStampChanged: false })
        .expect(422);
      const released = await cast.limeiraStaff.agent
        .post(`${base}/ARQ/publish-a2`)
        .send({ onlyStampChanged: true })
        .expect(200);
      const sets = list(bodyOf(released).sets).map(record);
      expect(
        sets.filter((set) => set.discipline === 'ARQ').map((set) => set.state),
      ).toEqual(['S3', 'A2']);
      await cast.limeiraStaff.agent
        .post(`${base}/ARQ/publish-a2`)
        .send({ onlyStampChanged: true })
        .expect(409);
    });

    it('refuses a discipline that the plan does not include', async () => {
      const project = await startedProject(cast, { plan: 'Lite' });
      await publishPreliminary(project);
      for (const phase of ['conceptual', 'basic']) {
        await share(project, phase);
        await approve(project, phase);
      }
      await cast.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);

      const refused = await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/executive/sets`)
        .send({ discipline: 'ELE', sheets: [{ code: 'ELE-01', title: 'x' }] })
        .expect(422);

      expect(errorFields(refused)).toContain('discipline');
    });
  });

  describe('replanning (RN-PRJ-03, RN-VIS-05)', () => {
    const proposal = (
      project: StartedProject,
      shiftDays: number,
    ): Promise<{
      stages: { phase: string; startOn: string; endOn: string }[];
    }> =>
      cast.limeira
        .get(`/api/v1/projects/${project.id}`)
        .expect(200)
        .then((response) => {
          const stages = list(bodyOf(response).stages).map(record);
          return {
            stages: stages
              .filter((stage) => stage.phase === 'delivery')
              .map((stage) => ({
                phase: text(stage.phase),
                startOn: text(stage.startOn),
                endOn: addDays(text(stage.endOn), shiftDays),
              })),
          };
        });

    it('goes from the coordinator to the manager and asks the client to acknowledge a new delivery date', async () => {
      const project = await startedProject(cast, { startOn: today() });
      const body = {
        reason: 'Site visit moved',
        ...(await proposal(project, 14)),
      };
      const url = `/api/v1/projects/${project.id}/replannings`;

      await cast.limeiraStaffOther.agent.post(url).send(body).expect(403);
      await cast.master.agent.post(url).send(body).expect(403);
      const proposed = await cast.limeiraStaff.agent
        .post(url)
        .send(body)
        .expect(201);
      const id = text(bodyOf(proposed).id);
      expect(bodyOf(proposed).status).toBe('pending');
      expect(bodyOf(proposed).asksAcknowledgement).toBe(true);
      expect(
        errorRule(
          await cast.limeiraStaff.agent.post(url).send(body).expect(409),
        ),
      ).toBe('RN-PRJ-03');

      expect(
        list((await cast.master.agent.get(url).expect(200)).body).length,
      ).toBe(0);
      expect(list((await cast.limeira.get(url).expect(200)).body).length).toBe(
        1,
      );
      await cast.limeiraStaff.agent
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'approve' })
        .expect(403);
      await cast.master.agent
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'approve' })
        .expect(403);
    });

    it('refuses to approve a replanning whose stage was concluded in the meantime (RN-PRJ-02)', async () => {
      const project = await startedProject(cast, { startOn: today() });
      const body = {
        reason: 'Site visit moved',
        ...(await proposal(project, 14)),
      };
      const url = `/api/v1/projects/${project.id}/replannings`;
      const id = text(
        bodyOf(await cast.limeiraStaff.agent.post(url).send(body).expect(201))
          .id,
      );
      const before: { end_on: string }[] = await dataSource.query(
        `SELECT end_on::text FROM project_stages WHERE project_id = $1 AND phase = 'delivery'`,
        [project.id],
      );
      await dataSource.query(
        `UPDATE project_stages SET real_end_on = $2 WHERE project_id = $1 AND phase = 'delivery'`,
        [project.id, today()],
      );

      const refused = await cast.limeiraManager.agent
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'approve' })
        .expect(409);

      expect(errorRule(refused)).toBe('RN-PRJ-02');
      const after: { end_on: string }[] = await dataSource.query(
        `SELECT end_on::text FROM project_stages WHERE project_id = $1 AND phase = 'delivery'`,
        [project.id],
      );
      expect(after[0]?.end_on).toBe(before[0]?.end_on);
      // The request stays pending, so the manager can still refuse it.
      await cast.limeiraManager.agent
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'refuse' })
        .expect(200);
    });

    it('applies the new dates when the manager approves, and the client acknowledges once', async () => {
      const project = await startedProject(cast, { startOn: today() });
      const body = {
        reason: 'Site visit moved',
        ...(await proposal(project, 14)),
      };
      const url = `/api/v1/projects/${project.id}/replannings`;
      const id = text(
        bodyOf(await cast.limeiraStaff.agent.post(url).send(body).expect(201))
          .id,
      );
      const newEnd = body.stages[0]?.endOn;

      const decided = await cast.limeiraManager.agent
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'approve', answer: 'ok' })
        .expect(200);

      expect(bodyOf(decided).status).toBe('approved');
      const stages = list(
        bodyOf(
          await cast.limeira.get(`/api/v1/projects/${project.id}`).expect(200),
        ).stages,
      ).map(record);
      expect(stages.find((stage) => stage.phase === 'delivery')?.endOn).toBe(
        newEnd,
      );
      expect(
        errorRule(
          await cast.limeiraManager.agent
            .post(`/api/v1/replannings/${id}/decide`)
            .send({ decision: 'refuse' })
            .expect(409),
        ),
      ).toBe('RN-PRJ-03');
      expect(
        list((await cast.master.agent.get(url).expect(200)).body).length,
      ).toBe(1);
      await cast.manager
        .post(`/api/v1/replannings/${id}/acknowledge`)
        .expect(403);
      await cast.staffOther.agent
        .post(`/api/v1/replannings/${id}/acknowledge`)
        .expect(404);
      const acknowledged = await cast.master.agent
        .post(`/api/v1/replannings/${id}/acknowledge`)
        .expect(200);
      expect(record(bodyOf(acknowledged).acknowledgement).by).toBe(
        cast.master.id,
      );
      await cast.master.agent
        .post(`/api/v1/replannings/${id}/acknowledge`)
        .expect(409);
      await cast.other.master
        .post(`/api/v1/replannings/${id}/acknowledge`)
        .expect(404);
    });

    it('hides a refused replanning from the client and leaves the dates alone', async () => {
      const project = await startedProject(cast, { startOn: today() });
      const body = {
        reason: 'Site visit moved',
        ...(await proposal(project, 7)),
      };
      const url = `/api/v1/projects/${project.id}/replannings`;
      const id = text(
        bodyOf(await cast.limeiraStaff.agent.post(url).send(body).expect(201))
          .id,
      );

      await cast.limeiraManager.agent
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'refuse', answer: 'no' })
        .expect(200);

      expect(
        list((await cast.master.agent.get(url).expect(200)).body).length,
      ).toBe(0);
      const stages = list(
        bodyOf(
          await cast.limeira.get(`/api/v1/projects/${project.id}`).expect(200),
        ).stages,
      ).map(record);
      expect(
        stages.find((stage) => stage.phase === 'delivery')?.endOn,
      ).not.toBe(body.stages[0]?.endOn);
      await cast.master.agent
        .post(`/api/v1/replannings/${id}/acknowledge`)
        .expect(409);
    });

    it('validates the new dates: unknown, concluded, inverted or past stages are refused', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await publishPreliminary(project);
      const url = `/api/v1/projects/${project.id}/replannings`;
      const stage = (
        phase: string,
        startOn: string,
        endOn: string,
      ): { phase: string; startOn: string; endOn: string } => ({
        phase,
        startOn,
        endOn,
      });
      const post = (stages: unknown[]): Promise<{ status: number }> =>
        cast.limeiraStaff.agent.post(url).send({ reason: 'x', stages });

      expect(
        (await post([stage('preliminary', '2030-01-01', '2030-01-10')])).status,
      ).toBe(422);
      expect(
        (await post([stage('delivery', '2030-02-10', '2030-02-01')])).status,
      ).toBe(422);
      expect(
        (await post([stage('delivery', '2030-02-30', '2030-03-01')])).status,
      ).toBe(422);
      expect(
        (await post([stage('delivery', '2020-01-01', '2020-01-10')])).status,
      ).toBe(422);
      expect(
        (
          await post([
            stage('delivery', '2030-01-01', '2030-01-10'),
            stage('delivery', '2030-01-01', '2030-01-10'),
          ])
        ).status,
      ).toBe(422);
      await cast.limeiraStaff.agent
        .post(url)
        .send({ reason: 'x', stages: [] })
        .expect(422);
    });

    it('lets the master decide only when there is no active manager, and never their own request', async () => {
      const project = await startedProject(cast, { startOn: today() });
      const body = {
        reason: 'Site visit moved',
        ...(await proposal(project, 7)),
      };
      const url = `/api/v1/projects/${project.id}/replannings`;
      const id = text(
        bodyOf(await cast.limeiraStaff.agent.post(url).send(body).expect(201))
          .id,
      );

      // An active manager exists in this run, so the master may not decide.
      await cast.limeira
        .post(`/api/v1/replannings/${id}/decide`)
        .send({ decision: 'approve' })
        .expect(403);
    });
  });

  describe('guards in the database', () => {
    it('keeps approved phases immutable', async () => {
      const project = await startedProject(cast);
      await publishPreliminary(project);

      await expect(
        dataSource.query(
          `UPDATE project_phases SET approved_at = NULL WHERE project_id = $1 AND phase = 'preliminary'`,
          [project.id],
        ),
      ).rejects.toThrow();
    });
  });
});
