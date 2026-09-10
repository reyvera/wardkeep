import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { HouseholdObligationsService } from './household-obligations.service';

describe('HouseholdObligationsService authorization scope', () => {
  it('does not change an obligation owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new HouseholdObligationsService({
      householdObligation: { findFirst, update },
    } as unknown as PrismaService);

    await expect(
      service.update('user-a', 'obligation-b', { monthlyAmount: '120.00' }),
    ).rejects.toThrow('Household obligation not found');
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'obligation-b', userId: 'user-a' },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
