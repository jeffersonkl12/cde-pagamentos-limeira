import { Test } from '@nestjs/testing';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { HealthService } from './health.service';

async function createService(
  query: jest.Mock,
  filesDir = tmpdir(),
): Promise<HealthService> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HealthService,
      { provide: DataSource, useValue: { query } },
      { provide: AppConfig, useValue: { filesDir } },
    ],
  }).compile();
  return moduleRef.get(HealthService);
}

describe('HealthService', () => {
  it('reports the process as alive without touching the database', async () => {
    const query = jest.fn();
    const service = await createService(query);

    expect(service.check()).toEqual({ status: 'ok' });
    expect(query).not.toHaveBeenCalled();
  });

  it('reports the database as up when the probe query succeeds', async () => {
    const service = await createService(jest.fn().mockResolvedValue([]));

    await expect(service.checkDatabase()).resolves.toMatchObject({
      status: 'up',
    });
  });

  it('reports the database as down when the probe query fails', async () => {
    const service = await createService(
      jest.fn().mockRejectedValue(new Error('refused')),
    );

    await expect(service.checkDatabase()).resolves.toMatchObject({
      status: 'down',
    });
  });

  it('reports how full the volume of the files is', async () => {
    const service = await createService(jest.fn());

    const disk = await service.checkDisk();

    expect(disk).not.toBeNull();
    expect(disk?.usedPercent).toBeGreaterThanOrEqual(0);
    expect(disk?.usedPercent).toBeLessThanOrEqual(100);
    expect(disk?.totalBytes).toBeGreaterThan(0);
    expect(disk?.alarm).toBe((disk?.usedPercent ?? 0) >= 80);
  });

  it('reads the volume a folder will be created on when it does not exist yet', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'cde-health-'));
    await rm(folder, { recursive: true });
    const service = await createService(jest.fn(), join(folder, 'files'));

    await expect(service.checkDisk()).resolves.not.toBeNull();
  });
});
