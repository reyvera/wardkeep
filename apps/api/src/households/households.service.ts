import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

export type HouseholdMemberInput = {
  displayName: string;
  role: 'ADULT' | 'DEPENDENT';
  contributesIncome?: boolean;
  isFinanciallyResponsible?: boolean;
};

@Injectable()
export class HouseholdsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Resolves the authenticated person's household without accepting a client household ID. */
  async accessibleHousehold(userId: string) {
    const household = await this.prisma.household.findFirst({
      where: { OR: [{ ownerUserId: userId }, { members: { some: { userId } } }] },
      select: { id: true, ownerUserId: true, displayName: true },
    });
    return household;
  }

  /** Backward-compatible fallback for installations awaiting the additive migration. */
  async ensureOwnedHousehold(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
    const household = await this.prisma.household.upsert({
      where: { ownerUserId: userId },
      create: { ownerUserId: userId },
      update: {},
    });
    await this.prisma.householdMember.upsert({
      where: { linkedUserId: userId },
      create: {
        householdId: household.id,
        linkedUserId: userId,
        displayName: user.email.split('@')[0],
        role: 'ADULT',
      },
      update: {},
    });
    return household;
  }

  async get(userId: string) {
    const household = (await this.accessibleHousehold(userId)) ?? (await this.ensureOwnedHousehold(userId));
    return this.prisma.household.findUniqueOrThrow({
      where: { id: household.id },
      select: {
        id: true, displayName: true, ownerUserId: true,
        householdMembers: { orderBy: [{ isActive: 'desc' }, { role: 'asc' }, { displayName: 'asc' }], select: this.memberSelect },
      },
    }).then((value) => ({ ...value, canManage: value.ownerUserId === userId }));
  }

  async update(userId: string, displayName: string | null) {
    const household = await this.requireOwner(userId);
    return this.prisma.household.update({ where: { id: household.id }, data: { displayName }, select: { id: true, displayName: true } });
  }

  async addMember(userId: string, input: HouseholdMemberInput) {
    const household = await this.requireOwner(userId);
    return this.prisma.householdMember.create({ data: { householdId: household.id, ...input }, select: this.memberSelect });
  }

  async updateMember(userId: string, id: string, input: Partial<HouseholdMemberInput> & { isActive?: boolean }) {
    const household = await this.requireOwner(userId);
    const member = await this.prisma.householdMember.findFirst({ where: { id, householdId: household.id }, select: { id: true } });
    if (!member) throw new NotFoundException('Household member not found');
    return this.prisma.householdMember.update({ where: { id }, data: input, select: this.memberSelect });
  }

  async deactivateMember(userId: string, id: string) {
    return this.updateMember(userId, id, { isActive: false });
  }

  private async requireOwner(userId: string) {
    const household = await this.accessibleHousehold(userId);
    if (!household) return this.ensureOwnedHousehold(userId);
    if (household.ownerUserId !== userId) throw new ForbiddenException('Only the household owner can manage household facts');
    return household;
  }

  private readonly memberSelect = {
    id: true, displayName: true, role: true, contributesIncome: true,
    isFinanciallyResponsible: true, isActive: true, linkedUserId: true,
  } as const;
}
