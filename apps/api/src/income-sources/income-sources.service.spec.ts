import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { IncomeSourcesService } from './income-sources.service';

describe('IncomeSourcesService authorization scope', () => {
  it('does not update an income source owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new IncomeSourcesService({
      incomeSource: { findFirst, update },
    } as unknown as PrismaService);

    await expect(service.update('user-a', 'income-b', { name: 'Changed' })).rejects.toThrow(
      'Income source not found',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'income-b', userId: 'user-a' },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
