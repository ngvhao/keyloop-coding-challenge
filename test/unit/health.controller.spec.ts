import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { HealthController } from '../../src/modules/health/health.controller';

describe('HealthController', () => {
  it('throws 503 when the DB query fails', async () => {
    const ds = { query: jest.fn().mockRejectedValue(new Error('down')) };
    const ctrl = new HealthController(ds as unknown as DataSource);
    await expect(ctrl.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('returns ok when the DB answers', async () => {
    const ds = { query: jest.fn().mockResolvedValue([{ ok: 1 }]) };
    const ctrl = new HealthController(ds as unknown as DataSource);
    await expect(ctrl.check()).resolves.toEqual({ status: 'ok', db: 'up' });
  });
});
