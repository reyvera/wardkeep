import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { ResidencesService } from './residences.service';
import { residenceTestFixture } from './residences.test-fixture';

describe('Residence stateful persistence smoke', () => {
  it('creates through the service and reads independent stored state', async () => {
    const fixture = residenceTestFixture();
    const service = new ResidencesService(fixture.prisma as never);
    const user = fixture.createTestUser();
    const created = await service.create(user.id, { label: 'Test Home', type: 'HOUSE', tenure: 'OWNED', isPrimaryResidence: false, householdOwnershipScope: 'UNKNOWN' });
    const stored = await fixture.prisma.residence.findFirst({ where: { id: created.id as string, userId: user.id } });
    expect(stored).toMatchObject({ label: 'Test Home', tenure: 'OWNED', isActive: true, isPrimaryResidence: false, householdOwnershipScope: 'UNKNOWN' });
  });
});

type ResidenceCreateInput = Parameters<ResidencesService['create']>[1];
const residenceInput = (label: string, overrides: Partial<ResidenceCreateInput> = {}): ResidenceCreateInput => ({
  label,
  type: 'HOUSE',
  tenure: 'OWNED',
  isPrimaryResidence: false,
  householdOwnershipScope: 'UNKNOWN',
  ...overrides,
});

describe('ResidencesService stateful CRUD behavior', () => {
  it('persists OWNED, RENTED, and OTHER residences without optional relationships', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);

    const owned = await subject.create(user.id, residenceInput('Primary Home'));
    const rented = await subject.create(user.id, residenceInput('Rental Home', { tenure: 'RENTED', type: 'CONDO' }));
    const other = await subject.create(user.id, residenceInput('Other Home', { tenure: 'OTHER', type: 'OTHER' }));

    expect(fixture.queryResidence(owned.id)).toMatchObject({ label: 'Primary Home', tenure: 'OWNED', type: 'HOUSE', isActive: true, isPrimaryResidence: false, householdOwnershipScope: 'UNKNOWN', realEstateProfile: null, insurancePolicy: null, homeAssets: [] });
    expect(fixture.queryResidence(rented.id)).toMatchObject({ tenure: 'RENTED', type: 'CONDO' });
    expect(fixture.queryResidence(other.id)).toMatchObject({ tenure: 'OTHER', type: 'OTHER' });
  });

  it('persists a primary residence on creation', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const created = await new ResidencesService(fixture.prisma as never).create(user.id, residenceInput('Primary Home', { isPrimaryResidence: true }));

    expect(fixture.queryResidence(created.id)).toMatchObject({ isPrimaryResidence: true, isActive: true });
  });

  it('lists only the current user residences and gets the requested record', async () => {
    const fixture = residenceTestFixture();
    const userA = fixture.createTestUser();
    const userB = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const first = await subject.create(userA.id, residenceInput('A1'));
    const second = await subject.create(userA.id, residenceInput('A2', { type: 'TOWNHOME' }));
    await subject.create(userB.id, residenceInput('B1'));

    expect((await subject.list(userA.id)).map((residence) => residence.id)).toEqual(expect.arrayContaining([first.id, second.id]));
    expect((await subject.list(userA.id)).map((residence) => residence.label)).not.toContain('B1');
    await expect(subject.get(userA.id, first.id)).resolves.toMatchObject({ id: first.id, label: 'A1', tenure: 'OWNED', type: 'HOUSE', isActive: true });
  });

  it('returns an empty list for a user with no residences', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();

    await expect(new ResidencesService(fixture.prisma as never).list(user.id)).resolves.toEqual([]);
  });

  it('persists a label-only update without changing unrelated values', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const created = await subject.create(user.id, residenceInput('Before', { type: 'CONDO', isPrimaryResidence: false }));

    await subject.update(user.id, created.id, { label: 'After' });

    expect(fixture.queryResidence(created.id)).toMatchObject({ label: 'After', type: 'CONDO', tenure: 'OWNED', isPrimaryResidence: false, isActive: true });
  });

  it('persists type-only and tenure-only updates independently', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const created = await subject.create(user.id, residenceInput('Home'));

    await subject.update(user.id, created.id, { type: 'MOBILE_HOME' });
    expect(fixture.queryResidence(created.id)).toMatchObject({ type: 'MOBILE_HOME', tenure: 'OWNED', label: 'Home' });
    await subject.update(user.id, created.id, { tenure: 'OTHER' });
    expect(fixture.queryResidence(created.id)).toMatchObject({ type: 'MOBILE_HOME', tenure: 'OTHER', label: 'Home' });
  });

  it('preserves an optional real-estate relationship during an unrelated patch', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const created = await subject.create(user.id, residenceInput('Home', { realEstateProfileId: profile.id }));

    await subject.update(user.id, created.id, { label: 'Renamed Home' });

    expect(fixture.queryResidence(created.id)).toMatchObject({ label: 'Renamed Home', realEstateProfileId: profile.id, realEstateProfile: { id: profile.id } });
  });

  it('soft-deactivates a residence and retains it in the current list contract', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const created = await subject.create(user.id, residenceInput('Home'));

    await subject.remove(user.id, created.id);

    expect(fixture.queryResidence(created.id)).toMatchObject({ isActive: false, isPrimaryResidence: false });
    expect((await subject.list(user.id)).map((residence) => residence.id)).toContain(created.id);
  });
});

describe('ResidencesService stateful real-estate profile relationships', () => {
  it('links a same-user profile on update and exposes its account context on a normal read', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id, { recordedValue: 425000, mortgageAccountId: 'mortgage-1', accountName: 'Maple Street' });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Maple Home'));

    await subject.update(user.id, residence.id, { realEstateProfileId: profile.id });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ realEstateProfileId: profile.id });
    await expect(subject.get(user.id, residence.id)).resolves.toMatchObject({
      realEstateProfileId: profile.id,
      realEstateProfile: { id: profile.id, accountId: profile.accountId, recordedValue: 425000, mortgageAccountId: 'mortgage-1', account: { id: profile.account.id, userId: user.id, name: 'Maple Street' } },
    });
  });

  it('persists a valid same-user profile supplied on the create path', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id);
    const subject = new ResidencesService(fixture.prisma as never);

    const created = await subject.create(user.id, residenceInput('Created Linked Home', { realEstateProfileId: profile.id }));

    expect(fixture.queryResidence(created.id)).toMatchObject({ realEstateProfileId: profile.id, realEstateProfile: { id: profile.id, account: { userId: user.id } } });
    await expect(subject.list(user.id)).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ id: created.id, realEstateProfileId: profile.id, realEstateProfile: expect.objectContaining({ id: profile.id }) })]));
  });

  it('clears a profile relationship without changing unrelated residence fields', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Stable Home', { type: 'CONDO', realEstateProfileId: profile.id }));

    await subject.update(user.id, residence.id, { realEstateProfileId: null });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Stable Home', type: 'CONDO', tenure: 'OWNED', isActive: true, realEstateProfileId: null, realEstateProfile: null });
  });

  it('preserves a linked profile during a label-only PATCH', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Before', { realEstateProfileId: profile.id }));

    await subject.update(user.id, residence.id, { label: 'After' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'After', realEstateProfileId: profile.id, realEstateProfile: { id: profile.id } });
  });

  it('rejects a cross-user profile without partially changing the residence', async () => {
    const fixture = residenceTestFixture();
    const userA = fixture.createTestUser();
    const userB = fixture.createTestUser();
    const foreignProfile = fixture.createTestRealEstateProfile(userB.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(userA.id, residenceInput('Unchanged Home'));

    await expect(subject.update(userA.id, residence.id, { label: 'Should Not Persist', householdOwnershipScope: 'HOUSEHOLD', realEstateProfileId: foreignProfile.id })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Unchanged Home', householdOwnershipScope: 'UNKNOWN', realEstateProfileId: null, realEstateProfile: null });
  });

  it('rejects linking one profile to a second active residence and retains both persisted links', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const first = await subject.create(user.id, residenceInput('First Home', { realEstateProfileId: profile.id }));
    const second = await subject.create(user.id, residenceInput('Second Home'));

    await expect(subject.update(user.id, second.id, { label: 'Should Not Persist', realEstateProfileId: profile.id })).rejects.toThrow('Unique constraint');

    expect(fixture.queryResidence(first.id)).toMatchObject({ realEstateProfileId: profile.id });
    expect(fixture.queryResidence(second.id)).toMatchObject({ label: 'Second Home', realEstateProfileId: null });
  });

  it('allows OWNED and RENTED residences to remain incrementally enriched without a profile', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);

    const owned = await subject.create(user.id, residenceInput('Owned Without Profile', { realEstateProfileId: null }));
    const rented = await subject.create(user.id, residenceInput('Rented Without Profile', { tenure: 'RENTED', realEstateProfileId: null }));

    expect(fixture.queryResidence(owned.id)).toMatchObject({ tenure: 'OWNED', realEstateProfileId: null });
    expect(fixture.queryResidence(rented.id)).toMatchObject({ tenure: 'RENTED', realEstateProfileId: null });
  });

  it('allows a RENTED residence to link a same-user profile under the current service contract', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id);
    const subject = new ResidencesService(fixture.prisma as never);

    const rented = await subject.create(user.id, residenceInput('Rented With Profile', { tenure: 'RENTED', realEstateProfileId: profile.id }));

    expect(fixture.queryResidence(rented.id)).toMatchObject({ tenure: 'RENTED', realEstateProfileId: profile.id, realEstateProfile: { id: profile.id } });
  });

  it('keeps financial facts on the linked profile rather than duplicating them on Residence', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(user.id, { recordedValue: 425000, mortgageAccountId: 'mortgage-1' });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Source of Truth', { realEstateProfileId: profile.id }));

    const storedResidence = fixture.residences.find((item) => item.id === residence.id)!;
    expect(storedResidence).toMatchObject({ realEstateProfileId: profile.id });
    expect(storedResidence).not.toHaveProperty('recordedValue');
    expect(storedResidence).not.toHaveProperty('propertyValue');
    expect(storedResidence).not.toHaveProperty('equity');
    expect(storedResidence).not.toHaveProperty('mortgageBalance');
  });

  it('rejects a different user updating the residence before any profile mutation occurs', async () => {
    const fixture = residenceTestFixture();
    const userA = fixture.createTestUser();
    const userB = fixture.createTestUser();
    const profile = fixture.createTestRealEstateProfile(userA.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(userA.id, residenceInput('A Home'));

    await expect(subject.update(userB.id, residence.id, { label: 'Should Not Persist', realEstateProfileId: profile.id })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'A Home', realEstateProfileId: null });
  });
});

describe('ResidencesService stateful insurance-policy relationships', () => {
  it('links an active same-user HOME policy to an OWNED residence and returns policy context', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const policy = fixture.createTestHomePolicy(user.id, { provider: 'Harbor Mutual', renewalDate: '2027-06-01' });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Owned Home'));

    await subject.update(user.id, residence.id, { insurancePolicyId: policy.id });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ insurancePolicyId: policy.id });
    await expect(subject.get(user.id, residence.id)).resolves.toMatchObject({
      insurancePolicyId: policy.id,
      insurancePolicy: { id: policy.id, provider: 'Harbor Mutual', type: 'HOME', renewalDate: '2027-06-01' },
    });
  });

  it('links an active same-user RENTERS policy to a RENTED residence', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const policy = fixture.createTestRentersPolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Rented Home', { tenure: 'RENTED' }));

    await subject.update(user.id, residence.id, { insurancePolicyId: policy.id });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ tenure: 'RENTED', insurancePolicyId: policy.id, insurancePolicy: { id: policy.id, type: 'RENTERS' } });
  });

  it('accepts compatible policies supplied on both OWNED and RENTED create paths', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const home = fixture.createTestHomePolicy(user.id);
    const renters = fixture.createTestRentersPolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);

    const owned = await subject.create(user.id, residenceInput('Owned Created', { insurancePolicyId: home.id }));
    const rented = await subject.create(user.id, residenceInput('Rented Created', { tenure: 'RENTED', insurancePolicyId: renters.id }));

    expect(fixture.queryResidence(owned.id)).toMatchObject({ tenure: 'OWNED', insurancePolicyId: home.id });
    expect(fixture.queryResidence(rented.id)).toMatchObject({ tenure: 'RENTED', insurancePolicyId: renters.id });
  });

  it('clears a policy relationship without changing unrelated residence state', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const policy = fixture.createTestHomePolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Stable Home', { type: 'CONDO', insurancePolicyId: policy.id }));

    await subject.update(user.id, residence.id, { insurancePolicyId: null });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Stable Home', type: 'CONDO', tenure: 'OWNED', isActive: true, insurancePolicyId: null, insurancePolicy: null });
  });

  it('preserves a linked policy during an unrelated label-only PATCH', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const policy = fixture.createTestHomePolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Before', { insurancePolicyId: policy.id }));

    await subject.update(user.id, residence.id, { label: 'After' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'After', insurancePolicyId: policy.id, insurancePolicy: { id: policy.id } });
  });

  it('uses persisted tenure for policy-only PATCHes on both RENTED and OWNED residences', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const renters = fixture.createTestRentersPolicy(user.id);
    const home = fixture.createTestHomePolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const rented = await subject.create(user.id, residenceInput('Rented', { tenure: 'RENTED' }));
    const owned = await subject.create(user.id, residenceInput('Owned'));

    await subject.update(user.id, rented.id, { insurancePolicyId: renters.id });
    await subject.update(user.id, owned.id, { insurancePolicyId: home.id });

    expect(fixture.queryResidence(rented.id)).toMatchObject({ tenure: 'RENTED', insurancePolicyId: renters.id });
    expect(fixture.queryResidence(owned.id)).toMatchObject({ tenure: 'OWNED', insurancePolicyId: home.id });
  });

  it('accepts simultaneous compatible tenure and policy changes in either direction', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const home = fixture.createTestHomePolicy(user.id);
    const renters = fixture.createTestRentersPolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const rented = await subject.create(user.id, residenceInput('Rented', { tenure: 'RENTED' }));
    const owned = await subject.create(user.id, residenceInput('Owned'));

    await subject.update(user.id, rented.id, { tenure: 'OWNED', insurancePolicyId: home.id });
    await subject.update(user.id, owned.id, { tenure: 'RENTED', insurancePolicyId: renters.id });

    expect(fixture.queryResidence(rented.id)).toMatchObject({ tenure: 'OWNED', insurancePolicyId: home.id, insurancePolicy: { type: 'HOME' } });
    expect(fixture.queryResidence(owned.id)).toMatchObject({ tenure: 'RENTED', insurancePolicyId: renters.id, insurancePolicy: { type: 'RENTERS' } });
  });

  it('rejects incompatible HOME and RENTERS policy links without mutating persisted state', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const home = fixture.createTestHomePolicy(user.id);
    const renters = fixture.createTestRentersPolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const owned = await subject.create(user.id, residenceInput('Owned'));
    const rented = await subject.create(user.id, residenceInput('Rented', { tenure: 'RENTED' }));

    await expect(subject.update(user.id, owned.id, { label: 'Should Not Persist', insurancePolicyId: renters.id })).rejects.toBeInstanceOf(NotFoundException);
    await expect(subject.update(user.id, rented.id, { label: 'Should Not Persist', insurancePolicyId: home.id })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(owned.id)).toMatchObject({ label: 'Owned', tenure: 'OWNED', insurancePolicyId: null });
    expect(fixture.queryResidence(rented.id)).toMatchObject({ label: 'Rented', tenure: 'RENTED', insurancePolicyId: null });
  });

  it('rejects a cross-user policy without changing the policy, label, or ownership members', async () => {
    const fixture = residenceTestFixture();
    const userA = fixture.createTestUser();
    const userB = fixture.createTestUser();
    const household = fixture.createTestHousehold(userA.id);
    const member = fixture.createTestMember(household.id);
    const foreignPolicy = fixture.createTestHomePolicy(userB.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(userA.id, residenceInput('Protected Home', { householdOwnershipScope: 'MEMBER', householdMemberIds: [member.id] }));

    await expect(subject.update(userA.id, residence.id, { label: 'Should Not Persist', householdOwnershipScope: 'UNKNOWN', insurancePolicyId: foreignPolicy.id })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Protected Home', householdOwnershipScope: 'MEMBER', insurancePolicyId: null });
    expect(fixture.queryResidenceMembers(residence.id).map((item) => item.householdMemberId)).toEqual([member.id]);
  });

  it('rejects an inactive compatible policy without changing persisted relationship state', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const inactive = fixture.createTestHomePolicy(user.id, { isActive: false });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Active State Home'));

    await expect(subject.update(user.id, residence.id, { label: 'Should Not Persist', insurancePolicyId: inactive.id })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Active State Home', tenure: 'OWNED', insurancePolicyId: null });
  });

  it('rejects unrelated policy types because Residence links are scoped to HOME or RENTERS', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const auto = fixture.createTestPolicy(user.id, 'AUTO');
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Scoped Home'));

    await expect(subject.update(user.id, residence.id, { insurancePolicyId: auto.id })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ insurancePolicyId: null, insurancePolicy: null });
  });

  it('represents an omitted policy as an unknown, unrecorded relationship rather than coverage status', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);

    const residence = await subject.create(user.id, residenceInput('No Recorded Policy', { insurancePolicyId: null }));

    expect(fixture.queryResidence(residence.id)).toMatchObject({ insurancePolicyId: null, insurancePolicy: null });
  });

  it('preserves an existing policy when tenure changes without a policy field under the current service contract', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const home = fixture.createTestHomePolicy(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Changing Tenure', { insurancePolicyId: home.id }));

    await subject.update(user.id, residence.id, { tenure: 'RENTED' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ tenure: 'RENTED', insurancePolicyId: home.id, insurancePolicy: { id: home.id, type: 'HOME' } });
  });
});

describe('ResidencesService stateful home-asset relationships', () => {
  const linkedAssetIds = (fixture: ReturnType<typeof residenceTestFixture>, residenceId: string) =>
    fixture.assets.filter((asset) => asset.residenceId === residenceId).map((asset) => asset.id).sort();

  it('links a same-user asset through its persisted residenceId and exposes asset context on a normal read', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const asset = fixture.createTestHomeAsset(user.id, { name: 'Main Water Heater', type: 'WATER_HEATER', replacementCost: 2400, expectedLifespanYears: 14 });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Asset Home'));

    await subject.update(user.id, residence.id, { homeAssetIds: [asset.id] });

    expect(fixture.queryHomeAsset(asset.id)).toMatchObject({ residenceId: residence.id });
    await expect(subject.get(user.id, residence.id)).resolves.toMatchObject({
      homeAssets: [expect.objectContaining({ id: asset.id, name: 'Main Water Heater', type: 'WATER_HEATER', replacementCost: 2400, expectedLifespanYears: 14 })],
    });
  });

  it('associates an existing same-user asset through the Residence create path', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const asset = fixture.createTestHomeAsset(user.id);
    const subject = new ResidencesService(fixture.prisma as never);

    const residence = await subject.create(user.id, residenceInput('Created Asset Home', { homeAssetIds: [asset.id] }));

    expect(fixture.queryHomeAsset(asset.id)).toMatchObject({ residenceId: residence.id });
    expect(fixture.queryResidence(residence.id)?.homeAssets).toEqual([expect.objectContaining({ id: asset.id })]);
  });

  it('associates multiple same-user assets to one residence', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const a1 = fixture.createTestHomeAsset(user.id, { name: 'Furnace' });
    const a2 = fixture.createTestHomeAsset(user.id, { name: 'Roof' });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Multi Asset Home'));

    await subject.update(user.id, residence.id, { homeAssetIds: [a1.id, a2.id] });

    expect(fixture.queryHomeAsset(a1.id)).toMatchObject({ residenceId: residence.id });
    expect(fixture.queryHomeAsset(a2.id)).toMatchObject({ residenceId: residence.id });
    expect(linkedAssetIds(fixture, residence.id)).toEqual([a1.id, a2.id].sort());
  });

  it('clears all asset residence links when the supported replacement set is empty', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const asset = fixture.createTestHomeAsset(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Unlink Asset Home', { homeAssetIds: [asset.id] }));

    await subject.update(user.id, residence.id, { homeAssetIds: [] });

    expect(fixture.queryHomeAsset(asset.id)).toMatchObject({ residenceId: null });
    expect(linkedAssetIds(fixture, residence.id)).toEqual([]);
  });

  it('replaces the asset set by unlinking removed assets and retaining requested ones', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const a1 = fixture.createTestHomeAsset(user.id);
    const a2 = fixture.createTestHomeAsset(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Replacement Home', { homeAssetIds: [a1.id, a2.id] }));

    await subject.update(user.id, residence.id, { homeAssetIds: [a2.id] });

    expect(fixture.queryHomeAsset(a1.id)).toMatchObject({ residenceId: null });
    expect(fixture.queryHomeAsset(a2.id)).toMatchObject({ residenceId: residence.id });
    expect(linkedAssetIds(fixture, residence.id)).toEqual([a2.id]);
  });

  it('rejects a cross-user asset without mutating residence, valid links, profile, policy, or ownership', async () => {
    const fixture = residenceTestFixture();
    const userA = fixture.createTestUser();
    const userB = fixture.createTestUser();
    const household = fixture.createTestHousehold(userA.id);
    const member = fixture.createTestMember(household.id);
    const profile = fixture.createTestRealEstateProfile(userA.id);
    const policy = fixture.createTestHomePolicy(userA.id);
    const validAsset = fixture.createTestHomeAsset(userA.id);
    const foreignAsset = fixture.createTestHomeAsset(userB.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(userA.id, residenceInput('Protected Asset Home', { realEstateProfileId: profile.id, insurancePolicyId: policy.id, householdOwnershipScope: 'MEMBER', householdMemberIds: [member.id], homeAssetIds: [validAsset.id] }));

    await expect(subject.update(userA.id, residence.id, { label: 'Should Not Persist', householdOwnershipScope: 'UNKNOWN', homeAssetIds: [foreignAsset.id] })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Protected Asset Home', householdOwnershipScope: 'MEMBER', realEstateProfileId: profile.id, insurancePolicyId: policy.id });
    expect(fixture.queryResidenceMembers(residence.id).map((item) => item.householdMemberId)).toEqual([member.id]);
    expect(fixture.queryHomeAsset(validAsset.id)).toMatchObject({ residenceId: residence.id });
    expect(fixture.queryHomeAsset(foreignAsset.id)).toMatchObject({ residenceId: null });
  });

  it('preserves asset links during an unrelated label-only PATCH', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const a1 = fixture.createTestHomeAsset(user.id);
    const a2 = fixture.createTestHomeAsset(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Before', { homeAssetIds: [a1.id, a2.id] }));

    await subject.update(user.id, residence.id, { label: 'After' });

    expect(linkedAssetIds(fixture, residence.id)).toEqual([a1.id, a2.id].sort());
  });

  it('preserves asset links during a tenure-only PATCH', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const asset = fixture.createTestHomeAsset(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Tenure Home', { homeAssetIds: [asset.id] }));

    await subject.update(user.id, residence.id, { tenure: 'OTHER' });

    expect(fixture.queryHomeAsset(asset.id)).toMatchObject({ residenceId: residence.id });
  });

  it('preserves asset links during a household ownership PATCH', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const household = fixture.createTestHousehold(user.id);
    const member = fixture.createTestMember(household.id);
    const asset = fixture.createTestHomeAsset(user.id);
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Ownership Home', { homeAssetIds: [asset.id] }));

    await subject.update(user.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [member.id] });

    expect(fixture.queryHomeAsset(asset.id)).toMatchObject({ residenceId: residence.id });
    expect(fixture.queryResidenceMembers(residence.id).map((item) => item.householdMemberId)).toEqual([member.id]);
  });

  it('preserves home-asset facts and maintenance task association when linking a residence', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const asset = fixture.createTestHomeAsset(user.id, { name: 'Heat Pump', type: 'HVAC', installedAt: '2022-03-10', expectedLifespanYears: 18, replacementCost: 9200, isActive: true });
    const task = fixture.createTestMaintenanceTask(user.id, asset.id, { name: 'Annual service', dueDate: '2027-03-10', estimatedCost: 220 });
    const subject = new ResidencesService(fixture.prisma as never);
    const residence = await subject.create(user.id, residenceInput('Facts Home'));

    await subject.update(user.id, residence.id, { homeAssetIds: [asset.id] });

    expect(fixture.queryHomeAsset(asset.id)).toMatchObject({ residenceId: residence.id, name: 'Heat Pump', type: 'HVAC', installedAt: '2022-03-10', expectedLifespanYears: 18, replacementCost: 9200, isActive: true });
    expect(fixture.queryMaintenanceTask(task.id)).toMatchObject({ homeAssetId: asset.id, name: 'Annual service', dueDate: '2027-03-10', completedAt: null, estimatedCost: 220, actualCost: null });
    await expect(subject.get(user.id, residence.id)).resolves.toMatchObject({ homeAssets: [expect.objectContaining({ id: asset.id, tasks: [expect.objectContaining({ id: task.id, homeAssetId: asset.id, dueDate: '2027-03-10' })] })] });
  });
});

describe('ResidencesService stateful primary-residence invariant', () => {
  const activePrimaryCount = (fixture: ReturnType<typeof residenceTestFixture>, userId: string) =>
    fixture.residences.filter((residence) => residence.userId === userId && residence.isActive && residence.isPrimaryResidence).length;

  it('keeps the first created primary residence active and primary', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const created = await new ResidencesService(fixture.prisma as never).create(user.id, residenceInput('A', { isPrimaryResidence: true }));

    expect(fixture.queryResidence(created.id)).toMatchObject({ isActive: true, isPrimaryResidence: true });
    expect(activePrimaryCount(fixture, user.id)).toBe(1);
  });

  it('atomically switches the active primary residence', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const first = await subject.create(user.id, residenceInput('A', { isPrimaryResidence: true }));
    const second = await subject.create(user.id, residenceInput('B'));

    await subject.update(user.id, second.id, { isPrimaryResidence: true });

    expect(fixture.queryResidence(first.id)).toMatchObject({ isPrimaryResidence: false });
    expect(fixture.queryResidence(second.id)).toMatchObject({ isPrimaryResidence: true });
    expect(activePrimaryCount(fixture, user.id)).toBe(1);
  });

  it('allows the current primary residence to be unset', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const created = await subject.create(user.id, residenceInput('A', { isPrimaryResidence: true }));

    await subject.update(user.id, created.id, { isPrimaryResidence: false });

    expect(fixture.queryResidence(created.id)).toMatchObject({ isPrimaryResidence: false });
    expect(activePrimaryCount(fixture, user.id)).toBe(0);
  });

  it('is idempotent when setting the current primary residence primary again', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const first = await subject.create(user.id, residenceInput('A', { isPrimaryResidence: true }));
    const second = await subject.create(user.id, residenceInput('B'));

    await subject.update(user.id, first.id, { isPrimaryResidence: true });

    expect(fixture.queryResidence(first.id)).toMatchObject({ isPrimaryResidence: true });
    expect(fixture.queryResidence(second.id)).toMatchObject({ isPrimaryResidence: false });
    expect(activePrimaryCount(fixture, user.id)).toBe(1);
  });

  it('does not treat a deactivated former primary as the active primary', async () => {
    const fixture = residenceTestFixture();
    const user = fixture.createTestUser();
    const subject = new ResidencesService(fixture.prisma as never);
    const first = await subject.create(user.id, residenceInput('A', { isPrimaryResidence: true }));
    await subject.remove(user.id, first.id);
    const second = await subject.create(user.id, residenceInput('B', { isPrimaryResidence: true }));

    expect(fixture.queryResidence(first.id)).toMatchObject({ isActive: false, isPrimaryResidence: false });
    expect(fixture.queryResidence(second.id)).toMatchObject({ isActive: true, isPrimaryResidence: true });
    expect(activePrimaryCount(fixture, user.id)).toBe(1);
  });
});

describe('ResidencesService stateful household ownership transitions', () => {
  const setup = (withThirdMember = false) => {
    const fixture = residenceTestFixture();
    const userA = fixture.createTestUser();
    const householdA = fixture.createTestHousehold(userA.id);
    const a1 = fixture.createTestMember(householdA.id, true, 'A1');
    const a2 = fixture.createTestMember(householdA.id, true, 'A2');
    const a3 = withThirdMember ? fixture.createTestMember(householdA.id, true, 'A3') : undefined;
    const userB = fixture.createTestUser();
    const householdB = fixture.createTestHousehold(userB.id);
    const b1 = fixture.createTestMember(householdB.id, true, 'B1');
    return { fixture, subject: new ResidencesService(fixture.prisma as never), userA, a1, a2, a3, b1 };
  };
  const memberIds = (fixture: ReturnType<typeof residenceTestFixture>, residenceId: string) =>
    fixture.queryResidenceMembers(residenceId).map((member) => member.householdMemberId).sort();

  it('persists UNKNOWN to MEMBER with exactly one member row', async () => {
    const { fixture, subject, userA, a1 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home'));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [a1.id] });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'MEMBER' });
    expect(memberIds(fixture, residence.id)).toEqual([a1.id]);
  });

  it('replaces MEMBER with SHARED instead of appending a join row', async () => {
    const { fixture, subject, userA, a1, a2 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'MEMBER', householdMemberIds: [a1.id] }));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id, a2.id] });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'SHARED' });
    expect(memberIds(fixture, residence.id)).toEqual([a1.id, a2.id]);
  });

  it('clears all joins when SHARED becomes HOUSEHOLD', async () => {
    const { fixture, subject, userA, a1, a2 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id, a2.id] }));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'HOUSEHOLD' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'HOUSEHOLD' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('clears all joins when SHARED becomes UNKNOWN', async () => {
    const { fixture, subject, userA, a1, a2 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id, a2.id] }));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'UNKNOWN' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('clears the join when MEMBER becomes UNKNOWN', async () => {
    const { fixture, subject, userA, a1 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'MEMBER', householdMemberIds: [a1.id] }));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'UNKNOWN' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('persists HOUSEHOLD to MEMBER with the selected active member', async () => {
    const { fixture, subject, userA, a1 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'HOUSEHOLD' }));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [a1.id] });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'MEMBER' });
    expect(memberIds(fixture, residence.id)).toEqual([a1.id]);
  });

  it('replaces the SHARED member set without retaining stale members', async () => {
    const { fixture, subject, userA, a1, a2, a3 } = setup(true);
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id, a2.id] }));

    await subject.update(userA.id, residence.id, { householdOwnershipScope: 'SHARED', householdMemberIds: [a2.id, a3!.id] });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'SHARED' });
    expect(memberIds(fixture, residence.id)).toEqual([a2.id, a3!.id].sort());
  });

  it('rejects MEMBER ownership without a member and keeps persisted state unchanged', async () => {
    const { fixture, subject, userA } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home'));

    await expect(subject.update(userA.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [] })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('rejects MEMBER ownership with multiple members and keeps persisted state unchanged', async () => {
    const { fixture, subject, userA, a1, a2 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home'));

    await expect(subject.update(userA.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [a1.id, a2.id] })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('rejects SHARED ownership with one member and keeps persisted state unchanged', async () => {
    const { fixture, subject, userA, a1 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home'));

    await expect(subject.update(userA.id, residence.id, { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id] })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('rejects a cross-household member without creating a join row', async () => {
    const { fixture, subject, userA, b1 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home'));

    await expect(subject.update(userA.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [b1.id] })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('rejects an inactive member without creating a join row', async () => {
    const { fixture, subject, userA } = setup();
    const household = fixture.createTestHousehold(userA.id);
    const inactive = fixture.createTestMember(household.id, false, 'Inactive');
    const residence = await subject.create(userA.id, residenceInput('Home'));

    await expect(subject.update(userA.id, residence.id, { householdOwnershipScope: 'MEMBER', householdMemberIds: [inactive.id] })).rejects.toBeInstanceOf(NotFoundException);

    expect(fixture.queryResidence(residence.id)).toMatchObject({ householdOwnershipScope: 'UNKNOWN' });
    expect(memberIds(fixture, residence.id)).toEqual([]);
  });

  it('preserves SHARED members during a label-only patch', async () => {
    const { fixture, subject, userA, a1, a2 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id, a2.id] }));

    await subject.update(userA.id, residence.id, { label: 'Updated Home' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ label: 'Updated Home', householdOwnershipScope: 'SHARED' });
    expect(memberIds(fixture, residence.id)).toEqual([a1.id, a2.id]);
  });

  it('preserves SHARED members during a tenure-only patch', async () => {
    const { fixture, subject, userA, a1, a2 } = setup();
    const residence = await subject.create(userA.id, residenceInput('Home', { householdOwnershipScope: 'SHARED', householdMemberIds: [a1.id, a2.id] }));

    await subject.update(userA.id, residence.id, { tenure: 'OTHER' });

    expect(fixture.queryResidence(residence.id)).toMatchObject({ tenure: 'OTHER', householdOwnershipScope: 'SHARED' });
    expect(memberIds(fixture, residence.id)).toEqual([a1.id, a2.id]);
  });
});

const existing = { id: 'res-1', userId: 'user-1', tenure: 'RENTED' };
function service(policy: unknown) {
  const tx = { residence: { updateMany: vi.fn(), update: vi.fn().mockResolvedValue({ id: 'res-1' }) } };
  const prisma = {
    residence: { findFirst: vi.fn().mockResolvedValue(existing) },
    insurancePolicy: { findFirst: vi.fn().mockResolvedValue(policy) },
    householdMember: { findMany: vi.fn().mockResolvedValue([]) },
    realEstateProfile: { findFirst: vi.fn() }, homeAsset: { findMany: vi.fn() },
    $transaction: (fn: (arg: typeof tx) => unknown) => fn(tx),
  };
  return { prisma, service: new ResidencesService(prisma as never) };
}
describe('ResidencesService partial policy updates', () => {
  it('uses persisted RENTED tenure when only a renters policy changes', async () => {
    const { service: subject, prisma } = service({ id: 'policy-1' });
    await subject.update('user-1', 'res-1', { insurancePolicyId: 'policy-1' });
    expect(prisma.insurancePolicy.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ type: 'RENTERS' }) }));
  });
  it('uses new tenure when tenure and policy change together', async () => {
    const { service: subject, prisma } = service({ id: 'policy-1' });
    await subject.update('user-1', 'res-1', { tenure: 'OWNED', insurancePolicyId: 'policy-1' });
    expect(prisma.insurancePolicy.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ type: 'HOME' }) }));
  });
  it('rejects an incompatible policy relationship', async () => {
    const { service: subject } = service(null);
    await expect(subject.update('user-1', 'res-1', { insurancePolicyId: 'policy-1' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ResidencesService relationship guards', () => {
  const validator = (overrides: Record<string, unknown> = {}) => {
    const prisma = {
      householdMember: { findMany: vi.fn().mockResolvedValue([]) },
      realEstateProfile: { findFirst: vi.fn().mockResolvedValue(null) },
      insurancePolicy: { findFirst: vi.fn().mockResolvedValue(null) },
      homeAsset: { findMany: vi.fn().mockResolvedValue([]) },
      ...overrides,
    };
    return { prisma, subject: new ResidencesService(prisma as never) as never as { validate(userId: string, input: Record<string, unknown>): Promise<void> } };
  };
  it('requires exactly one active member for MEMBER ownership', async () => {
    await expect(validator().subject.validate('u', { householdOwnershipScope: 'MEMBER', householdMemberIds: [] })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('requires two active members for SHARED ownership', async () => {
    await expect(validator().subject.validate('u', { householdOwnershipScope: 'SHARED', householdMemberIds: ['a'] })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('rejects members outside the active household', async () => {
    const { subject } = validator({ householdMember: { findMany: vi.fn().mockResolvedValue([{ id: 'a' }]) } });
    await expect(subject.validate('u', { householdOwnershipScope: 'SHARED', householdMemberIds: ['a', 'b'] })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('accepts a same-user real-estate profile without copying financial values', async () => {
    const { subject, prisma } = validator({ realEstateProfile: { findFirst: vi.fn().mockResolvedValue({ id: 'profile' }) } });
    await expect(subject.validate('u', { realEstateProfileId: 'profile' })).resolves.toBeUndefined();
    expect(prisma.realEstateProfile.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ account: { userId: 'u' } }) }));
  });
  it('rejects a cross-user real-estate profile', async () => {
    await expect(validator().subject.validate('u', { realEstateProfileId: 'other' })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('rejects cross-user or inactive/incompatible insurance through the scoped policy lookup', async () => {
    const { subject, prisma } = validator();
    await expect(subject.validate('u', { tenure: 'OWNED', insurancePolicyId: 'other' })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.insurancePolicy.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: 'u', isActive: true, type: 'HOME' }) }));
  });
  it('accepts same-user home assets and rejects unresolved assets', async () => {
    const good = validator({ homeAsset: { findMany: vi.fn().mockResolvedValue([{ id: 'asset' }]) } });
    await expect(good.subject.validate('u', { homeAssetIds: ['asset'] })).resolves.toBeUndefined();
    await expect(validator().subject.validate('u', { homeAssetIds: ['asset'] })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ResidencesService primary and ownership persistence', () => {
  it('clears the prior active primary before making another residence primary', async () => {
    const records = [{ id: 'a', userId: 'u', tenure: 'OWNED', isPrimaryResidence: true }, { id: 'b', userId: 'u', tenure: 'OWNED', isPrimaryResidence: false }];
    const tx = { residence: { updateMany: vi.fn(async () => { records[0]!.isPrimaryResidence = false; }), update: vi.fn(async ({ where, data }) => Object.assign(records.find((r) => r.id === where.id)!, data)) } };
    const prisma = { residence: { findFirst: vi.fn(async ({ where }) => records.find((r) => r.id === where.id && r.userId === where.userId) ?? null) }, householdMember: { findMany: vi.fn() }, realEstateProfile: { findFirst: vi.fn() }, insurancePolicy: { findFirst: vi.fn() }, homeAsset: { findMany: vi.fn() }, $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) };
    await new ResidencesService(prisma as never).update('u', 'b', { isPrimaryResidence: true });
    expect(records.map((r) => r.isPrimaryResidence)).toEqual([false, true]);
  });
  it('replaces persisted ownership members and preserves them on an unrelated patch', async () => {
    const members = ['a1', 'a2']; const record = { id: 'r', userId: 'u', tenure: 'OWNED', ownershipMembers: ['a1'] };
    const tx = { residence: { updateMany: vi.fn(), update: vi.fn(async ({ data }) => { if (data.ownershipMembers) record.ownershipMembers = data.ownershipMembers.create.map((x: { householdMemberId: string }) => x.householdMemberId); return record; }) } };
    const prisma = { residence: { findFirst: vi.fn().mockResolvedValue(record) }, householdMember: { findMany: vi.fn().mockResolvedValue(members.map((id) => ({ id }))) }, realEstateProfile: { findFirst: vi.fn() }, insurancePolicy: { findFirst: vi.fn() }, homeAsset: { findMany: vi.fn() }, $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) };
    const subject = new ResidencesService(prisma as never);
    await subject.update('u', 'r', { householdOwnershipScope: 'SHARED', householdMemberIds: members });
    expect(record.ownershipMembers).toEqual(members);
    await subject.update('u', 'r', { label: 'Renamed' });
    expect(record.ownershipMembers).toEqual(members);
  });
});
