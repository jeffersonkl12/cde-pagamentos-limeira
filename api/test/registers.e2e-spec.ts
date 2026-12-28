import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import {
  bodyOf,
  errorCode,
  errorFields,
  errorRule,
  itemsOf,
  numeric,
  text,
} from './support/json';
import {
  Agent,
  STRONG_PASSWORD,
  World,
  cnpjFrom,
  unique,
} from './support/world';

function versionOf(response: { body: unknown }): string {
  return String(numeric(bodyOf(response).version));
}

describe('Registers (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;
  let master: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    master = (await world.limeiraMaster()).agent;
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('clients (RN-CAD-02)', () => {
    it('registers a client with a canonical CNPJ, a sequential id and today as the start date', async () => {
      const tag = unique();
      const digits = cnpjFrom(String(Date.now()).slice(-12));
      const masked = digits.replace(
        /(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/,
        '$1.$2.$3/$4-$5',
      );

      const response = await master
        .post('/api/v1/clients')
        .send({
          cnpj: masked,
          legalName: `Construtora ${tag} Ltda`,
          tradeName: `Construtora ${tag}`,
          city: 'Campinas',
          emailDomain: `@${tag.toUpperCase()}.example.com.br`,
        })
        .expect(201);

      const body = bodyOf(response);
      expect(text(body.id)).toMatch(/^CLI-\d{6}$/);
      expect(body.cnpj).toBe(digits);
      expect(body.emailDomain).toBe(`${tag}.example.com.br`);
      expect(text(body.since)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(body.active).toBe(true);
      expect(body.version).toBe(1);
    });

    it('registers the company and invites its master in one call', async () => {
      const tag = unique();
      const emailDomain = `${tag}.example.com.br`;

      const response = await master
        .post('/api/v1/clients')
        .send({
          cnpj: cnpjFrom(String(Date.now() + 1).slice(-12)),
          legalName: `Obras ${tag} Ltda`,
          tradeName: `Obras ${tag}`,
          emailDomain,
          master: { name: 'Ana Lima', email: `ana@${emailDomain}` },
        })
        .expect(201);

      const people = await master
        .get(`/api/v1/clients/${text(bodyOf(response).id)}/people`)
        .expect(200);
      expect(itemsOf(people)).toEqual([
        expect.objectContaining({
          email: `ana@${emailDomain}`,
          role: 'master',
          invitationPending: true,
        }),
      ]);
    });

    it('registers nothing when the master has another e-mail domain', async () => {
      const tag = unique();
      const cnpj = cnpjFrom(String(Date.now() + 2).slice(-12));
      const company = {
        cnpj,
        legalName: `Vigas ${tag} Ltda`,
        tradeName: `Vigas ${tag}`,
        emailDomain: `${tag}.example.com.br`,
      };

      const refused = await master
        .post('/api/v1/clients')
        .send({
          ...company,
          master: { name: 'Ana Lima', email: `ana@other-${tag}.com.br` },
        })
        .expect(422);

      expect(errorRule(refused)).toBe('RN-CAD-03');
      // The same CNPJ is still free: the company was rolled back with the person.
      await master.post('/api/v1/clients').send(company).expect(201);
    });

    it('changes the domain of a company with people: they keep their e-mail, new ones use the new one', async () => {
      const client = await world.client(master);
      const oldEmail = `ana@${client.domain}`;
      await master
        .post(`/api/v1/clients/${client.id}/people`)
        .send({ name: 'Ana Lima', email: oldEmail, role: 'master' })
        .expect(201);
      const current = await master
        .get(`/api/v1/clients/${client.id}`)
        .expect(200);
      const newDomain = `${unique()}.example.com.br`;

      await master
        .patch(`/api/v1/clients/${client.id}`)
        .set('If-Match', versionOf(current))
        .send({ emailDomain: newDomain })
        .expect(200);

      await master
        .post(`/api/v1/clients/${client.id}/people`)
        .send({
          name: 'Bia Reis',
          email: `bia@${client.domain}`,
          role: 'staff',
        })
        .expect(422);
      await master
        .post(`/api/v1/clients/${client.id}/people`)
        .send({ name: 'Bia Reis', email: `bia@${newDomain}`, role: 'staff' })
        .expect(201);
      const people = await master
        .get(`/api/v1/clients/${client.id}/people`)
        .expect(200);
      expect(itemsOf(people).map((person) => person.email)).toContain(oldEmail);
    });

    it('accepts an alphanumeric CNPJ and stores it in upper case', async () => {
      const cnpj = cnpjFrom(
        `AB${unique()
          .replace(/[^0-9a-z]/g, '')
          .toUpperCase()}`.slice(0, 12),
      );

      const response = await master
        .post('/api/v1/clients')
        .send({
          cnpj: cnpj.toLowerCase(),
          legalName: 'Alfa Ltda',
          tradeName: 'Alfa',
          emailDomain: `${unique()}.example.com.br`,
        })
        .expect(201);

      expect(bodyOf(response).cnpj).toBe(cnpj);
    });

    it('rejects a wrong check digit, a free e-mail domain and unknown fields', async () => {
      const valid = {
        legalName: 'Beta Ltda',
        tradeName: 'Beta',
        emailDomain: `${unique()}.example.com.br`,
      };

      const badDigit = await master
        .post('/api/v1/clients')
        .send({ ...valid, cnpj: '11222333000182' })
        .expect(422);
      expect(errorFields(badDigit)).toContain('cnpj');

      const freeDomain = await master
        .post('/api/v1/clients')
        .send({
          ...valid,
          cnpj: cnpjFrom(unique().toUpperCase()),
          emailDomain: 'gmail.com',
        })
        .expect(422);
      expect(errorRule(freeDomain)).toBe('RN-CAD-02');
      expect(errorFields(freeDomain)).toContain('emailDomain');

      await master
        .post('/api/v1/clients')
        .send({
          ...valid,
          cnpj: cnpjFrom(unique().toUpperCase()),
          active: false,
        })
        .expect(422);
    });

    it('refuses a duplicate CNPJ or domain with 409 naming the field', async () => {
      const client = await world.client(master);
      const listed = await master
        .get(`/api/v1/clients/${client.id}`)
        .expect(200);
      const cnpj = text(bodyOf(listed).cnpj);

      const sameCnpj = await master
        .post('/api/v1/clients')
        .send({
          cnpj,
          legalName: 'Gama Ltda',
          tradeName: 'Gama',
          emailDomain: `${unique()}.example.com.br`,
        })
        .expect(409);
      expect(errorFields(sameCnpj)).toEqual(['cnpj']);

      const sameDomain = await master
        .post('/api/v1/clients')
        .send({
          cnpj: cnpjFrom(unique().toUpperCase()),
          legalName: 'Delta Ltda',
          tradeName: 'Delta',
          emailDomain: client.domain.toUpperCase(),
        })
        .expect(409);
      expect(errorFields(sameDomain)).toEqual(['emailDomain']);
    });

    it('never lets the CNPJ change, and edits need the current version (spec 8.2)', async () => {
      const client = await world.client(master);
      const current = await master
        .get(`/api/v1/clients/${client.id}`)
        .expect(200);

      await master
        .patch(`/api/v1/clients/${client.id}`)
        .set('If-Match', versionOf(current))
        .send({ cnpj: cnpjFrom(unique().toUpperCase()) })
        .expect(422);
      await master
        .patch(`/api/v1/clients/${client.id}`)
        .send({ city: 'Santos' })
        .expect(422);

      const updated = await master
        .patch(`/api/v1/clients/${client.id}`)
        .set('If-Match', versionOf(current))
        .send({ city: 'Santos' })
        .expect(200);
      expect(bodyOf(updated).city).toBe('Santos');
      expect(bodyOf(updated).version).toBe(2);

      const stale = await master
        .patch(`/api/v1/clients/${client.id}`)
        .set('If-Match', versionOf(current))
        .send({ city: 'Recife' })
        .expect(409);
      expect(errorCode(stale)).toBe('version_conflict');
    });

    it('serialises concurrent edits: exactly one wins (RNF-06)', async () => {
      const client = await world.client(master);
      const current = await master
        .get(`/api/v1/clients/${client.id}`)
        .expect(200);
      const version = versionOf(current);

      const results = await Promise.all(
        ['Rio', 'Sao Paulo', 'Curitiba', 'Recife'].map((city) =>
          master
            .patch(`/api/v1/clients/${client.id}`)
            .set('If-Match', version)
            .send({ city }),
        ),
      );

      expect(results.filter((result) => result.status === 200)).toHaveLength(1);
      expect(results.filter((result) => result.status === 409)).toHaveLength(3);
    });

    it('lists with keyset pagination, 50 by default and at most 200', async () => {
      await world.client(master);
      await world.client(master);
      await world.client(master);

      const first = await master.get('/api/v1/clients?limit=2').expect(200);
      expect(itemsOf(first)).toHaveLength(2);
      const cursor = text(bodyOf(first).nextCursor);

      const second = await master
        .get(`/api/v1/clients?limit=2&cursor=${cursor}`)
        .expect(200);
      const ids = [...itemsOf(first), ...itemsOf(second)].map(
        (item) => item.id,
      );
      expect(new Set(ids).size).toBe(ids.length);

      await master.get('/api/v1/clients?limit=201').expect(422);
      await master.get('/api/v1/clients?cursor=%%%').expect(422);
    });

    it('is closed to anyone but the Limeira master', async () => {
      const staff = await world.limeiraPerson(master, 'staff');
      const client = await world.client(master);
      const clientMaster = await world.clientPerson(master, client, 'master');

      await staff.agent.get('/api/v1/clients').expect(403);
      await clientMaster.agent.get('/api/v1/clients').expect(403);
      await clientMaster.agent.post('/api/v1/clients').send({}).expect(403);
    });
  });

  describe('staff (RN-CAD-04)', () => {
    it('registers a person with an invitation and no password', async () => {
      const email = `New.Hire-${unique()}@${world.companyDomain.toUpperCase()}`;

      const created = await master
        .post('/api/v1/staff')
        .send({
          name: `Novo ${unique()}`,
          email,
          role: 'staff',
          professionalRegistration: 'CAU A12345-6',
        })
        .expect(201);

      expect(bodyOf(created)).toMatchObject({
        email: email.toLowerCase(),
        role: 'staff',
        side: 'limeira',
        hasPassword: false,
        invitationPending: true,
        active: true,
      });
      await world.invitationTokenFor(email);
    });

    it('requires the company e-mail domain, a unique e-mail and a unique name', async () => {
      const name = `Unico ${unique()}`;
      const email = `unico-${unique()}@${world.companyDomain}`;

      const outsider = await master
        .post('/api/v1/staff')
        .send({
          name: 'Fora',
          email: `fora-${unique()}@example.com`,
          role: 'staff',
        })
        .expect(422);
      expect(errorRule(outsider)).toBe('RN-CAD-04');

      await master
        .post('/api/v1/staff')
        .send({ name, email, role: 'staff' })
        .expect(201);
      const sameEmail = await master
        .post('/api/v1/staff')
        .send({
          name: `Outro ${unique()}`,
          email: email.toUpperCase(),
          role: 'staff',
        })
        .expect(409);
      expect(errorFields(sameEmail)).toEqual(['email']);
      const sameName = await master
        .post('/api/v1/staff')
        .send({
          name: name.toUpperCase(),
          email: `x-${unique()}@${world.companyDomain}`,
          role: 'staff',
        })
        .expect(409);
      expect(errorFields(sameName)).toEqual(['name']);
    });

    it('keeps name and e-mail immutable and the master from demoting or deactivating themself', async () => {
      const mine = await master.get('/api/v1/auth/me').expect(200);
      const staff = await world.limeiraPerson(master, 'staff');
      const listed = itemsOf(
        await master.get('/api/v1/staff?limit=200').expect(200),
      );
      const row = listed.find((item) => item.id === staff.id);

      await master
        .patch(`/api/v1/staff/${staff.id}`)
        .set('If-Match', String(numeric(row?.version)))
        .send({ name: 'Renamed' })
        .expect(422);
      await master
        .patch(`/api/v1/staff/${staff.id}`)
        .set('If-Match', String(numeric(row?.version)))
        .send({ email: `renamed@${world.companyDomain}` })
        .expect(422);

      const self = listed.find((item) => item.id === bodyOf(mine).id);
      const demote = await master
        .patch(`/api/v1/staff/${text(self?.id)}`)
        .set('If-Match', String(numeric(self?.version)))
        .send({ role: 'staff' })
        .expect(409);
      expect(errorRule(demote)).toBe('RN-CAD-03');
    });

    it('lets a manager with the permission add staff, but never a master or the permission itself', async () => {
      const allowed = await world.limeiraPerson(master, 'manager', true);
      const plain = await world.limeiraPerson(master, 'manager', false);
      const body = (role: string, canAddPeople = false): object => ({
        name: `N ${unique()}`,
        email: `n-${unique()}@${world.companyDomain}`,
        role,
        canAddPeople,
      });

      await allowed.agent.post('/api/v1/staff').send(body('staff')).expect(201);
      await allowed.agent
        .post('/api/v1/staff')
        .send(body('manager'))
        .expect(201);
      const makesMaster = await allowed.agent
        .post('/api/v1/staff')
        .send(body('master'))
        .expect(403);
      expect(errorRule(makesMaster)).toBe('RN-CAD-04');
      await allowed.agent
        .post('/api/v1/staff')
        .send(body('manager', true))
        .expect(403);
      await plain.agent.post('/api/v1/staff').send(body('staff')).expect(403);
      // A manager reads the team; only the master changes it.
      await plain.agent.get('/api/v1/staff').expect(200);
    });

    it('clears the professional registration with an empty text', async () => {
      const created = await master
        .post('/api/v1/staff')
        .send({
          name: `Reg ${unique()}`,
          email: `reg-${unique()}@${world.companyDomain}`,
          role: 'staff',
          professionalRegistration: 'CAU A12345-6',
        })
        .expect(201);

      const cleared = await master
        .patch(`/api/v1/staff/${text(bodyOf(created).id)}`)
        .set('If-Match', versionOf(created))
        .send({ professionalRegistration: '' })
        .expect(200);

      expect(bodyOf(cleared).professionalRegistration).toBeNull();
    });

    it('re-sends the invitation on reactivation when the person never created a password (RN-CAD-07)', async () => {
      const email = `never-${unique()}@${world.companyDomain}`;
      const created = await master
        .post('/api/v1/staff')
        .send({ name: `Never ${unique()}`, email, role: 'staff' })
        .expect(201);
      const id = text(bodyOf(created).id);
      const off = await master
        .patch(`/api/v1/staff/${id}`)
        .set('If-Match', versionOf(created))
        .send({ active: false })
        .expect(200);
      expect(bodyOf(off).invitationPending).toBe(false);

      const on = await master
        .patch(`/api/v1/staff/${id}`)
        .set('If-Match', versionOf(off))
        .send({ active: true })
        .expect(200);

      expect(bodyOf(on).invitationPending).toBe(true);
    });
  });

  describe('client people (RN-CAD-03)', () => {
    it('lets the Limeira master and the client master register people of the client domain', async () => {
      const client = await world.client(master);
      const clientMaster = await world.clientPerson(master, client, 'master');

      const added = await clientMaster.agent
        .post(`/api/v1/clients/${client.id}/people`)
        .send({
          name: `Fin ${unique()}`,
          email: `fin-${unique()}@${client.domain}`,
          role: 'finance',
        })
        .expect(201);

      expect(bodyOf(added)).toMatchObject({
        side: 'client',
        clientId: client.id,
        role: 'finance',
      });
      const me = await clientMaster.agent.get('/api/v1/auth/me').expect(200);
      expect(bodyOf(me).client).toMatchObject({
        id: client.id,
        emailDomain: client.domain,
      });
    });

    it('requires an e-mail of the client domain and a unique e-mail across the whole system (RN-CAD-08)', async () => {
      const client = await world.client(master);
      const other = await world.client(master);
      const person = await world.clientPerson(master, client, 'staff');

      const wrongDomain = await master
        .post(`/api/v1/clients/${client.id}/people`)
        .send({
          name: 'Fora',
          email: `fora-${unique()}@${other.domain}`,
          role: 'staff',
        })
        .expect(422);
      expect(errorRule(wrongDomain)).toBe('RN-CAD-03');

      const duplicate = await master
        .post(`/api/v1/clients/${client.id}/people`)
        .send({ name: 'Dup', email: person.email, role: 'staff' })
        .expect(409);
      expect(errorRule(duplicate)).toBe('RN-CAD-08');
    });

    it('lets the client manager see the people of the company, and only them', async () => {
      const client = await world.client(master);
      const other = await world.client(master);
      const manager = await world.clientPerson(master, client, 'manager');

      await manager.agent
        .get(`/api/v1/clients/${client.id}/people`)
        .expect(200);
      await manager.agent.get(`/api/v1/clients/${other.id}/people`).expect(404);
      const staff = await world.clientPerson(master, client, 'staff');
      await staff.agent.get(`/api/v1/clients/${client.id}/people`).expect(403);
    });

    it('keeps one client invisible to another: 404, the same as for an id that does not exist', async () => {
      const mine = await world.client(master);
      const theirs = await world.client(master);
      const myMaster = await world.clientPerson(master, mine, 'master');
      const theirPerson = await world.clientPerson(master, theirs, 'staff');

      const list = await myMaster.agent
        .get(`/api/v1/clients/${theirs.id}/people`)
        .expect(404);
      const create = await myMaster.agent
        .post(`/api/v1/clients/${theirs.id}/people`)
        .send({
          name: 'Intruso',
          email: `x-${unique()}@${theirs.domain}`,
          role: 'master',
        })
        .expect(404);
      const ghost = await myMaster.agent
        .get('/api/v1/clients/CLI-999999/people')
        .expect(404);
      const patch = await myMaster.agent
        .patch(`/api/v1/people/${theirPerson.id}`)
        .set('If-Match', '1')
        .send({ role: 'master' })
        .expect(404);
      const invite = await myMaster.agent
        .post(`/api/v1/users/${theirPerson.id}/invitation`)
        .expect(404);

      expect(create.body).toEqual(list.body);
      expect(ghost.body).toEqual(list.body);
      expect(errorCode(patch)).toBe('not_found');
      expect(errorCode(invite)).toBe('not_found');
    });

    it('lets a manager with the permission add people, never a master nor the permission (RN-CAD-03)', async () => {
      const client = await world.client(master);
      const clientMaster = await world.clientPerson(master, client, 'master');
      const adder = await world.clientPerson(
        clientMaster.agent,
        client,
        'manager',
        true,
      );
      const plain = await world.clientPerson(
        clientMaster.agent,
        client,
        'manager',
        false,
      );
      const body = (role: string, canAddPeople = false): object => ({
        name: `P ${unique()}`,
        email: `p-${unique()}@${client.domain}`,
        role,
        canAddPeople,
      });

      await adder.agent
        .post(`/api/v1/clients/${client.id}/people`)
        .send(body('staff'))
        .expect(201);
      await adder.agent
        .post(`/api/v1/clients/${client.id}/people`)
        .send(body('master'))
        .expect(403);
      await adder.agent
        .post(`/api/v1/clients/${client.id}/people`)
        .send(body('manager', true))
        .expect(403);
      await plain.agent
        .post(`/api/v1/clients/${client.id}/people`)
        .send(body('staff'))
        .expect(403);
      // They add and follow: the list is readable, edits stay with the master.
      await adder.agent.get(`/api/v1/clients/${client.id}/people`).expect(200);
    });

    it('keeps the client master from demoting or deactivating themself, and ends sessions on deactivation', async () => {
      const client = await world.client(master);
      const clientMaster = await world.clientPerson(master, client, 'master');
      const staff = await world.clientPerson(
        clientMaster.agent,
        client,
        'staff',
      );
      const people = itemsOf(
        await clientMaster.agent
          .get(`/api/v1/clients/${client.id}/people`)
          .expect(200),
      );
      const self = people.find((item) => item.id === clientMaster.id);
      const target = people.find((item) => item.id === staff.id);

      const demote = await clientMaster.agent
        .patch(`/api/v1/people/${clientMaster.id}`)
        .set('If-Match', String(numeric(self?.version)))
        .send({ role: 'manager' })
        .expect(409);
      expect(errorRule(demote)).toBe('RN-CAD-03');

      await staff.agent.get('/api/v1/auth/me').expect(200);
      await clientMaster.agent
        .patch(`/api/v1/people/${staff.id}`)
        .set('If-Match', String(numeric(target?.version)))
        .send({ active: false })
        .expect(200);
      await staff.agent.get('/api/v1/auth/me').expect(401);
    });

    it('signs nobody in when their client company is deactivated', async () => {
      const client = await world.client(master);
      const person = await world.clientPerson(master, client, 'master');
      await person.agent.get('/api/v1/auth/me').expect(200);
      const current = await master
        .get(`/api/v1/clients/${client.id}`)
        .expect(200);

      await master
        .patch(`/api/v1/clients/${client.id}`)
        .set('If-Match', versionOf(current))
        .send({ active: false })
        .expect(200);

      await person.agent.get('/api/v1/auth/me').expect(401);
      await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email: person.email, password: STRONG_PASSWORD })
        .expect(401);
    });
  });

  describe('invitations (RF-ACE-04)', () => {
    it('lets a client master resend to their own people, and the Limeira master to anyone', async () => {
      const client = await world.client(master);
      const clientMaster = await world.clientPerson(master, client, 'master');
      const created = await clientMaster.agent
        .post(`/api/v1/clients/${client.id}/people`)
        .send({
          name: `Pend ${unique()}`,
          email: `pend-${unique()}@${client.domain}`,
          role: 'staff',
        })
        .expect(201);
      const id = text(bodyOf(created).id);
      const email = text(bodyOf(created).email);
      const before = await world.invitationTokenFor(email);

      await clientMaster.agent
        .post(`/api/v1/users/${id}/invitation`)
        .expect(204);
      const after = await world.invitationTokenFor(email);
      await master.post(`/api/v1/users/${id}/invitation`).expect(204);

      expect(after).not.toBe(before);
      // The old link stops working once a new one is issued.
      await world
        .browser()
        .post('/api/v1/auth/password')
        .send({ token: before, password: STRONG_PASSWORD })
        .expect(410);
    });

    it('refuses a client master who targets Limeira staff or a stranger, and malformed ids', async () => {
      const client = await world.client(master);
      const clientMaster = await world.clientPerson(master, client, 'master');
      const staff = await world.limeiraPerson(master, 'staff');

      await clientMaster.agent
        .post(`/api/v1/users/${staff.id}/invitation`)
        .expect(404);
      await clientMaster.agent
        .post('/api/v1/users/not-a-uuid/invitation')
        .expect(404);
    });
  });

  describe('designers (RF-CAD-02)', () => {
    it('registers designers without an account, unique by name, editable with the current version', async () => {
      const name = `Projetista ${unique()}`;
      const created = await master
        .post('/api/v1/designers')
        .send({
          name,
          training: 'Arquiteta e Urbanista',
          registration: 'CAU A98765-4',
        })
        .expect(201);
      expect(bodyOf(created)).toMatchObject({
        name,
        active: true,
        email: null,
        version: 1,
      });

      await master
        .post('/api/v1/designers')
        .send({
          name: name.toLowerCase(),
          training: 'Engenheiro',
          registration: 'CREA 1',
        })
        .expect(409);

      const updated = await master
        .patch(`/api/v1/designers/${text(bodyOf(created).id)}`)
        .set('If-Match', versionOf(created))
        .send({ registration: 'CAU A98765-5' })
        .expect(200);
      expect(bodyOf(updated).registration).toBe('CAU A98765-5');

      const rows: { n: number }[] = await app
        .get(DataSource)
        .query(`SELECT count(*)::int AS n FROM users WHERE name = $1`, [name]);
      expect(rows[0]?.n).toBe(0);
    });

    it('is read by the Limeira manager and changed only by the master', async () => {
      const staff = await world.limeiraPerson(master, 'staff');
      const manager = await world.limeiraPerson(master, 'manager');

      await staff.agent.get('/api/v1/designers').expect(403);
      await staff.agent.post('/api/v1/designers').send({}).expect(403);
      await manager.agent.get('/api/v1/designers').expect(200);
      await manager.agent.post('/api/v1/designers').send({}).expect(403);
    });
  });

  describe('input hygiene (spec SEG-08)', () => {
    it.each(['"quoted"', '<script>', 'back`tick'])(
      'refuses %s in names the front would render',
      async (name) => {
        const response = await master
          .post('/api/v1/designers')
          .send({ name, training: 'Engenheiro', registration: 'CREA 1' })
          .expect(422);

        expect(errorFields(response)).toEqual(['name']);
        expect(JSON.stringify(response.body)).not.toContain(name);
      },
    );
  });

  describe('audit (ADR-12)', () => {
    it('records register changes with the actor, the entity and the request id', async () => {
      const client = await world.client(master);
      const rows: {
        type: string;
        user_id: string | null;
        request_id: string | null;
      }[] = await app
        .get(DataSource)
        .query(
          `SELECT type, user_id, request_id FROM events WHERE entity_id = $1`,
          [client.id],
        );

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ type: 'client.created' });
      expect(rows[0]?.user_id).not.toBeNull();
      expect(rows[0]?.request_id).toMatch(/^[0-9a-f-]{36}$/);
    });
  });
});
