import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { addDays, toBusinessDate } from '@domain';
import { DeliveryService } from '@projects';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import { pdf, publishPreliminaryStudy, upload } from './support/files';
import { bodyOf, bytesOf, errorRule, list, record, text } from './support/json';
import { readZip } from './support/zip';
import { World } from './support/world';

const IFC = Buffer.from('ISO-10303-21;\nHEADER;\nENDSEC;\nEND-ISO-10303-21;\n');
const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface Delivered {
  readonly project: StartedProject;
  /** The stamped PDF released for the works: the sheet file that counts as final. */
  readonly releasedFile: string;
  readonly releasedName: string;
  /** The PDF the client analysed. */
  readonly sheetName: string;
  readonly manualFile: string;
  readonly ifcFile: string;
}

describe('Zip downloads, final delivery and archiving (e2e)', () => {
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
  const base = (project: StartedProject): string =>
    `/api/v1/projects/${project.id}`;

  const approve = (project: StartedProject, phase: string): Promise<unknown> =>
    cast.staff.agent
      .post(`${base(project)}/phases/${phase}/approve`)
      .send({})
      .expect(200);

  const fullDeliveryAt = async (
    project: StartedProject,
  ): Promise<string | null> => {
    const rows: { at: string | null }[] = await dataSource.query(
      `SELECT full_delivery_at::text AS at FROM projects WHERE id = $1`,
      [project.id],
    );
    return rows[0]?.at ?? null;
  };

  const archivedOf = async (
    project: StartedProject,
  ): Promise<Record<string, unknown> | null> => {
    const rows: { archived: Record<string, unknown> | null }[] =
      await dataSource.query(`SELECT archived FROM projects WHERE id = $1`, [
        project.id,
      ]);
    return rows[0]?.archived ?? null;
  };

  const sendFile = async (
    project: StartedProject,
    spec: { purpose: string; name: string; content: Buffer },
  ): Promise<string> =>
    text(
      bodyOf(
        await upload(cast.limeiraStaff.agent, {
          ...spec,
          projectId: project.id,
        }).expect(201),
      ).id,
    );

  /**
   * A project up to "every A2 published": one IFC, one sheet with a file, a
   * complementary document still pending. The delivery is complete only when
   * the document is delivered, which `complete` does.
   */
  const almostDelivered = async (): Promise<Delivered> => {
    const project = await startedProject(cast, { startOn: today() });
    await publishPreliminaryStudy(cast, project);
    const ifcFile = await sendFile(project, {
      purpose: 'model',
      name: 'casa.ifc',
      content: IFC,
    });
    await cast.limeiraStaff.agent
      .post(`${base(project)}/models/conceptual/revisions`)
      .send({ ifc: [{ discipline: 'ARQ', fileId: ifcFile }] })
      .expect(201);
    await approve(project, 'conceptual');
    await cast.limeiraStaff.agent
      .post(`${base(project)}/models/basic/revisions`)
      .send({})
      .expect(201);
    await approve(project, 'basic');
    await cast.limeira
      .post(`/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`)
      .expect(200);
    const sheetName = `${project.id}-LIM-XX-01-DR-ARQ-0001_P01.pdf`;
    const sheetFile = await sendFile(project, {
      purpose: 'sheet',
      name: sheetName,
      content: pdf('sheet'),
    });
    const sets = `${base(project)}/executive/sets`;
    await cast.limeiraStaff.agent
      .post(sets)
      .send({
        discipline: 'ARQ',
        sheets: [{ code: 'ARQ-01', title: 'Planta', fileId: sheetFile }],
      })
      .expect(201);
    for (const discipline of ['EST', 'HID', 'ELE']) {
      await cast.limeiraStaff.agent
        .post(sets)
        .send({
          discipline,
          sheets: [{ code: `${discipline}-01`, title: 'x' }],
        })
        .expect(201);
    }
    const manual = await cast.limeiraStaff.agent
      .post(`${base(project)}/documents`)
      .send({ name: 'Manual', group: 'complementary', category: 'user_manual' })
      .expect(201);
    expect(bodyOf(manual).pending).toBe(true);
    await approve(project, 'executive');
    // Installment 3 is paid, so archiving the project does not hold back the next contract (RN-FIN-04).
    await cast.limeira
      .post(`/api/v1/proposals/${project.proposalId}/installments/3/mark-paid`)
      .expect(200);
    const releasedName = `${project.id}-LIM-XX-01-DR-ARQ-0001_C01.pdf`;
    const releasedFile = await sendFile(project, {
      purpose: 'sheet',
      name: releasedName,
      content: pdf('stamped sheet'),
    });
    await cast.limeiraStaff.agent
      .post(`${sets}/ARQ/publish-a2`)
      .send({
        onlyStampChanged: true,
        sheets: [{ code: 'ARQ-01', fileId: releasedFile }],
      })
      .expect(200);
    for (const discipline of ['EST', 'HID']) {
      await cast.limeiraStaff.agent
        .post(`${sets}/${discipline}/publish-a2`)
        .send({ onlyStampChanged: true })
        .expect(200);
    }
    const manualFile = await sendFile(project, {
      purpose: 'document',
      name: 'manual.pdf',
      content: pdf('manual'),
    });
    return {
      project,
      releasedFile,
      releasedName,
      sheetName,
      manualFile,
      ifcFile,
    };
  };

  /** The last A2 and the pending document: whichever comes last completes the delivery. */
  const complete = async (delivered: Delivered): Promise<void> => {
    const { project } = delivered;
    await cast.limeiraStaff.agent
      .post(`${base(project)}/executive/sets/ELE/publish-a2`)
      .send({ onlyStampChanged: true })
      .expect(200);
    expect(await fullDeliveryAt(project)).toBeNull();
    const documents = list(
      (
        await cast.limeiraStaff.agent
          .get(`${base(project)}/documents`)
          .expect(200)
      ).body,
    ).map(record);
    const manual = documents.find((item) => item.name === 'Manual');
    await cast.limeiraStaff.agent
      .post(`${base(project)}/documents/${text(manual?.code)}/files`)
      .send({ fileIds: [delivered.manualFile] })
      .expect(201);
  };

  describe('final delivery (RN-ARQ-01)', () => {
    it('is recorded by the server when the last final file is published, and not before', async () => {
      const delivered = await almostDelivered();
      expect(await fullDeliveryAt(delivered.project)).toBeNull();

      await complete(delivered);

      const at = await fullDeliveryAt(delivered.project);
      expect(at).not.toBeNull();
      const view = await cast.master.agent
        .get(base(delivered.project))
        .expect(200);
      expect(bodyOf(view).fullDeliveryAt).not.toBeNull();
      expect(bodyOf(view).archived).toBeNull();
    });

    it('is complete as soon as the last A2 comes when no document is pending', async () => {
      const project = await startedProject(cast, {
        startOn: today(),
        plan: 'Lite',
      });
      await publishPreliminaryStudy(cast, project);
      for (const phase of ['conceptual', 'basic']) {
        await cast.limeiraStaff.agent
          .post(`${base(project)}/models/${phase}/revisions`)
          .send({})
          .expect(201);
        await approve(project, phase);
      }
      await cast.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);
      const sets = `${base(project)}/executive/sets`;
      for (const discipline of ['ARQ', 'EST']) {
        await cast.limeiraStaff.agent
          .post(sets)
          .send({
            discipline,
            sheets: [{ code: `${discipline}-01`, title: 'x' }],
          })
          .expect(201);
      }
      await approve(project, 'executive');
      await cast.limeiraStaff.agent
        .post(`${sets}/ARQ/publish-a2`)
        .send({ onlyStampChanged: true })
        .expect(200);
      expect(await fullDeliveryAt(project)).toBeNull();
      await cast.limeiraStaff.agent
        .post(`${sets}/EST/publish-a2`)
        .send({ onlyStampChanged: true })
        .expect(200);
      expect(await fullDeliveryAt(project)).not.toBeNull();
    });
  });

  describe('zip of a set (RN-DOC-05)', () => {
    it('brings only the sheets of that discipline and revision', async () => {
      const delivered = await almostDelivered();
      const url = `${base(delivered.project)}/set`;

      const response = await cast.master.agent
        .get(`${url}?disc=ARQ&rev=P01`)
        .buffer(true)
        .responseType('blob')
        .expect(200);

      expect(response.headers['content-type']).toBe('application/zip');
      expect(response.headers['content-disposition']).toContain(
        `${delivered.project.id}_ARQ_P01.zip`,
      );
      const entries = readZip(bytesOf(response));
      expect(entries.map((entry) => entry.path)).toEqual([delivered.sheetName]);
      expect(entries[0]?.content.toString('latin1')).toContain('%PDF-');
      // The set released for the works is C plus the approved number.
      const forWorks = await cast.master.agent
        .get(`${url}?disc=ARQ&rev=C01`)
        .buffer(true)
        .responseType('blob')
        .expect(200);
      expect(readZip(bytesOf(forWorks)).map((entry) => entry.path)).toEqual([
        delivered.releasedName,
      ]);
      await cast.master.agent.get(`${url}?disc=ARQ&rev=P02`).expect(404);
      await cast.master.agent.get(`${url}?disc=EST&rev=P01`).expect(404);
      await cast.master.agent.get(`${url}?disc=ARQ&rev=P09`).expect(404);
      await cast.master.agent.get(`${url}?disc=ARQ&rev=2`).expect(422);
      await cast.master.agent.get(`${url}?disc=XXX&rev=P01`).expect(422);
      await cast.master.agent.get(url).expect(422);
      await cast.other.master.get(`${url}?disc=ARQ&rev=P01`).expect(404);
    });
  });

  describe('zip of the folder (RN-DOC-06)', () => {
    it('brings the files in their folders, the record, the authorship, a README and the manifest', async () => {
      const delivered = await almostDelivered();
      await complete(delivered);
      const { project } = delivered;

      const response = await cast.master.agent
        .get(`${base(project)}/folder`)
        .buffer(true)
        .responseType('blob')
        .expect(200);

      const entries = readZip(bytesOf(response));
      const paths = entries.map((entry) => entry.path).sort();
      expect(paths).toEqual(
        [
          '01 Modelos/casa.ifc',
          `02 Pranchas/${delivered.releasedName}`,
          `02 Pranchas/${delivered.sheetName}`,
          '03 Documentos/briefing.pdf',
          '03 Documentos/manual.pdf',
          `04 Registro/${project.id}_autoria-dos-documentos.txt`,
          `04 Registro/${project.id}_registro-do-projeto.txt`,
          'LEIA-ME.txt',
          'MANIFESTO.txt',
        ].sort(),
      );
      const manifest = entries.find((entry) => entry.path === 'MANIFESTO.txt');
      const manifestText = manifest?.content.toString('utf8') ?? '';
      expect(manifest?.content.subarray(0, 3)).toEqual(
        Buffer.from([0xef, 0xbb, 0xbf]),
      );
      expect(manifestText).toContain('\r\n');
      for (const entry of entries.filter((item) => /^0[123]/.test(item.path))) {
        const hash = createHash('sha256').update(entry.content).digest('hex');
        expect(manifestText).toContain(
          `${hash} | ${entry.content.length} | ${entry.path}`,
        );
      }
      const authorship = entries
        .find((entry) => entry.path.endsWith('_autoria-dos-documentos.txt'))
        ?.content.toString('utf8');
      expect(authorship).toContain('ARQ rev 1 (S3)');
      expect(authorship).toContain('Manual');
      const events: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM events WHERE type = 'project.folder' AND entity_id = $1`,
        [project.id],
      );
      expect(Number(events[0]?.n)).toBe(1);
      await cast.other.master.get(`${base(project)}/folder`).expect(404);
    });

    it('leaves out files in quarantine and keeps both files of the same name', async () => {
      const delivered = await almostDelivered();
      const { project } = delivered;
      const again = await sendFile(project, {
        purpose: 'document',
        name: 'manual.pdf',
        content: pdf('second manual'),
      });
      await cast.limeiraStaff.agent
        .post(`${base(project)}/documents`)
        .send({
          name: 'Second',
          group: 'complementary',
          category: 'reports',
          fileIds: [again],
        })
        .expect(201);
      const quarantined = await sendFile(project, {
        purpose: 'document',
        name: 'virus.pdf',
        content: pdf('virus'),
      });
      await cast.limeiraStaff.agent
        .post(`${base(project)}/documents`)
        .send({
          name: 'Suspicious',
          group: 'complementary',
          category: 'reports',
          fileIds: [quarantined],
        })
        .expect(201);
      await dataSource.query(
        `UPDATE files SET scan_status = 'infected' WHERE id = $1`,
        [quarantined],
      );
      await cast.limeiraStaff.agent
        .post(`${base(project)}/documents/${briefingOf(project)}/files`)
        .send({ fileIds: [delivered.manualFile] })
        .expect(201);

      const response = await cast.master.agent
        .get(`${base(project)}/folder`)
        .buffer(true)
        .responseType('blob')
        .expect(200);
      const paths = readZip(bytesOf(response)).map((entry) => entry.path);

      expect(paths).not.toContain('03 Documentos/virus.pdf');
      expect(
        paths.filter((path) => path.startsWith('03 Documentos/manual')),
      ).toHaveLength(2);
      await cast.master.agent.get(`/api/v1/files/${quarantined}`).expect(409);
    });
  });

  const briefingOf = (project: StartedProject): string =>
    `${project.id}-LIM-XX-XX-BR-CRD-0001`;

  describe('confirmed downloads and archiving (RN-DOC-03, RN-ARQ-02, RN-ARQ-03)', () => {
    const confirm = (
      project: StartedProject,
      fileId: string,
      overrides: Record<string, unknown> = {},
    ): ReturnType<typeof cast.master.agent.post> =>
      cast.master.agent
        .post(`${base(project)}/downloads`)
        .send({ fileId, ...overrides });

    const facts = async (
      fileId: string,
    ): Promise<{ size: number; sha256: string }> => {
      const rows: { size: string; sha256: string }[] = await dataSource.query(
        `SELECT size, sha256 FROM files WHERE id = $1`,
        [fileId],
      );
      return { size: Number(rows[0]?.size), sha256: rows[0]?.sha256 ?? '' };
    };

    it('counts a download only when size and SHA-256 match what the server stored', async () => {
      const delivered = await almostDelivered();
      await complete(delivered);
      const real = await facts(delivered.releasedFile);

      await confirm(delivered.project, delivered.releasedFile, {
        ...real,
        size: real.size + 1,
      }).expect(409);
      await confirm(delivered.project, delivered.releasedFile, {
        ...real,
        sha256: 'f'.repeat(64),
      }).expect(409);
      await confirm(delivered.project, delivered.releasedFile, {
        size: -1,
        sha256: 'x',
      }).expect(422);
      const other = await almostDelivered();
      await confirm(
        delivered.project,
        other.releasedFile,
        await facts(other.releasedFile),
      ).expect(404);

      const ok = await confirm(
        delivered.project,
        delivered.releasedFile,
        real,
      ).expect(200);
      expect(bodyOf(ok)).toEqual({ confirmed: true, archived: false });
      await confirm(delivered.project, delivered.releasedFile, real).expect(
        200,
      );
      const rows: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM project_queries WHERE project_id = $1 AND kind = 'downloaded'`,
        [delivered.project.id],
      );
      expect(Number(rows[0]?.n)).toBe(1);
      await cast.other.master
        .post(`${base(delivered.project)}/downloads`)
        .send({ fileId: delivered.releasedFile, ...real })
        .expect(404);
    });

    it('archives the project when the client has downloaded every final file, and keeps it readable', async () => {
      const delivered = await almostDelivered();
      const { project } = delivered;
      // Not complete yet: downloading does not archive.
      const early = await confirm(
        project,
        delivered.releasedFile,
        await facts(delivered.releasedFile),
      ).expect(200);
      expect(bodyOf(early).archived).toBe(false);
      await complete(delivered);

      // A download by Limeira does not count for the client.
      await cast.limeiraStaff.agent
        .post(`${base(project)}/downloads`)
        .send({
          fileId: delivered.manualFile,
          ...(await facts(delivered.manualFile)),
        })
        .expect(200);
      expect(await archivedOf(project)).toBeNull();

      const last = await confirm(
        project,
        delivered.manualFile,
        await facts(delivered.manualFile),
      ).expect(200);

      expect(bodyOf(last).archived).toBe(true);
      expect(await archivedOf(project)).toMatchObject({ reason: 'downloads' });
      const blocked = await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        projectId: project.id,
        name: 'late.pdf',
      }).expect(409);
      expect(errorRule(blocked)).toBe('RN-PRJ-07');
      await cast.master.agent
        .get(`/api/v1/files/${delivered.manualFile}`)
        .expect(200);
      await cast.master.agent.get(`${base(project)}/folder`).expect(200);
      await confirm(
        project,
        delivered.releasedFile,
        await facts(delivered.releasedFile),
      ).expect(200);
    });

    it('archives sixty days after the final delivery, with the reminder, and not before', async () => {
      const delivered = await almostDelivered();
      await complete(delivered);
      const { project } = delivered;
      const delivery = app.get(DeliveryService);
      const backdate = (days: number): Promise<unknown> =>
        dataSource.query(
          `UPDATE projects SET full_delivery_at = $2 WHERE id = $1`,
          [project.id, new Date(Date.now() - days * MS_PER_DAY)],
        );

      await backdate(58);
      expect(await delivery.archiveExpired()).not.toContain(project.id);
      expect(await archivedOf(project)).toBeNull();

      await backdate(61);
      expect(await delivery.archiveExpired()).toContain(project.id);
      expect(await archivedOf(project)).toMatchObject({
        reason: 'deadline',
        by: 'system',
      });
      const reminders: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM outbox WHERE kind = 'project.email' AND payload->>'event' = 'project_archived'
            AND payload->>'projectId' = $1`,
        [project.id],
      );
      expect(Number(reminders[0]?.n)).toBe(1);
      expect(await delivery.archiveExpired()).not.toContain(project.id);
    });

    it('never archives by time a project without a complete delivery', async () => {
      const delivered = await almostDelivered();
      const { project } = delivered;
      expect(
        await app.get(DeliveryService).archiveExpired(addDays(today(), 400)),
      ).not.toContain(project.id);
      expect(await archivedOf(project)).toBeNull();
    });
  });
});
