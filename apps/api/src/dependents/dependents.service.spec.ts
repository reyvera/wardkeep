import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { DependentsService } from './dependents.service';

describe('DependentsService authorization scope', () => {
  it('does not update a dependent record owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new DependentsService({
      dependent: { findFirst, update },
    } as unknown as PrismaService);

    await expect(service.update('user-a', 'dependent-b', { isActive: false })).rejects.toThrow(
      'Dependent record not found',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'dependent-b', userId: 'user-a' },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
