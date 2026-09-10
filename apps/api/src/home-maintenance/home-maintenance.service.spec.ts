import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { HomeMaintenanceService } from './home-maintenance.service';

describe('HomeMaintenanceService authorization scope', () => {
  it('does not update an asset owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new HomeMaintenanceService({ homeAsset: { findFirst, update } } as never);

    await expect(
      service.updateAsset('user-a', 'asset-b', { name: 'Water heater' }),
    ).rejects.toThrow('Home asset not found');
    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'asset-b', userId: 'user-a' } });
    expect(update).not.toHaveBeenCalled();
  });

  it('does not update a task owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new HomeMaintenanceService({
      homeMaintenanceTask: { findFirst, update },
    } as unknown as PrismaService);

    await expect(service.updateTask('user-a', 'task-b', { name: 'Inspect roof' })).rejects.toThrow(
      'Home maintenance task not found',
    );
    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'task-b', userId: 'user-a' } });
    expect(update).not.toHaveBeenCalled();
  });
});
