import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { toBusinessDate } from '@domain';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  buildCast,
  proposalReadyToStart,
  startedProject,
} from './support/commerce';
import {
  bodyOf,
  errorFields,
  errorRule,
  itemsOf,
  list,
  record,
  text,
} from './support/json';
import { World, unique } from './support/world';

describe('Projects (e2e)', () => {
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

  // The business day in São Paulo, as the server sees it.
  const today = (): string => toBusinessDate(new Date());

  describe('starting a project (RN-CTR-10, RN-PRJ-01)', () => {
    it('is possible only at the start stage of the contracting, by the Limeira master', async () => {
      const issued = await cast.limeira
        .post('/api/v1/proposals')
        .send({
          clientId: cast.clientId,
          worksite: 'x',
          location: 'y',
          areaM2: 50,
          pricePerM2Cents: { lite: 1, full: 1, ultra: 1 },
        })
        .expect(201);
      const early = text(bodyOf(issued).id);
      const body = {
        coordLimeiraId: cast.limeiraStaff.id,
        coordClientId: cast.staff.id,
      };

      const refused = await cast.limeira
        .post(`/api/v1/proposals/${early}/start-project`)
        .send(body)
        .expect(409);
      expect(errorRule(refused)).toBe('RN-CTR-01');

      const ready = await proposalReadyToStart(cast);
      await cast.limeiraManager.agent
        .post(`/api/v1/proposals/${ready}/start-project`)
        .send(body)
        .expect(403);
      await cast.master.agent
        .post(`/api/v1/proposals/${ready}/start-project`)
        .send(body)
        .expect(403);
    });

    it('does not start before the first installment is paid', async () => {
      const issued = await cast.limeira
        .post('/api/v1/proposals')
        .send({
          clientId: cast.clientId,
          worksite: 'x',
          location: 'y',
          areaM2: 50,
          pricePerM2Cents: { lite: 1000, full: 1000, ultra: 1000 },
        })
        .expect(201);
      const id = text(bodyOf(issued).id);
      await cast.master.agent
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Lite' })
        .expect(200);

      const refused = await cast.limeira
        .post(`/api/v1/proposals/${id}/start-project`)
        .send({
          coordLimeiraId: cast.limeiraStaff.id,
          coordClientId: cast.staff.id,
        })
        .expect(409);

      expect(errorRule(refused)).toBe('RN-CTR-10');
    });

    it('creates the project, the five-stage schedule, the phases and one responsible per discipline of the plan', async () => {
      const project = await startedProject(cast, { startOn: today() });

      const response = await cast.limeira
        .get(`/api/v1/projects/${project.id}`)
        .expect(200);
      const body = bodyOf(response);

      expect(project.id).toMatch(/^[0-9]{3,6}$/);
      expect(body.proposalId).toBe(project.proposalId);
      expect(body.plan).toBe('Full');
      expect(body.areaM2).toBe(120.55);
      expect(body.weeks).toBe(26);
      expect(record(body.coordLimeira).id).toBe(cast.limeiraStaff.id);
      expect(record(body.coordClient).id).toBe(cast.staff.id);
      const stages = list(body.stages).map(record);
      expect(stages.map((stage) => stage.phase)).toEqual([
        'preliminary',
        'conceptual',
        'basic',
        'executive',
        'delivery',
      ]);
      expect(stages[0]?.startOn).toBe(today());
      expect(stages[0]?.realStartOn).toBe(today());
      expect(stages.slice(1).every((stage) => stage.realStartOn === null)).toBe(
        true,
      );
      expect(list(body.phases).map((phase) => record(phase).phase)).toEqual([
        'preliminary',
        'conceptual',
        'basic',
        'executive',
      ]);
      const responsibles: { discipline: string }[] = await dataSource.query(
        `SELECT discipline FROM project_responsibles WHERE project_id = $1 ORDER BY discipline`,
        [project.id],
      );
      expect(responsibles.map((row) => row.discipline)).toEqual([
        'ARQ',
        'ELE',
        'EST',
        'HID',
      ]);
      const proposal = await cast.limeira
        .get(`/api/v1/proposals/${project.proposalId}`)
        .expect(200);
      expect(bodyOf(proposal).projectId).toBe(project.id);
    });

    it('gives a Lite project only architecture and structure', async () => {
      const project = await startedProject(cast, { plan: 'Lite' });

      const responsibles: { discipline: string }[] = await dataSource.query(
        `SELECT discipline FROM project_responsibles WHERE project_id = $1 ORDER BY discipline`,
        [project.id],
      );

      expect(responsibles.map((row) => row.discipline)).toEqual(['ARQ', 'EST']);
    });

    it('defaults the code to the highest plus one and refuses a bad or taken code (RN-CTR-10)', async () => {
      const first = await startedProject(cast, { code: '4100' });
      const second = await startedProject(cast);
      expect(Number(second.id)).toBeGreaterThan(Number(first.id));

      const ready = await proposalReadyToStart(cast);
      const body = {
        coordLimeiraId: cast.limeiraStaff.id,
        coordClientId: cast.staff.id,
      };
      await cast.limeira
        .post(`/api/v1/proposals/${ready}/start-project`)
        .send({ ...body, code: '12' })
        .expect(422);
      await cast.limeira
        .post(`/api/v1/proposals/${ready}/start-project`)
        .send({ ...body, code: 'ABC1' })
        .expect(422);
      const taken = await cast.limeira
        .post(`/api/v1/proposals/${ready}/start-project`)
        .send({ ...body, code: first.id })
        .expect(409);
      expect(errorRule(taken)).toBe('RN-CTR-10');
      expect(errorFields(taken)).toContain('code');
    });

    it('lets only one of two simultaneous starts with the same code win (T-CONC-02)', async () => {
      const [a, b] = [
        await proposalReadyToStart(cast),
        await proposalReadyToStart(cast),
      ];
      const body = {
        code: '5200',
        coordLimeiraId: cast.limeiraStaff.id,
        coordClientId: cast.staff.id,
      };

      const results = await Promise.all([
        cast.limeira.post(`/api/v1/proposals/${a}/start-project`).send(body),
        cast.limeira.post(`/api/v1/proposals/${b}/start-project`).send(body),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    });

    it('starts a proposal only once', async () => {
      const project = await startedProject(cast);

      const again = await cast.limeira
        .post(`/api/v1/proposals/${project.proposalId}/start-project`)
        .send({
          coordLimeiraId: cast.limeiraStaff.id,
          coordClientId: cast.staff.id,
        })
        .expect(409);

      expect(errorRule(again)).toBe('RN-CTR-10');
    });

    it('requires eligible coordinators, a valid duration and a valid date', async () => {
      const ready = await proposalReadyToStart(cast);
      const url = `/api/v1/proposals/${ready}/start-project`;
      const good = {
        coordLimeiraId: cast.limeiraStaff.id,
        coordClientId: cast.staff.id,
      };

      expect(
        errorFields(
          await cast.limeira
            .post(url)
            .send({ ...good, coordLimeiraId: cast.limeiraManager.id })
            .expect(422),
        ),
      ).toContain('coordLimeiraId');
      expect(
        errorFields(
          await cast.limeira
            .post(url)
            .send({ ...good, coordClientId: cast.limeiraStaff.id })
            .expect(422),
        ),
      ).toContain('coordClientId');
      await cast.limeira
        .post(url)
        .send({ ...good, weeks: 2 })
        .expect(422);
      await cast.limeira
        .post(url)
        .send({ ...good, startOn: '2027-02-30' })
        .expect(422);
      await cast.limeira.post(url).send({ coordLimeiraId: 'x' }).expect(422);
    });

    it('takes the duration from the proposal content when it has one', async () => {
      const ready = await proposalReadyToStart(cast, {
        content: { weeks: 40 },
      });

      const started = await cast.limeira
        .post(`/api/v1/proposals/${ready}/start-project`)
        .send({
          coordLimeiraId: cast.limeiraStaff.id,
          coordClientId: cast.staff.id,
        })
        .expect(201);

      expect(bodyOf(started).weeks).toBe(40);
    });
  });

  describe('who sees a project (RN-VIS-01, RN-VIS-03, RN-VIS-04, RN-VIS-06)', () => {
    it('shows it to Limeira and to the client roles of the company, and hides it from other clients', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;

      for (const agent of [
        cast.limeira,
        cast.limeiraManager.agent,
        cast.limeiraStaffOther.agent,
        cast.master.agent,
        cast.finance,
        cast.manager,
        cast.staff.agent,
      ]) {
        await agent.get(url).expect(200);
      }
      await cast.staffOther.agent.get(url).expect(404);
      await cast.other.master.get(url).expect(404);
      await cast.other.master.get(`${url}/schedule`).expect(404);
      await cast.other.master.get(`${url}/log`).expect(404);
    });

    it('shows the value only to the Limeira master and to the client master and finance, as an absent field (RN-VIS-04)', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;

      for (const agent of [cast.limeira, cast.master.agent, cast.finance]) {
        expect(bodyOf(await agent.get(url).expect(200)).valueCents).toBe(
          1_024_675,
        );
      }
      for (const agent of [
        cast.limeiraManager.agent,
        cast.limeiraStaff.agent,
        cast.manager,
        cast.staff.agent,
      ]) {
        expect('valueCents' in bodyOf(await agent.get(url).expect(200))).toBe(
          false,
        );
      }
    });

    it('lists only what the person may see: client staff only their assigned projects', async () => {
      const project = await startedProject(cast);

      const asMaster = itemsOf(
        await cast.master.agent.get('/api/v1/projects').expect(200),
      );
      const asAssigned = itemsOf(
        await cast.staff.agent.get('/api/v1/projects').expect(200),
      );
      const asUnassigned = itemsOf(
        await cast.staffOther.agent.get('/api/v1/projects').expect(200),
      );
      const asOtherClient = itemsOf(
        await cast.other.master.get('/api/v1/projects').expect(200),
      );

      expect(asMaster.some((item) => item.id === project.id)).toBe(true);
      expect(asAssigned.some((item) => item.id === project.id)).toBe(true);
      expect(asUnassigned.some((item) => item.id === project.id)).toBe(false);
      expect(asOtherClient.some((item) => item.id === project.id)).toBe(false);
      expect(asMaster.every((item) => item.clientId === cast.clientId)).toBe(
        true,
      );
    });
  });

  describe('coordination (RN-CAD-05, RN-CAD-06)', () => {
    it('lets the client master assign a viewer, so a staff person sees the project', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;
      await cast.staffOther.agent.get(url).expect(404);

      await cast.manager
        .put(`${url}/assignments/${cast.staffOther.id}`)
        .send({ role: 'ver' })
        .expect(403);
      await cast.master.agent
        .put(`${url}/assignments/${cast.staffOther.id}`)
        .send({ role: 'ver' })
        .expect(200);

      await cast.staffOther.agent.get(url).expect(200);
    });

    it('keeps exactly one client coordinator: naming another turns the previous into a viewer', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;

      const changed = await cast.master.agent
        .put(`${url}/assignments/${cast.staffOther.id}`)
        .send({ role: 'coord' })
        .expect(200);

      expect(record(bodyOf(changed).coordClient).id).toBe(cast.staffOther.id);
      const roles = list(bodyOf(changed).assignments).map(record);
      expect(roles.filter((item) => item.role === 'coord')).toHaveLength(1);
      expect(roles.find((item) => item.userId === cast.staff.id)?.role).toBe(
        'ver',
      );
    });

    it('refuses an ineligible coordinator and refuses to leave the project without one', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;
      const finance: { id: string }[] = await dataSource.query(
        `SELECT id FROM users WHERE role = 'finance' AND client_id = $1 LIMIT 1`,
        [cast.clientId],
      );
      const financeId = text(finance[0]?.id);

      const ineligible = await cast.master.agent
        .put(`${url}/assignments/${financeId}`)
        .send({ role: 'coord' })
        .expect(422);
      expect(errorFields(ineligible)).toContain('userId');
      const demote = await cast.master.agent
        .put(`${url}/assignments/${cast.staff.id}`)
        .send({ role: 'ver' })
        .expect(409);
      expect(errorRule(demote)).toBe('RN-CAD-06');
      const remove = await cast.master.agent
        .delete(`${url}/assignments/${cast.staff.id}`)
        .expect(409);
      expect(errorRule(remove)).toBe('RN-CAD-06');
      await cast.other.master
        .put(`${url}/assignments/${cast.staff.id}`)
        .send({ role: 'ver' })
        .expect(404);
    });

    it('removes a viewer', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;
      await cast.master.agent
        .put(`${url}/assignments/${cast.staffOther.id}`)
        .send({ role: 'ver' })
        .expect(200);

      await cast.master.agent
        .delete(`${url}/assignments/${cast.staffOther.id}`)
        .expect(200);

      await cast.staffOther.agent.get(url).expect(404);
    });

    it('lets only the Limeira master change the Limeira coordinator, to a master or staff person', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}/coordination/limeira`;

      await cast.limeiraStaff.agent
        .put(url)
        .send({ userId: cast.limeiraStaffOther.id })
        .expect(403);
      expect(
        errorFields(
          await cast.limeira
            .put(url)
            .send({ userId: cast.limeiraManager.id })
            .expect(422),
        ),
      ).toContain('userId');
      const changed = await cast.limeira
        .put(url)
        .send({ userId: cast.limeiraStaffOther.id })
        .expect(200);

      expect(record(bodyOf(changed).coordLimeira).id).toBe(
        cast.limeiraStaffOther.id,
      );
    });
  });

  describe('discipline authors (RF-PRJ-04)', () => {
    it('lets only the Limeira master name a staff person or a designer', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}/responsibles/EST`;
      const designer = await cast.limeira
        .post('/api/v1/designers')
        .send({
          name: `Eng. ${unique()}`,
          training: 'Engenheiro(a) civil',
          registration: 'CREA-RJ 0000000000',
        })
        .expect(201);
      const designerId = text(bodyOf(designer).id);

      await cast.limeiraStaff.agent
        .put(url)
        .send({ authorId: designerId })
        .expect(403);
      expect(
        errorFields(
          await cast.limeira
            .put(url)
            .send({ authorId: cast.limeiraManager.id })
            .expect(422),
        ),
      ).toContain('authorId');

      const changed = await cast.limeira
        .put(url)
        .send({ authorId: designerId })
        .expect(200);
      expect(list(bodyOf(changed).responsibles).map(record)).toContainEqual(
        expect.objectContaining({ discipline: 'EST', authorId: designerId }),
      );

      const asClient = await cast.master.agent
        .get(`/api/v1/projects/${project.id}`)
        .expect(200);
      expect(bodyOf(asClient).responsibles).toBeUndefined();
    });
  });

  describe('a coordinator who loses access (RN-CAD-05, RN-CAD-06)', () => {
    const versionOfUser = async (id: string): Promise<string> => {
      const rows: { version: number }[] = await dataSource.query(
        'SELECT version FROM users WHERE id = $1',
        [id],
      );
      return String(rows[0]?.version);
    };

    it('passes the Limeira coordination to the master who removes the access, in the same transaction', async () => {
      const project = await startedProject(cast);
      const coordinator = await world.limeiraPerson(cast.limeira, 'staff');
      await cast.limeira
        .put(`/api/v1/projects/${project.id}/coordination/limeira`)
        .send({ userId: coordinator.id })
        .expect(200);

      await cast.limeira
        .patch(`/api/v1/staff/${coordinator.id}`)
        .set('If-Match', await versionOfUser(coordinator.id))
        .send({ active: false })
        .expect(200);

      const me = await cast.limeira.get('/api/v1/auth/me').expect(200);
      const view = await cast.limeira
        .get(`/api/v1/projects/${project.id}`)
        .expect(200);
      expect(record(bodyOf(view).coordLimeira).id).toBe(bodyOf(me).id);
      // The project is still writable: a database guard refuses any update when the coordinator is inactive.
      await cast.limeira
        .post(`/api/v1/projects/${project.id}/cancel`)
        .send({ reason: 'Teste' })
        .expect(200);
    });

    it('leaves the client without a coordinator, to be named again, when the coordinator is deactivated', async () => {
      const project = await startedProject(cast);
      const domain: { email_domain: string }[] = await dataSource.query(
        'SELECT email_domain FROM clients WHERE id = $1',
        [cast.clientId],
      );
      const coordinator = await world.clientPerson(
        cast.limeira,
        {
          id: cast.clientId,
          domain: text(domain[0]?.email_domain),
        },
        'staff',
      );
      const url = `/api/v1/projects/${project.id}`;
      await cast.master.agent
        .put(`${url}/assignments/${coordinator.id}`)
        .send({ role: 'coord' })
        .expect(200);

      await cast.master.agent
        .patch(`/api/v1/people/${coordinator.id}`)
        .set('If-Match', await versionOfUser(coordinator.id))
        .send({ active: false })
        .expect(200);

      const view = await cast.master.agent.get(url).expect(200);
      expect(bodyOf(view).coordClient).toBeNull();
      const named = await cast.master.agent
        .put(`${url}/assignments/${cast.staff.id}`)
        .send({ role: 'coord' })
        .expect(200);
      expect(record(bodyOf(named).coordClient).id).toBe(cast.staff.id);
    });
  });

  describe('cancelling (RN-PRJ-04, RN-PRJ-07)', () => {
    it('is done by the Limeira master with a reason, archives the project and ends every write', async () => {
      const project = await startedProject(cast);
      const url = `/api/v1/projects/${project.id}`;

      await cast.limeiraStaff.agent
        .post(`${url}/cancel`)
        .send({ reason: 'x' })
        .expect(403);
      await cast.master.agent
        .post(`${url}/cancel`)
        .send({ reason: 'x' })
        .expect(403);
      await cast.limeira.post(`${url}/cancel`).send({}).expect(422);
      const cancelled = await cast.limeira
        .post(`${url}/cancel`)
        .send({ reason: 'Cliente desistiu' })
        .expect(200);

      expect(record(bodyOf(cancelled).cancelled).reason).toBe(
        'Cliente desistiu',
      );
      expect(record(bodyOf(cancelled).archived).reason).toBe('cancelled');
      const again = await cast.limeira
        .post(`${url}/cancel`)
        .send({ reason: 'de novo' })
        .expect(409);
      expect(errorRule(again)).toBe('RN-PRJ-07');
      const frozen = await cast.master.agent
        .put(`${url}/assignments/${cast.staffOther.id}`)
        .send({ role: 'ver' })
        .expect(409);
      expect(errorRule(frozen)).toBe('RN-PRJ-07');
      await cast.master.agent.get(url).expect(200);
    });
  });

  describe('unpaid installment of an archived project (RN-FIN-04)', () => {
    it('stops the client from approving proposals and Limeira from sending contracts, until it is paid', async () => {
      const own = await buildCast(world);
      const issue = async (): Promise<string> =>
        text(
          bodyOf(
            await own.limeira
              .post('/api/v1/proposals')
              .send({
                clientId: own.clientId,
                worksite: 'Site',
                location: 'City',
                areaM2: 80,
                pricePerM2Cents: { lite: 1000, full: 1000, ultra: 1000 },
              })
              .expect(201),
          ).id,
        );
      const waiting = await issue();
      await own.master.agent
        .post(`/api/v1/proposals/${waiting}/approve`)
        .send({ plan: 'Lite' })
        .expect(200);
      const blocked = await issue();
      const project = await startedProject(own);
      await dataSource.query(
        `UPDATE installments SET released_at = now() WHERE proposal_id = $1 AND n = 2`,
        [project.proposalId],
      );
      await own.limeira
        .post(`/api/v1/projects/${project.id}/cancel`)
        .send({ reason: 'x' })
        .expect(200);

      const approve = await own.master.agent
        .post(`/api/v1/proposals/${blocked}/approve`)
        .send({ plan: 'Lite' })
        .expect(409);
      const send = await own.limeira
        .post(`/api/v1/proposals/${waiting}/contract/send`)
        .expect(409);

      expect(errorRule(approve)).toBe('RN-FIN-04');
      expect(errorRule(send)).toBe('RN-FIN-04');
      await own.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);
      await own.master.agent
        .post(`/api/v1/proposals/${blocked}/approve`)
        .send({ plan: 'Lite' })
        .expect(200);
    });
  });

  describe('log and schedule', () => {
    it('writes the project log on the server, in the name of whoever acted (RN-PRJ-05)', async () => {
      const project = await startedProject(cast);
      await cast.master.agent
        .put(`/api/v1/projects/${project.id}/assignments/${cast.staffOther.id}`)
        .send({ role: 'ver' })
        .expect(200);

      const log = await cast.finance
        .get(`/api/v1/projects/${project.id}/log`)
        .expect(200);
      const items = itemsOf(log);

      expect(items.map((item) => item.kind)).toEqual(['permission', 'update']);
      expect(items[0]?.side).toBe('client');
      expect(items[1]?.side).toBe('limeira');
      expect(text(items[0]?.who)).toMatch(/^Person /);
    });

    it('returns the schedule with planned, forecast and delay per stage, and not paused', async () => {
      const project = await startedProject(cast, { startOn: today() });

      const response = await cast.master.agent
        .get(`/api/v1/projects/${project.id}/schedule`)
        .expect(200);
      const rows = list(bodyOf(response).rows).map(record);

      expect(rows).toHaveLength(5);
      expect(rows[0]?.state).toBe('current');
      expect(rows.slice(1).every((row) => row.state === 'future')).toBe(true);
      expect(bodyOf(response).paused).toBe(false);
      expect(bodyOf(response).clientWaitBusinessDays).toBe(0);
    });

    it('pauses the project, derived from an overdue charge, and counts the wait apart (RN-FIN-06)', async () => {
      const project = await startedProject(cast, { startOn: today() });
      // Make a charge overdue without touching the stored schedule.
      await dataSource.query(
        `UPDATE charges SET due_on = current_date - 7 WHERE proposal_id = $1`,
        [project.proposalId],
      );
      await dataSource.query(
        `UPDATE installments SET paid_at = NULL, method = NULL WHERE proposal_id = $1 AND n = 1`,
        [project.proposalId],
      );

      const response = await cast.master.agent
        .get(`/api/v1/projects/${project.id}/schedule`)
        .expect(200);

      expect(bodyOf(response).paused).toBe(true);
      expect(bodyOf(response).clientWaitBusinessDays).toBeGreaterThan(0);
    });
  });

  describe('guards in the database (spec 5.3)', () => {
    it('keeps the planned dates of a stage fixed outside an approved replanning (RN-PRJ-02)', async () => {
      const project = await startedProject(cast);

      await expect(
        dataSource.query(
          `UPDATE project_stages SET end_on = end_on + 7 WHERE project_id = $1 AND ord = 1`,
          [project.id],
        ),
      ).rejects.toThrow(/replanning/);
      await dataSource.query(
        `UPDATE project_stages SET real_end_on = current_date WHERE project_id = $1 AND ord = 1`,
        [project.id],
      );
    });

    it('never changes or deletes a project log entry (RN-PRJ-05)', async () => {
      const project = await startedProject(cast);

      await expect(
        dataSource.query(
          `UPDATE project_log SET text = 'x' WHERE project_id = $1`,
          [project.id],
        ),
      ).rejects.toThrow();
      await expect(
        dataSource.query(`DELETE FROM project_log WHERE project_id = $1`, [
          project.id,
        ]),
      ).rejects.toThrow();
    });

    it('accepts only an eligible coordinator, whoever writes', async () => {
      const project = await startedProject(cast);

      await expect(
        dataSource.query(
          `UPDATE projects SET coord_limeira_id = $1 WHERE id = $2`,
          [cast.limeiraManager.id, project.id],
        ),
      ).rejects.toThrow(/coordinator/);
    });
  });
});
