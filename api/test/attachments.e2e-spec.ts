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
import { pdf, publishPreliminaryStudy, upload } from './support/files';
import { bodyOf, errorRules, list, record, text } from './support/json';
import { World } from './support/world';

const IFC = Buffer.from('ISO-10303-21;\nHEADER;\nENDSEC;\nEND-ISO-10303-21;\n');
const PRICES = { lite: 6000, full: 8500, ultra: 11000 };

describe('Files linked to contracting, proposals, models and sheets (e2e)', () => {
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

  const issue = async (): Promise<string> => {
    const response = await cast.limeira
      .post('/api/v1/proposals')
      .send({
        clientId: cast.clientId,
        worksite: 'Residência Gama',
        location: 'Campinas, SP',
        areaM2: 100,
        pricePerM2Cents: PRICES,
      })
      .expect(201);
    return text(bodyOf(response).id);
  };

  const fetchFile = (
    agent: typeof cast.limeira,
    id: string,
    query = '',
  ): ReturnType<typeof cast.limeira.get> =>
    agent.get(`/api/v1/files/${id}${query}`).buffer(true).responseType('blob');

  describe('contract and receipts', () => {
    it('attaches the contract PDF to the version and the proof to the receipt, with the access of the proposal', async () => {
      const id = await issue();
      await cast.master.agent
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full' })
        .expect(200);
      const contractFile = text(
        bodyOf(
          await upload(cast.limeira, {
            purpose: 'contract',
            proposalId: id,
            name: 'contrato.pdf',
          }).expect(201),
        ).id,
      );
      // Only the Limeira master sends contracts; a client cannot even upload one.
      await upload(cast.master.agent, {
        purpose: 'contract',
        proposalId: id,
        name: 'x.pdf',
      }).expect(403);

      const sent = await cast.limeira
        .post(`/api/v1/proposals/${id}/contract/send`)
        .send({ fileId: contractFile })
        .expect(200);
      expect(bodyOf(sent).currentFileId).toBe(contractFile);

      const read = await fetchFile(cast.master.agent, contractFile).expect(200);
      expect(read.headers['content-type']).toBe('application/pdf');
      await fetchFile(cast.finance, contractFile).expect(200);
      await fetchFile(cast.staff.agent, contractFile).expect(404);
      await fetchFile(cast.other.master, contractFile).expect(404);

      for (const signatory of list(bodyOf(sent).signatories).map(record)) {
        if (signatory.signedAt !== null) {
          continue;
        }
        await cast.limeira
          .post(
            `/api/v1/proposals/${id}/contract/signatories/${text(signatory.id)}/confirm`,
          )
          .expect(200);
      }
      const wrongPurpose = text(
        bodyOf(
          await upload(cast.finance, {
            purpose: 'receipt',
            proposalId: id,
            name: 'comprovante.pdf',
          }).expect(201),
        ).id,
      );
      const proof = text(
        bodyOf(
          await upload(cast.finance, {
            purpose: 'receipt',
            proposalId: id,
            name: 'comprovante-2.pdf',
          }).expect(201),
        ).id,
      );
      // A file sent for one purpose cannot be linked as another.
      const other = await upload(cast.limeira, {
        purpose: 'contract',
        proposalId: id,
        name: 'outro.pdf',
      }).expect(201);
      const refused = await cast.finance
        .post(`/api/v1/proposals/${id}/installments/1/receipts`)
        .send({ fileId: text(bodyOf(other).id) })
        .expect(422);
      expect(errorRules(refused)).toContain('unknown_file');

      const submitted = await cast.finance
        .post(`/api/v1/proposals/${id}/installments/1/receipts`)
        .send({ note: 'Pago hoje', fileId: proof })
        .expect(201);
      const installment = record(list(bodyOf(submitted).installments)[0]);
      expect(record(list(installment.receipts)[0]).fileId).toBe(proof);
      await fetchFile(cast.limeira, proof).expect(200);
      await fetchFile(cast.master.agent, proof).expect(200);
      await fetchFile(cast.other.master, proof).expect(404);
      // The unused upload stays pending and is not readable by anybody else.
      await fetchFile(cast.master.agent, wrongPurpose).expect(404);
    });
  });

  describe('proposal page (RN-DOC-04)', () => {
    it('serves the HTML in a sandbox, never as part of the portal', async () => {
      const id = await issue();
      const page = Buffer.from(
        '<!doctype html><title>Proposta</title><script>alert(1)</script>',
      );
      const fileId = text(
        bodyOf(
          await upload(cast.limeira, {
            purpose: 'proposal_html',
            proposalId: id,
            name: 'proposta.html',
            content: page,
          }).expect(201),
        ).id,
      );
      await cast.master.agent.get(`/api/v1/files/${fileId}`).expect(404);

      const attached = await cast.limeira
        .post(`/api/v1/proposals/${id}/page`)
        .send({ fileId })
        .expect(200);
      expect(bodyOf(attached).htmlFileId).toBe(fileId);

      const viewed = await fetchFile(
        cast.master.agent,
        fileId,
        '?ver=1',
      ).expect(200);
      expect(viewed.headers['content-type']).toBe('text/html');
      expect(viewed.headers['content-security-policy']).toMatch(/^sandbox/);
      expect(viewed.headers['x-content-type-options']).toBe('nosniff');
      await fetchFile(cast.other.master, fileId, '?ver=1').expect(404);
    });

    it('refuses HTML that is not HTML, a client sender and an approved proposal', async () => {
      const id = await issue();
      await upload(cast.limeira, {
        purpose: 'proposal_html',
        proposalId: id,
        name: 'p.html',
        content: Buffer.from('MZ not a page'),
      }).expect(422);
      await upload(cast.master.agent, {
        purpose: 'proposal_html',
        proposalId: id,
        name: 'p.html',
        content: Buffer.from('<p>x</p>'),
      }).expect(403);
      const fileId = text(
        bodyOf(
          await upload(cast.limeira, {
            purpose: 'proposal_html',
            proposalId: id,
            name: 'p.html',
            content: Buffer.from('<p>x</p>'),
          }).expect(201),
        ).id,
      );
      await cast.master.agent
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Lite' })
        .expect(200);
      await cast.limeira
        .post(`/api/v1/proposals/${id}/page`)
        .send({ fileId })
        .expect(409);
    });
  });

  describe('files of a proposal request (RN-PRO-01)', () => {
    const body = { disciplines: ['ARQ'], answers: { floors: 2 } };

    const send = async (
      agent: typeof cast.limeira,
      name: string,
    ): Promise<string> =>
      text(
        bodyOf(
          await upload(agent, { purpose: 'request_attachment', name }).expect(
            201,
          ),
        ).id,
      );

    it('links the files to the request, readable by who reads the request', async () => {
      const fileId = await send(cast.master.agent, 'terreno.pdf');
      // Not linked yet: only the sender and the Limeira master see it.
      await fetchFile(cast.finance, fileId).expect(404);

      const created = await cast.master.agent
        .post('/api/v1/proposal-requests')
        .send({ ...body, fileIds: [fileId] })
        .expect(201);
      const id = text(bodyOf(created).id);
      expect(list(bodyOf(created).files).map(record)).toEqual([
        { id: fileId, name: 'terreno.pdf', size: pdf('terreno.pdf').length },
      ]);

      const read = await cast.limeira
        .get(`/api/v1/proposal-requests/${id}`)
        .expect(200);
      expect(list(bodyOf(read).files).map((item) => record(item).id)).toEqual([
        fileId,
      ]);
      await fetchFile(cast.limeira, fileId).expect(200);
      await fetchFile(cast.finance, fileId).expect(200);
      await fetchFile(cast.manager, fileId).expect(404);
      await fetchFile(cast.other.master, fileId).expect(404);
    });

    it('takes files only from a client master or finance person, with no project or proposal', async () => {
      const attachment = {
        purpose: 'request_attachment',
        name: 'terreno.pdf',
      };
      await upload(cast.limeira, attachment).expect(403);
      await upload(cast.manager, attachment).expect(403);
      await upload(cast.finance, {
        ...attachment,
        proposalId: await issue(),
      }).expect(422);
      await upload(cast.finance, { ...attachment, name: 'a.html' }).expect(422);
    });

    it('refuses the request when a file is not the sender’s own or was used before', async () => {
      const fileId = await send(cast.finance, 'matricula.pdf');
      const notMine = await cast.master.agent
        .post('/api/v1/proposal-requests')
        .send({ ...body, fileIds: [fileId] })
        .expect(422);
      expect(errorRules(notMine)).toContain('unknown_file');

      await cast.finance
        .post('/api/v1/proposal-requests')
        .send({ ...body, fileIds: [fileId] })
        .expect(201);
      const again = await cast.finance
        .post('/api/v1/proposal-requests')
        .send({ ...body, fileIds: [fileId] })
        .expect(422);
      expect(errorRules(again)).toContain('already_linked');
    });
  });

  describe('models and sheets of a project', () => {
    const share = (
      project: StartedProject,
      phase: string,
      body: Record<string, unknown>,
    ): ReturnType<typeof cast.limeira.post> =>
      cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/${phase}/revisions`)
        .send(body);

    const approve = (
      project: StartedProject,
      phase: string,
    ): Promise<unknown> =>
      cast.staff.agent
        .post(`/api/v1/projects/${project.id}/phases/${phase}/approve`)
        .send({})
        .expect(200);

    const uploadModel = async (
      project: StartedProject,
      name: string,
    ): Promise<string> =>
      text(
        bodyOf(
          await upload(cast.limeiraStaff.agent, {
            purpose: 'model',
            projectId: project.id,
            name,
            content: Buffer.concat([IFC, Buffer.from(name)]),
          }).expect(201),
        ).id,
      );

    it('shares IFC files with a revision, keeps them in C and serves them to the client', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await publishPreliminaryStudy(cast, project);
      const arq = await uploadModel(project, 'casa-arq.ifc');
      const est = await uploadModel(project, 'casa-est.ifc');

      await share(project, 'conceptual', {
        ifc: [
          { discipline: 'ARQ', fileId: arq },
          { discipline: 'ARQ', fileId: est },
        ],
      }).expect(422);
      await share(project, 'conceptual', {
        ifc: [{ discipline: 'ZZZ', fileId: arq }],
      }).expect(422);
      await fetchFile(cast.staff.agent, arq).expect(404);

      const shared = await share(project, 'conceptual', {
        items: ['Volumetria'],
        ifc: [
          { discipline: 'ARQ', fileId: arq },
          { discipline: 'EST', fileId: est },
        ],
      }).expect(201);
      const [revision] = list(bodyOf(shared).revisions).map(record);
      expect(list(revision?.files).map(record)).toEqual(
        expect.arrayContaining([
          { discipline: 'ARQ', fileId: arq, conversion: 'pending' },
          { discipline: 'EST', fileId: est, conversion: 'pending' },
        ]),
      );

      const model = await fetchFile(cast.master.agent, arq).expect(200);
      expect(model.headers['content-type']).toBe('application/x-step');
      const part = await fetchFile(cast.master.agent, arq)
        .set('Range', 'bytes=0-12')
        .expect(206);
      expect(Buffer.isBuffer(part.body) && part.body.toString('latin1')).toBe(
        'ISO-10303-21;',
      );
      await fetchFile(cast.other.master, arq).expect(404);

      await approve(project, 'conceptual');
      const published = await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/models/conceptual/publish-c`)
        .expect(200);
      const revisions = list(bodyOf(published).revisions).map(record);
      const publishedRevision = revisions.find(
        (item) => item.state === 'published',
      );
      expect(
        list(publishedRevision?.files)
          .map((file) => record(file).fileId)
          .sort(),
      ).toEqual([arq, est].sort());
      const rows: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM files WHERE id = ANY($1) AND status = 'linked'`,
        [[arq, est]],
      );
      expect(Number(rows[0]?.n)).toBe(2);
    });

    it('attaches sheet PDFs named by the standard, for the discipline and the revision of the set (RN-DOC-05)', async () => {
      const project = await startedProject(cast, { startOn: today() });
      await publishPreliminaryStudy(cast, project);
      for (const phase of ['conceptual', 'basic']) {
        await share(project, phase, {}).expect(201);
        await approve(project, phase);
      }
      await cast.limeira
        .post(
          `/api/v1/proposals/${project.proposalId}/installments/2/mark-paid`,
        )
        .expect(200);
      const sheet = async (name: string): Promise<string> =>
        text(
          bodyOf(
            await upload(cast.limeiraStaff.agent, {
              purpose: 'sheet',
              projectId: project.id,
              name,
              content: pdf(name),
            }).expect(201),
          ).id,
        );
      const base = `/api/v1/projects/${project.id}/executive/sets`;
      const create = (fileId: string): ReturnType<typeof cast.limeira.post> =>
        cast.limeiraStaff.agent.post(base).send({
          discipline: 'ARQ',
          sheets: [{ code: 'ARQ-01', title: 'Planta baixa', fileId }],
        });

      const wrongRevision = await sheet(
        `${project.id}-LIM-XX-01-DR-ARQ-0001_P02.pdf`,
      );
      expect(errorRules(await create(wrongRevision).expect(422))).toContain(
        'invalid_name',
      );
      const wrongDiscipline = await sheet(
        `${project.id}-LIM-XX-01-DR-EST-0001_P01.pdf`,
      );
      await create(wrongDiscipline).expect(422);
      const stillPending: { status: string }[] = await dataSource.query(
        `SELECT status FROM files WHERE id = ANY($1)`,
        [[wrongRevision, wrongDiscipline]],
      );
      expect(stillPending.map((row) => row.status)).toEqual([
        'pending',
        'pending',
      ]);

      const good = await sheet(`${project.id}-LIM-XX-01-DR-ARQ-0001_P01.pdf`);
      const created = await create(good).expect(201);
      const [set] = list(bodyOf(created).sets).map(record);
      expect(record(list(set?.sheets)[0]).fileId).toBe(good);
      await fetchFile(cast.staff.agent, good).expect(200);

      for (const discipline of ['EST', 'HID', 'ELE']) {
        await cast.limeiraStaff.agent
          .post(base)
          .send({
            discipline,
            sheets: [{ code: `${discipline}-01`, title: 'Sheet' }],
          })
          .expect(201);
      }
      await approve(project, 'executive');
      const release = (
        sheets?: { code: string; fileId: string }[],
      ): ReturnType<typeof cast.limeira.post> =>
        cast.limeiraStaff.agent
          .post(`${base}/ARQ/publish-a2`)
          .send({ onlyStampChanged: true, sheets });
      const stamped = await sheet(
        `${project.id}-LIM-XX-01-DR-ARQ-0001_C01.pdf`,
      );
      const stillAnalysis = await sheet(
        `${project.id}-LIM-XX-01-DR-ARQ-0001_P02.pdf`,
      );

      // The stamped PDF of every approved sheet, and of nothing else (RN-APR-07).
      expect(errorRules(await release().expect(422))).toContain('same_sheets');
      await release([{ code: 'ARQ-02', fileId: stamped }]).expect(422);
      await release([
        { code: 'ARQ-01', fileId: stamped },
        { code: 'ARQ-02', fileId: stillAnalysis },
      ]).expect(422);
      expect(
        errorRules(
          await release([{ code: 'ARQ-01', fileId: stillAnalysis }]).expect(
            422,
          ),
        ),
      ).toContain('invalid_name');

      const released = await release([
        { code: 'ARQ-01', fileId: stamped },
      ]).expect(200);
      const a2 = list(bodyOf(released).sets)
        .map(record)
        .find((item) => item.state === 'A2');
      expect(record(list(a2?.sheets)[0]).fileId).toBe(stamped);
      await fetchFile(cast.staff.agent, stamped).expect(200);
    });
  });
});
