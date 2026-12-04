import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { PlannedExpensesService } from './planned-expenses.service';

describe('PlannedExpensesService authorization scope', () => {
  it('does not update an expense owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new PlannedExpensesService({
      plannedExpense: { findFirst, update },
    } as unknown as PrismaService);

    await expect(service.update('user-a', 'expense-b', { fundedAmount: '250.00' })).rejects.toThrow(
      'Planned expense not found',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'expense-b', userId: 'user-a' },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
