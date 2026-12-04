import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { FinancialGoalsService } from './financial-goals.service';

describe('FinancialGoalsService authorization scope', () => {
  it('does not update a goal owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new FinancialGoalsService({
      financialGoal: { findFirst, update },
    } as unknown as PrismaService);

    await expect(service.update('user-a', 'goal-b', { savedAmount: '100.00' })).rejects.toThrow(
      'Financial goal not found',
    );
    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'goal-b', userId: 'user-a' } });
    expect(update).not.toHaveBeenCalled();
  });
});
