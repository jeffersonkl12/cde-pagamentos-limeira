import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { HealthService } from './health.service';

async function createService(query: jest.Mock): Promise<HealthService> {
  const moduleRef = await Test.createTestingModule({
    providers: [HealthService, { provide: DataSource, useValue: { query } }],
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
});
