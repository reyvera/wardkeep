import type { Prisma } from '@prisma/client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type AttributionInput = { scope: 'HOUSEHOLD' | 'MEMBER' | 'SHARED' | 'UNKNOWN'; householdMemberIds: string[] };

@Injectable()
export class HouseholdRecordRelationshipsService {
  constructor(private readonly prisma: PrismaService) {}

  async replaceAccountOwnership(userId: string, accountId: string, input: AttributionInput) {
    await this.requireOwnedRecord(userId, 'account', accountId);
    await this.validate(userId, input);
    return this.prisma.$transaction(async (tx) => {
      await tx.accountMember.deleteMany({ where: { accountId } });
      await tx.account.update({ where: { id: accountId }, data: { ownershipScope: input.scope } });
      if (input.householdMemberIds.length) await tx.accountMember.createMany({ data: input.householdMemberIds.map((householdMemberId) => ({ accountId, householdMemberId })) });
      return this.accountAttribution(accountId, tx);
    });
  }

  async replaceDebtResponsibility(userId: string, debtProfileId: string, input: AttributionInput) {
    await this.requireOwnedRecord(userId, 'debtProfile', debtProfileId); await this.validate(userId, input);
    return this.prisma.$transaction(async (tx) => { await tx.debtProfileMember.deleteMany({ where: { debtProfileId } }); await tx.debtProfile.update({ where: { id: debtProfileId }, data: { responsibilityScope: input.scope } }); if (input.householdMemberIds.length) await tx.debtProfileMember.createMany({ data: input.householdMemberIds.map((householdMemberId) => ({ debtProfileId, householdMemberId })) }); return this.debtAttribution(debtProfileId, tx); });
  }

  async replaceRecurringResponsibility(userId: string, recurringTransactionId: string, input: AttributionInput) {
    await this.requireOwnedRecord(userId, 'recurringTransaction', recurringTransactionId); await this.validate(userId, input);
    return this.prisma.$transaction(async (tx) => { await tx.recurringTransactionMember.deleteMany({ where: { recurringTransactionId } }); await tx.recurringTransaction.update({ where: { id: recurringTransactionId }, data: { responsibilityScope: input.scope } }); if (input.householdMemberIds.length) await tx.recurringTransactionMember.createMany({ data: input.householdMemberIds.map((householdMemberId) => ({ recurringTransactionId, householdMemberId })) }); return this.recurringAttribution(recurringTransactionId, tx); });
  }

  async replaceObligationResponsibility(userId: string, householdObligationId: string, input: AttributionInput) {
    await this.requireOwnedRecord(userId, 'householdObligation', householdObligationId); await this.validate(userId, input);
    return this.prisma.$transaction(async (tx) => { await tx.householdObligationMember.deleteMany({ where: { householdObligationId } }); await tx.householdObligation.update({ where: { id: householdObligationId }, data: { responsibilityScope: input.scope } }); if (input.householdMemberIds.length) await tx.householdObligationMember.createMany({ data: input.householdMemberIds.map((householdMemberId) => ({ householdObligationId, householdMemberId })) }); return this.obligationAttribution(householdObligationId, tx); });
  }

  private async validate(userId: string, input: AttributionInput) {
    const memberIds = [...new Set(input.householdMemberIds)];
    if (memberIds.length !== input.householdMemberIds.length) throw new BadRequestException('Each household member may be selected once');
    const expected = input.scope === 'MEMBER' ? 1 : input.scope === 'SHARED' ? 2 : 0;
    if ((expected === 0 && memberIds.length !== 0) || (expected > 0 && memberIds.length < expected) || (input.scope === 'MEMBER' && memberIds.length !== 1)) throw new BadRequestException(input.scope === 'MEMBER' ? 'Member responsibility requires exactly one household member' : input.scope === 'SHARED' ? 'Shared responsibility requires at least two household members' : `${input.scope.toLowerCase()} attribution cannot include household members`);
    if (memberIds.length === 0) return;
    const household = await this.prisma.household.findUnique({ where: { ownerUserId: userId }, select: { id: true } });
    if (!household) throw new NotFoundException('Household not found');
    const count = await this.prisma.householdMember.count({ where: { id: { in: memberIds }, householdId: household.id, isActive: true } });
    if (count !== memberIds.length) throw new NotFoundException('Active household member not found');
  }

  private async requireOwnedRecord(userId: string, model: 'account' | 'debtProfile' | 'recurringTransaction' | 'householdObligation', id: string) {
    const record = model === 'account'
      ? await this.prisma.account.findFirst({ where: { id, userId }, select: { id: true } })
      : model === 'debtProfile'
        ? await this.prisma.debtProfile.findFirst({ where: { id, userId }, select: { id: true } })
        : model === 'recurringTransaction'
          ? await this.prisma.recurringTransaction.findFirst({ where: { id, userId }, select: { id: true } })
          : await this.prisma.householdObligation.findFirst({ where: { id, userId }, select: { id: true } });
    if (!record) throw new NotFoundException('Record not found');
    const household = await this.prisma.household.findUnique({ where: { ownerUserId: userId }, select: { id: true } });
    if (!household) throw new NotFoundException('Household not found');
  }

  private async accountAttribution(id: string, db: Prisma.TransactionClient) { const record = await db.account.findUniqueOrThrow({ where: { id }, include: { ownershipMembers: { include: { householdMember: { select: { id: true, displayName: true } } } } } }); return { scope: record.ownershipScope, members: record.ownershipMembers.map((item) => item.householdMember) }; }
  private async debtAttribution(id: string, db: Prisma.TransactionClient) { const record = await db.debtProfile.findUniqueOrThrow({ where: { id }, include: { responsibilityMembers: { include: { householdMember: { select: { id: true, displayName: true } } } } } }); return { scope: record.responsibilityScope, members: record.responsibilityMembers.map((item) => item.householdMember) }; }
  private async recurringAttribution(id: string, db: Prisma.TransactionClient) { const record = await db.recurringTransaction.findUniqueOrThrow({ where: { id }, include: { responsibilityMembers: { include: { householdMember: { select: { id: true, displayName: true } } } } } }); return { scope: record.responsibilityScope, members: record.responsibilityMembers.map((item) => item.householdMember) }; }
  private async obligationAttribution(id: string, db: Prisma.TransactionClient) { const record = await db.householdObligation.findUniqueOrThrow({ where: { id }, include: { responsibilityMembers: { include: { householdMember: { select: { id: true, displayName: true } } } } } }); return { scope: record.responsibilityScope, members: record.responsibilityMembers.map((item) => item.householdMember) }; }
}
