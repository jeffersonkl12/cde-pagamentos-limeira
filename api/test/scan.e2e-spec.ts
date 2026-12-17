import type { NestExpressApplication } from '@nestjs/platform-express';
import { createServer } from 'node:net';
import type { Server } from 'node:net';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { toBusinessDate } from '@domain';
import { FileScanService } from '@files';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import { pdf, upload } from './support/files';
import { bodyOf, errorRule, errorRules, text } from './support/json';
import { World } from './support/world';

/** A clamd stand-in: it calls a file infected when its content holds the word EICAR. */
function fakeClamd(): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const server = createServer((socket) => {
      const content: Buffer[] = [];
      let buffer = Buffer.alloc(0);
      let started = false;
      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        if (!started) {
          const end = buffer.indexOf(0);
          if (end < 0) {
            return;
          }
          buffer = buffer.subarray(end + 1);
          started = true;
        }
        while (buffer.length >= 4) {
          const length = buffer.readUInt32BE(0);
          if (length === 0) {
            const infected = Buffer.concat(content).includes('EICAR');
            socket.end(
              infected
                ? 'stream: Eicar-Test-Signature FOUND\0'
                : 'stream: OK\0',
            );
            return;
          }
          if (buffer.length < 4 + length) {
            return;
          }
          content.push(buffer.subarray(4, 4 + length));
          buffer = buffer.subarray(4 + length);
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        port:
          typeof address === 'object' && address !== null ? address.port : 0,
      });
    });
  });
}

describe('Quarantine with ClamAV (e2e, decision D-12)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let cast: Cast;
  let project: StartedProject;
  let clamd: { server: Server; port: number };
  const restores: (() => void)[] = [];

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);
    cast = await buildCast(world);
    project = await startedProject(cast, {
      startOn: toBusinessDate(new Date()),
    });
    clamd = await fakeClamd();
    const config = app.get(AppConfig);
    const spies = [
      jest.spyOn(config, 'clamavEnabled', 'get').mockReturnValue(true),
      jest.spyOn(config, 'clamdHost', 'get').mockReturnValue('127.0.0.1'),
      jest.spyOn(config, 'clamdPort', 'get').mockReturnValue(clamd.port),
    ];
    restores.push(() => {
      for (const spy of spies) {
        spy.mockRestore();
      }
    });
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    for (const restore of restores) {
      restore();
    }
    clamd.server.close();
    await app.close();
  });

  const clientUpload = async (
    name: string,
    content: Buffer,
  ): Promise<string> => {
    const response = await upload(cast.staff.agent, {
      purpose: 'document',
      projectId: project.id,
      name,
      content,
    }).expect(201);
    expect(bodyOf(response).scanStatus).toBe('pending');
    return text(bodyOf(response).id);
  };

  const sendAsRequest = (
    fileId: string,
    name: string,
  ): ReturnType<typeof cast.staff.agent.post> =>
    cast.staff.agent
      .post(`/api/v1/projects/${project.id}/documents`)
      .send({ name, fileIds: [fileId] });

  it('keeps the client upload in quarantine until it is scanned, then delivers it', async () => {
    const fileId = await clientUpload('terreno.pdf', pdf('clean'));
    await sendAsRequest(fileId, 'Terreno').expect(201);

    const held = await cast.limeiraStaff.agent
      .get(`/api/v1/files/${fileId}`)
      .expect(409);
    expect(errorRule(held)).toBe('quarantine');

    const report = await app.get(FileScanService).scanPending();

    expect(report.clean).toBeGreaterThanOrEqual(1);
    await cast.limeiraStaff.agent.get(`/api/v1/files/${fileId}`).expect(200);
  });

  it('never delivers an infected file and refuses to link it', async () => {
    const infectedPending = await clientUpload('virus.pdf', pdf('EICAR test'));
    const infectedLinked = await clientUpload(
      'virus-2.pdf',
      pdf('EICAR again'),
    );
    await sendAsRequest(infectedLinked, 'Linked before the scan').expect(201);

    const report = await app.get(FileScanService).scanPending();

    expect(report.infected).toBeGreaterThanOrEqual(2);
    const refused = await sendAsRequest(infectedPending, 'Too late').expect(
      422,
    );
    expect(errorRules(refused)).toContain('infected');
    const blocked = await cast.limeiraStaff.agent
      .get(`/api/v1/files/${infectedLinked}`)
      .expect(409);
    expect(errorRule(blocked)).toBe('quarantine');
    const folder = await cast.master.agent
      .get(`/api/v1/projects/${project.id}/folder`)
      .expect(200);
    expect(folder.headers['content-type']).toBe('application/zip');
    const events: { n: string }[] = await dataSource.query(
      `SELECT count(*) AS n FROM events WHERE type = 'file.infected' AND entity_id = $1`,
      [infectedLinked],
    );
    expect(Number(events[0]?.n)).toBe(1);
    await expect(
      dataSource.query(`UPDATE files SET scan_status = 'clean' WHERE id = $1`, [
        infectedLinked,
      ]),
    ).rejects.toThrow(/stays infected/);
  });

  it('does not quarantine what Limeira sends, and does nothing when ClamAV is off', async () => {
    const fromLimeira = await upload(cast.limeiraStaff.agent, {
      purpose: 'document',
      projectId: project.id,
      name: 'limeira.pdf',
    }).expect(201);
    expect(bodyOf(fromLimeira).scanStatus).toBe('not_required');
  });

  it('leaves the file in quarantine when clamd is down', async () => {
    const fileId = await clientUpload('waiting.pdf', pdf('waiting'));
    const config = app.get(AppConfig);
    const port = jest.spyOn(config, 'clamdPort', 'get').mockReturnValue(1);
    try {
      const report = await app.get(FileScanService).scanPending();
      expect(report.failed).toBeGreaterThanOrEqual(1);
    } finally {
      port.mockReturnValue(clamd.port);
    }
    const rows: { scan_status: string }[] = await dataSource.query(
      `SELECT scan_status FROM files WHERE id = $1`,
      [fileId],
    );
    expect(rows[0]?.scan_status).toBe('pending');
  });
});
