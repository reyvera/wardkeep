import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { EmergencyPreparednessService } from './emergency-preparedness.service';

describe('EmergencyPreparednessService authorization scope', () => {
  it('does not change an item owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new EmergencyPreparednessService({
      emergencyPreparednessItem: { findFirst, update },
    } as unknown as PrismaService);

    await expect(
      service.update('user-a', 'preparedness-item-b', { isComplete: true }),
    ).rejects.toThrow('Preparedness item not found');
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'preparedness-item-b', userId: 'user-a' },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
