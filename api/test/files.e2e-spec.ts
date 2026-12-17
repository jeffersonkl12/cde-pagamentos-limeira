import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { briefingCode, toBusinessDate } from '@domain';
import { FileMaintenanceService } from '@files';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import { pdf, upload, uploadDocumentFile } from './support/files';
import { bodyOf, errorRule, errorRules, numeric, text } from './support/json';
import { World } from './support/world';

const MIB = 1024 * 1024;

describe('Files (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let cast: Cast;
  let project: StartedProject;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);
    cast = await buildCast(world);
    project = await startedProject(cast, {
      startOn: toBusinessDate(new Date()),
    });
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  const count = async (
    sql: string,
    params: unknown[] = [],
  ): Promise<number> => {
    const rows: { n: string }[] = await dataSource.query(sql, params);
    return Number(rows[0]?.n ?? '0');
  };

  const physicalFiles = async (): Promise<number> => {
    const root = app.get(AppConfig).filesDir;
    let total = 0;
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== 'tmp') {
        total += (await readdir(`${root}/${entry.name}`)).length;
      }
    }
    return total;
  };

  const temporaryFiles = async (): Promise<number> => {
    const root = app.get(AppConfig).filesDir;
    return (await readdir(`${root}/tmp`).catch(() => [])).length;
  };

  describe('upload (RN-DOC-01, RN-DOC-02)', () => {
    it('stores the file as pending with its SHA-256, size and a MIME type of its own', async () => {
      const content = pdf('hello');
      const response = await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        projectId: project.id,
        name: 'Memória de cálculo.pdf',
        content,
      }).expect(201);
      const body = bodyOf(response);

      expect(body.sha256).toBe(
        createHash('sha256').update(content).digest('hex'),
      );
      expect(body.size).toBe(content.length);
      expect(body.name).toBe('Memória de cálculo.pdf');
      expect(body.mime).toBe('application/pdf');
      expect(body.status).toBe('pending');
      expect(body.scanStatus).toBe('not_required');
      expect(body.version).toBeNull();
    });

    it('drops any path from the name and refuses quotes and tags', async () => {
      const response = await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        projectId: project.id,
        name: '../../etc/a"b<c>.pdf',
      }).expect(201);

      const name = text(bodyOf(response).name);
      expect(name).not.toMatch(/["<>`/\\]/);
      expect(name.endsWith('.pdf')).toBe(true);
      expect(name).not.toContain('etc/');
    });

    it('refuses an extension outside the allowlist for the purpose', async () => {
      const exe = await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        projectId: project.id,
        name: 'run.exe',
        content: Buffer.from('MZ'),
      }).expect(422);
      expect(errorRules(exe)).toContain('type_not_allowed');
      await upload(cast.limeiraStaff.agent, {
        purpose: 'model',
        projectId: project.id,
        name: 'model.pdf',
      }).expect(422);
    });

    it('refuses content that does not match the extension (magic bytes) and leaves nothing behind', async () => {
      const before = await physicalFiles();
      const rows = await count('SELECT count(*) AS n FROM files');

      await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        projectId: project.id,
        name: 'fake.pdf',
        content: Buffer.from('MZ\u0090\u0000 this is an executable'),
      }).expect(422);

      expect(await physicalFiles()).toBe(before);
      expect(await temporaryFiles()).toBe(0);
      expect(await count('SELECT count(*) AS n FROM files')).toBe(rows);
    });

    it('refuses an empty file', async () => {
      await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        projectId: project.id,
        name: 'empty.pdf',
        content: Buffer.alloc(0),
      }).expect(422);
      expect(await temporaryFiles()).toBe(0);
    });

    it('requires the multipart form, a known purpose and the right scope', async () => {
      await cast.limeiraStaff.agent
        .post('/api/v1/files')
        .send({ purpose: 'document' })
        .expect(422);
      await upload(cast.limeiraStaff.agent, {
        purpose: 'nothing',
        projectId: project.id,
        name: 'a.pdf',
      }).expect(422);
      await upload(cast.limeiraStaff.agent, {
        purpose: 'document',
        name: 'a.pdf',
      }).expect(422);
      await upload(cast.limeiraStaff.agent, {
        purpose: 'receipt',
        projectId: project.id,
        name: 'a.pdf',
      }).expect(422);
    });

    it('follows the standard sheet name of the project (RN-DOC-05)', async () => {
      const good = `${project.id}-LIM-XX-01-DR-EST-0001_P01.pdf`;
      await upload(cast.limeiraStaff.agent, {
        purpose: 'sheet',
        projectId: project.id,
        name: good,
      }).expect(201);
      for (const name of [
        'planta.pdf',
        `${project.id}-LIM-XX-01-DR-EST-1_P01.pdf`,
        `${project.id}-LIM-XX-01-DR-ZZZ-0001_P01.pdf`,
        `999999-LIM-XX-01-DR-EST-0001_P01.pdf`,
      ]) {
        const response = await upload(cast.limeiraStaff.agent, {
          purpose: 'sheet',
          projectId: project.id,
          name,
        }).expect(422);
        expect(errorRules(response)).toContain('invalid_name');
      }
    });

    it('lets only the people of RN-DOC-02 send, and hides the project from anyone else', async () => {
      const send = (agent: typeof cast.limeira): ReturnType<typeof upload> =>
        upload(agent, {
          purpose: 'document',
          projectId: project.id,
          name: 'a.pdf',
        });

      await send(cast.limeiraStaff.agent).expect(201);
      await send(cast.limeira).expect(201);
      await send(cast.staff.agent).expect(201);
      await send(cast.limeiraStaffOther.agent).expect(403);
      await send(cast.master.agent).expect(403);
      await send(cast.finance).expect(403);
      await send(cast.other.master).expect(404);
    });

    it('sends nothing to a cancelled project (RN-PRJ-07)', async () => {
      const cancelled = await startedProject(cast, {
        startOn: toBusinessDate(new Date()),
      });
      await cast.limeira
        .post(`/api/v1/projects/${cancelled.id}/cancel`)
        .send({ reason: 'test' })
        .expect(200);
      const response = await upload(cast.limeira, {
        purpose: 'document',
        projectId: cancelled.id,
        name: 'a.pdf',
      }).expect(409);
      expect(errorRule(response)).toBe('RN-PRJ-07');
    });

    it('refuses a file above the limit with 413 and removes the partial file', async () => {
      const config = app.get(AppConfig);
      const limit = jest
        .spyOn(config, 'maxUploadBytes', 'get')
        .mockReturnValue(2048);
      try {
        const before = await physicalFiles();
        await upload(cast.limeiraStaff.agent, {
          purpose: 'document',
          projectId: project.id,
          name: 'big.pdf',
          content: pdf('x'.repeat(10_000)),
        }).expect(413);
        expect(await physicalFiles()).toBe(before);
        expect(await temporaryFiles()).toBe(0);
      } finally {
        limit.mockRestore();
      }
    });

    it('takes a file of almost 500 MB in a stream, without holding it in memory', async () => {
      const total = 500 * MIB - 1024;
      const chunk = Buffer.alloc(MIB, 0x61);
      const head = Buffer.from('%PDF-1.7\n');
      const hash = createHash('sha256');
      const directory = await mkdtemp(join(tmpdir(), 'huge-'));
      const path = join(directory, 'huge.pdf');
      const sink = createWriteStream(path);
      const write = async (piece: Buffer): Promise<void> => {
        hash.update(piece);
        if (!sink.write(piece)) {
          await once(sink, 'drain');
        }
      };
      await write(head);
      for (let sent = head.length; sent < total; sent += MIB) {
        await write(chunk.subarray(0, Math.min(MIB, total - sent)));
      }
      sink.end();
      await once(sink, 'finish');
      const rssBefore = process.memoryUsage().rss;

      try {
        const response = await cast.limeiraStaff.agent
          .post('/api/v1/files')
          .field('purpose', 'document')
          .field('projectId', project.id)
          .attach('file', createReadStream(path), {
            filename: 'huge.pdf',
            contentType: 'application/pdf',
          })
          .expect(201);

        expect(numeric(bodyOf(response).size)).toBe(total);
        expect(bodyOf(response).sha256).toBe(hash.digest('hex'));
        expect(process.memoryUsage().rss - rssBefore).toBeLessThan(300 * MIB);
        expect(await temporaryFiles()).toBe(0);
      } finally {
        await rm(directory, { recursive: true, force: true });
        // Also the orphan collection of RN-DOC-09: the upload was never linked.
        const later = new Date(Date.now() + 48 * 60 * 60 * 1000);
        await app.get(FileMaintenanceService).collectOrphans(later);
      }
    }, 240_000);
  });

  describe('download (RN-DOC-03, RN-DOC-04, RN-VIS-08)', () => {
    const content = pdf('0123456789abcdefghijklmnopqrstuvwxyz');

    /** A file linked to a delivered document, so the project's people can read it. */
    const linkedFile = async (): Promise<string> => {
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
        'readable.pdf',
        content,
      );
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/documents`)
        .send({ name: 'Readable', fileIds: [fileId] })
        .expect(201);
      return fileId;
    };

    const fetchFile = (
      agent: typeof cast.limeira,
      id: string,
      query = '',
    ): ReturnType<typeof cast.limeira.get> =>
      agent
        .get(`/api/v1/files/${id}${query}`)
        .buffer(true)
        .responseType('blob');

    it('shows a pending file only to who sent it and to the Limeira master', async () => {
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );

      await fetchFile(cast.limeiraStaff.agent, fileId).expect(200);
      await fetchFile(cast.limeira, fileId).expect(200);
      await fetchFile(cast.staff.agent, fileId).expect(404);
      await fetchFile(cast.master.agent, fileId).expect(404);
      await fetchFile(cast.other.master, fileId).expect(404);
    });

    it('serves a linked file to the people of the project, as an attachment with its own headers', async () => {
      const fileId = await linkedFile();
      const response = await fetchFile(cast.master.agent, fileId).expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toMatch(/^attachment;/);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['accept-ranges']).toBe('bytes');
      expect(response.headers.etag).toMatch(/^"[0-9a-f]{64}"$/);
      expect(
        Buffer.isBuffer(response.body) && response.body.equals(content),
      ).toBe(true);
      await fetchFile(cast.other.master, fileId).expect(404);
    });

    it('serves a part of the file with Range and refuses what does not exist', async () => {
      const fileId = await linkedFile();
      const part = await fetchFile(cast.master.agent, fileId)
        .set('Range', 'bytes=2-5')
        .expect(206);

      expect(part.headers['content-range']).toBe(`bytes 2-5/${content.length}`);
      expect(part.headers['content-length']).toBe('4');
      expect(
        Buffer.isBuffer(part.body) && part.body.equals(content.subarray(2, 6)),
      ).toBe(true);
      await cast.master.agent
        .get(`/api/v1/files/${fileId}`)
        .set('Range', `bytes=${content.length + 10}-`)
        .expect(416);
    });

    it('counts a download but not the opening in the viewer', async () => {
      const fileId = await linkedFile();
      const events = (): Promise<number> =>
        count(
          `SELECT count(*) AS n FROM events WHERE type = 'file.downloaded' AND entity_id = $1`,
          [fileId],
        );

      await fetchFile(cast.master.agent, fileId, '?ver=1').expect(200);
      expect(await events()).toBe(0);
      const viewed = await fetchFile(cast.master.agent, fileId, '?ver=1');
      expect(viewed.headers['content-disposition']).toMatch(/^inline;/);

      await fetchFile(cast.master.agent, fileId).expect(200);
      expect(await events()).toBe(1);
      expect(
        await count(
          `SELECT count(*) AS n FROM project_log WHERE project_id = $1 AND kind = 'download'`,
          [project.id],
        ),
      ).toBeGreaterThan(0);
    });

    it('answers 404 to a malformed id', async () => {
      await cast.master.agent.get('/api/v1/files/not-a-uuid').expect(404);
    });
  });

  describe('linking and orphans (RN-DOC-09, T-CONC-04, T-CONC-08)', () => {
    it('links a file to one command only, even when two run at once', async () => {
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      const attempt = (name: string): Promise<number> =>
        cast.limeiraStaff.agent
          .post(`/api/v1/projects/${project.id}/documents`)
          .send({ name, fileIds: [fileId] })
          .then((response) => response.status);

      const statuses = await Promise.all([attempt('One'), attempt('Two')]);

      expect(statuses.sort()).toEqual([201, 422]);
      expect(
        await count(
          `SELECT count(*) AS n FROM document_files WHERE file_id = $1`,
          [fileId],
        ),
      ).toBe(1);
    });

    it('keeps the file pending when the command fails (nothing is linked)', async () => {
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      // The category is required for a complementary document: the command fails after the file was stored.
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/documents`)
        .send({ name: 'Wrong', group: 'complementary', fileIds: [fileId] })
        .expect(422);

      const rows: { status: string }[] = await dataSource.query(
        `SELECT status FROM files WHERE id = $1`,
        [fileId],
      );
      expect(rows[0]?.status).toBe('pending');
    });

    it('does not let somebody else link a file they did not send', async () => {
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      const response = await cast.limeira
        .post(`/api/v1/projects/${project.id}/documents`)
        .send({ name: 'Stolen', fileIds: [fileId] })
        .expect(422);
      expect(errorRules(response)).toContain('unknown_file');
    });

    it('does not link a file to the wrong project or purpose', async () => {
      const other = await startedProject(cast, {
        startOn: toBusinessDate(new Date()),
      });
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      const response = await cast.limeiraStaff.agent
        .post(
          `/api/v1/projects/${other.id}/documents/${briefingCode(other.id)}/files`,
        )
        .send({ fileIds: [fileId] })
        .expect(422);
      expect(errorRules(response)).toContain('wrong_scope');
    });

    it('collects pending uploads older than 24 hours, row and file, and keeps the recent ones', async () => {
      const first = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      const second = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      const maintenance = app.get(FileMaintenanceService);
      const exists = (id: string): Promise<number> =>
        count(`SELECT count(*) AS n FROM files WHERE id = $1`, [id]);
      const before = await physicalFiles();

      await maintenance.collectOrphans();
      expect(await exists(first)).toBe(1);
      expect(await exists(second)).toBe(1);
      expect(await physicalFiles()).toBe(before);

      const later = new Date(Date.now() + 25 * 60 * 60 * 1000);
      const report = await maintenance.collectOrphans(later);

      expect(report.pending).toBeGreaterThanOrEqual(2);
      expect(await exists(first)).toBe(0);
      expect(await exists(second)).toBe(0);
      expect(await physicalFiles()).toBeLessThan(before);
    });

    it('never deletes a linked file, not even by hand', async () => {
      const fileId = await uploadDocumentFile(
        cast.limeiraStaff.agent,
        project.id,
      );
      await cast.limeiraStaff.agent
        .post(`/api/v1/projects/${project.id}/documents`)
        .send({ name: 'Linked', fileIds: [fileId] })
        .expect(201);

      await expect(
        dataSource.query(`DELETE FROM files WHERE id = $1`, [fileId]),
      ).rejects.toThrow(/cannot be deleted/);
      await expect(
        dataSource.query(
          `UPDATE files SET sha256 = repeat('0', 64) WHERE id = $1`,
          [fileId],
        ),
      ).rejects.toThrow(/cannot be changed/);
    });

    it('verifies the SHA-256 of stored files and reports a divergence', async () => {
      const maintenance = app.get(FileMaintenanceService);
      const report = await maintenance.verifyIntegrity(1000);
      expect(report.divergent).toEqual([]);
      expect(report.checked).toBeGreaterThan(0);
    });
  });
});
