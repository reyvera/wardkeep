import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { BackupService } from './backup.service';
import { EncryptionService } from '../common/services/encryption.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { RemoteBackupRecoveryClass } from '@prisma/client';

type BackupServiceInternals = {
  encrypt(
    data: Buffer,
    passphrase: string,
  ): {
    encrypted: Buffer;
    iv: Buffer;
    salt: Buffer;
    authTag: Buffer;
  };
  decrypt(encrypted: Buffer, passphrase: string, iv: Buffer, salt: Buffer, authTag: Buffer): Buffer;
  writeBackup(backupId: string, packed: Buffer): Promise<void>;
  enforceRetention(userId: string): Promise<void>;
};

function internals(service: BackupService): BackupServiceInternals {
  return service as unknown as BackupServiceInternals;
}

function createService(prisma: unknown): BackupService {
  return new BackupService(prisma as never, new EncryptionService());
}

describe('BackupService local storage', () => {
  const directories: string[] = [];

  afterEach(async () => {
    await Promise.all(
      directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
    );
    delete process.env['WARDKEEP_BACKUP_DIR'];
  });

  async function writeRestorePayload(payload: Record<string, unknown>, id: string) {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const writer = internals(createService({}));
    const encrypted = writer.encrypt(Buffer.from(JSON.stringify(payload)), 'residence passphrase');
    await writer.writeBackup(id, Buffer.concat([encrypted.salt, encrypted.iv, encrypted.authTag, encrypted.encrypted]));
  }

  function restorePrisma(id: string, memberIds: string[] = []) {
    const residenceCreate = vi.fn().mockResolvedValue({});
    const residenceMemberCreateMany = vi.fn().mockResolvedValue({ count: 0 });
    const homeAssetUpdate = vi.fn().mockResolvedValue({});
    let memberIndex = 0;
    const defaults = { deleteMany: vi.fn().mockResolvedValue({ count: 0 }), createMany: vi.fn().mockResolvedValue({ count: 0 }), create: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}), upsert: vi.fn().mockResolvedValue({ id: 'household-target' }), findFirst: vi.fn().mockResolvedValue(null) };
    const tx = new Proxy({
      residence: { ...defaults, create: residenceCreate },
      residenceMember: { ...defaults, createMany: residenceMemberCreateMany },
      homeAsset: { ...defaults, update: homeAssetUpdate },
      household: { ...defaults, upsert: vi.fn().mockResolvedValue({ id: 'household-target' }) },
      householdMember: { ...defaults, create: vi.fn().mockImplementation(async () => ({ id: memberIds[memberIndex++] ?? `member-target-${memberIndex}` })) },
    } as Record<string, unknown>, { get: (target, property) => target[property as string] ?? defaults });
    return {
      prisma: {
        backup: { findFirst: vi.fn().mockResolvedValue({ id, userId: 'household-1', isAutomated: false }) },
        $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
      },
      residenceCreate,
      residenceMemberCreateMany,
      homeAssetUpdate,
      tx,
    };
  }

  it('persists an encrypted payload for a new service instance', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const id = '22222222-2222-4222-8222-222222222222';
    const payload = Buffer.from('encrypted bytes');

    await internals(createService({})).writeBackup(id, payload);
    const stored = await readFile(join(directory, `${id}.enc`));

    expect(stored).toEqual(payload);
  });

  it('requires a passphrase before accepting a portable remote archive', async () => {
    await expect(
      createService({}).restoreRemoteArchive(
        'household-1',
        '/does-not-matter-before-passphrase-validation',
        RemoteBackupRecoveryClass.PORTABLE_MANUAL,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('includes readiness and household-protection records in a new encrypted backup', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const userId = 'household-1';
    const backupId = '11111111-1111-4111-8111-111111111111';
    const insurancePolicies = [{ id: 'policy-1', userId, provider: 'Wardkeep Mutual' }];
    const investmentHoldings = [{ id: 'holding-1', accountId: 'account-1', symbol: 'WK' }];
    const readinessSnapshots = [{ id: 'snapshot-1', userId, overall: 72 }];
    const advisorMemories = [
      { id: 'memory-1', userId, kind: 'USER_PREFERENCE', summary: 'Monthly review' },
    ];
    const dailyBriefs = [
      {
        id: 'brief-1',
        userId,
        briefingDate: new Date('2026-09-07'),
        content: { greeting: 'Good morning' },
      },
    ];
    const capabilitySettings = [{ id: 'capability-1', userId, capabilityId: 'insurance' }];
    const household = {
      displayName: 'The Morgan Household',
      householdMembers: [
        {
          id: 'member-source-alex',
          displayName: 'Alex Morgan',
          role: 'ADULT',
          contributesIncome: true,
          isFinanciallyResponsible: true,
          isActive: true,
          linkedUserId: userId,
        },
        {
          id: 'member-source-jamie',
          displayName: 'Jamie Morgan',
          role: 'ADULT',
          contributesIncome: false,
          isFinanciallyResponsible: true,
          isActive: true,
          linkedUserId: null,
        },
      ],
    };
    const vehicles = [
      {
        id: 'vehicle-source-crv',
        userId,
        make: 'Honda',
        model: 'CR-V',
        householdOwnershipScope: 'SHARED',
        debtProfileId: 'debt-source-1',
        insurancePolicyId: 'policy-1',
      },
    ];
    const debtProfiles = [{ id: 'debt-source-1', userId }];
    const collections: Record<string, unknown[]> = {
      incomeSource: [{ id: 'income', userId, householdMemberId: 'member-source-alex' }],
      account: [{ id: 'account', userId, ownershipMembers: [{ householdMemberId: 'member-source-jamie' }] }],
      recurringTransaction: [{ id: 'recurring', userId, responsibilityMembers: [{ householdMemberId: 'member-source-alex' }] }],
      householdObligation: [{ id: 'obligation', userId, responsibilityMembers: [{ householdMemberId: 'member-source-jamie' }] }],
      insurancePolicy: insurancePolicies.map((policy) => ({ ...policy,
        memberRelationships: [{ role: 'INSURED_PERSON', householdMemberId: 'member-source-jamie' }],
      })),
      investmentHolding: investmentHoldings,
      readinessSnapshot: readinessSnapshots,
      advisorMemory: advisorMemories,
      dailyBrief: dailyBriefs,
      capabilitySetting: capabilitySettings,
      vehicle: vehicles,
      debtProfile: debtProfiles.map((debt) => ({ ...debt,
        responsibilityMembers: [{ householdMemberId: 'member-source-alex' }],
      })),
    };
    const prisma = new Proxy(
      {
        backup: {
          create: vi.fn().mockResolvedValue({
            id: backupId,
            filename: 'backup.enc',
            size: BigInt(1),
            createdAt: new Date('2026-09-05T00:00:00.000Z'),
          }),
          findMany: vi.fn().mockResolvedValue([{ id: backupId }]),
          deleteMany: vi.fn(),
        },
        userSettings: { findUnique: vi.fn().mockResolvedValue(null) },
        household: { findUnique: vi.fn().mockResolvedValue(household) },
        vehicleMember: {
          findMany: vi.fn().mockResolvedValue([
            { vehicleId: 'vehicle-source-crv', householdMemberId: 'member-source-alex' },
            { vehicleId: 'vehicle-source-crv', householdMemberId: 'member-source-jamie' },
          ]),
        },
      } as Record<string, unknown>,
      {
        get(target, property) {
          if (property in target) return target[property as string];
          return { findMany: vi.fn().mockResolvedValue(collections[property as string] ?? []) };
        },
      },
    );

    await createService(prisma).createBackup(userId, 'correct passphrase');

    const packed = await readFile(join(directory, `${backupId}.enc`));
    const decrypted = internals(createService({})).decrypt(
      packed.subarray(64),
      'correct passphrase',
      packed.subarray(32, 48),
      packed.subarray(0, 32),
      packed.subarray(48, 64),
    );
    const payload = JSON.parse(decrypted.toString('utf-8'));

    expect(payload.incomeSources).toEqual([{ id: 'income', userId, memberRef: 'household-member-1' }]);
    const target = restorePrisma(backupId, ['restored-alex', 'restored-jamie']);
    await createService(target.prisma).restoreBackup(userId, backupId, 'correct passphrase');
    for (const [model, data] of [
      ['accountMember', { accountId: 'account', householdMemberId: 'restored-jamie' }],
      ['debtProfileMember', { debtProfileId: 'debt-source-1', householdMemberId: 'restored-alex' }],
      ['recurringTransactionMember', { recurringTransactionId: 'recurring', householdMemberId: 'restored-alex' }],
      ['householdObligationMember', { householdObligationId: 'obligation', householdMemberId: 'restored-jamie' }],
      ['insurancePolicyMember', { insurancePolicyId: 'policy-1', householdMemberId: 'restored-jamie', role: 'INSURED_PERSON' }],
      ['incomeSource', { id: 'income', userId, householdMemberId: 'restored-alex' }],
    ] as const) {
      expect(target.tx[model].createMany).toHaveBeenCalledWith({ data: [data] });
    }
    expect(payload.insurancePolicies).toEqual(insurancePolicies);
    expect(payload.investmentHoldings).toEqual(investmentHoldings);
    expect(payload.readinessSnapshots).toEqual(readinessSnapshots);
    expect(payload.advisorMemories).toEqual(advisorMemories);
    expect(payload.dailyBriefs).toEqual([
      { ...dailyBriefs[0], briefingDate: '2026-09-07T00:00:00.000Z' },
    ]);
    expect(payload.capabilitySettings).toEqual(capabilitySettings);
    expect(payload.household).toEqual({
      displayName: 'The Morgan Household',
      members: [
        {
          backupRef: 'household-member-1',
          displayName: 'Alex Morgan',
          role: 'ADULT',
          contributesIncome: true,
          isFinanciallyResponsible: true,
          isActive: true,
          linkedToOwner: true,
        },
        {
          backupRef: 'household-member-2',
          displayName: 'Jamie Morgan',
          role: 'ADULT',
          contributesIncome: false,
          isFinanciallyResponsible: true,
          isActive: true,
          linkedToOwner: false,
        },
      ],
    });
    expect(payload.vehicleRelationships).toEqual([
      {
        vehicleRef: 'vehicle-1',
        householdOwnershipScope: 'SHARED',
        memberRefs: ['household-member-1', 'household-member-2'],
        debtProfileRef: 'debt-1',
        insurancePolicyRef: 'insurance-policy-1',
      },
    ]);
  });

  it('rejects a replacement login with a different owner ID before modifying records', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    await writeRestorePayload({ ownerUserId: 'original-owner' }, id);
    const transaction = vi.fn();
    const service = createService({
      backup: { findFirst: async () => ({ id, userId: 'replacement-owner', isAutomated: false }) },
      $transaction: transaction,
    });
    await expect(service.restoreBackup('replacement-owner', id, 'residence passphrase'))
      .rejects.toThrow('original owner account ID');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('loads a persisted file during restore after a service restart', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const id = '33333333-3333-4333-8333-333333333333';
    const writer = internals(createService({}));
    const encrypted = writer.encrypt(Buffer.from('{"accounts":[]}'), 'correct passphrase');
    await writer.writeBackup(
      id,
      Buffer.concat([encrypted.salt, encrypted.iv, encrypted.authTag, encrypted.encrypted]),
    );
    const prisma = {
      backup: { findFirst: async () => ({ id, userId: 'household-1' }) },
      $transaction: async () => {
        throw new Error('restore must not run with an invalid passphrase');
      },
    };

    await expect(
      createService(prisma).restoreBackup('household-1', id, 'wrong passphrase'),
    ).rejects.toMatchObject({ message: 'Invalid passphrase' });
  });

  it('rejects another household’s backup before it reads or restores data', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const prisma = {
      backup: { findFirst },
      $transaction: vi.fn(),
    };

    await expect(
      createService(prisma).restoreBackup(
        'household-1',
        '99999999-9999-4999-8999-999999999999',
        'correct passphrase',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: '99999999-9999-4999-8999-999999999999', userId: 'household-1' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not expose another household’s archive for a remote copy', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const service = createService({ backup: { findFirst } });

    await expect(
      service.encryptedArchiveForRemote('household-1', '99999999-9999-4999-8999-999999999999'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: '99999999-9999-4999-8999-999999999999', userId: 'household-1' },
    });
  });

  it('restores an automatic backup of saved future cash-flow events without a passphrase', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const id = '66666666-6666-4666-8666-666666666666';
    const cashflowEvents = [
      {
        id: '77777777-7777-4777-8777-777777777777',
        userId: 'household-1',
        accountId: '88888888-8888-4888-8888-888888888888',
        date: '2026-09-20T12:00:00.000Z',
        amount: '1200.00',
        type: 'DEBIT',
        description: 'Roof repair deposit',
        isActive: false,
        completedAt: '2026-09-21T12:00:00.000Z',
      },
      {
        id: '99999999-9999-4999-8999-999999999999',
        userId: 'household-1',
        accountId: '88888888-8888-4888-8888-888888888888',
        date: '2026-10-01T12:00:00.000Z',
        amount: '90.00',
        type: 'DEBIT',
        description: 'Older backup event',
      },
    ];
    const insurancePolicies = [
      {
        id: '10000000-0000-4000-8000-000000000001',
        userId: 'household-1',
        type: 'HOME',
        provider: 'Wardkeep Mutual',
        premiumFrequency: 'ANNUAL',
        paymentArrangement: 'SEPARATE',
        isActive: true,
      },
    ];
    const capabilitySettings = [
      {
        id: '10000000-0000-4000-8000-000000000002',
        userId: 'household-1',
        capabilityId: 'emergency-preparedness',
        isEnabled: true,
      },
    ];
    const readinessSnapshots = [
      {
        id: '10000000-0000-4000-8000-000000000003',
        userId: 'household-1',
        overall: 72,
        protection: 70,
        provision: 75,
        preparation: 0,
        prosperity: 71,
        peace: 72,
        recordedAt: '2026-09-01T00:00:00.000Z',
        modelVersion: 2,
      },
    ];
    const readinessSignals = [
      {
        id: '10000000-0000-4000-8000-000000000004',
        userId: 'household-1',
        capabilityId: 'insurance',
        type: 'POSITIVE',
        magnitude: 2,
        pillar: 'PROTECTION',
        summary: 'Insurance information is recorded.',
        weight: '1.00',
        snapshotId: readinessSnapshots[0].id,
      },
    ];
    const scheduledBackupKey = 'deployment-protected-backup-key';
    const writer = internals(createService({}));
    const encrypted = writer.encrypt(
      Buffer.from(
        JSON.stringify({
          accounts: [],
          cashflowEvents,
          insurancePolicies,
          capabilitySettings,
          readinessSnapshots,
          readinessSignals,
        }),
      ),
      scheduledBackupKey,
    );
    await writer.writeBackup(
      id,
      Buffer.concat([encrypted.salt, encrypted.iv, encrypted.authTag, encrypted.encrypted]),
    );

    const deleteMany = vi.fn().mockResolvedValue({ count: 0 });
    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    const txMethods = { deleteMany, createMany, create: vi.fn() };
    const tx = new Proxy({} as Record<string, typeof txMethods>, {
      get: () => txMethods,
    });
    const prisma = {
      backup: {
        findFirst: vi.fn().mockResolvedValue({ id, userId: 'household-1', isAutomated: true }),
      },
      userSettings: {
        findUnique: vi.fn().mockResolvedValue({
          scheduledBackupKey: new EncryptionService().encrypt(scheduledBackupKey),
        }),
      },
      $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    };

    await expect(createService(prisma).restoreBackup('household-1', id)).resolves.toEqual({
      message: 'Backup restored successfully',
    });

    expect(tx.cashflowEvent.deleteMany).toHaveBeenCalledWith({ where: { userId: 'household-1' } });
    expect(tx.cashflowEvent.createMany).toHaveBeenCalledWith({ data: cashflowEvents });
    expect(tx.insurancePolicy.createMany).toHaveBeenCalledWith({ data: insurancePolicies });
    expect(tx.capabilitySetting.createMany).toHaveBeenCalledWith({ data: capabilitySettings });
    expect(tx.readinessSnapshot.createMany).toHaveBeenCalledWith({ data: readinessSnapshots });
    expect(tx.readinessSignal.createMany).toHaveBeenCalledWith({ data: readinessSignals });
    expect(tx.linkedBankAccount.deleteMany).toHaveBeenCalledWith({
      where: { connection: { userId: 'household-1' } },
    });
    expect(tx.bankConnection.deleteMany).toHaveBeenCalledWith({ where: { userId: 'household-1' } });
  });

  it('removes the encrypted file when retention expires a backup', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const expiredId = '44444444-4444-4444-8444-444444444444';
    const retainedId = '55555555-5555-4555-8555-555555555555';
    const prisma = {
      userSettings: { findUnique: async () => ({ backupRetention: 1 }) },
      backup: {
        findMany: async () => [{ id: retainedId }, { id: expiredId }],
        deleteMany: async () => ({ count: 1 }),
      },
    };
    const service = internals(createService(prisma));
    await service.writeBackup(expiredId, Buffer.from('expired'));

    await service.enforceRetention('household-1');

    await expect(readFile(join(directory, `${expiredId}.enc`))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('runs only schedules that are due, including calendar-month schedules', async () => {
    const prisma = {
      userSettings: {
        findMany: async () => [
          { userId: 'daily', backupSchedule: 'DAILY', scheduledBackupLastRunAt: null },
          {
            userId: 'weekly-not-due',
            backupSchedule: 'WEEKLY',
            scheduledBackupLastRunAt: new Date('2026-09-01T04:00:00.000Z'),
          },
          {
            userId: 'monthly',
            backupSchedule: 'MONTHLY',
            scheduledBackupLastRunAt: new Date('2026-08-03T04:00:00.000Z'),
          },
        ],
      },
    };
    const service = createService(prisma);
    const createScheduledBackup = vi
      .spyOn(service, 'createScheduledBackup')
      .mockResolvedValue({} as never);

    await expect(
      service.runDueScheduledBackups(new Date('2026-09-03T04:00:00.000Z')),
    ).resolves.toEqual({
      created: 2,
    });
    expect(createScheduledBackup).toHaveBeenCalledTimes(2);
    expect(createScheduledBackup).toHaveBeenCalledWith('daily');
    expect(createScheduledBackup).toHaveBeenCalledWith('monthly');
  });

  it('serializes Residence scalars and portable member/profile/policy/asset references', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wardkeep-backup-'));
    directories.push(directory);
    process.env['WARDKEEP_BACKUP_DIR'] = directory;
    const userId = 'household-1';
    const backupId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const residence = { id: 'res-source', userId, label: 'Primary Home', type: 'HOUSE', tenure: 'OWNED', isPrimaryResidence: true, isActive: true, householdOwnershipScope: 'SHARED', realEstateProfileId: 'profile-source', insurancePolicyId: 'policy-source' };
    const homeAssets = [{ id: 'asset-source-1', userId, residenceId: residence.id, name: 'Furnace', replacementCost: '6000' }, { id: 'asset-source-2', userId, residenceId: residence.id, name: 'Roof', replacementCost: '12000' }];
    const collections: Record<string, unknown[]> = { residence: [residence], residenceMember: [{ residenceId: residence.id, householdMemberId: 'member-source-1' }, { residenceId: residence.id, householdMemberId: 'member-source-2' }], realEstateProfile: [{ id: 'profile-source', accountId: 'account-source', recordedValue: '425000' }], insurancePolicy: [{ id: 'policy-source', userId, type: 'HOME', provider: 'Wardkeep Mutual' }], homeAsset: homeAssets };
    const prisma = new Proxy({
      backup: { create: vi.fn().mockResolvedValue({ id: backupId, filename: 'backup.enc', size: BigInt(1), createdAt: new Date() }), findMany: vi.fn().mockResolvedValue([]), deleteMany: vi.fn() },
      userSettings: { findUnique: vi.fn().mockResolvedValue(null) },
      household: { findUnique: vi.fn().mockResolvedValue({ displayName: 'Home', householdMembers: [{ id: 'member-source-1', displayName: 'A1' }, { id: 'member-source-2', displayName: 'A2' }] }) },
      vehicleMember: { findMany: vi.fn().mockResolvedValue([]) },
    } as Record<string, unknown>, { get: (target, property) => property in target ? target[property as string] : { findMany: vi.fn().mockResolvedValue(collections[property as string] ?? []) } });

    await createService(prisma).createBackup(userId, 'residence passphrase');
    const packed = await readFile(join(directory, `${backupId}.enc`));
    const payload = JSON.parse(internals(createService({})).decrypt(packed.subarray(64), 'residence passphrase', packed.subarray(32, 48), packed.subarray(0, 32), packed.subarray(48, 64)).toString('utf-8'));

    expect(payload.residences).toEqual([expect.objectContaining({ id: 'res-source', label: 'Primary Home', type: 'HOUSE', tenure: 'OWNED', isPrimaryResidence: true, isActive: true })]);
    expect(payload.residences[0]).not.toHaveProperty('realEstateProfileId');
    expect(payload.residences[0]).not.toHaveProperty('insurancePolicyId');
    expect(payload.residenceRelationships).toEqual([{ residenceRef: 'residence-1', householdOwnershipScope: 'SHARED', memberRefs: ['household-member-1', 'household-member-2'], realEstateProfileRef: 'real-estate-1', insurancePolicyRef: 'insurance-policy-1', homeAssetRefs: ['home-asset-1', 'home-asset-2'] }]);
    expect(payload.homeAssets).toEqual(homeAssets.map(({ residenceId: _residenceId, ...asset }) => asset));
    expect(payload.residenceRelationships[0]).not.toHaveProperty('recordedValue');
    expect(payload.residenceRelationships[0]).not.toHaveProperty('provider');

    const target = restorePrisma(backupId, ['member-target-a1', 'member-target-a2']);
    await createService(target.prisma).restoreBackup(userId, backupId, 'residence passphrase');

    expect(target.residenceCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ id: residence.id, label: 'Primary Home', type: 'HOUSE', tenure: 'OWNED', isPrimaryResidence: true, isActive: true, householdOwnershipScope: 'SHARED', realEstateProfileId: 'profile-source', insurancePolicyId: 'policy-source' }) });
    expect(target.residenceMemberCreateMany).toHaveBeenCalledWith({ data: [{ residenceId: residence.id, householdMemberId: 'member-target-a1' }, { residenceId: residence.id, householdMemberId: 'member-target-a2' }], skipDuplicates: true });
    expect(target.homeAssetUpdate).toHaveBeenCalledWith({ where: { id: 'asset-source-1' }, data: { residenceId: residence.id } });
    expect(target.homeAssetUpdate).toHaveBeenCalledWith({ where: { id: 'asset-source-2' }, data: { residenceId: residence.id } });
  });

  it('round-trips UNKNOWN and HOUSEHOLD residences without member rows', async () => {
    const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const residences = [
      { id: 'res-unknown', userId: 'household-1', label: 'Unknown', type: 'HOUSE', tenure: 'OWNED', isPrimaryResidence: true, isActive: true },
      { id: 'res-household', userId: 'household-1', label: 'Household', type: 'CONDO', tenure: 'RENTED', isPrimaryResidence: false, isActive: false },
    ];
    await writeRestorePayload({ residences, residenceRelationships: [{ residenceRef: 'residence-1', householdOwnershipScope: 'UNKNOWN', memberRefs: [], realEstateProfileRef: null, insurancePolicyRef: null, homeAssetRefs: [] }, { residenceRef: 'residence-2', householdOwnershipScope: 'HOUSEHOLD', memberRefs: [], realEstateProfileRef: null, insurancePolicyRef: null, homeAssetRefs: [] }] }, id);
    const target = restorePrisma(id);

    await createService(target.prisma).restoreBackup('household-1', id, 'residence passphrase');

    expect(target.residenceCreate).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({ ...residences[0], householdOwnershipScope: 'UNKNOWN', realEstateProfileId: null, insurancePolicyId: null }) });
    expect(target.residenceCreate).toHaveBeenNthCalledWith(2, { data: expect.objectContaining({ ...residences[1], householdOwnershipScope: 'HOUSEHOLD', realEstateProfileId: null, insurancePolicyId: null }) });
    expect(target.residenceMemberCreateMany).not.toHaveBeenCalled();
  });

  it('remaps MEMBER and SHARED ownership through restored household-member IDs', async () => {
    const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const residences = [{ id: 'res-member', userId: 'household-1', label: 'Member', type: 'HOUSE', tenure: 'OWNED' }, { id: 'res-shared', userId: 'household-1', label: 'Shared', type: 'CONDO', tenure: 'RENTED' }];
    await writeRestorePayload({ household: { displayName: 'Home', members: [{ backupRef: 'household-member-1', displayName: 'A1' }, { backupRef: 'household-member-2', displayName: 'A2' }] }, residences, residenceRelationships: [{ residenceRef: 'residence-1', householdOwnershipScope: 'MEMBER', memberRefs: ['household-member-1'] }, { residenceRef: 'residence-2', householdOwnershipScope: 'SHARED', memberRefs: ['household-member-1', 'household-member-2'] }] }, id);
    const target = restorePrisma(id, ['member-target-a1', 'member-target-a2']);

    await createService(target.prisma).restoreBackup('household-1', id, 'residence passphrase');

    expect(target.residenceCreate).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({ householdOwnershipScope: 'MEMBER' }) });
    expect(target.residenceMemberCreateMany).toHaveBeenNthCalledWith(1, { data: [{ residenceId: 'res-member', householdMemberId: 'member-target-a1' }], skipDuplicates: true });
    expect(target.residenceCreate).toHaveBeenNthCalledWith(2, { data: expect.objectContaining({ householdOwnershipScope: 'SHARED' }) });
    expect(target.residenceMemberCreateMany).toHaveBeenNthCalledWith(2, { data: [{ residenceId: 'res-shared', householdMemberId: 'member-target-a1' }, { residenceId: 'res-shared', householdMemberId: 'member-target-a2' }], skipDuplicates: true });
  });

  it('restores profile, policy, and assets through relationship refs while preserving asset facts and tasks', async () => {
    const id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const profile = { id: 'profile-restored', accountId: 'account-1', recordedValue: '425000' };
    const policy = { id: 'policy-restored', userId: 'household-1', type: 'HOME', provider: 'Wardkeep Mutual' };
    const asset = { id: 'asset-restored', userId: 'household-1', name: 'Heat Pump', replacementCost: '9200' };
    const task = { id: 'task-restored', userId: 'household-1', homeAssetId: asset.id, name: 'Annual service', dueDate: '2027-03-10' };
    await writeRestorePayload({ residences: [{ id: 'res-restored', userId: 'household-1', label: 'Linked', type: 'HOUSE', tenure: 'OWNED' }], realEstateProfiles: [profile], insurancePolicies: [policy], homeAssets: [asset], homeMaintenanceTasks: [task], residenceRelationships: [{ residenceRef: 'residence-1', householdOwnershipScope: 'UNKNOWN', memberRefs: [], realEstateProfileRef: 'real-estate-1', insurancePolicyRef: 'insurance-policy-1', homeAssetRefs: ['home-asset-1'] }] }, id);
    const target = restorePrisma(id);

    await createService(target.prisma).restoreBackup('household-1', id, 'residence passphrase');

    expect(target.residenceCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ realEstateProfileId: profile.id, insurancePolicyId: policy.id }) });
    expect(target.tx.homeAsset.createMany).toHaveBeenCalledWith({ data: [asset] });
    expect(target.tx.homeMaintenanceTask.createMany).toHaveBeenCalledWith({ data: [task] });
    expect(target.homeAssetUpdate).toHaveBeenCalledWith({ where: { id: asset.id }, data: { residenceId: 'res-restored' } });
  });

  it('safely degrades unresolved MEMBER/SHARED and optional relationship refs without dropping residences', async () => {
    const id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    await writeRestorePayload({ household: { displayName: 'Home', members: [{ backupRef: 'household-member-1', displayName: 'A1' }] }, residences: [{ id: 'res-member', userId: 'household-1', label: 'Missing Member', type: 'HOUSE', tenure: 'OWNED' }, { id: 'res-shared', userId: 'household-1', label: 'Partial Shared', type: 'CONDO', tenure: 'RENTED' }], residenceRelationships: [{ residenceRef: 'residence-1', householdOwnershipScope: 'MEMBER', memberRefs: ['missing-member'], realEstateProfileRef: 'missing-profile', insurancePolicyRef: 'missing-policy', homeAssetRefs: ['missing-asset'] }, { residenceRef: 'residence-2', householdOwnershipScope: 'SHARED', memberRefs: ['household-member-1', 'missing-member'], realEstateProfileRef: null, insurancePolicyRef: null, homeAssetRefs: [] }] }, id);
    const target = restorePrisma(id, ['member-target-a1']);

    await createService(target.prisma).restoreBackup('household-1', id, 'residence passphrase');

    expect(target.residenceCreate).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({ label: 'Missing Member', householdOwnershipScope: 'UNKNOWN', realEstateProfileId: null, insurancePolicyId: null }) });
    expect(target.residenceCreate).toHaveBeenNthCalledWith(2, { data: expect.objectContaining({ label: 'Partial Shared', householdOwnershipScope: 'UNKNOWN' }) });
    expect(target.residenceMemberCreateMany).not.toHaveBeenCalled();
    expect(target.homeAssetUpdate).not.toHaveBeenCalled();
  });

  it('accepts a legacy backup without Residence payload and does not infer residences', async () => {
    const id = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    const legacy = { accounts: [{ id: 'account-1', userId: 'household-1', name: 'Home Account' }], realEstateProfiles: [{ id: 'profile-1', accountId: 'account-1', recordedValue: '425000' }], debtProfiles: [{ id: 'debt-1', userId: 'household-1' }], insurancePolicies: [{ id: 'policy-1', userId: 'household-1', type: 'HOME', provider: 'Wardkeep Mutual' }], homeAssets: [{ id: 'asset-1', userId: 'household-1', name: 'Furnace' }], homeMaintenanceTasks: [{ id: 'task-1', userId: 'household-1', homeAssetId: 'asset-1', name: 'Service' }], plannedExpenses: [{ id: 'expense-1', userId: 'household-1', name: 'Repair reserve' }], household: { displayName: 'Home', members: [{ backupRef: 'household-member-1', displayName: 'A1' }] } };
    await writeRestorePayload(legacy, id);
    const target = restorePrisma(id, ['member-target-a1']);

    await expect(createService(target.prisma).restoreBackup('household-1', id, 'residence passphrase')).resolves.toEqual({ message: 'Backup restored successfully' });

    expect(target.residenceCreate).not.toHaveBeenCalled();
    expect(target.tx.account.createMany).toHaveBeenCalledWith({ data: legacy.accounts });
    expect(target.tx.realEstateProfile.createMany).toHaveBeenCalledWith({ data: legacy.realEstateProfiles });
    expect(target.tx.debtProfile.createMany).toHaveBeenCalledWith({ data: legacy.debtProfiles });
    expect(target.tx.insurancePolicy.createMany).toHaveBeenCalledWith({ data: legacy.insurancePolicies });
    expect(target.tx.homeAsset.createMany).toHaveBeenCalledWith({ data: legacy.homeAssets });
    expect(target.tx.homeMaintenanceTask.createMany).toHaveBeenCalledWith({ data: legacy.homeMaintenanceTasks });
    expect(target.tx.plannedExpense.createMany).toHaveBeenCalledWith({ data: legacy.plannedExpenses });
  });
});
