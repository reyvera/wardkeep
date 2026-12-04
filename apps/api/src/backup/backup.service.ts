import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { type InsurancePolicyMemberRole, RemoteBackupRecoveryClass } from '@prisma/client';
import { copyFile, mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { PrismaService } from '../prisma/prisma.service';
import { EncryptionService } from '../common/services/encryption.service';

function backupDirectory(): string {
  return process.env['WARDKEEP_BACKUP_DIR'] ?? '/data/backups';
}

@Injectable()
export class BackupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  /** Creates a scheduled backup using a random per-user key protected by the deployment key. */
  async createScheduledBackup(userId: string) {
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { scheduledBackupKey: true },
    });
    let key = settings?.scheduledBackupKey
      ? this.encryption.decrypt(settings.scheduledBackupKey)
      : null;
    if (!key) {
      key = randomBytes(32).toString('base64');
      await this.prisma.userSettings.upsert({
        where: { userId },
        create: { userId, scheduledBackupKey: this.encryption.encrypt(key) },
        update: { scheduledBackupKey: this.encryption.encrypt(key) },
      });
    }
    const backup = await this.createBackup(userId, key, { isAutomated: true });
    await this.prisma.userSettings.update({
      where: { userId },
      data: { scheduledBackupLastRunAt: new Date() },
    });
    return backup;
  }

  async runDueScheduledBackups(now = new Date()) {
    const settings = await this.prisma.userSettings.findMany({
      where: { backupSchedule: { not: null } },
      select: { userId: true, backupSchedule: true, scheduledBackupLastRunAt: true },
    });
    let created = 0;
    for (const setting of settings) {
      if (this.isScheduleDue(setting.backupSchedule, setting.scheduledBackupLastRunAt, now)) {
        await this.createScheduledBackup(setting.userId);
        created++;
      }
    }
    return { created };
  }

  /**
   * Creates an encrypted backup of all user data.
   * Exports household records, readiness history, and user settings. Authentication
   * sessions, provider credentials, and shared-access grants intentionally remain
   * deployment-local and are not restored by this per-user recovery workflow.
   * Enforces retention limit by deleting oldest backups when exceeded.
   * @param userId - The authenticated user's ID
   * @param passphrase - User-provided passphrase for AES-256-GCM encryption
   * @returns The created backup metadata
   */
  async createBackup(userId: string, passphrase: string, options: { isAutomated?: boolean } = {}) {
    const [
      accounts,
      transactions,
      tags,
      categories,
      budgets,
      allocations,
      rules,
      conditions,
      actions,
      recurring,
      financialGoals,
      vehicles,
      vehicleMaintenance,
      homeAssets,
      homeMaintenanceTasks,
      emergencyPreparednessItems,
      householdTransitionPlans,
      householdTransitionContacts,
      cashflowEvents,
      investmentHoldings,
      investmentQuoteSnapshots,
      realEstateProfiles,
      debtProfiles,
      insurancePolicies,
      estateDocuments,
      incomeSources,
      dependents,
      householdObligations,
      plannedExpenses,
      capabilitySettings,
      recommendations,
      advisorInsights,
      advisorMemories,
      dailyBriefs,
      savedPayoffPlans,
      aiCorrections,
      handoffSummaries,
      readinessSnapshots,
      readinessObservations,
      readinessSignals,
      readinessScoreChanges,
      settings,
    ] = await Promise.all([
      this.prisma.account.findMany({ where: { userId }, include: { ownershipMembers: { select: { householdMemberId: true } } } }),
      this.prisma.transaction.findMany({ where: { userId } }),
      this.prisma.transactionTag.findMany({
        where: { transaction: { userId } },
      }),
      this.prisma.category.findMany({ where: { userId } }),
      this.prisma.budget.findMany({ where: { userId } }),
      this.prisma.budgetAllocation.findMany({
        where: { budget: { userId } },
      }),
      this.prisma.rule.findMany({ where: { userId } }),
      this.prisma.ruleCondition.findMany({ where: { rule: { userId } } }),
      this.prisma.ruleAction.findMany({ where: { rule: { userId } } }),
      this.prisma.recurringTransaction.findMany({ where: { userId }, include: { responsibilityMembers: { select: { householdMemberId: true } } } }),
      this.prisma.financialGoal.findMany({ where: { userId } }),
      this.prisma.vehicle.findMany({ where: { userId } }),
      this.prisma.vehicleMaintenance.findMany({ where: { vehicle: { userId } } }),
      this.prisma.homeAsset.findMany({ where: { userId } }),
      this.prisma.homeMaintenanceTask.findMany({ where: { userId } }),
      this.prisma.emergencyPreparednessItem.findMany({ where: { userId } }),
      this.prisma.householdTransitionPlan.findMany({ where: { userId } }),
      this.prisma.householdTransitionContact.findMany({ where: { userId } }),
      this.prisma.cashflowEvent.findMany({ where: { userId } }),
      this.prisma.investmentHolding.findMany({ where: { account: { userId } } }),
      this.prisma.investmentQuoteSnapshot.findMany({
        where: { holding: { account: { userId } } },
      }),
      this.prisma.realEstateProfile.findMany({ where: { account: { userId } } }),
      this.prisma.debtProfile.findMany({ where: { userId }, include: { responsibilityMembers: { select: { householdMemberId: true } } } }),
      this.prisma.insurancePolicy.findMany({ where: { userId }, include: { memberRelationships: { select: { householdMemberId: true, role: true } } } }),
      this.prisma.estateDocument.findMany({ where: { userId } }),
      this.prisma.incomeSource.findMany({ where: { userId } }),
      this.prisma.dependent.findMany({ where: { userId } }),
      this.prisma.householdObligation.findMany({ where: { userId }, include: { responsibilityMembers: { select: { householdMemberId: true } } } }),
      this.prisma.plannedExpense.findMany({ where: { userId } }),
      this.prisma.capabilitySetting.findMany({ where: { userId } }),
      this.prisma.recommendation.findMany({ where: { userId } }),
      this.prisma.advisorInsight.findMany({ where: { userId } }),
      this.prisma.advisorMemory.findMany({ where: { userId } }),
      this.prisma.dailyBrief.findMany({ where: { userId } }),
      this.prisma.savedPayoffPlan.findMany({ where: { userId } }),
      this.prisma.aICorrection.findMany({ where: { userId } }),
      this.prisma.handoffSummary.findMany({ where: { userId } }),
      this.prisma.readinessSnapshot.findMany({ where: { userId } }),
      this.prisma.readinessObservation.findMany({ where: { userId } }),
      this.prisma.readinessSignal.findMany({ where: { userId } }),
      this.prisma.readinessScoreChange.findMany({ where: { snapshot: { userId } } }),
      this.prisma.userSettings.findUnique({ where: { userId } }),
    ]);
    // Household records are intentionally minimal: they provide portable context
    // for current household-linked records such as VehicleMember.
    const household = await this.prisma.household.findUnique({
      where: { ownerUserId: userId },
      select: {
        displayName: true,
        householdMembers: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            displayName: true,
            role: true,
            contributesIncome: true,
            isFinanciallyResponsible: true,
            isActive: true,
            linkedUserId: true,
          },
        },
      },
    });
    const vehicleMembers = await this.prisma.vehicleMember.findMany({
      where: { vehicle: { userId } },
      select: { vehicleId: true, householdMemberId: true },
    });
    const residences = await this.prisma.residence.findMany({ where: { userId } });
    const residenceMembers = await this.prisma.residenceMember.findMany({ where: { residence: { userId } } });
    const householdMemberRefs = new Map(
      (household?.householdMembers ?? []).map((member, index) => [
        member.id,
        `household-member-${index + 1}`,
      ]),
    );
    function memberRef(id: string) {
      const ref = householdMemberRefs.get(id);
      if (!ref) throw new BadRequestException('Backup contains a link outside the household');
      return ref;
    }
    const vehicleRefs = new Map(vehicles.map((vehicle, index) => [vehicle.id, `vehicle-${index + 1}`]));
    const debtRefs = new Map(debtProfiles.map((debt, index) => [debt.id, `debt-${index + 1}`]));
    const policyRefs = new Map(
      insurancePolicies.map((policy, index) => [policy.id, `insurance-policy-${index + 1}`]),
    );
    const profileRefs = new Map(realEstateProfiles.map((profile, index) => [profile.id, `real-estate-${index + 1}`]));
    const assetRefs = new Map(homeAssets.map((asset, index) => [asset.id, `home-asset-${index + 1}`]));
    const residenceRefs = new Map(residences.map((residence, index) => [residence.id, `residence-${index + 1}`]));
    const residenceRelationships = residences.map((residence) => ({ residenceRef: residenceRefs.get(residence.id), householdOwnershipScope: residence.householdOwnershipScope, memberRefs: residenceMembers.filter((member) => member.residenceId === residence.id).map((member) => householdMemberRefs.get(member.householdMemberId)).filter((ref): ref is string => Boolean(ref)), realEstateProfileRef: residence.realEstateProfileId ? profileRefs.get(residence.realEstateProfileId) ?? null : null, insurancePolicyRef: residence.insurancePolicyId ? policyRefs.get(residence.insurancePolicyId) ?? null : null, homeAssetRefs: homeAssets.filter((asset) => asset.residenceId === residence.id).map((asset) => assetRefs.get(asset.id)).filter((ref): ref is string => Boolean(ref)) }));
    const backupResidences = residences.map(({ realEstateProfileId: _realEstateProfileId, insurancePolicyId: _insurancePolicyId, householdOwnershipScope: _householdOwnershipScope, ...residence }) => residence);
    const backupHomeAssets = homeAssets.map(({ residenceId: _residenceId, ...asset }) => asset);
    const vehicleRelationships = vehicles.map((vehicle) => ({
      vehicleRef: vehicleRefs.get(vehicle.id),
      householdOwnershipScope: vehicle.householdOwnershipScope,
      memberRefs: vehicleMembers
        .filter((member) => member.vehicleId === vehicle.id)
        .map((member) => householdMemberRefs.get(member.householdMemberId))
        .filter((ref): ref is string => Boolean(ref)),
      debtProfileRef: vehicle.debtProfileId ? debtRefs.get(vehicle.debtProfileId) ?? null : null,
      insurancePolicyRef: vehicle.insurancePolicyId
        ? policyRefs.get(vehicle.insurancePolicyId) ?? null
        : null,
    }));
    const backupVehicles = vehicles.map(({ debtProfileId: _debtProfileId, insurancePolicyId: _insurancePolicyId, householdOwnershipScope: _householdOwnershipScope, ...vehicle }) => vehicle);

    const payload = JSON.stringify({
      ownerUserId: userId,
      accounts: accounts.map(({ ownershipMembers: _links, ...record }) => record),
      transactions,
      tags,
      categories,
      budgets,
      allocations,
      rules,
      conditions,
      actions,
      recurring: recurring.map(({ responsibilityMembers: _links, ...record }) => record),
      financialGoals,
      vehicles: backupVehicles,
      residences: backupResidences,
      residenceRelationships,
      household: household
        ? {
            displayName: household.displayName,
            members: household.householdMembers.map((member) => ({
              backupRef: householdMemberRefs.get(member.id),
              displayName: member.displayName,
              role: member.role,
              contributesIncome: member.contributesIncome,
              isFinanciallyResponsible: member.isFinanciallyResponsible,
              isActive: member.isActive,
              // A restore may only reconnect the current owner. Other login links
              // are deliberately not portable across deployments.
              linkedToOwner: member.linkedUserId === userId,
            })),
          }
        : null,
      vehicleRelationships,
      vehicleMaintenance,
      homeAssets: backupHomeAssets,
      homeMaintenanceTasks,
      emergencyPreparednessItems,
      householdTransitionPlans,
      householdTransitionContacts,
      cashflowEvents,
      investmentHoldings,
      investmentQuoteSnapshots,
      realEstateProfiles,
      debtProfiles: debtProfiles.map(({ responsibilityMembers: _links, ...record }) => record),
      insurancePolicies: insurancePolicies.map(({ memberRelationships: _links, ...record }) => record),
      estateDocuments,
      incomeSources: incomeSources.map(({ householdMemberId, ...income }) => ({
        ...income, memberRef: householdMemberId ? memberRef(householdMemberId) : null,
      })),
      memberLinks: {
        accounts: accounts.flatMap((record) => (record.ownershipMembers ?? []).map((link) => ({
          recordId: record.id, memberRef: memberRef(link.householdMemberId),
        }))),
        debtProfiles: debtProfiles.flatMap((record) => (record.responsibilityMembers ?? []).map((link) => ({
          recordId: record.id, memberRef: memberRef(link.householdMemberId),
        }))),
        recurring: recurring.flatMap((record) => (record.responsibilityMembers ?? []).map((link) => ({
          recordId: record.id, memberRef: memberRef(link.householdMemberId),
        }))),
        householdObligations: householdObligations.flatMap((record) => (record.responsibilityMembers ?? []).map((link) => ({
          recordId: record.id, memberRef: memberRef(link.householdMemberId),
        }))),
        insurancePolicies: insurancePolicies.flatMap((record) => (record.memberRelationships ?? []).map((link) => ({
          recordId: record.id, memberRef: memberRef(link.householdMemberId), role: link.role,
        }))),
      },
      dependents,
      householdObligations: householdObligations.map(({ responsibilityMembers: _links, ...record }) => record),
      plannedExpenses,
      capabilitySettings,
      recommendations,
      advisorInsights,
      advisorMemories,
      dailyBriefs,
      savedPayoffPlans,
      aiCorrections,
      handoffSummaries,
      readinessSnapshots,
      readinessObservations,
      readinessSignals,
      readinessScoreChanges,
      settings,
    });

    const data = Buffer.from(payload, 'utf-8');
    const { encrypted, iv, salt, authTag } = this.encrypt(data, passphrase);

    // Pack: salt(32) + iv(16) + authTag(16) + encrypted
    const packed = Buffer.concat([salt, iv, authTag, encrypted]);

    const backup = await this.prisma.backup.create({
      data: {
        userId,
        filename: `backup-${Date.now()}.enc`,
        size: BigInt(packed.length),
        isAutomated: options.isAutomated ?? false,
      },
    });

    try {
      await this.writeBackup(backup.id, packed);
    } catch (error) {
      await this.prisma.backup.delete({ where: { id: backup.id } });
      throw error;
    }

    // Enforce retention limit
    await this.enforceRetention(userId);

    return {
      id: backup.id,
      filename: backup.filename,
      size: Number(backup.size),
      createdAt: backup.createdAt,
    };
  }

  /**
   * Restores user data from an encrypted backup.
   * Validates the auth tag before modifying any data. On incorrect passphrase,
   * throws BadRequestException without altering existing data.
   * @param userId - The authenticated user's ID
   * @param backupId - The backup ID to restore from
   * @param passphrase - The passphrase for a manual backup; automatic backups use their protected service key
   * @returns Success confirmation
   * @throws NotFoundException if backup does not exist or belongs to another user
   * @throws BadRequestException if passphrase is incorrect (auth tag validation fails)
   */
  async restoreBackup(userId: string, backupId: string, passphrase?: string) {
    const backup = await this.prisma.backup.findFirst({
      where: { id: backupId, userId },
    });

    if (!backup) {
      throw new NotFoundException('Backup not found');
    }

    let packed: Buffer;
    try {
      packed = await readFile(this.backupPath(backupId));
    } catch {
      throw new NotFoundException('Backup data not found');
    }

    // Unpack: salt(32) + iv(16) + authTag(16) + encrypted
    const salt = packed.subarray(0, 32);
    const iv = packed.subarray(32, 48);
    const authTag = packed.subarray(48, 64);
    const encrypted = packed.subarray(64);

    const restoreKey = backup.isAutomated
      ? await this.scheduledBackupKey(userId)
      : (passphrase ?? '');

    let decrypted: Buffer;
    try {
      decrypted = this.decrypt(encrypted, restoreKey, iv, salt, authTag);
    } catch {
      throw new BadRequestException('Invalid passphrase');
    }

    const payload = JSON.parse(decrypted.toString('utf-8'));
    if (payload.ownerUserId !== undefined && payload.ownerUserId !== userId) {
      throw new BadRequestException('Restore requires the original owner account ID');
    }

    // Restore in a transaction: delete existing data then re-insert
    await this.prisma.$transaction(async (tx) => {
      // Delete in reverse dependency order
      await tx.transactionTag.deleteMany({ where: { transaction: { userId } } });
      await tx.transaction.deleteMany({ where: { userId } });
      await tx.cashflowEvent.deleteMany({ where: { userId } });
      await tx.investmentQuoteSnapshot.deleteMany({ where: { holding: { account: { userId } } } });
      await tx.investmentHolding.deleteMany({ where: { account: { userId } } });
      await tx.realEstateProfile.deleteMany({ where: { account: { userId } } });
      await tx.debtProfile.deleteMany({ where: { userId } });
      await tx.budgetAllocation.deleteMany({ where: { budget: { userId } } });
      await tx.budget.deleteMany({ where: { userId } });
      await tx.ruleCondition.deleteMany({ where: { rule: { userId } } });
      await tx.ruleAction.deleteMany({ where: { rule: { userId } } });
      await tx.rule.deleteMany({ where: { userId } });
      await tx.recurringTransaction.deleteMany({ where: { userId } });
      await tx.financialGoal.deleteMany({ where: { userId } });
      await tx.vehicleMaintenance.deleteMany({ where: { vehicle: { userId } } });
      await tx.vehicle.deleteMany({ where: { userId } });
      await tx.residence.deleteMany({ where: { userId } });
      await tx.homeMaintenanceTask.deleteMany({ where: { userId } });
      await tx.homeAsset.deleteMany({ where: { userId } });
      await tx.emergencyPreparednessItem.deleteMany({ where: { userId } });
      await tx.householdTransitionPlan.deleteMany({ where: { userId } });
      await tx.householdTransitionContact.deleteMany({ where: { userId } });
      await tx.insurancePolicy.deleteMany({ where: { userId } });
      await tx.estateDocument.deleteMany({ where: { userId } });
      await tx.incomeSource.deleteMany({ where: { userId } });
      await tx.dependent.deleteMany({ where: { userId } });
      await tx.householdObligation.deleteMany({ where: { userId } });
      await tx.plannedExpense.deleteMany({ where: { userId } });
      await tx.capabilitySetting.deleteMany({ where: { userId } });
      await tx.recommendation.deleteMany({ where: { userId } });
      await tx.advisorInsight.deleteMany({ where: { userId } });
      await tx.advisorMemory.deleteMany({ where: { userId } });
      await tx.dailyBrief.deleteMany({ where: { userId } });
      await tx.savedPayoffPlan.deleteMany({ where: { userId } });
      await tx.aICorrection.deleteMany({ where: { userId } });
      await tx.handoffSummary.deleteMany({ where: { userId } });
      await tx.readinessScoreChange.deleteMany({ where: { snapshot: { userId } } });
      await tx.readinessSignal.deleteMany({ where: { userId } });
      await tx.readinessObservation.deleteMany({ where: { userId } });
      await tx.readinessSnapshot.deleteMany({ where: { userId } });
      await tx.category.deleteMany({ where: { userId } });
      // Connections hold deployment-encrypted credentials and are intentionally
      // not part of a per-user backup. Clear their links before replacing accounts.
      await tx.linkedBankAccount.deleteMany({ where: { connection: { userId } } });
      await tx.bankConnection.deleteMany({ where: { userId } });
      await tx.account.deleteMany({ where: { userId } });
      await tx.userSettings.deleteMany({ where: { userId } });

      // Household members are restored before vehicle relationships. The backup
      // contains backup-local references, never source member ids. We do not
      // delete existing members here because older backups do not include every
      // household-linked record that may reference them.
      const householdMemberIdByRef = new Map<string, string>();
      if (payload.household) {
        const restoredHousehold = await tx.household.upsert({
          where: { ownerUserId: userId },
          create: { ownerUserId: userId, displayName: payload.household.displayName ?? null },
          update: { displayName: payload.household.displayName ?? null },
        });

        for (const member of payload.household.members ?? []) {
          if (!member.backupRef) continue;
          // The owner relationship is the sole linked-user identity that is
          // portable in a per-user recovery. All other members remain factual
          // household records without a login link.
          const existingOwnerMember = member.linkedToOwner
            ? await tx.householdMember.findFirst({
                where: { householdId: restoredHousehold.id, linkedUserId: userId },
                select: { id: true },
              })
            : null;
          const restoredMember =
            existingOwnerMember ??
            (await tx.householdMember.create({
              data: {
                householdId: restoredHousehold.id,
                linkedUserId: member.linkedToOwner ? userId : null,
                displayName: member.displayName,
                role: member.role,
                contributesIncome: member.contributesIncome,
                isFinanciallyResponsible: member.isFinanciallyResponsible,
                isActive: member.isActive,
              },
              select: { id: true },
            }));
          householdMemberIdByRef.set(member.backupRef, restoredMember.id);
        }
      }

      // Re-insert data
      if (payload.accounts?.length) {
        await tx.account.createMany({ data: payload.accounts });
      }
      if (payload.cashflowEvents?.length) {
        await tx.cashflowEvent.createMany({ data: payload.cashflowEvents });
      }
      if (payload.categories?.length) {
        await tx.category.createMany({ data: payload.categories });
      }
      if (payload.transactions?.length) {
        await tx.transaction.createMany({ data: payload.transactions });
      }
      if (payload.tags?.length) {
        await tx.transactionTag.createMany({ data: payload.tags });
      }
      if (payload.budgets?.length) {
        await tx.budget.createMany({ data: payload.budgets });
      }
      if (payload.allocations?.length) {
        await tx.budgetAllocation.createMany({ data: payload.allocations });
      }
      if (payload.rules?.length) {
        await tx.rule.createMany({ data: payload.rules });
      }
      if (payload.conditions?.length) {
        await tx.ruleCondition.createMany({ data: payload.conditions });
      }
      if (payload.actions?.length) {
        await tx.ruleAction.createMany({ data: payload.actions });
      }
      if (payload.recurring?.length) {
        await tx.recurringTransaction.createMany({ data: payload.recurring });
      }
      if (payload.financialGoals?.length) {
        await tx.financialGoal.createMany({ data: payload.financialGoals });
      }
      if (payload.vehicles?.length) {
        // V1 relationship fields are restored below through portable refs. This
        // also keeps pre-V1 backups valid, with the schema defaults/nulls.
        await tx.vehicle.createMany({
          data: payload.vehicles.map(
            ({
              debtProfileId: _debtProfileId,
              insurancePolicyId: _insurancePolicyId,
              householdOwnershipScope: _householdOwnershipScope,
              ...vehicle
            }: Record<string, unknown>) => vehicle,
          ),
        });
      }
      if (payload.vehicleMaintenance?.length) {
        await tx.vehicleMaintenance.createMany({ data: payload.vehicleMaintenance });
      }
      if (payload.homeAssets?.length) {
        await tx.homeAsset.createMany({ data: payload.homeAssets });
      }
      if (payload.homeMaintenanceTasks?.length) {
        await tx.homeMaintenanceTask.createMany({ data: payload.homeMaintenanceTasks });
      }
      if (payload.emergencyPreparednessItems?.length) {
        await tx.emergencyPreparednessItem.createMany({ data: payload.emergencyPreparednessItems });
      }
      if (payload.householdTransitionPlans?.length) {
        await tx.householdTransitionPlan.createMany({ data: payload.householdTransitionPlans });
      }
      if (payload.householdTransitionContacts?.length) {
        await tx.householdTransitionContact.createMany({
          data: payload.householdTransitionContacts,
        });
      }
      if (payload.investmentHoldings?.length) {
        await tx.investmentHolding.createMany({ data: payload.investmentHoldings });
      }
      if (payload.investmentQuoteSnapshots?.length) {
        await tx.investmentQuoteSnapshot.createMany({ data: payload.investmentQuoteSnapshots });
      }
      if (payload.realEstateProfiles?.length) {
        await tx.realEstateProfile.createMany({ data: payload.realEstateProfiles });
      }
      if (payload.debtProfiles?.length) {
        await tx.debtProfile.createMany({ data: payload.debtProfiles });
      }
      if (payload.insurancePolicies?.length) {
        await tx.insurancePolicy.createMany({ data: payload.insurancePolicies });
      }
      if (payload.residenceRelationships?.length) {
        const residenceIdByRef = new Map<string, string>((payload.residences ?? []).map((residence: { id: string }, index: number) => [`residence-${index + 1}`, residence.id]));
        const profileIdByRef = new Map<string, string>((payload.realEstateProfiles ?? []).map((profile: { id: string }, index: number) => [`real-estate-${index + 1}`, profile.id]));
        const policyIdByRef = new Map<string, string>((payload.insurancePolicies ?? []).map((policy: { id: string }, index: number) => [`insurance-policy-${index + 1}`, policy.id]));
        const assetIdByRef = new Map<string, string>((payload.homeAssets ?? []).map((asset: { id: string }, index: number) => [`home-asset-${index + 1}`, asset.id]));
        for (const relationship of payload.residenceRelationships) {
          const residence = (payload.residences ?? []).find((item: { id: string }, index: number) => `residence-${index + 1}` === relationship.residenceRef);
          const residenceId = residenceIdByRef.get(relationship.residenceRef);
          if (!residence || !residenceId) continue;
          const memberIds = (relationship.memberRefs ?? []).map((ref: string) => householdMemberIdByRef.get(ref)).filter((id: string | undefined): id is string => Boolean(id));
          const scope = relationship.householdOwnershipScope === 'MEMBER' && memberIds.length === 1 ? 'MEMBER' : relationship.householdOwnershipScope === 'SHARED' && memberIds.length >= 2 ? 'SHARED' : relationship.householdOwnershipScope === 'HOUSEHOLD' ? 'HOUSEHOLD' : 'UNKNOWN';
          await tx.residence.create({ data: { ...residence, householdOwnershipScope: scope, realEstateProfileId: profileIdByRef.get(relationship.realEstateProfileRef) ?? null, insurancePolicyId: policyIdByRef.get(relationship.insurancePolicyRef) ?? null } });
          if ((scope === 'MEMBER' || scope === 'SHARED') && memberIds.length) await tx.residenceMember.createMany({ data: memberIds.map((householdMemberId: string) => ({ residenceId, householdMemberId })), skipDuplicates: true });
          for (const assetRef of relationship.homeAssetRefs ?? []) { const assetId = assetIdByRef.get(assetRef); if (assetId) await tx.homeAsset.update({ where: { id: assetId }, data: { residenceId } }); }
        }
      }
      if (payload.vehicleRelationships?.length) {
        const vehicleIdByRef = new Map<string, string>(
          payload.vehicles.map((vehicle: { id: string }, index: number) => [
            `vehicle-${index + 1}`,
            vehicle.id,
          ]),
        );
        const debtIdByRef = new Map<string, string>(
          (payload.debtProfiles ?? []).map((debt: { id: string }, index: number) => [
            `debt-${index + 1}`,
            debt.id,
          ]),
        );
        const policyIdByRef = new Map<string, string>(
          (payload.insurancePolicies ?? []).map((policy: { id: string }, index: number) => [
            `insurance-policy-${index + 1}`,
            policy.id,
          ]),
        );
        for (const relationship of payload.vehicleRelationships) {
          const vehicleId = vehicleIdByRef.get(relationship.vehicleRef);
          if (!vehicleId) continue;
          const memberIds = (relationship.memberRefs ?? [])
            .map((ref: string) => householdMemberIdByRef.get(ref))
            .filter((id: string | undefined): id is string => Boolean(id));
          const scope =
            relationship.householdOwnershipScope === 'MEMBER' && memberIds.length === 1
              ? 'MEMBER'
              : relationship.householdOwnershipScope === 'SHARED' && memberIds.length >= 2
                ? 'SHARED'
                : relationship.householdOwnershipScope === 'HOUSEHOLD'
                  ? 'HOUSEHOLD'
                  : 'UNKNOWN';
          await tx.vehicle.update({
            where: { id: vehicleId },
            data: {
              householdOwnershipScope: scope,
              debtProfileId: debtIdByRef.get(relationship.debtProfileRef) ?? null,
              insurancePolicyId: policyIdByRef.get(relationship.insurancePolicyRef) ?? null,
            },
          });
          if ((scope === 'MEMBER' || scope === 'SHARED') && memberIds.length) {
            await tx.vehicleMember.createMany({
              data: memberIds.map((householdMemberId: string) => ({ vehicleId, householdMemberId })),
              skipDuplicates: true,
            });
          }
        }
      }
      if (payload.estateDocuments?.length) {
        await tx.estateDocument.createMany({ data: payload.estateDocuments });
      }
      if (payload.incomeSources?.length) {
        await tx.incomeSource.createMany({ data: payload.incomeSources.map(
          ({ memberRef, ...income }: { memberRef?: string | null; [key: string]: unknown }) => {
            if (!memberRef) return income;
            const householdMemberId = householdMemberIdByRef.get(memberRef);
            if (!householdMemberId) throw new BadRequestException('Unknown income contributor in archive');
            return { ...income, householdMemberId };
          },
        ) });
      }
      if (payload.dependents?.length) {
        await tx.dependent.createMany({ data: payload.dependents });
      }
      if (payload.householdObligations?.length) {
        await tx.householdObligation.createMany({ data: payload.householdObligations });
      }
      if (payload.memberLinks) {
        // Only attach members to records restored for the authenticated owner.
        const resolveLinks = <T extends { recordId: string; memberRef: string }>(
          links: T[], records: { id: string; userId: string }[],
        ) => {
          const ids = new Set(records.filter((record) => record.userId === userId).map((record) => record.id));
          return links.map((link) => {
            const householdMemberId = householdMemberIdByRef.get(link.memberRef);
            if (!householdMemberId || !ids.has(link.recordId)) {
              throw new BadRequestException('Unknown household record or member in archive');
            }
            return { ...link, householdMemberId };
          });
        };
        if (payload.memberLinks.accounts?.length) {
          const links = resolveLinks(payload.memberLinks.accounts, payload.accounts);
          await tx.accountMember.createMany({ data: links.map((link) => ({
            accountId: link.recordId, householdMemberId: link.householdMemberId,
          })) });
        }
        if (payload.memberLinks.debtProfiles?.length) {
          const links = resolveLinks(payload.memberLinks.debtProfiles, payload.debtProfiles);
          await tx.debtProfileMember.createMany({ data: links.map((link) => ({
            debtProfileId: link.recordId, householdMemberId: link.householdMemberId,
          })) });
        }
        if (payload.memberLinks.recurring?.length) {
          const links = resolveLinks(payload.memberLinks.recurring, payload.recurring);
          await tx.recurringTransactionMember.createMany({ data: links.map((link) => ({
            recurringTransactionId: link.recordId, householdMemberId: link.householdMemberId,
          })) });
        }
        if (payload.memberLinks.householdObligations?.length) {
          const links = resolveLinks(payload.memberLinks.householdObligations, payload.householdObligations);
          await tx.householdObligationMember.createMany({ data: links.map((link) => ({
            householdObligationId: link.recordId, householdMemberId: link.householdMemberId,
          })) });
        }
        if (payload.memberLinks.insurancePolicies?.length) {
          const links = resolveLinks<{ recordId: string; memberRef: string; role: InsurancePolicyMemberRole }>(payload.memberLinks.insurancePolicies, payload.insurancePolicies);
          await tx.insurancePolicyMember.createMany({ data: links.map((link) => ({
            insurancePolicyId: link.recordId, householdMemberId: link.householdMemberId, role: link.role,
          })) });
        }
      }
      if (payload.plannedExpenses?.length) {
        await tx.plannedExpense.createMany({ data: payload.plannedExpenses });
      }
      if (payload.capabilitySettings?.length) {
        await tx.capabilitySetting.createMany({ data: payload.capabilitySettings });
      }
      if (payload.recommendations?.length) {
        await tx.recommendation.createMany({ data: payload.recommendations });
      }
      if (payload.advisorInsights?.length) {
        await tx.advisorInsight.createMany({ data: payload.advisorInsights });
      }
      if (payload.advisorMemories?.length) {
        await tx.advisorMemory.createMany({ data: payload.advisorMemories });
      }
      if (payload.dailyBriefs?.length) {
        await tx.dailyBrief.createMany({ data: payload.dailyBriefs });
      }
      if (payload.savedPayoffPlans?.length) {
        await tx.savedPayoffPlan.createMany({ data: payload.savedPayoffPlans });
      }
      if (payload.aiCorrections?.length) {
        await tx.aICorrection.createMany({ data: payload.aiCorrections });
      }
      if (payload.handoffSummaries?.length) {
        await tx.handoffSummary.createMany({ data: payload.handoffSummaries });
      }
      if (payload.readinessSnapshots?.length) {
        await tx.readinessSnapshot.createMany({ data: payload.readinessSnapshots });
      }
      if (payload.readinessObservations?.length) {
        await tx.readinessObservation.createMany({ data: payload.readinessObservations });
      }
      if (payload.readinessSignals?.length) {
        await tx.readinessSignal.createMany({ data: payload.readinessSignals });
      }
      if (payload.readinessScoreChanges?.length) {
        await tx.readinessScoreChange.createMany({ data: payload.readinessScoreChanges });
      }
      if (payload.settings) {
        await tx.userSettings.create({ data: payload.settings });
      }
    });

    return { message: 'Backup restored successfully' };
  }

  /**
   * Lists all backup metadata for a user, ordered by creation date descending.
   * @param userId - The authenticated user's ID
   * @returns Array of backup metadata (id, filename, size, createdAt)
   */
  async listBackups(userId: string) {
    const backups = await this.prisma.backup.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        filename: true,
        size: true,
        isAutomated: true,
        createdAt: true,
      },
    });

    return backups.map((b) => ({
      id: b.id,
      filename: b.filename,
      size: Number(b.size),
      isAutomated: b.isAutomated,
      createdAt: b.createdAt,
    }));
  }

  /** Returns only a user-scoped encrypted archive reference; it never decrypts it. */
  async encryptedArchiveForRemote(userId: string, backupId: string) {
    const backup = await this.prisma.backup.findFirst({ where: { id: backupId, userId } });
    if (!backup) throw new NotFoundException('Backup not found');
    const path = this.backupPath(backup.id);
    try {
      const file = await stat(path);
      if (!file.isFile() || file.size !== Number(backup.size)) throw new Error('size mismatch');
    } catch {
      throw new NotFoundException('Backup data not found');
    }
    return {
      id: backup.id,
      path,
      createdAt: backup.createdAt,
      recoveryClass: backup.isAutomated ? 'SOURCE_TIED_AUTOMATED' : 'PORTABLE_MANUAL',
    } as const;
  }

  /**
   * Restores an already-verified remote archive without retaining a second
   * local backup copy. Portable archives require their recovery passphrase;
   * source-tied archives can only use this deployment's scheduled-backup key.
   */
  async restoreRemoteArchive(
    userId: string,
    archivePath: string,
    recoveryClass: RemoteBackupRecoveryClass,
    passphrase?: string,
  ) {
    if (recoveryClass === RemoteBackupRecoveryClass.PORTABLE_MANUAL && !passphrase) {
      throw new BadRequestException('A recovery passphrase is required for this remote backup');
    }
    const archive = await stat(archivePath);
    if (!archive.isFile() || archive.size < 64) {
      throw new BadRequestException('Remote backup data is invalid');
    }
    const backup = await this.prisma.backup.create({
      data: {
        userId,
        filename: `remote-recovery-${Date.now()}.enc`,
        size: BigInt(archive.size),
        isAutomated: recoveryClass === RemoteBackupRecoveryClass.SOURCE_TIED_AUTOMATED,
      },
    });
    try {
      await this.writeBackupFromFile(backup.id, archivePath);
      return await this.restoreBackup(userId, backup.id, passphrase);
    } finally {
      await this.prisma.backup.delete({ where: { id: backup.id } }).catch(() => undefined);
      await unlink(this.backupPath(backup.id)).catch(() => undefined);
    }
  }

  /**
   * Sets or clears the automatic backup schedule for a user.
   * @param userId - The authenticated user's ID
   * @param schedule - The schedule frequency or null to disable
   * @returns The updated schedule setting
   */
  async setSchedule(userId: string, schedule: 'DAILY' | 'WEEKLY' | 'MONTHLY' | null) {
    const settings = await this.prisma.userSettings.upsert({
      where: { userId },
      update: { backupSchedule: schedule },
      create: {
        userId,
        backupSchedule: schedule,
      },
    });

    return { backupSchedule: settings.backupSchedule };
  }

  /**
   * Encrypts data using AES-256-GCM with a passphrase-derived key.
   * @param data - The plaintext data buffer
   * @param passphrase - The user-provided passphrase
   * @returns Object containing encrypted data, IV, salt, and auth tag
   */
  private encrypt(
    data: Buffer,
    passphrase: string,
  ): { encrypted: Buffer; iv: Buffer; salt: Buffer; authTag: Buffer } {
    const salt = randomBytes(32);
    const key = scryptSync(passphrase, salt, 32);
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return { encrypted, iv, salt, authTag };
  }

  /**
   * Decrypts AES-256-GCM encrypted data using a passphrase-derived key.
   * @param encrypted - The encrypted data buffer
   * @param passphrase - The user-provided passphrase
   * @param iv - The initialization vector used during encryption
   * @param salt - The salt used for key derivation
   * @param authTag - The authentication tag for integrity verification
   * @returns The decrypted plaintext buffer
   * @throws Error if auth tag validation fails (incorrect passphrase)
   */
  private decrypt(
    encrypted: Buffer,
    passphrase: string,
    iv: Buffer,
    salt: Buffer,
    authTag: Buffer,
  ): Buffer {
    const key = scryptSync(passphrase, salt, 32);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }

  /**
   * Enforces backup retention limit by deleting oldest backups when count exceeds the limit.
   * Uses the user's configured retention setting (default: 5).
   * @param userId - The authenticated user's ID
   */
  private async enforceRetention(userId: string): Promise<void> {
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { backupRetention: true },
    });

    const maxBackups = settings?.backupRetention ?? 5;

    const backups = await this.prisma.backup.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });

    if (backups.length > maxBackups) {
      const toDelete = backups.slice(maxBackups);
      const idsToDelete = toDelete.map((b) => b.id);

      await this.prisma.backup.deleteMany({
        where: { id: { in: idsToDelete } },
      });

      await Promise.all(
        idsToDelete.map((id) => unlink(this.backupPath(id)).catch(() => undefined)),
      );
    }
  }

  private backupPath(backupId: string): string {
    return join(backupDirectory(), `${backupId}.enc`);
  }

  private async writeBackup(backupId: string, packed: Buffer): Promise<void> {
    await mkdir(backupDirectory(), { recursive: true });
    await writeFile(this.backupPath(backupId), packed, { mode: 0o600 });
  }

  private async writeBackupFromFile(backupId: string, sourcePath: string): Promise<void> {
    await mkdir(backupDirectory(), { recursive: true });
    await copyFile(sourcePath, this.backupPath(backupId), 0);
  }

  private isScheduleDue(
    schedule: 'DAILY' | 'WEEKLY' | 'MONTHLY' | null,
    lastRunAt: Date | null,
    now: Date,
  ): boolean {
    if (!schedule || !lastRunAt) return Boolean(schedule);
    const dueAt = new Date(lastRunAt);
    if (schedule === 'DAILY') dueAt.setUTCDate(dueAt.getUTCDate() + 1);
    if (schedule === 'WEEKLY') dueAt.setUTCDate(dueAt.getUTCDate() + 7);
    if (schedule === 'MONTHLY') dueAt.setUTCMonth(dueAt.getUTCMonth() + 1);
    return now >= dueAt;
  }

  private async scheduledBackupKey(userId: string): Promise<string> {
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { scheduledBackupKey: true },
    });
    if (!settings?.scheduledBackupKey) {
      throw new NotFoundException('Automatic backup key not found');
    }
    return this.encryption.decrypt(settings.scheduledBackupKey);
  }
}
