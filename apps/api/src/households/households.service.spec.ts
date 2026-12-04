import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import { HouseholdsService } from './households.service';

describe('HouseholdsService authorization', () => {
  it('does not edit a member outside the authenticated owner household', async () => {
    const household = { findFirst: vi.fn().mockResolvedValue({ id: 'household-a', ownerUserId: 'user-a' }) };
    const householdMember = { findFirst: vi.fn().mockResolvedValue(null), update: vi.fn() };
    const service = new HouseholdsService({ household, householdMember } as unknown as PrismaService);
    await expect(service.updateMember('user-a', 'member-b', { isActive: false })).rejects.toThrow('Household member not found');
    expect(householdMember.findFirst).toHaveBeenCalledWith({ where: { id: 'member-b', householdId: 'household-a' }, select: { id: true } });
    expect(householdMember.update).not.toHaveBeenCalled();
  });

  it('does not allow a non-owner household member to mutate household facts', async () => {
    const household = { findFirst: vi.fn().mockResolvedValue({ id: 'household-a', ownerUserId: 'owner-a' }) };
    const service = new HouseholdsService({ household } as unknown as PrismaService);
    await expect(service.addMember('member-user', { displayName: 'Sam', role: 'ADULT' })).rejects.toThrow('Only the household owner');
  });
});
