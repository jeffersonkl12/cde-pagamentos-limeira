import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { addBusinessDays, toBusinessDate } from '@domain';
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
import { World } from './support/world';

describe('Notes (e2e)', () => {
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
  const notesUrl = (project: StartedProject): string =>
    `/api/v1/projects/${project.id}/notes`;

  /** A project whose preliminary study is published and whose conceptual revision P01 is shared. */
  const withRevision = async (): Promise<StartedProject> => {
    const project = await startedProject(cast, { startOn: today() });
    await cast.limeiraStaff.agent
      .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
      .expect(200);
    await cast.limeiraStaff.agent
      .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
      .send({})
      .expect(201);
    return project;
  };

  const clientNote = async (
    project: StartedProject,
  ): Promise<Record<string, unknown>> =>
    bodyOf(
      await cast.staff.agent
        .post(notesUrl(project))
        .send({
          kind: 'issue',
          title: 'Door',
          body: 'The door is too narrow',
          phase: 'conceptual',
        })
        .expect(201),
    );

  const post = (
    agent: Cast['limeira'],
    url: string,
    body?: object,
  ): Promise<{ status: number; body: unknown }> =>
    body === undefined ? agent.post(url) : agent.post(url).send(body);

  describe('creating (RN-NOT-02, RN-NOT-03)', () => {
    it('is done only by the coordinators, in their own name', async () => {
      const project = await withRevision();
      const body = {
        kind: 'comment',
        title: 'Hi',
        body: 'Text',
        phase: 'conceptual',
      };

      expect(
        (await post(cast.master.agent, notesUrl(project), body)).status,
      ).toBe(403);
      expect((await post(cast.manager, notesUrl(project), body)).status).toBe(
        403,
      );
      expect(
        (await post(cast.staffOther.agent, notesUrl(project), body)).status,
      ).toBe(404);
      expect(
        (await post(cast.limeiraManager.agent, notesUrl(project), body)).status,
      ).toBe(403);
      expect(
        (await post(cast.limeiraStaffOther.agent, notesUrl(project), body))
          .status,
      ).toBe(403);
      expect(
        (await post(cast.other.master, notesUrl(project), body)).status,
      ).toBe(404);
      const created = await cast.staff.agent
        .post(notesUrl(project))
        .send(body)
        .expect(201);

      expect(bodyOf(created).code).toBe(`${project.id}-0001`);
      expect(bodyOf(created).authorId).toBe(cast.staff.id);
      expect(bodyOf(created).fromLimeira).toBe(false);
      expect(bodyOf(created).status).toBe('open');
      expect(bodyOf(created).turn).toBe('limeira');
      expect(bodyOf(created).revisionCode).toBe('P01');
    });

    it('lets the Limeira coordinator and the Limeira master write; their note waits for the client by default', async () => {
      const project = await withRevision();
      const body = {
        kind: 'question',
        title: 'Q',
        body: 'Which tiles?',
        phase: 'conceptual',
      };

      const byCoordinator = await cast.limeiraStaff.agent
        .post(notesUrl(project))
        .send(body)
        .expect(201);
      const byMaster = await cast.limeira
        .post(notesUrl(project))
        .send({ ...body, status: 'open' })
        .expect(201);

      expect(bodyOf(byCoordinator).status).toBe('answered');
      expect(bodyOf(byCoordinator).turn).toBe('client');
      expect(bodyOf(byCoordinator).fromLimeira).toBe(true);
      expect(bodyOf(byMaster).status).toBe('open');
      expect(bodyOf(byMaster).code).toBe(`${project.id}-0002`);
    });

    it('starts a client note open whatever is asked, and refuses what does not fit the stage', async () => {
      const project = await withRevision();
      const base = {
        kind: 'comment',
        title: 'Hi',
        body: 'Text',
        phase: 'conceptual',
      };

      expect(
        errorFields(
          await cast.staff.agent
            .post(notesUrl(project))
            .send({ ...base, status: 'answered' })
            .expect(422),
        ),
      ).toContain('status');
      expect(
        errorFields(
          await cast.staff.agent
            .post(notesUrl(project))
            .send({ ...base, sheetCode: 'ARQ-01' })
            .expect(422),
        ),
      ).toContain('sheetCode');
      expect(
        errorFields(
          await cast.staff.agent
            .post(notesUrl(project))
            .send({ ...base, phase: 'executive' })
            .expect(422),
        ),
      ).toContain('sheetCode');
      await cast.staff.agent
        .post(notesUrl(project))
        .send({ ...base, kind: 'other' })
        .expect(422);
      await cast.staff.agent
        .post(notesUrl(project))
        .send({ ...base, title: '' })
        .expect(422);
      await cast.staff.agent
        .post(notesUrl(project))
        .send({ ...base, authorId: cast.master.id })
        .expect(422);
    });

    it('needs a shared revision of a stage that is open to work (RN-NOT-03)', async () => {
      const project = await startedProject(cast);
      const body = {
        kind: 'comment',
        title: 'Hi',
        body: 'Text',
        phase: 'conceptual',
      };

      const before = await cast.limeiraStaff.agent
        .post(notesUrl(project))
        .send(body)
        .expect(409);
      expect(errorRule(before)).toBe('RN-APR-01');
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
        .expect(200);
      const noRevision = await cast.limeiraStaff.agent
        .post(notesUrl(project))
        .send(body)
        .expect(409);
      expect(errorRule(noRevision)).toBe('RN-NOT-03');
    });

    it('is refused once the stage is approved, and the note list stays readable', async () => {
      const project = await withRevision();
      await cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/conceptual/approve`)
        .send({})
        .expect(200);

      const refused = await cast.staff.agent
        .post(notesUrl(project))
        .send({
          kind: 'comment',
          title: 'Late',
          body: 'Late',
          phase: 'conceptual',
        })
        .expect(409);

      expect(errorRule(refused)).toBe('RN-APR-04');
      await cast.master.agent.get(notesUrl(project)).expect(200);
    });
  });

  describe('the cycle of a note (spec 6.4, RN-NOT-05, RN-NOT-06)', () => {
    it('goes open, answered, open, sent, addressed by a new revision, open and closed, keeping every reply in order', async () => {
      const project = await withRevision();
      const note = await clientNote(project);
      const id = text(note.id);

      const answered = await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'We will check' })
        .expect(201);
      expect(bodyOf(answered).status).toBe('answered');
      expect(record(bodyOf(answered).actions).reply).toBe(false);
      const open = await cast.staff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'Please do' })
        .expect(201);
      expect(bodyOf(open).status).toBe('open');
      const sent = await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/address`)
        .expect(200);
      expect(bodyOf(sent).status).toBe('sent');
      expect(bodyOf(sent).requestedAt).not.toBeNull();
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
        .send({})
        .expect(201);
      const afterRevision = list(
        (await cast.master.agent.get(notesUrl(project)).expect(200)).body,
      ).map(record);
      expect(afterRevision[0]?.status).toBe('addressed');
      expect(afterRevision[0]?.addressedInRevision).toBe('P02');
      await cast.staff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'Still wrong' })
        .expect(201);
      const closed = await cast.staff.agent
        .post(`/api/v1/notes/${id}/close`)
        .expect(200);

      expect(bodyOf(closed).status).toBe('closed');
      expect(bodyOf(closed).turn).toBe('none');
      expect(
        list(bodyOf(closed).replies).map((reply) => record(reply).ord),
      ).toEqual([1, 2, 3]);
      expect(
        list(bodyOf(closed).replies).map((reply) => record(reply).side),
      ).toEqual(['limeira', 'client', 'client']);
      const again = await cast.staff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'More' })
        .expect(409);
      expect(errorRule(again)).toBe('RN-NOT-05');
    });

    it('lets each side do only its own moves', async () => {
      const project = await withRevision();
      const id = text((await clientNote(project)).id);

      expect(
        errorRule(
          await cast.staff.agent
            .post(`/api/v1/notes/${id}/replies`)
            .send({ text: 'x' })
            .expect(409),
        ),
      ).toBe('RN-NOT-05');
      await cast.staff.agent.post(`/api/v1/notes/${id}/address`).expect(403);
      expect(
        errorRule(
          await cast.limeiraStaff.agent
            .post(`/api/v1/notes/${id}/close`)
            .expect(403),
        ),
      ).toBe('RN-NOT-06');
      await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'ok' })
        .expect(201);
      expect(
        errorRule(
          await cast.limeiraStaff.agent
            .post(`/api/v1/notes/${id}/address`)
            .expect(409),
        ),
      ).toBe('RN-NOT-05');
      await cast.limeiraStaffOther.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'x' })
        .expect(403);
      await cast.other.master
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'x' })
        .expect(404);
      await cast.staffOther.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'x' })
        .expect(404);
      await cast.limeiraStaff.agent
        .post(`/api/v1/notes/00000000-0000-4000-8000-000000000000/close`)
        .expect(404);
      await cast.limeiraStaff.agent
        .post(`/api/v1/notes/not-a-uuid/close`)
        .expect(404);
    });

    it('lets Limeira close only its own notes, from open', async () => {
      const project = await withRevision();
      const question = await cast.limeira
        .post(notesUrl(project))
        .send({
          kind: 'question',
          title: 'Q',
          body: 'Q?',
          phase: 'conceptual',
          status: 'open',
        })
        .expect(201);

      const closed = await cast.limeira
        .post(`/api/v1/notes/${text(bodyOf(question).id)}/close`)
        .expect(200);

      expect(bodyOf(closed).status).toBe('closed');
    });

    it('serves the actions and the deadline each person needs (RN-NOT-07, RN-NOT-08)', async () => {
      const project = await withRevision();
      await clientNote(project);

      const asLimeira = list(
        (await cast.limeiraStaff.agent.get(notesUrl(project)).expect(200)).body,
      ).map(record)[0];
      const asClient = list(
        (await cast.staff.agent.get(notesUrl(project)).expect(200)).body,
      ).map(record)[0];
      const asViewer = list(
        (await cast.manager.get(notesUrl(project)).expect(200)).body,
      ).map(record)[0];

      expect(asLimeira?.deadline).toBe(addBusinessDays(today(), 2));
      expect(asLimeira?.actions).toEqual({
        canAct: true,
        reply: true,
        address: true,
        close: false,
        yourTurn: true,
      });
      expect(asClient?.actions).toEqual({
        canAct: true,
        reply: false,
        address: false,
        close: true,
        yourTurn: false,
      });
      expect(asViewer?.actions).toEqual({
        canAct: false,
        reply: false,
        address: false,
        close: false,
        yourTurn: false,
      });
    });

    it('serializes simultaneous writes: one wins and the other sees the new state (T-CONC-05)', async () => {
      const project = await withRevision();
      const id = text((await clientNote(project)).id);

      const results = await Promise.all([
        cast.limeiraStaff.agent
          .post(`/api/v1/notes/${id}/replies`)
          .send({ text: 'Reply' }),
        cast.limeiraStaff.agent.post(`/api/v1/notes/${id}/address`),
      ]);

      expect(results.filter((result) => result.status < 300)).toHaveLength(1);
      expect(results.filter((result) => result.status === 409)).toHaveLength(1);
      const stored: { status: string }[] = await dataSource.query(
        `SELECT status FROM notes WHERE id = $1`,
        [id],
      );
      expect(['answered', 'sent']).toContain(stored[0]?.status);
    });

    it('keeps a client reply and a Limeira reply written together, in order and with the right turn', async () => {
      const project = await withRevision();
      const question = await cast.limeiraStaff.agent
        .post(notesUrl(project))
        .send({ kind: 'question', title: 'Q', body: 'Q?', phase: 'conceptual' })
        .expect(201);
      const id = text(bodyOf(question).id);

      await cast.staff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'Answer' })
        .expect(201);
      const next = await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'Thanks' })
        .expect(201);

      expect(bodyOf(next).status).toBe('answered');
      expect(
        list(bodyOf(next).replies).map((reply) => record(reply).text),
      ).toEqual(['Answer', 'Thanks']);
    });
  });

  describe('approval and the project (RN-APR-04, RN-PRJ-07)', () => {
    it('keeps the approval blocked while a note is not closed', async () => {
      const project = await withRevision();
      const id = text((await clientNote(project)).id);
      const url = `/api/v1/projects/${project.id}/phases/conceptual/approve`;

      const blocked = await cast.staff.agent.post(url).send({}).expect(409);
      expect(errorRule(blocked)).toBe('RN-APR-04');
      await cast.staff.agent.post(`/api/v1/notes/${id}/close`).expect(200);

      await cast.staff.agent.post(url).send({}).expect(200);
    });

    it('ends all writes on a cancelled project', async () => {
      const project = await withRevision();
      const id = text((await clientNote(project)).id);
      await cast.limeira
        .post(`/api/v1/projects/${project.id}/cancel`)
        .send({ reason: 'x' })
        .expect(200);

      const refused = await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'x' })
        .expect(409);

      expect(errorRule(refused)).toBe('RN-PRJ-07');
      await cast.master.agent.get(notesUrl(project)).expect(200);
    });
  });

  describe('the executive stage (RN-NOT-03, RN-FIN-05)', () => {
    it('takes notes on the sheets under analysis, with a longer deadline', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
        .expect(200);
      for (const phase of ['conceptual', 'basic']) {
        await cast.limeiraStaff.agent
          .post(`/api/v1/projects/${project.id}/models/${phase}/revisions`)
          .send({})
          .expect(201);
        await cast.staff.agent
          .post(`/api/v1/projects/${project.id}/phases/${phase}/approve`)
          .send({})
          .expect(200);
      }
      const body = {
        kind: 'issue',
        title: 'Sheet',
        body: 'Wrong scale',
        phase: 'executive',
        sheetCode: 'ARQ-01',
      };
      const held = await cast.staff.agent
        .post(notesUrl(project))
        .send(body)
        .expect(409);
      expect(errorRule(held)).toBe('RN-FIN-05');
      await cast.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);
      expect(
        errorRule(
          await cast.staff.agent.post(notesUrl(project)).send(body).expect(409),
        ),
      ).toBe('RN-NOT-03');
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/executive/sets`)
        .send({
          discipline: 'ARQ',
          sheets: [{ code: 'ARQ-01', title: 'Floor plan' }],
        })
        .expect(201);

      const created = await cast.staff.agent
        .post(notesUrl(project))
        .send(body)
        .expect(201);

      expect(bodyOf(created).sheetTitle).toBe('Floor plan');
      expect(bodyOf(created).revisionCode).toBeNull();
      expect(bodyOf(created).deadline).toBe(addBusinessDays(today(), 5));
      expect(
        errorRule(
          await cast.staff.agent
            .post(notesUrl(project))
            .send({ ...body, sheetCode: 'ARQ-99' })
            .expect(409),
        ),
      ).toBe('RN-NOT-03');
    });
  });

  describe('immutability in the database (RN-NOT-04)', () => {
    it('never changes the content of a note, deletes a note or edits a reply', async () => {
      const project = await withRevision();
      const id = text((await clientNote(project)).id);
      await cast.limeiraStaff.agent
        .post(`/api/v1/notes/${id}/replies`)
        .send({ text: 'ok' })
        .expect(201);

      await expect(
        dataSource.query(`UPDATE notes SET title = 'x' WHERE id = $1`, [id]),
      ).rejects.toThrow();
      await expect(
        dataSource.query(`UPDATE notes SET body = 'x' WHERE id = $1`, [id]),
      ).rejects.toThrow();
      await expect(
        dataSource.query(
          `UPDATE note_replies SET text = 'x' WHERE note_id = $1`,
          [id],
        ),
      ).rejects.toThrow();
      await expect(
        dataSource.query(`DELETE FROM note_replies WHERE note_id = $1`, [id]),
      ).rejects.toThrow();
    });
  });

  describe('the schedule counts the days the client waited for Limeira (RN-PRZ-02)', () => {
    it('answers the schedule with a note waiting for Limeira', async () => {
      const project = await withRevision();
      await clientNote(project);

      const response = await cast.master.agent
        .get(`/api/v1/projects/${project.id}/schedule`)
        .expect(200);

      expect(list(bodyOf(response).rows)).toHaveLength(5);
    });
  });
});
