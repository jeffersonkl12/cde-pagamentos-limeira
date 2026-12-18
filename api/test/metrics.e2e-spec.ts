import type { NestExpressApplication } from '@nestjs/platform-express';
import { MetricsServer } from '@metrics';
import { createTestApp } from './support/create-test-app';
import { httpServer } from './support/http-server';
import request from 'supertest';
import { World, STRONG_PASSWORD } from './support/world';

describe('Metrics (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;
  let server: MetricsServer;
  let port: number;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    server = app.get(MetricsServer);
    port = await server.start(0);
  });

  afterAll(async () => {
    await server.stop();
    await app.close();
  });

  async function scrape(): Promise<string> {
    const response = await fetch(`http://127.0.0.1:${port}/metrics`);
    expect(response.status).toBe(200);
    return response.text();
  }

  it('is not served on the public API port', async () => {
    await request(httpServer(app)).get('/metrics').expect(404);
    await request(httpServer(app)).get('/api/v1/metrics').expect(404);
  });

  it('answers only GET /metrics on its own port', async () => {
    expect((await fetch(`http://127.0.0.1:${port}/other`)).status).toBe(404);
    expect(
      (await fetch(`http://127.0.0.1:${port}/metrics`, { method: 'POST' }))
        .status,
    ).toBe(404);
  });

  it('counts requests by route pattern and status class, without raw URLs', async () => {
    await request(httpServer(app)).get('/health').expect(200);
    await request(httpServer(app))
      .get('/api/v1/projects/00000000-0000-0000-0000-000000000000')
      .expect(401);
    await request(httpServer(app)).get('/api/v1/nowhere-at-all').expect(404);

    const body = await scrape();

    expect(body).toMatch(
      /cde_http_request_duration_seconds_count\{method="GET",route="\/health",status_class="2xx"\} \d+/,
    );
    expect(body).toMatch(/route="\/api\/v1\/projects\/:id",status_class="4xx"/);
    expect(body).toContain('route="unmatched",status_class="4xx"');
    expect(body).not.toContain('00000000-0000-0000-0000-000000000000');
    expect(body).not.toContain('nowhere-at-all');
  });

  it('shows the failed sign-ins, the outbox, the disk and the jobs', async () => {
    const master = await world.limeiraMaster();
    await world
      .browser()
      .post('/api/v1/auth/login')
      .send({ email: master.email, password: `${STRONG_PASSWORD}-wrong` })
      .expect(401);

    const body = await scrape();

    expect(body).toMatch(/cde_login_failures_recent [1-9]\d*/);
    expect(body).toMatch(/cde_outbox_pending_messages \d+/);
    expect(body).toMatch(/cde_outbox_dead_messages \d+/);
    expect(body).toMatch(/cde_disk_used_ratio 0\.\d+|cde_disk_used_ratio 1/);
    expect(body).toContain('cde_process_cpu_user_seconds_total');
  });
});
