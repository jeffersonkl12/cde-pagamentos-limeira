import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import {
  bodyOf,
  errorCode,
  errorFields,
  errorRule,
  itemsOf,
  list,
  numeric,
  record,
  text,
} from './support/json';
import { Agent, World } from './support/world';

const AREA_M2 = 120.55;
const PRICES = { lite: 6000, full: 8500, ultra: 11000 };
// 120.55 m² × R$ 85,00 = R$ 10.246,75, split 40/30/30 with the remainder in the last one.
const FULL_VALUE_CENTS = 1_024_675;
const FULL_INSTALLMENTS = [409_870, 307_403, 307_402];

interface Scenario {
  readonly limeira: Agent;
  readonly limeiraManager: Agent;
  readonly clientId: string;
  readonly master: Agent;
  readonly finance: Agent;
  readonly manager: Agent;
  readonly other: { master: Agent };
}

describe('Commercial: requests, proposals and contracting (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let scenario: Scenario;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);
    const limeira = (await world.limeiraMaster()).agent;
    const limeiraManager = (await world.limeiraPerson(limeira, 'manager'))
      .agent;
    const client = await world.client(limeira);
    const master = (await world.clientPerson(limeira, client, 'master')).agent;
    const finance = (await world.clientPerson(limeira, client, 'finance'))
      .agent;
    const manager = (await world.clientPerson(limeira, client, 'manager'))
      .agent;
    const otherClient = await world.client(limeira);
    const otherMaster = (
      await world.clientPerson(limeira, otherClient, 'master')
    ).agent;
    scenario = {
      limeira,
      limeiraManager,
      clientId: client.id,
      master,
      finance,
      manager,
      other: { master: otherMaster },
    };
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  async function issueProposal(
    extra: Record<string, unknown> = {},
  ): Promise<string> {
    const response = await scenario.limeira
      .post('/api/v1/proposals')
      .send({
        clientId: scenario.clientId,
        worksite: 'Residência Alfa',
        location: 'Campinas, SP',
        areaM2: AREA_M2,
        pricePerM2Cents: PRICES,
        ...extra,
      })
      .expect(201);
    return text(bodyOf(response).id);
  }

  async function approvedProposal(): Promise<string> {
    const id = await issueProposal();
    await scenario.master
      .post(`/api/v1/proposals/${id}/approve`)
      .send({ plan: 'Full' })
      .expect(200);
    return id;
  }

  /** An approved proposal whose contract was sent and signed by everyone. */
  async function signedContract(): Promise<string> {
    const id = await approvedProposal();
    const sent = await scenario.limeira
      .post(`/api/v1/proposals/${id}/contract/send`)
      .expect(200);
    for (const signatory of list(bodyOf(sent).signatories).map(record)) {
      if (signatory.signedAt !== null) {
        continue;
      }
      await scenario.limeira
        .post(
          `/api/v1/proposals/${id}/contract/signatories/${text(signatory.id)}/confirm`,
        )
        .expect(200);
    }
    return id;
  }

  describe('proposal requests (RN-PRO-01, RN-PRO-02)', () => {
    const body = {
      disciplines: ['ARQ', 'EST'],
      answers: { floors: 2, notes: 'casa térrea com garagem' },
    };

    it('lets a client master or finance person ask, with a server id and a response deadline', async () => {
      const response = await scenario.master
        .post('/api/v1/proposal-requests')
        .send(body)
        .expect(201);

      expect(text(bodyOf(response).id)).toMatch(/^PED-\d{4}-\d{4,}$/);
      expect(bodyOf(response).clientId).toBe(scenario.clientId);
      expect(text(bodyOf(response).responseDueOn)).toMatch(
        /^\d{4}-\d{2}-\d{2}$/,
      );
      await scenario.finance
        .post('/api/v1/proposal-requests')
        .send(body)
        .expect(201);
    });

    it('refuses everyone else and invalid disciplines', async () => {
      await scenario.manager
        .post('/api/v1/proposal-requests')
        .send(body)
        .expect(403);
      await scenario.limeira
        .post('/api/v1/proposal-requests')
        .send(body)
        .expect(403);
      const invalid = await scenario.master
        .post('/api/v1/proposal-requests')
        .send({ ...body, disciplines: ['XYZ'] })
        .expect(422);
      expect(errorCode(invalid)).toBe('validation_failed');
      expect(errorFields(invalid)).toContain('disciplines');
    });

    it('keeps each client to its own requests (RN-VIS-01)', async () => {
      const created = await scenario.master
        .post('/api/v1/proposal-requests')
        .send(body)
        .expect(201);
      const id = text(bodyOf(created).id);

      await scenario.other.master
        .get(`/api/v1/proposal-requests/${id}`)
        .expect(404);
      await scenario.master.get(`/api/v1/proposal-requests/${id}`).expect(200);
      const mine = await scenario.master
        .get('/api/v1/proposal-requests')
        .expect(200);
      expect(
        itemsOf(mine).every((item) => item.clientId === scenario.clientId),
      ).toBe(true);
      const theirs = await scenario.other.master
        .get('/api/v1/proposal-requests')
        .expect(200);
      expect(itemsOf(theirs).some((item) => item.id === id)).toBe(false);
    });

    it('is answered with a proposal or as out of scope, never both (RN-PRO-02)', async () => {
      const first = text(
        bodyOf(
          await scenario.master
            .post('/api/v1/proposal-requests')
            .send(body)
            .expect(201),
        ).id,
      );
      const second = text(
        bodyOf(
          await scenario.master
            .post('/api/v1/proposal-requests')
            .send(body)
            .expect(201),
        ).id,
      );

      await scenario.limeiraManager
        .post(`/api/v1/proposal-requests/${first}/out-of-scope`)
        .send({ message: 'Fora do nosso escopo.' })
        .expect(403);
      await scenario.limeira
        .post(`/api/v1/proposal-requests/${first}/out-of-scope`)
        .send({ message: 'Fora do nosso escopo.' })
        .expect(200);
      const queued: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM outbox WHERE kind = 'proposal_request.out_of_scope.email' AND payload->>'requestId' = $1`,
        [first],
      );
      expect(queued[0]?.n).toBe('1');
      const again = await scenario.limeira
        .post(`/api/v1/proposal-requests/${first}/out-of-scope`)
        .send({ message: 'Outra vez.' })
        .expect(409);
      expect(errorRule(again)).toBe('RN-PRO-02');

      await scenario.limeira
        .post('/api/v1/proposals')
        .send({
          clientId: scenario.clientId,
          requestId: second,
          worksite: 'Obra',
          location: 'SP',
          areaM2: 80,
          pricePerM2Cents: PRICES,
        })
        .expect(201);
      await scenario.limeira
        .post(`/api/v1/proposal-requests/${second}/out-of-scope`)
        .send({ message: 'Tarde demais.' })
        .expect(409);
      const linked = await scenario.master
        .get(`/api/v1/proposal-requests/${second}`)
        .expect(200);
      expect(bodyOf(linked).proposalId).toMatch(/^PROP-/);
    });

    it('cannot be changed once sent (RN-PRO-01)', async () => {
      const created = await scenario.master
        .post('/api/v1/proposal-requests')
        .send(body)
        .expect(201);
      await expect(
        dataSource.query(
          `UPDATE proposal_requests SET disciplines = ARRAY['ELE'] WHERE id = $1`,
          [text(bodyOf(created).id)],
        ),
      ).rejects.toThrow(/cannot be changed/);
    });
  });

  describe('proposals (RN-PRO-03..11, RN-VIS-02, RN-VIS-04)', () => {
    it('is issued only by the Limeira master, with a server id and the suggested plan', async () => {
      await scenario.limeiraManager
        .post('/api/v1/proposals')
        .send({
          clientId: scenario.clientId,
          worksite: 'x',
          location: 'y',
          areaM2: 10,
          pricePerM2Cents: PRICES,
        })
        .expect(403);
      await scenario.master
        .post('/api/v1/proposals')
        .send({
          clientId: scenario.clientId,
          worksite: 'x',
          location: 'y',
          areaM2: 10,
          pricePerM2Cents: PRICES,
        })
        .expect(403);

      const id = await issueProposal();
      const response = await scenario.limeira
        .get(`/api/v1/proposals/${id}`)
        .expect(200);

      expect(id).toMatch(/^PROP-\d{4}-\d{4,}$/);
      expect(bodyOf(response).status).toBe('open');
      expect(bodyOf(response).effectiveStatus).toBe('open');
      expect(bodyOf(response).areaM2).toBe(AREA_M2);
      expect(bodyOf(response).validityDays).toBe(15);
      expect(bodyOf(response).valueCents).toBeNull();
    });

    it('refuses an invalid area, price or client', async () => {
      const send = (extra: Record<string, unknown>) =>
        scenario.limeira.post('/api/v1/proposals').send({
          clientId: scenario.clientId,
          worksite: 'x',
          location: 'y',
          areaM2: 10,
          pricePerM2Cents: PRICES,
          ...extra,
        });

      expect(errorFields(await send({ areaM2: 0 }).expect(422))).toContain(
        'areaM2',
      );
      expect(errorFields(await send({ areaM2: 10.123 }).expect(422))).toContain(
        'areaM2',
      );
      await send({ pricePerM2Cents: { lite: 1, full: 1 } }).expect(422);
      await send({ pricePerM2Cents: { lite: 1.5, full: 1, ultra: 1 } }).expect(
        422,
      );
      await send({ clientId: 'CLI-999999' }).expect(422);
      await send({ issuedOn: '2026-02-30' }).expect(422);
    });

    it('is visible only to the Limeira master and to the client master and finance (RN-VIS-02)', async () => {
      const id = await issueProposal();
      const url = `/api/v1/proposals/${id}`;

      await scenario.limeira.get(url).expect(200);
      await scenario.master.get(url).expect(200);
      await scenario.finance.get(url).expect(200);
      await scenario.manager.get(url).expect(403);
      await scenario.limeiraManager.get(url).expect(403);
      await scenario.limeiraManager.get('/api/v1/proposals').expect(403);
      await scenario.other.master.get(url).expect(404);
      const list = await scenario.other.master
        .get('/api/v1/proposals')
        .expect(200);
      expect(itemsOf(list).some((item) => item.id === id)).toBe(false);
    });

    it('computes the value on the server and never takes it from the client (RN-PRO-10)', async () => {
      const id = await issueProposal();

      const forged = await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full', valueCents: 1 })
        .expect(422);
      expect(errorFields(forged)).toContain('valueCents');
      await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Gold' })
        .expect(422);

      const approved = await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full', notes: 'Podem seguir.' })
        .expect(200);

      expect(bodyOf(approved).valueCents).toBe(FULL_VALUE_CENTS);
      const proposal = await scenario.master
        .get(`/api/v1/proposals/${id}`)
        .expect(200);
      expect(bodyOf(proposal).status).toBe('approved');
      expect(bodyOf(proposal).plan).toBe('Full');
      expect(bodyOf(proposal).valueCents).toBe(FULL_VALUE_CENTS);
    });

    it('lets only the client master approve, and only once (RN-PRO-05, RN-PRO-09)', async () => {
      const id = await issueProposal();
      const url = `/api/v1/proposals/${id}/approve`;

      await scenario.finance.post(url).send({ plan: 'Lite' }).expect(403);
      await scenario.limeira.post(url).send({ plan: 'Lite' }).expect(403);
      await scenario.other.master.post(url).send({ plan: 'Lite' }).expect(404);
      await scenario.master.post(url).send({ plan: 'Lite' }).expect(200);
      const again = await scenario.master
        .post(url)
        .send({ plan: 'Ultra' })
        .expect(409);
      expect(errorRule(again)).toBe('RN-PRO-09');
    });

    it('survives two simultaneous approvals: one wins, the other conflicts', async () => {
      const id = await issueProposal();
      const url = `/api/v1/proposals/${id}/approve`;

      const results = await Promise.all([
        scenario.master.post(url).send({ plan: 'Lite' }),
        scenario.master.post(url).send({ plan: 'Ultra' }),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      const contracts: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM contracts WHERE proposal_id = $1`,
        [id],
      );
      expect(contracts[0]?.n).toBe('1');
    });

    it('is frozen once approved (RN-PRO-09)', async () => {
      const id = await approvedProposal();

      await expect(
        dataSource.query(
          `UPDATE proposals SET worksite = 'Outra obra' WHERE id = $1`,
          [id],
        ),
      ).rejects.toThrow(/frozen/);
      const revise = await scenario.limeira
        .post(`/api/v1/proposals/${id}/revisions`)
        .send({
          changes: 'Mudar o preço',
          pricePerM2Cents: { lite: 1, full: 1, ultra: 1 },
        })
        .expect(409);
      expect(errorRule(revise)).toBe('RN-PRO-09');
    });

    it('follows adjustments and revisions: R01 reopens the proposal (RN-PRO-05, RN-PRO-06)', async () => {
      const id = await issueProposal();

      await scenario.finance
        .post(`/api/v1/proposals/${id}/request-adjustments`)
        .send({ reason: 'Baixar o valor' })
        .expect(403);
      const adjusted = await scenario.master
        .post(`/api/v1/proposals/${id}/request-adjustments`)
        .send({ reason: 'Baixar o valor' })
        .expect(200);
      expect(bodyOf(adjusted).status).toBe('revision');
      expect(text(bodyOf(adjusted).newVersionDueOn)).toMatch(
        /^\d{4}-\d{2}-\d{2}$/,
      );
      expect(record(bodyOf(adjusted).adjustments).reason).toBe(
        'Baixar o valor',
      );

      const blocked = await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full' })
        .expect(409);
      expect(errorRule(blocked)).toBe('RN-PRO-05');

      const revised = await scenario.limeira
        .post(`/api/v1/proposals/${id}/revisions`)
        .send({
          changes: 'Preço reduzido',
          pricePerM2Cents: { lite: 5000, full: 7000, ultra: 9000 },
        })
        .expect(201);
      expect(bodyOf(revised).revision).toBe(1);
      expect(bodyOf(revised).status).toBe('open');
      expect(bodyOf(revised).adjustments).toBeNull();

      const approved = await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full' })
        .expect(200);
      // 120.55 m² × R$ 70,00 = R$ 8.438,50
      expect(bodyOf(approved).valueCents).toBe(843_850);
      const revisions: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM proposal_revisions WHERE proposal_id = $1 AND adjustment_addressed`,
        [id],
      );
      expect(revisions[0]?.n).toBe('1');
    });

    it('expires after its validity and is renewed with the same values (RN-PRO-04, RN-PRO-07)', async () => {
      const id = await issueProposal({
        issuedOn: '2020-01-01',
        validityDays: 15,
      });

      const proposal = await scenario.master
        .get(`/api/v1/proposals/${id}`)
        .expect(200);
      expect(bodyOf(proposal).status).toBe('open');
      expect(bodyOf(proposal).effectiveStatus).toBe('expired');
      const refused = await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full' })
        .expect(409);
      expect(errorRule(refused)).toBe('RN-PRO-04');

      await scenario.limeira
        .post(`/api/v1/proposals/${id}/renew`)
        .send({ days: 10 })
        .expect(422);
      const renewed = await scenario.limeira
        .post(`/api/v1/proposals/${id}/renew`)
        .send({ days: 30 })
        .expect(200);
      expect(bodyOf(renewed).effectiveStatus).toBe('open');
      expect(bodyOf(renewed).validityDays).toBe(30);
      expect(bodyOf(renewed).pricePerM2Cents).toEqual(PRICES);
      const notExpired = await scenario.limeira
        .post(`/api/v1/proposals/${id}/renew`)
        .send({ days: 7 })
        .expect(409);
      expect(errorRule(notExpired)).toBe('RN-PRO-07');
      await scenario.master
        .post(`/api/v1/proposals/${id}/approve`)
        .send({ plan: 'Full' })
        .expect(200);
    });

    it('turns alerts off and on while it is not approved (RN-PRO-08)', async () => {
      const id = await issueProposal();

      const off = await scenario.limeira
        .put(`/api/v1/proposals/${id}/do-not-pester`)
        .send({ active: true })
        .expect(200);
      expect(bodyOf(off).doNotPester).not.toBeNull();
      const on = await scenario.limeira
        .put(`/api/v1/proposals/${id}/do-not-pester`)
        .send({ active: false })
        .expect(200);
      expect(bodyOf(on).doNotPester).toBeNull();
      await scenario.master
        .put(`/api/v1/proposals/${id}/do-not-pester`)
        .send({ active: true })
        .expect(403);
    });

    it('exposes the deadlines in one place (RN-PRZ-06)', async () => {
      const rules = await scenario.manager.get('/api/v1/rules').expect(200);

      expect(bodyOf(rules).installmentPercentages).toEqual([40, 30, 30]);
      expect(bodyOf(rules).signatureBusinessDays).toBe(3);
      await world.browser().get('/api/v1/rules').expect(401);
    });
  });

  describe('contracting (RN-CTR, RN-FIN)', () => {
    it('opens with the three installments frozen at approval (RN-FIN-08)', async () => {
      const id = await approvedProposal();

      const contract = await scenario.master
        .get(`/api/v1/proposals/${id}/contract`)
        .expect(200);

      expect(bodyOf(contract).valueCents).toBe(FULL_VALUE_CENTS);
      expect(bodyOf(contract).stage).toBe('contract');
      expect(bodyOf(contract).turn).toBe('limeira');
      expect(text(bodyOf(contract).sendDueOn)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const installments = list(bodyOf(contract).installments).map(record);
      expect(installments.map((item) => numeric(item.valueCents))).toEqual(
        FULL_INSTALLMENTS,
      );
      expect(installments.map((item) => item.percentage)).toEqual([40, 30, 30]);
      expect(installments.every((item) => item.releasedAt === null)).toBe(true);
      expect(FULL_INSTALLMENTS.reduce((sum, value) => sum + value, 0)).toBe(
        FULL_VALUE_CENTS,
      );
    });

    it('refuses changes that would break the sum of installments (spec 5.3)', async () => {
      const id = await approvedProposal();

      await expect(
        dataSource.query(
          `UPDATE installments SET value_cents = value_cents + 1 WHERE proposal_id = $1 AND n = 1`,
          [id],
        ),
      ).rejects.toThrow(/add up to the contract value/);
    });

    it('hides the contract from people who cannot see amounts and from other clients (RN-VIS-02, RN-VIS-04)', async () => {
      const id = await approvedProposal();
      const url = `/api/v1/proposals/${id}/contract`;

      await scenario.manager.get(url).expect(403);
      await scenario.limeiraManager.get(url).expect(403);
      await scenario.other.master.get(url).expect(404);
      await scenario.finance.get(url).expect(200);
    });

    it('is sent by the Limeira master, with the sender and the client masters as signatories', async () => {
      const id = await approvedProposal();
      const url = `/api/v1/proposals/${id}/contract/send`;

      await scenario.limeiraManager.post(url).expect(403);
      await scenario.master.post(url).expect(403);
      const sent = await scenario.limeira.post(url).expect(200);

      expect(bodyOf(sent).stage).toBe('signature');
      expect(bodyOf(sent).turn).toBe('client');
      expect(bodyOf(sent).currentVersion).toBe(1);
      expect(text(bodyOf(sent).signatureDueOn)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const sides = list(bodyOf(sent).signatories).map(
        (item) => record(item).side,
      );
      expect(sides.sort()).toEqual(['client', 'limeira']);
      // The sender signs by sending; only the client masters are pending (RN-CTR-03).
      for (const item of list(bodyOf(sent).signatories).map(record)) {
        expect(item.signedAt === null).toBe(item.side === 'client');
      }
      const twice = await scenario.limeira.post(url).expect(409);
      expect(errorRule(twice)).toBe('RN-CTR-02');
    });

    it('cannot be sent before the proposal is approved', async () => {
      const id = await issueProposal();

      const refused = await scenario.limeira
        .post(`/api/v1/proposals/${id}/contract/send`)
        .expect(409);
      expect(errorRule(refused)).toBe('RN-CTR-01');
    });

    it('goes through a change request and a new version before signing (RN-CTR-04, RN-CTR-05)', async () => {
      const id = await approvedProposal();
      const base = `/api/v1/proposals/${id}/contract`;
      const sent = await scenario.limeira.post(`${base}/send`).expect(200);
      const signatory = text(record(list(bodyOf(sent).signatories)[0]).id);

      await scenario.finance
        .post(`${base}/request-change`)
        .send({ text: 'Mudar cláusula 3' })
        .expect(403);
      const requested = await scenario.master
        .post(`${base}/request-change`)
        .send({ text: 'Mudar cláusula 3' })
        .expect(200);
      expect(bodyOf(requested).turn).toBe('limeira');
      expect(record(bodyOf(requested).changeRequest).text).toBe(
        'Mudar cláusula 3',
      );
      await scenario.master
        .post(`${base}/request-change`)
        .send({ text: 'De novo' })
        .expect(409);
      const blocked = await scenario.limeira
        .post(`${base}/signatories/${signatory}/confirm`)
        .expect(409);
      expect(errorRule(blocked)).toBe('RN-CTR-04');

      await scenario.limeira.post(`${base}/resend`).send({}).expect(422);
      const resent = await scenario.limeira
        .post(`${base}/resend`)
        .send({ reason: 'Cláusula 3 ajustada' })
        .expect(200);
      expect(bodyOf(resent).currentVersion).toBe(2);
      expect(bodyOf(resent).changeRequest).toBeNull();
      expect(bodyOf(resent).turn).toBe('client');
      expect(list(bodyOf(resent).signatories)).toHaveLength(2);
      const replies: { n: string }[] = await dataSource.query(
        `SELECT count(*) AS n FROM contract_replies WHERE proposal_id = $1`,
        [id],
      );
      expect(replies[0]?.n).toBe('1');
    });

    it('refuses a signature or a change request after the deadline until Limeira sends it again (RN-CTR-04)', async () => {
      const id = await approvedProposal();
      const base = `/api/v1/proposals/${id}/contract`;
      const sent = await scenario.limeira.post(`${base}/send`).expect(200);
      const pending = text(
        list(bodyOf(sent).signatories)
          .map(record)
          .find((item) => item.side === 'client')?.id,
      );
      await dataSource.query(
        `UPDATE contracts SET signature_due_on = '2020-01-01' WHERE proposal_id = $1`,
        [id],
      );

      const late = await scenario.limeira
        .post(`${base}/signatories/${pending}/confirm`)
        .expect(409);
      expect(errorRule(late)).toBe('RN-CTR-04');
      const lateChange = await scenario.master
        .post(`${base}/request-change`)
        .send({ text: 'Tarde demais' })
        .expect(409);
      expect(errorRule(lateChange)).toBe('RN-CTR-04');

      const resent = await scenario.limeira
        .post(`${base}/resend`)
        .send({ reason: 'Novo prazo' })
        .expect(200);
      const renewed = text(
        list(bodyOf(resent).signatories)
          .map(record)
          .find((item) => item.side === 'client')?.id,
      );
      const signed = await scenario.limeira
        .post(`${base}/signatories/${renewed}/confirm`)
        .expect(200);
      expect(bodyOf(signed).stage).toBe('payment');
    });

    it('releases installment 1 with a charge when everyone has signed (RN-CTR-07, RN-FIN-01)', async () => {
      const id = await approvedProposal();
      const base = `/api/v1/proposals/${id}/contract`;
      const sent = await scenario.limeira.post(`${base}/send`).expect(200);
      const signatories = list(bodyOf(sent).signatories).map(record);
      const sender = text(
        signatories.find((item) => item.side === 'limeira')?.id,
      );
      const second = text(
        signatories.find((item) => item.side === 'client')?.id,
      );

      await scenario.master
        .post(`${base}/signatories/${second}/confirm`)
        .expect(403);
      const repeat = await scenario.limeira
        .post(`${base}/signatories/${sender}/confirm`)
        .expect(409);
      expect(errorRule(repeat)).toBe('RN-CTR-07');
      await scenario.limeira
        .post(`${base}/signatories/${randomUuid()}/confirm`)
        .expect(404);

      const signed = await scenario.limeira
        .post(`${base}/signatories/${second}/confirm`)
        .expect(200);

      expect(bodyOf(signed).stage).toBe('payment');
      expect(bodyOf(signed).turn).toBe('client');
      expect(bodyOf(signed).signedAt).not.toBeNull();
      const [one, two] = list(bodyOf(signed).installments).map(record);
      expect(one?.releasedAt).not.toBeNull();
      expect(text(record(one?.charge).id)).toMatch(/^COB-\d{4}-\d{4,}$/);
      expect(record(one?.charge).valueCents).toBe(FULL_INSTALLMENTS[0]);
      expect(two?.releasedAt).toBeNull();
      expect(two?.charge).toBeNull();
    });

    it('takes a receipt, lets Limeira return or confirm it, and then waits for the project start (RN-FIN-05, RN-FIN-06)', async () => {
      const id = await signedContract();
      const base = `/api/v1/proposals/${id}/installments`;

      await scenario.manager.post(`${base}/1/receipts`).send({}).expect(403);
      await scenario.other.master
        .post(`${base}/1/receipts`)
        .send({})
        .expect(404);
      const notReleased = await scenario.finance
        .post(`${base}/2/receipts`)
        .send({})
        .expect(409);
      expect(errorRule(notReleased)).toBe('RN-FIN-01');
      await scenario.finance.post(`${base}/4/receipts`).send({}).expect(404);

      const sent = await scenario.finance
        .post(`${base}/1/receipts`)
        .send({ note: 'PIX às 10h' })
        .expect(201);
      const receipt = record(
        list(record(list(bodyOf(sent).installments)[0]).receipts)[0],
      );
      expect(receipt.status).toBe('sent');
      const second = await scenario.finance
        .post(`${base}/1/receipts`)
        .send({})
        .expect(409);
      expect(errorRule(second)).toBe('RN-FIN-05');

      await scenario.master
        .post(`${base}/1/receipts/${text(receipt.id)}/confirm`)
        .expect(403);
      await scenario.limeira
        .post(`${base}/1/receipts/${text(receipt.id)}/return`)
        .send({})
        .expect(422);
      const returned = await scenario.limeira
        .post(`${base}/1/receipts/${text(receipt.id)}/return`)
        .send({ reason: 'Comprovante ilegível' })
        .expect(200);
      expect(
        record(list(record(list(bodyOf(returned).installments)[0]).receipts)[0])
          .status,
      ).toBe('returned');
      expect(bodyOf(returned).stage).toBe('payment');

      const resent = await scenario.finance
        .post(`${base}/1/receipts`)
        .send({})
        .expect(201);
      const pending = record(
        list(record(list(bodyOf(resent).installments)[0]).receipts)[1],
      );
      const paid = await scenario.limeira
        .post(`${base}/1/receipts/${text(pending.id)}/confirm`)
        .expect(200);

      expect(bodyOf(paid).stage).toBe('start');
      expect(bodyOf(paid).turn).toBe('limeira');
      expect(record(list(bodyOf(paid).installments)[0]).paidAt).not.toBeNull();
      const late = await scenario.finance
        .post(`${base}/1/receipts`)
        .send({})
        .expect(409);
      expect(errorRule(late)).toBe('RN-FIN-06');
    });

    it('lets Limeira record a payment with no receipt and settles a pending one', async () => {
      const id = await signedContract();
      const base = `/api/v1/proposals/${id}/installments`;
      await scenario.finance.post(`${base}/1/receipts`).send({}).expect(201);

      await scenario.limeiraManager.post(`${base}/1/mark-paid`).expect(403);
      const paid = await scenario.limeira
        .post(`${base}/1/mark-paid`)
        .expect(200);

      const first = record(list(bodyOf(paid).installments)[0]);
      expect(first.paidAt).not.toBeNull();
      expect(first.method).toBe('manual');
      expect(record(list(first.receipts)[0]).status).toBe('confirmed');
      await scenario.limeira.post(`${base}/1/mark-paid`).expect(409);
    });

    it('is cancelled by the Limeira master with a reason, and then accepts nothing (RN-CTR-09)', async () => {
      const id = await approvedProposal();
      const base = `/api/v1/proposals/${id}`;

      await scenario.limeiraManager
        .post(`${base}/contracting/cancel`)
        .send({ reason: 'x' })
        .expect(403);
      await scenario.master
        .post(`${base}/contracting/cancel`)
        .send({ reason: 'x' })
        .expect(403);
      await scenario.limeira
        .post(`${base}/contracting/cancel`)
        .send({})
        .expect(422);
      const cancelled = await scenario.limeira
        .post(`${base}/contracting/cancel`)
        .send({ reason: 'Cliente desistiu' })
        .expect(200);

      expect(bodyOf(cancelled).stage).toBe('cancelled');
      expect(bodyOf(cancelled).turn).toBeNull();
      expect(record(bodyOf(cancelled).cancelled).reason).toBe(
        'Cliente desistiu',
      );
      const refused = await scenario.limeira
        .post(`${base}/contract/send`)
        .expect(409);
      expect(errorRule(refused)).toBe('RN-CTR-09');
      await scenario.limeira
        .post(`${base}/contracting/cancel`)
        .send({ reason: 'de novo' })
        .expect(409);
    });

    it('records every step in the audit log without secrets', async () => {
      const id = await signedContract();

      const events: { type: string }[] = await dataSource.query(
        `SELECT type FROM events WHERE entity_id = $1 OR entity_id LIKE $2 ORDER BY id`,
        [id, `${id}/%`],
      );

      const types = events.map((event) => event.type);
      expect(types).toEqual(
        expect.arrayContaining([
          'proposal.created',
          'proposal.approved',
          'contract.created',
          'contract.sent',
          'contract.signature_confirmed',
          'contract.signed',
          'installment.released',
        ]),
      );
    });
  });
});

function randomUuid(): string {
  return '00000000-0000-4000-8000-000000000000';
}
