/**
 * Stateful Prisma-shaped adapter for Residence service behavior tests.
 *
 * This is deliberately not a database integration harness. It models the
 * small Prisma surface exercised by ResidencesService and keeps relational
 * state across calls, so a service mutation can be read back independently.
 * Each call creates a fresh isolated store; `reset` is available for tests
 * which need more than one scenario in the same fixture.
 */
type RecordValue = Record<string, unknown>;
type TestPolicyType = 'AUTO' | 'HOME' | 'RENTERS' | 'HEALTH' | 'LIFE' | 'DISABILITY' | 'UMBRELLA' | 'OTHER';

type StoredResidence = RecordValue & {
  id: string;
  userId: string;
  isActive: boolean;
  isPrimaryResidence: boolean;
};

export function residenceTestFixture() {
  const users: Array<{ id: string }> = [];
  const households: Array<{ id: string; ownerUserId: string }> = [];
  const members: Array<{ id: string; householdId: string; isActive: boolean; displayName: string }> = [];
  const accounts: Array<{ id: string; userId: string; type: 'REAL_ESTATE'; name: string }> = [];
  const profiles: Array<{ id: string; accountId: string; recordedValue: number; mortgageAccountId: string | null }> = [];
  const policies: Array<{ id: string; userId: string; type: TestPolicyType; isActive: boolean; provider: string; renewalDate: string | null }> = [];
  const assets: Array<{ id: string; userId: string; residenceId: string | null; name: string; type: string; installedAt: string | null; expectedLifespanYears: number | null; replacementCost: number | null; isActive: boolean }> = [];
  const maintenanceTasks: Array<{ id: string; userId: string; homeAssetId: string | null; name: string; dueDate: string | null; completedAt: string | null; estimatedCost: number | null; actualCost: number | null }> = [];
  const residences: StoredResidence[] = [];
  const residenceMembers: Array<{ residenceId: string; householdMemberId: string }> = [];

  const next = (prefix: string, values: unknown[]) => `${prefix}-${values.length + 1}`;
  const clear = <T>(values: T[]) => values.splice(0, values.length);
  const residenceById = (id: string) => residences.find((item) => item.id === id);

  const hydrate = (residence: StoredResidence) => ({
    ...residence,
    ownershipMembers: residenceMembers
      .filter((item) => item.residenceId === residence.id)
      .map((item) => ({ householdMember: members.find((member) => member.id === item.householdMemberId) })),
    realEstateProfile: (() => {
      const profile = profiles.find((item) => item.id === residence.realEstateProfileId);
      return profile ? { ...profile, account: accounts.find((account) => account.id === profile.accountId) ?? null } : null;
    })(),
    insurancePolicy: policies.find((policy) => policy.id === residence.insurancePolicyId) ?? null,
    homeAssets: assets
      .filter((asset) => asset.residenceId === residence.id)
      .map((asset) => ({ ...asset, tasks: maintenanceTasks.filter((task) => task.homeAssetId === asset.id && task.completedAt === null) })),
  });

  const matchesResidence = (residence: StoredResidence, where: RecordValue) =>
    (where.id === undefined || typeof where.id !== 'string' || residence.id === where.id) &&
    (where.userId === undefined || residence.userId === where.userId) &&
    (where.isActive === undefined || residence.isActive === where.isActive);

  const applyRelationshipData = (residence: StoredResidence, data: RecordValue) => {
    const ownership = data.ownershipMembers as { deleteMany?: RecordValue; create?: Array<{ householdMemberId: string }> } | undefined;
    if (ownership) {
      if (ownership.deleteMany !== undefined) {
        for (let index = residenceMembers.length - 1; index >= 0; index -= 1) {
          if (residenceMembers[index]?.residenceId === residence.id) residenceMembers.splice(index, 1);
        }
      }
      for (const relation of ownership.create ?? []) {
        residenceMembers.push({ residenceId: residence.id, householdMemberId: relation.householdMemberId });
      }
    }
    const homeAssets = data.homeAssets as { connect?: Array<{ id: string }>; set?: Array<{ id: string }> } | undefined;
    if (homeAssets?.connect) {
      for (const relation of homeAssets.connect) {
        const asset = assets.find((item) => item.id === relation.id);
        if (asset) asset.residenceId = residence.id;
      }
    }
    if (homeAssets?.set) {
      for (const asset of assets) {
        if (asset.residenceId === residence.id) asset.residenceId = null;
      }
      for (const relation of homeAssets.set) {
        const asset = assets.find((item) => item.id === relation.id);
        if (asset) asset.residenceId = residence.id;
      }
    }
  };

  const createResidence = (data: RecordValue) => {
    if (data.realEstateProfileId && residences.some((item) => item.realEstateProfileId === data.realEstateProfileId)) {
      throw new Error('Unique constraint failed on Residence.realEstateProfileId');
    }
    const row: StoredResidence = {
      id: next('residence', residences),
      userId: data.userId as string,
      isActive: true,
      isPrimaryResidence: false,
      ...data,
    } as StoredResidence;
    delete row.ownershipMembers;
    delete row.homeAssets;
    residences.push(row);
    applyRelationshipData(row, data);
    return row;
  };

  const prisma = {
    residence: {
      findMany: async ({ where }: { where: RecordValue }) => residences.filter((item) => matchesResidence(item, where)).map(hydrate),
      findFirst: async ({ where }: { where: RecordValue }) => {
        const found = residences.find((item) => matchesResidence(item, where));
        return found ? hydrate(found) : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: RecordValue }) => {
        const row = residenceById(where.id);
        if (!row) throw new Error('Residence not found');
        if (data.realEstateProfileId && residences.some((item) => item.id !== row.id && item.realEstateProfileId === data.realEstateProfileId)) {
          throw new Error('Unique constraint failed on Residence.realEstateProfileId');
        }
        Object.assign(row, data);
        applyRelationshipData(row, data);
        return hydrate(row);
      },
    },
    residenceMember: {
      findMany: async ({ where }: { where: { residenceId?: string } }) =>
        residenceMembers.filter((item) => where.residenceId === undefined || item.residenceId === where.residenceId),
    },
    householdMember: {
      findMany: async ({ where }: { where?: { id?: { in: string[] }; isActive?: boolean; household?: { ownerUserId: string } } }) =>
        members.filter((member) => {
          const ownerUserId = households.find((household) => household.id === member.householdId)?.ownerUserId;
          return (!where?.id?.in || where.id.in.includes(member.id)) &&
            (where?.isActive === undefined || member.isActive === where.isActive) &&
            (!where?.household?.ownerUserId || ownerUserId === where.household.ownerUserId);
        }),
    },
    realEstateProfile: {
      findFirst: async ({ where }: { where: { id: string; account?: { userId: string } } }) =>
        profiles.find((item) => item.id === where.id && (!where.account || accounts.find((account) => account.id === item.accountId)?.userId === where.account.userId)) ?? null,
    },
    insurancePolicy: {
      findFirst: async ({ where }: { where: { id: string; userId: string; isActive: boolean; type: 'HOME' | 'RENTERS' } }) =>
        policies.find((item) => item.id === where.id && item.userId === where.userId && item.isActive === where.isActive && item.type === where.type) ?? null,
    },
    homeAsset: {
      findMany: async ({ where }: { where: { id: { in: string[] }; userId: string } }) =>
        assets.filter((item) => where.id.in.includes(item.id) && item.userId === where.userId),
    },
    $transaction: async (callback: (tx: unknown) => unknown) => callback({
      residence: {
        updateMany: async ({ where, data }: { where: RecordValue; data: RecordValue }) => {
          const excludedId = (where.id as { not?: string } | undefined)?.not;
          const targets = residences.filter((item) => matchesResidence(item, where) && (!excludedId || item.id !== excludedId));
          targets.forEach((item) => Object.assign(item, data));
          return { count: targets.length };
        },
        create: async ({ data }: { data: RecordValue }) => hydrate(createResidence(data)),
        update: async ({ where, data }: { where: { id: string }; data: RecordValue }) => prisma.residence.update({ where, data }),
      },
    }),
  };

  return {
    prisma,
    users,
    households,
    members,
    accounts,
    profiles,
    policies,
    assets,
    maintenanceTasks,
    residences,
    residenceMembers,
    reset() {
      clear(users); clear(households); clear(members); clear(accounts); clear(profiles);
      clear(policies); clear(assets); clear(maintenanceTasks); clear(residences); clear(residenceMembers);
    },
    createTestUser() { const user = { id: next('user', users) }; users.push(user); return user; },
    createTestHousehold(ownerUserId: string) { const household = { id: next('household', households), ownerUserId }; households.push(household); return household; },
    createTestMember(householdId: string, isActive = true, displayName = 'Test Member') { const member = { id: next('member', members), householdId, isActive, displayName }; members.push(member); return member; },
    createTestResidence(userId: string, overrides: RecordValue = {}) { return createResidence({ userId, label: 'Test Home', type: 'HOUSE', tenure: 'OWNED', householdOwnershipScope: 'UNKNOWN', ...overrides }); },
    createTestRealEstateProfile(userId: string, overrides: Partial<{ recordedValue: number; mortgageAccountId: string | null; accountName: string }> = {}) {
      const account = { id: next('account', accounts), userId, type: 'REAL_ESTATE' as const, name: overrides.accountName ?? 'Real Estate Account' };
      accounts.push(account);
      const profile = { id: next('profile', profiles), accountId: account.id, recordedValue: overrides.recordedValue ?? 425000, mortgageAccountId: overrides.mortgageAccountId ?? null };
      profiles.push(profile);
      return { ...profile, account };
    },
    createTestPolicy(userId: string, type: TestPolicyType, overrides: Partial<{ isActive: boolean; provider: string; renewalDate: string | null }> = {}) {
      const policy = { id: next('policy', policies), userId, type, isActive: overrides.isActive ?? true, provider: overrides.provider ?? `${type} Provider`, renewalDate: overrides.renewalDate ?? null };
      policies.push(policy);
      return policy;
    },
    createTestHomePolicy(userId: string, overrides: Partial<{ isActive: boolean; provider: string; renewalDate: string | null }> = {}) { const policy = { id: next('policy', policies), userId, type: 'HOME' as const, isActive: overrides.isActive ?? true, provider: overrides.provider ?? 'Home Provider', renewalDate: overrides.renewalDate ?? null }; policies.push(policy); return policy; },
    createTestRentersPolicy(userId: string, overrides: Partial<{ isActive: boolean; provider: string; renewalDate: string | null }> = {}) { const policy = { id: next('policy', policies), userId, type: 'RENTERS' as const, isActive: overrides.isActive ?? true, provider: overrides.provider ?? 'Renters Provider', renewalDate: overrides.renewalDate ?? null }; policies.push(policy); return policy; },
    createTestHomeAsset(userId: string, overrides: Partial<{ residenceId: string | null; name: string; type: string; installedAt: string | null; expectedLifespanYears: number | null; replacementCost: number | null; isActive: boolean }> = {}) {
      const asset = { id: next('asset', assets), userId, residenceId: overrides.residenceId ?? null, name: overrides.name ?? 'Water Heater', type: overrides.type ?? 'APPLIANCE', installedAt: overrides.installedAt ?? '2020-01-15', expectedLifespanYears: overrides.expectedLifespanYears ?? 12, replacementCost: overrides.replacementCost ?? 1800, isActive: overrides.isActive ?? true };
      assets.push(asset);
      return asset;
    },
    createTestMaintenanceTask(userId: string, homeAssetId: string | null, overrides: Partial<{ name: string; dueDate: string | null; completedAt: string | null; estimatedCost: number | null; actualCost: number | null }> = {}) {
      const task = { id: next('task', maintenanceTasks), userId, homeAssetId, name: overrides.name ?? 'Flush tank', dueDate: overrides.dueDate ?? '2027-01-15', completedAt: overrides.completedAt ?? null, estimatedCost: overrides.estimatedCost ?? 125, actualCost: overrides.actualCost ?? null };
      maintenanceTasks.push(task);
      return task;
    },
    queryResidence(id: string) { const residence = residenceById(id); return residence ? hydrate(residence) : null; },
    queryResidenceMembers(residenceId: string) { return residenceMembers.filter((item) => item.residenceId === residenceId); },
    queryHomeAsset(id: string) { return assets.find((asset) => asset.id === id) ?? null; },
    queryMaintenanceTask(id: string) { return maintenanceTasks.find((task) => task.id === id) ?? null; },
  };
}
