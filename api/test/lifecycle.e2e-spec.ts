import type { NestExpressApplication } from '@nestjs/platform-express';
import { toBusinessDate } from '@domain';
import { createTestApp } from './support/create-test-app';
import { Cast, buildCast } from './support/commerce';
import { pdf, publishPreliminaryStudy, upload } from './support/files';
import { createHash } from 'node:crypto';
import { bodyOf, bytesOf, errorRule, list, record, text } from './support/json';
import { World } from './support/world';

const IFC = Buffer.from('ISO-10303-21;\nHEADER;\nENDSEC;\nEND-ISO-10303-21;\n');
const PRICES = { lite: 6000, full: 8500, ultra: 11000 };
const DISCIPLINES = ['ARQ', 'EST', 'HID', 'ELE'];

/**
 * T-E2E (spec 15): the whole life of a project, from the request to the
 * archive, only through `/api/v1` and as the people who do each step. The
 * steps share state and run in order; each one also checks what the other
 * profiles may and may not do at that point.
 */
describe('Project lifecycle, from request to archive (T-E2E)', () => {
  let app: NestExpressApplication;
  let world: World;
  let cast: Cast;
  let requestId: string;
  let proposalId: string;
  let projectId: string;
  const finalFiles: string[] = [];

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    cast = await buildCast(world);
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  const today = (): string => toBusinessDate(new Date());
  const project = (): string => `/api/v1/projects/${projectId}`;
  const proposal = (): string => `/api/v1/proposals/${proposalId}`;

  const installments = async (): Promise<Record<string, unknown>[]> =>
    list(
      (await cast.finance.get(`${project()}/installments`).expect(200)).body,
    ).map(record);

  /** The client pays by receipt and Limeira confirms it, as the pilot does. */
  const payByReceipt = async (n: number): Promise<void> => {
    await cast.finance
      .post(`${proposal()}/installments/${n}/receipts`)
      .send({ note: `PIX of installment ${n}` })
      .expect(201);
    const contract = await cast.limeira
      .get(`${proposal()}/contract`)
      .expect(200);
    const installment = list(bodyOf(contract).installments)
      .map(record)
      .find((item) => item.n === n);
    const receipt = record(list(installment?.receipts)[0]);
    await cast.limeira
      .post(
        `${proposal()}/installments/${n}/receipts/${text(receipt.id)}/confirm`,
      )
      .expect(200);
  };

  const sendFile = async (spec: {
    purpose: string;
    name: string;
    content: Buffer;
  }): Promise<string> =>
    text(
      bodyOf(
        await upload(cast.limeiraStaff.agent, { ...spec, projectId }).expect(
          201,
        ),
      ).id,
    );

  const approve = (phase: string): Promise<unknown> =>
    cast.staff.agent
      .post(`${project()}/phases/${phase}/approve`)
      .send({})
      .expect(200);

  it('1. the client master and finance ask for a proposal; nobody else can', async () => {
    const body = { disciplines: DISCIPLINES, answers: { floors: 2 } };
    const created = await cast.master.agent
      .post('/api/v1/proposal-requests')
      .send(body)
      .expect(201);
    requestId = text(bodyOf(created).id);
    await cast.finance.post('/api/v1/proposal-requests').send(body).expect(201);

    await cast.staff.agent
      .post('/api/v1/proposal-requests')
      .send(body)
      .expect(403);
    await cast.limeiraStaff.agent
      .post('/api/v1/proposal-requests')
      .send(body)
      .expect(403);
    await cast.limeira
      .get(`/api/v1/proposal-requests/${requestId}`)
      .expect(200);
    await cast.other.master
      .get(`/api/v1/proposal-requests/${requestId}`)
      .expect(404);
  });

  it('2. Limeira issues the proposal with the value computed on the server', async () => {
    const issued = await cast.limeira
      .post('/api/v1/proposals')
      .send({
        clientId: cast.clientId,
        requestId,
        worksite: 'Residência Lifecycle',
        location: 'Limeira, SP',
        areaM2: 150,
        pricePerM2Cents: PRICES,
        valueCents: 1,
      })
      .expect(422);
    expect(bodyOf(issued).error).toBeDefined();
    const response = await cast.limeira
      .post('/api/v1/proposals')
      .send({
        clientId: cast.clientId,
        requestId,
        worksite: 'Residência Lifecycle',
        location: 'Limeira, SP',
        areaM2: 150,
        pricePerM2Cents: PRICES,
      })
      .expect(201);
    proposalId = text(bodyOf(response).id);

    await cast.master.agent.get(proposal()).expect(200);
    await cast.finance.get(proposal()).expect(200);
    await cast.staff.agent.get(proposal()).expect(403);
    await cast.limeiraStaff.agent.get(proposal()).expect(403);
    await cast.other.master.get(proposal()).expect(404);
  });

  it('3. only the client master approves, and the contract opens with three installments', async () => {
    await cast.finance
      .post(`${proposal()}/approve`)
      .send({ plan: 'Full' })
      .expect(403);
    const approved = await cast.master.agent
      .post(`${proposal()}/approve`)
      .send({ plan: 'Full' })
      .expect(200);

    // 150 m² x R$ 85.00 per m², in cents, split 40/30/30.
    expect(bodyOf(approved).valueCents).toBe(1275000);
    expect(
      list(bodyOf(approved).installments)
        .map(record)
        .map((row) => row.valueCents),
    ).toEqual([510000, 382500, 382500]);
    await cast.master.agent
      .post(`${proposal()}/approve`)
      .send({ plan: 'Full' })
      .expect(409);
  });

  it('4. the contract is sent, signed by everyone, and installment 1 is paid by receipt', async () => {
    const sent = await cast.limeira
      .post(`${proposal()}/contract/send`)
      .expect(200);
    for (const signatory of list(bodyOf(sent).signatories).map(record)) {
      if (signatory.signedAt !== null) {
        continue;
      }
      await cast.limeira
        .post(
          `${proposal()}/contract/signatories/${text(signatory.id)}/confirm`,
        )
        .expect(200);
    }
    const rows = list(
      bodyOf(await cast.finance.get(`${proposal()}/contract`).expect(200))
        .installments,
    ).map(record);
    expect(record(rows[0]?.charge).dueOn).toBeDefined();

    await payByReceipt(1);

    const contract = await cast.master.agent
      .get(`${proposal()}/contract`)
      .expect(200);
    expect(bodyOf(contract).stage).toBe('start');
  });

  it('5. Limeira starts the project; the client staff sees it without the amounts', async () => {
    const started = await cast.limeira
      .post(`${proposal()}/start-project`)
      .send({
        startOn: today(),
        coordLimeiraId: cast.limeiraStaff.id,
        coordClientId: cast.staff.id,
      })
      .expect(201);
    projectId = text(bodyOf(started).id);

    const asCoordinator = await cast.staff.agent.get(project()).expect(200);
    expect(bodyOf(asCoordinator).valueCents).toBeUndefined();
    const asFinance = await cast.finance.get(project()).expect(200);
    expect(bodyOf(asFinance).valueCents).toBe(1275000);
    await cast.staffOther.agent.get(project()).expect(404);
    await cast.other.master.get(project()).expect(404);
    expect((await installments()).map((row) => row.status)).toEqual([
      'paid',
      'planned',
      'planned',
    ]);
  });

  it('6. the briefing and the preliminary study are published, then the conceptual model is approved', async () => {
    await publishPreliminaryStudy(cast, { id: projectId, proposalId });
    const ifc = await sendFile({
      purpose: 'model',
      name: 'casa.ifc',
      content: IFC,
    });
    await cast.limeiraStaff.agent
      .post(`${project()}/models/conceptual/revisions`)
      .send({ ifc: [{ discipline: 'ARQ', fileId: ifc }] })
      .expect(201);

    await cast.master.agent
      .post(`${project()}/phases/conceptual/approve`)
      .send({})
      .expect(403);
    await cast.limeiraStaff.agent
      .post(`${project()}/phases/conceptual/approve`)
      .send({})
      .expect(403);
    await approve('conceptual');
    const phases = list(
      (await cast.master.agent.get(`${project()}/phases`).expect(200)).body,
    ).map(record);
    expect(phases.find((phase) => phase.phase === 'conceptual')?.status).toBe(
      'approved',
    );
  });

  it('7. approving the basic project releases installment 2 and holds the executive stage', async () => {
    await cast.limeiraStaff.agent
      .post(`${project()}/models/basic/revisions`)
      .send({})
      .expect(201);
    await approve('basic');

    const [, second] = await installments();
    expect(second?.status).toBe('charged');
    expect(second?.dueOn).toEqual(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    const held = await cast.limeiraStaff.agent
      .post(`${project()}/executive/sets`)
      .send({ discipline: 'ARQ', sheets: [{ code: 'ARQ-01', title: 'Plan' }] })
      .expect(409);
    expect(errorRule(held)).toBe('RN-FIN-05');
    await cast.master.agent.get(`${project()}/installments`).expect(200);
    await cast.manager.get(`${project()}/installments`).expect(403);
  });

  it('8. paying installment 2 opens the executive stage; the sets of every discipline are sent', async () => {
    await payByReceipt(2);
    expect((await installments()).map((row) => row.status)).toEqual([
      'paid',
      'paid',
      'planned',
    ]);

    const sheetName = `${projectId}-LIM-XX-01-DR-ARQ-0001_P01.pdf`;
    const sheet = await sendFile({
      purpose: 'sheet',
      name: sheetName,
      content: pdf('sheet'),
    });
    const sets = `${project()}/executive/sets`;
    await cast.limeiraStaff.agent
      .post(sets)
      .send({
        discipline: 'ARQ',
        sheets: [{ code: 'ARQ-01', title: 'Plan', fileId: sheet }],
      })
      .expect(201);
    for (const discipline of DISCIPLINES.slice(1)) {
      await cast.limeiraStaff.agent
        .post(sets)
        .send({
          discipline,
          sheets: [{ code: `${discipline}-01`, title: 'x' }],
        })
        .expect(201);
    }
    await cast.limeiraStaff.agent
      .post(`${project()}/documents`)
      .send({ name: 'Manual', group: 'complementary', category: 'user_manual' })
      .expect(201);
  });

  it('9. approving the executive project releases installment 3 and Limeira publishes A2', async () => {
    await approve('executive');
    expect((await installments()).map((row) => row.status)).toEqual([
      'paid',
      'paid',
      'charged',
    ]);

    const stamped = await sendFile({
      purpose: 'sheet',
      name: `${projectId}-LIM-XX-01-DR-ARQ-0001_C01.pdf`,
      content: pdf('stamped sheet'),
    });
    finalFiles.push(stamped);
    for (const discipline of DISCIPLINES) {
      await cast.limeiraStaff.agent
        .post(`${project()}/executive/sets/${discipline}/publish-a2`)
        .send({
          onlyStampChanged: true,
          sheets:
            discipline === 'ARQ'
              ? [{ code: 'ARQ-01', fileId: stamped }]
              : undefined,
        })
        .expect(200);
    }
    const view = await cast.master.agent.get(project()).expect(200);
    expect(bodyOf(view).fullDeliveryAt).toBeNull();
  });

  it('10. the last document completes the delivery, recorded by the server', async () => {
    const manual = await sendFile({
      purpose: 'document',
      name: 'manual.pdf',
      content: pdf('manual'),
    });
    finalFiles.push(manual);
    const documents = list(
      (await cast.limeiraStaff.agent.get(`${project()}/documents`).expect(200))
        .body,
    ).map(record);
    const pending = documents.find((item) => item.name === 'Manual');
    await cast.limeiraStaff.agent
      .post(`${project()}/documents/${text(pending?.code)}/files`)
      .send({ fileIds: [manual] })
      .expect(201);

    const view = await cast.master.agent.get(project()).expect(200);
    expect(bodyOf(view).fullDeliveryAt).not.toBeNull();
    expect(bodyOf(view).archived).toBeNull();
  });

  it('11. installment 3 is paid and the report closes: everything contracted is paid', async () => {
    await payByReceipt(3);
    expect((await installments()).map((row) => row.status)).toEqual([
      'paid',
      'paid',
      'paid',
    ]);

    const report = await cast.master.agent
      .get(`/api/v1/finance/report?clientId=${cast.clientId}`)
      .expect(200);
    expect(bodyOf(report).contractedCents).toBe(1275000);
    expect(bodyOf(report).paidCents).toBe(1275000);
    expect(bodyOf(report).openCents).toBe(0);
    expect(bodyOf(report).overdueCents).toBe(0);
    await cast.limeira
      .get(`/api/v1/finance/report?clientId=${cast.clientId}`)
      .expect(200);
  });

  it('12. the client downloads every final file and the project is archived, still readable', async () => {
    const factsOf = async (
      id: string,
    ): Promise<{ size: number; sha256: string }> => {
      const response = await cast.master.agent
        .get(`/api/v1/files/${id}`)
        .buffer(true)
        .responseType('blob')
        .expect(200);
      const bytes = bytesOf(response);
      return {
        size: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      };
    };

    let archived = false;
    for (const id of finalFiles) {
      const facts = await factsOf(id);
      const confirmed = await cast.staff.agent
        .post(`${project()}/downloads`)
        .send({ fileId: id, ...facts })
        .expect(200);
      archived = bodyOf(confirmed).archived === true;
    }

    expect(archived).toBe(true);
    const view = await cast.master.agent.get(project()).expect(200);
    expect(record(bodyOf(view).archived).reason).toBe('downloads');
    await upload(cast.limeiraStaff.agent, {
      purpose: 'document',
      projectId,
      name: 'late.pdf',
    }).expect(409);
    await cast.master.agent.get(`${project()}/folder`).expect(200);
    await cast.finance.get(`${project()}/installments`).expect(200);
    const log = await cast.master.agent.get(`${project()}/log`).expect(200);
    expect(list(bodyOf(log).items).length).toBeGreaterThan(5);
  });
});
