import { bodyOf, list, record, text } from './json';
import { Agent, World } from './world';

const PRICES = { lite: 6000, full: 8500, ultra: 11000 };

/** The cast of a commercial scenario: Limeira's people, one client company with its people, and an unrelated client. */
export interface Cast {
  readonly clientId: string;
  readonly limeira: Agent;
  readonly limeiraManager: { agent: Agent; id: string };
  readonly limeiraStaff: { agent: Agent; id: string };
  readonly limeiraStaffOther: { agent: Agent; id: string };
  readonly master: { agent: Agent; id: string };
  readonly finance: Agent;
  readonly manager: Agent;
  readonly staff: { agent: Agent; id: string };
  readonly staffOther: { agent: Agent; id: string };
  readonly other: { master: Agent };
}

export async function buildCast(world: World): Promise<Cast> {
  const limeira = (await world.limeiraMaster()).agent;
  const manager = await world.limeiraPerson(limeira, 'manager');
  const staff = await world.limeiraPerson(limeira, 'staff');
  const staffOther = await world.limeiraPerson(limeira, 'staff');
  const client = await world.client(limeira);
  const master = await world.clientPerson(limeira, client, 'master');
  const finance = await world.clientPerson(limeira, client, 'finance');
  const clientManager = await world.clientPerson(limeira, client, 'manager');
  const clientStaff = await world.clientPerson(limeira, client, 'staff');
  const clientStaffOther = await world.clientPerson(limeira, client, 'staff');
  const otherClient = await world.client(limeira);
  const otherMaster = await world.clientPerson(limeira, otherClient, 'master');
  return {
    clientId: client.id,
    limeira,
    limeiraManager: { agent: manager.agent, id: manager.id },
    limeiraStaff: { agent: staff.agent, id: staff.id },
    limeiraStaffOther: { agent: staffOther.agent, id: staffOther.id },
    master: { agent: master.agent, id: master.id },
    finance: finance.agent,
    manager: clientManager.agent,
    staff: { agent: clientStaff.agent, id: clientStaff.id },
    staffOther: { agent: clientStaffOther.agent, id: clientStaffOther.id },
    other: { master: otherMaster.agent },
  };
}

/** Drives a proposal through the whole contracting, up to the point where the project can start. */
export async function proposalReadyToStart(
  cast: Cast,
  extra: {
    plan?: 'Lite' | 'Full' | 'Ultra';
    content?: Record<string, unknown>;
  } = {},
): Promise<string> {
  const issued = await cast.limeira
    .post('/api/v1/proposals')
    .send({
      clientId: cast.clientId,
      worksite: 'Residência Beta',
      location: 'Campinas, SP',
      areaM2: 120.55,
      pricePerM2Cents: PRICES,
      ...(extra.content === undefined ? {} : { content: extra.content }),
    })
    .expect(201);
  const id = text(bodyOf(issued).id);
  await cast.master.agent
    .post(`/api/v1/proposals/${id}/approve`)
    .send({ plan: extra.plan ?? 'Full' })
    .expect(200);
  const sent = await cast.limeira
    .post(`/api/v1/proposals/${id}/contract/send`)
    .expect(200);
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
  await cast.limeira
    .post(`/api/v1/proposals/${id}/installments/1/mark-paid`)
    .expect(200);
  return id;
}

export interface StartedProject {
  readonly id: string;
  readonly proposalId: string;
}

/** A started project: the Limeira staff person coordinates it and the client's staff person is its coordinator. */
export async function startedProject(
  cast: Cast,
  options: {
    code?: string;
    startOn?: string;
    plan?: 'Lite' | 'Full' | 'Ultra';
  } = {},
): Promise<StartedProject> {
  const proposalId = await proposalReadyToStart(cast, { plan: options.plan });
  const started = await cast.limeira
    .post(`/api/v1/proposals/${proposalId}/start-project`)
    .send({
      ...(options.code === undefined ? {} : { code: options.code }),
      ...(options.startOn === undefined ? {} : { startOn: options.startOn }),
      coordLimeiraId: cast.limeiraStaff.id,
      coordClientId: cast.staff.id,
    })
    .expect((response) => {
      if (response.status !== 201) {
        throw new Error(
          `start-project failed: ${JSON.stringify(response.body)}`,
        );
      }
    });
  return { id: text(bodyOf(started).id), proposalId };
}
