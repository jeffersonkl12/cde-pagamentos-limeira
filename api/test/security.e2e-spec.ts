import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { buildOpenApiDocument } from '@common';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import {
  publishPreliminaryStudy,
  upload,
  uploadDocumentFile,
} from './support/files';
import { writeBcfZip } from '../src/modules/notes/services/bcf-zip';
import { createTestApp } from './support/create-test-app';
import { bodyOf, errorCode, text } from './support/json';
import { Agent, STRONG_PASSWORD, World, unique } from './support/world';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
const METHODS: readonly Method[] = ['get', 'post', 'put', 'patch', 'delete'];
/** Routes that need no session on purpose. */
const PUBLIC_PATHS = new Set([
  '/api/v1/auth/login',
  '/api/v1/auth/password',
  '/api/v1/auth/forgot',
  '/api/v1/auth/mfa/verify',
  '/health',
]);

interface Route {
  readonly method: Method;
  readonly path: string;
}

describe('Security sweep (SEG-04, SEG-07, SEG-08, SEG-20)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let cast: Cast;
  let project: StartedProject;
  let routes: Route[];
  /** Ids of the first client's resources, by the kind of resource a `{id}` stands for. */
  let ids: Record<string, string>;
  let intruders: { role: string; agent: Agent }[];

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);

    const document = buildOpenApiDocument(app);
    routes = Object.entries(document.paths).flatMap(([path, item]) =>
      METHODS.filter((method) => item[method] !== undefined).map((method) => ({
        method,
        path,
      })),
    );

    cast = await buildCast(world);
    project = await startedProject(cast, {
      startOn: new Date().toISOString().slice(0, 10),
    });
    await publishPreliminaryStudy(cast, project);
    await cast.limeiraStaff.agent
      .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
      .send({})
      .expect(201);
    const note = await cast.limeiraStaff.agent
      .post(`/api/v1/projects/${project.id}/notes`)
      .send({
        kind: 'comment',
        title: 'Secret note',
        body: 'Only for the owners',
        phase: 'conceptual',
      })
      .expect(201);
    const request = await cast.master.agent
      .post('/api/v1/proposal-requests')
      .send({ disciplines: ['ARQ'], answers: { floors: 1 } })
      .expect(201);
    const designer = await cast.limeira
      .post('/api/v1/designers')
      .send({
        name: `Projetista ${unique()}`,
        training: 'Arquiteta',
        registration: 'CAU A1-1',
      })
      .expect(201);
    ids = {
      clients: cast.clientId,
      files: await uploadDocumentFile(cast.limeiraStaff.agent, project.id),
      notes: text(bodyOf(note).id),
      people: cast.staff.id,
      staff: cast.staff.id,
      users: cast.staff.id,
      projects: project.id,
      'proposal-requests': text(bodyOf(request).id),
      proposals: project.proposalId,
      designers: text(bodyOf(designer).id),
    };

    const otherClient = await world.client(cast.limeira);
    intruders = [];
    for (const role of ['master', 'manager', 'finance', 'staff'] as const) {
      const person = await world.clientPerson(cast.limeira, otherClient, role);
      intruders.push({
        role: `${role} of another client`,
        agent: person.agent,
      });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  /** The URL of a route with every parameter filled in: the first client's real ids where a resource is meant. */
  function concretePath(path: string): string {
    const kind = path.split('/')[3] ?? '';
    const values: Record<string, string> = {
      id: ids[kind] ?? randomUUID(),
      clientId: cast.clientId,
      userId: cast.staff.id,
      phase: 'conceptual',
      code: 'ARQ-01',
      n: '1',
      discipline: 'ARQ',
      receiptId: randomUUID(),
      signatoryId: randomUUID(),
    };
    return path.replace(/\{(\w+)\}/g, (_match, name: string) =>
      encodeURIComponent(values[name] ?? randomUUID()),
    );
  }

  function call(agent: Agent, route: Route): ReturnType<Agent['get']> {
    const url = concretePath(route.path);
    return route.method === 'get'
      ? agent.get(url)
      : agent[route.method](url).send({});
  }

  const protectedRoutes = (): Route[] =>
    routes.filter((route) => !PUBLIC_PATHS.has(route.path));

  describe('every route against every outsider (SEG-07)', () => {
    it('finds the routes of the contract', () => {
      expect(routes.length).toBeGreaterThan(80);
      expect(protectedRoutes().length).toBeGreaterThan(70);
    });

    it('refuses every route without a session', async () => {
      const wrong: string[] = [];
      for (const route of protectedRoutes()) {
        const response = await call(world.browser(), route);
        if (response.status !== 401) {
          wrong.push(
            `${route.method.toUpperCase()} ${route.path} -> ${response.status}`,
          );
        }
      }

      expect(wrong).toEqual([]);
    });

    it('lets no person of another client reach, change or even see a resource of the first client', async () => {
      const wrong: string[] = [];
      const secrets = [
        ...new Set(Object.values(ids)),
        'Residência Beta',
        'Secret note',
      ];
      for (const intruder of intruders) {
        for (const route of protectedRoutes()) {
          const response = await call(intruder.agent, route);
          const label = `${intruder.role}: ${route.method.toUpperCase()} ${route.path} -> ${response.status}`;
          const isCollection = !route.path.includes('{');
          if (response.status >= 500) {
            wrong.push(label);
          } else if (!isCollection && response.status < 400) {
            wrong.push(label);
          } else if (secrets.some((secret) => response.text.includes(secret))) {
            wrong.push(`${label} (leaks data of the first client)`);
          }
        }
      }

      expect(wrong).toEqual([]);
    });

    it('hides a project from a person of its own client who is not on it (RN-VIS-03)', async () => {
      const response = await cast.staffOther.agent
        .get(`/api/v1/projects/${project.id}`)
        .expect(404);

      expect(errorCode(response)).toBe('not_found');
    });
  });

  describe('hostile text in fields (SEG-08)', () => {
    const hostile = [
      '<script>alert(1)</script>',
      '"><img src=x onerror=alert(1)>',
      'a`b',
    ];

    it.each(hostile)(
      'refuses %p in a name, so the front never interpolates markup',
      async (value) => {
        const email = `x-${unique()}@${world.companyDomain}`;
        await cast.limeira
          .post('/api/v1/staff')
          .send({ name: value, email, role: 'staff' })
          .expect(422);
        await cast.limeira
          .post('/api/v1/designers')
          .send({ name: value, training: 'x', registration: 'y' })
          .expect(422);
      },
    );

    it('refuses unknown fields instead of ignoring them', async () => {
      const response = await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/notes`)
        .send({
          kind: 'comment',
          title: 'ok',
          body: 'ok',
          phase: 'conceptual',
          authorId: cast.master.id,
        })
        .expect(422);

      expect(errorCode(response)).toBe('validation_failed');
    });
  });

  describe('injection (SEG-20)', () => {
    const payloads = [
      "' OR '1'='1",
      "x'); DROP TABLE users; --",
      '1; SELECT pg_sleep(5)',
    ];

    it.each(payloads)(
      'treats %p as plain data in a body, a path and a query',
      async (payload) => {
        const started = Date.now();
        await world
          .browser()
          .post('/api/v1/auth/login')
          .send({ email: `${payload}@example.com`, password: payload })
          .expect((response) => {
            expect([401, 422]).toContain(response.status);
          });
        const note = await cast.limeiraStaff.agent
          .post(`/api/v1/projects/${project.id}/notes`)
          .send({
            kind: 'comment',
            title: payload,
            body: payload,
            phase: 'conceptual',
          })
          .expect(201);
        expect(bodyOf(note).title).toBe(payload);
        for (const url of [
          `/api/v1/projects/${encodeURIComponent(payload)}`,
          `/api/v1/projects?limit=${encodeURIComponent(payload)}`,
          `/api/v1/projects?status=${encodeURIComponent(payload)}&q=${encodeURIComponent(payload)}`,
        ]) {
          const response = await cast.limeira.get(url);
          expect(response.status).toBeLessThan(500);
        }

        const rows: { n: string }[] = await dataSource.query(
          'SELECT count(*) AS n FROM users',
        );
        expect(Number(rows[0]?.n)).toBeGreaterThan(0);
        expect(Date.now() - started).toBeLessThan(4500);
      },
    );
  });

  describe('zip bombs (SEG-11, SEG-20; name and content checks are in files.e2e-spec.ts)', () => {
    const MEGABYTE = 1024 * 1024;

    it('refuses a BCF file whose XML expands far beyond its size, without failing', async () => {
      const bomb = await writeBcfZip([
        { path: 'bcf.version', text: '<Version VersionId="2.1"/>' },
        {
          path: 'a/markup.bcf',
          text: `<Markup>${' '.repeat(40 * MEGABYTE)}</Markup>`,
        },
      ]);
      expect(bomb.length).toBeLessThan(MEGABYTE);
      const sent = await upload(cast.limeiraStaff.agent, {
        purpose: 'bcf',
        projectId: project.id,
        name: 'bomb.bcfzip',
        content: bomb,
      }).expect(201);

      const response = await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/notes/bcf`)
        .send({ fileId: text(bodyOf(sent).id), phase: 'conceptual' });

      expect(response.status).toBe(422);
    });
  });

  describe('sessions and accounts (SEG-02, SEG-06)', () => {
    it('does not reuse a session token sent by the client when signing in (fixation)', async () => {
      const { email } = await world.limeiraMaster();
      const planted = 'attacker-chosen-token';

      const response = await world
        .browser()
        .post('/api/v1/auth/login')
        .set('Cookie', `cde_session=${planted}`)
        .send({ email, password: STRONG_PASSWORD })
        .expect(200);

      const cookie = response.headers['set-cookie']?.[0] ?? '';
      expect(cookie).toContain('cde_session=');
      expect(cookie).not.toContain(planted);
      await world
        .browser()
        .get('/api/v1/auth/me')
        .set('Cookie', `cde_session=${planted}`)
        .expect(401);
    });

    it('gives the same answer for a wrong password and an unknown account', async () => {
      const { email } = await world.limeiraMaster();

      const known = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({ email, password: `${STRONG_PASSWORD}-no` })
        .expect(401);
      const unknown = await world
        .browser()
        .post('/api/v1/auth/login')
        .send({
          email: `ghost-${unique()}@example.com`,
          password: STRONG_PASSWORD,
        })
        .expect(401);

      expect(unknown.body).toEqual(known.body);
    });
  });
});
