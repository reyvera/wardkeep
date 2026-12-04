import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import { HouseholdRecordRelationshipsService } from './household-record-relationships.service';

describe('Household record relationship validation', () => {
  it('rejects an empty member assignment', async () => {
    const service = new HouseholdRecordRelationshipsService({} as PrismaService);
    await expect((service as any).validate('user-a', { scope: 'MEMBER', householdMemberIds: [] })).rejects.toThrow('exactly one');
  });
  it('rejects a shared assignment with fewer than two members', async () => {
    const service = new HouseholdRecordRelationshipsService({} as PrismaService);
    await expect((service as any).validate('user-a', { scope: 'SHARED', householdMemberIds: ['member-a'] })).rejects.toThrow('at least two');
  });
  it('blocks cross-household member IDs before replacing account ownership', async () => {
    const account = { findFirst: vi.fn().mockResolvedValue({ id: 'account-a' }) };
    const household = { findUnique: vi.fn().mockResolvedValue({ id: 'household-a' }) };
    const householdMember = { count: vi.fn().mockResolvedValue(0) };
    const service = new HouseholdRecordRelationshipsService({ account, household, householdMember } as unknown as PrismaService);
    await expect(service.replaceAccountOwnership('user-a', 'account-a', { scope: 'MEMBER', householdMemberIds: ['member-b'] })).rejects.toThrow('Active household member not found');
  });
  it('permits unknown attribution without a member lookup', async () => {
    const household = { findUnique: vi.fn().mockResolvedValue({ id: 'household-a' }) };
    const householdMember = { count: vi.fn() };
    const service = new HouseholdRecordRelationshipsService({ household, householdMember } as unknown as PrismaService);
    await (service as any).validate('user-a', { scope: 'UNKNOWN', householdMemberIds: [] });
    expect(householdMember.count).not.toHaveBeenCalled();
  });
});
