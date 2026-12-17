import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { addBusinessDays, briefingCode, toBusinessDate } from '@domain';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import { uploadDocumentFile } from './support/files';
import { bodyOf, errorRule, list, record, text } from './support/json';
import { World } from './support/world';

describe('Documents (e2e)', () => {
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
  const start = (): Promise<StartedProject> =>
    startedProject(cast, { startOn: today() });
  const url = (project: StartedProject, suffix = ''): string =>
    `/api/v1/projects/${project.id}/documents${suffix}`;

  const documents = async (
    project: StartedProject,
    agent = cast.master.agent,
  ): Promise<Record<string, unknown>[]> =>
    list((await agent.get(url(project)).expect(200)).body).map(record);

  const find = async (
    project: StartedProject,
    code: string,
    rev = 1,
  ): Promise<Record<string, unknown>> => {
    const found = (await documents(project)).find(
      (item) => item.code === code && item.rev === rev,
    );
    if (found === undefined) {
      throw new Error(`document ${code} rev ${rev} not found`);
    }
    return found;
  };

  /** The client coordinator sends a requested file; returns the generated code. */
  const clientSends = async (
    project: StartedProject,
    name = 'Terreno',
  ): Promise<string> => {
    const fileId = await uploadDocumentFile(cast.staff.agent, project.id);
    const response = await cast.staff.agent
      .post(url(project))
      .send({ name, fileIds: [fileId] })
      .expect(201);
    return text(bodyOf(response).code);
  };

  describe('the briefing and the documents of Limeira', () => {
    it('starts every project with a pending briefing that the client can see', async () => {
      const project = await start();
      const code = briefingCode(project.id);

      const briefing = await find(project, code);

      expect(briefing).toMatchObject({
        name: 'Briefing',
        group: 'preliminary',
        side: 'limeira',
        pending: true,
        deliveredOn: null,
        author: null,
        review: 'none',
        files: [],
      });
      expect(code).toHaveLength(project.id.length + 22);
      await cast.other.master.get(url(project)).expect(404);
    });

    it('delivers the pending briefing on the same row, with the author as a snapshot (RN-DOC-08)', async () => {
      const project = await start();
      const code = briefingCode(project.id);
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );

      const response = await cast.limeiraStaff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [fileId] })
        .expect(201);
      const body = bodyOf(response);

      expect(body).toMatchObject({ code, rev: 1, pending: false });
      expect(body.deliveredOn).toBe(today());
      expect(record(body.author).name).toEqual(expect.any(String));
      expect(list(body.files)).toHaveLength(1);
      expect(
        (await documents(project)).filter((item) => item.code === code),
      ).toHaveLength(1);
    });

    it('registers a pending document with a generated ISO code, then a new delivery is a new revision (RN-DOC-10)', async () => {
      const project = await start();
      const created = await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Estudo de massa' })
        .expect(201);
      const code = text(bodyOf(created).code);

      expect(code).toBe(`${project.id}-LIM-XX-XX-DC-GEN-0001`);
      expect(bodyOf(created).pending).toBe(true);
      const next = await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Outro estudo' })
        .expect(201);
      expect(bodyOf(next).code).toBe(`${project.id}-LIM-XX-XX-DC-GEN-0002`);

      const first = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      await cast.limeiraStaff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [first] })
        .expect(201);
      const second = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      const revised = await cast.limeiraStaff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [second] })
        .expect(201);

      expect(bodyOf(revised).rev).toBe(2);
      expect((await find(project, code, 1)).pending).toBe(false);
    });

    it('takes a document with its own code only in the ISO format and only once', async () => {
      const project = await start();
      const code = `${project.id}-LIM-XX-XX-DC-ARQ-0042`;
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Memorial', code })
        .expect(201);
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Memorial', code })
        .expect(409);
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Memorial', code: 'ABC-123-ABC-123' })
        .expect(422);
    });

    it('asks for a category on complementary documents only (RN-DOC-07)', async () => {
      const project = await start();
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Memória', group: 'complementary' })
        .expect(422);
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Memória', group: 'preliminary', category: 'reports' })
        .expect(422);
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Memória', group: 'complementary', category: 'invented' })
        .expect(422);
      const created = await cast.limeiraStaff.agent
        .post(url(project))
        .send({
          name: 'Memória de cálculo',
          group: 'complementary',
          category: 'calculation_reports',
        })
        .expect(201);
      expect(bodyOf(created)).toMatchObject({
        group: 'complementary',
        category: 'calculation_reports',
        pending: true,
      });
    });

    it('lets only the coordinator of the project write (RN-DOC-02)', async () => {
      const project = await start();
      await cast.limeiraStaffOther.agent
        .post(url(project))
        .send({ name: 'No' })
        .expect(403);
      await cast.master.agent
        .post(url(project))
        .send({ name: 'No' })
        .expect(403);
      await cast.finance.post(url(project)).send({ name: 'No' }).expect(403);
      await cast.other.master
        .post(url(project))
        .send({ name: 'No' })
        .expect(404);
      await cast.limeira.post(url(project)).send({ name: 'Yes' }).expect(201);
    });
  });

  describe('the files of the client (RN-APR-09)', () => {
    it('are sent by the client coordinator with a generated REQ code and wait for the conference', async () => {
      const project = await start();
      const code = await clientSends(project);

      expect(code).toBe('REQ-01');
      expect(await clientSends(project, 'Planta')).toBe('REQ-02');
      expect(await find(project, code)).toMatchObject({
        side: 'client',
        pending: false,
        review: 'pending',
        reviewDueOn: addBusinessDays(today(), 2),
      });
    });

    it('need a file, the preliminary group and no code of their own', async () => {
      const project = await start();
      await cast.staff.agent
        .post(url(project))
        .send({ name: 'Terreno' })
        .expect(422);
      const fileId = await uploadDocumentFile(cast.staff.agent, project.id);
      await cast.staff.agent
        .post(url(project))
        .send({ name: 'Terreno', group: 'complementary', fileIds: [fileId] })
        .expect(422);
      await cast.staff.agent
        .post(url(project))
        .send({ name: 'Terreno', code: 'REQ-09', fileIds: [fileId] })
        .expect(422);
    });

    it('are returned with a reason, sent again as a new revision, then approved', async () => {
      const project = await start();
      const code = await clientSends(project);

      await cast.limeiraStaff.agent
        .post(url(project, `/${code}/confer`))
        .send({ approved: false })
        .expect(422);
      await cast.staff.agent
        .post(url(project, `/${code}/confer`))
        .send({ approved: true })
        .expect(403);
      await cast.limeiraStaffOther.agent
        .post(url(project, `/${code}/confer`))
        .send({ approved: true })
        .expect(403);
      const returned = await cast.limeiraStaff.agent
        .post(url(project, `/${code}/confer`))
        .send({ approved: false, reason: 'Falta a matrícula do terreno' })
        .expect(200);
      expect(bodyOf(returned)).toMatchObject({
        review: 'returned',
        returnReason: 'Falta a matrícula do terreno',
      });

      const again = await uploadDocumentFile(cast.staff.agent, project.id);
      const revised = await cast.staff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [again] })
        .expect(201);
      expect(bodyOf(revised)).toMatchObject({ rev: 2, review: 'pending' });
      const secondRevision = await uploadDocumentFile(
        cast.staff.agent,
        project.id,
      );
      await cast.staff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [secondRevision] })
        .expect(409);

      const approved = await cast.limeira
        .post(url(project, `/${code}/confer`))
        .send({ approved: true })
        .expect(200);
      expect(bodyOf(approved)).toMatchObject({ rev: 2, review: 'approved' });
      const done = await cast.limeira
        .post(url(project, `/${code}/confer`))
        .send({ approved: true })
        .expect(409);
      expect(errorRule(done)).toBe('RN-APR-09');
    });

    it('cannot be replaced by Limeira, and a Limeira document cannot be replaced by the client', async () => {
      const project = await start();
      const code = await clientSends(project);
      const mine = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      await cast.limeiraStaff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [mine] })
        .expect(403);
      const theirs = await uploadDocumentFile(cast.staff.agent, project.id);
      await cast.staff.agent
        .post(url(project, `/${briefingCode(project.id)}/files`))
        .send({ fileIds: [theirs] })
        .expect(403);
    });

    it('answers 404 to a document that does not exist', async () => {
      const project = await start();
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      await cast.limeiraStaff.agent
        .post(url(project, '/NOPE/files'))
        .send({ fileIds: [fileId] })
        .expect(404);
      await cast.limeira
        .post(url(project, '/NOPE/confer'))
        .send({ approved: true })
        .expect(404);
    });
  });

  describe('publishing the preliminary study (RN-APR-08)', () => {
    const publish = (
      project: StartedProject,
    ): ReturnType<typeof cast.limeira.post> =>
      cast.limeiraStaff.agent.post(
        `/api/v1/projects/${project.id}/phases/preliminary/publish`,
      );

    it('waits for every Limeira document and for every client file to be approved', async () => {
      const project = await start();
      const pendingBriefing = await publish(project).expect(409);
      expect(errorRule(pendingBriefing)).toBe('RN-APR-08');

      const briefing = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      await cast.limeiraStaff.agent
        .post(url(project, `/${briefingCode(project.id)}/files`))
        .send({ fileIds: [briefing] })
        .expect(201);
      const code = await clientSends(project);
      await publish(project).expect(409);

      await cast.limeiraStaff.agent
        .post(url(project, `/${code}/confer`))
        .send({ approved: false, reason: 'Ilegível' })
        .expect(200);
      await publish(project).expect(409);

      const again = await uploadDocumentFile(cast.staff.agent, project.id);
      await cast.staff.agent
        .post(url(project, `/${code}/files`))
        .send({ fileIds: [again] })
        .expect(201);
      await cast.limeiraStaff.agent
        .post(url(project, `/${code}/confer`))
        .send({ approved: true })
        .expect(200);

      await publish(project).expect(200);
    });

    it('ignores the pending documents of the other groups and closes the preliminary group to new documents', async () => {
      const project = await start();
      const briefing = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      await cast.limeiraStaff.agent
        .post(url(project, `/${briefingCode(project.id)}/files`))
        .send({ fileIds: [briefing] })
        .expect(201);
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({
          name: 'Manual',
          group: 'complementary',
          category: 'user_manual',
        })
        .expect(201);

      await publish(project).expect(200);

      const late = await uploadDocumentFile(cast.staff.agent, project.id);
      const refused = await cast.staff.agent
        .post(url(project))
        .send({ name: 'Late', fileIds: [late] })
        .expect(409);
      expect(errorRule(refused)).toBe('RN-APR-08');
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({ name: 'Late' })
        .expect(409);
      await cast.limeiraStaff.agent
        .post(url(project))
        .send({
          name: 'Still fine',
          group: 'complementary',
          category: 'reports',
        })
        .expect(201);
    });
  });

  describe('versions of a file (RN-DOC-10)', () => {
    it('counts the versions of the same name inside the project and never overwrites', async () => {
      const project = await start();
      const first = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
        'Plano.pdf',
      );
      const second = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
        'Plano.pdf',
      );
      for (const fileId of [first, second]) {
        await cast.limeiraStaff.agent
          .post(url(project))
          .send({ name: 'Plano', fileIds: [fileId] })
          .expect(201);
      }

      const rows: { id: string; version: number }[] = await dataSource.query(
        `SELECT id, version FROM files WHERE id = ANY($1) ORDER BY version`,
        [[first, second]],
      );
      expect(rows.map((row) => row.version)).toEqual([1, 2]);
      expect(rows.map((row) => row.id).sort()).toEqual([first, second].sort());
    });
  });
});
