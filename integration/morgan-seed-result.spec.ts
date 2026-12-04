import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const demoEmail = 'demo@wardkeep.app';

describe('Morgan demo seed Residence result', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates the intended Morgan Primary Home graph without duplicate financial sources', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: demoEmail } });
    const residence = await prisma.residence.findFirstOrThrow({
      where: { userId: user.id, label: 'Primary Home' },
      include: {
        ownershipMembers: { include: { householdMember: { include: { household: true } } } },
        realEstateProfile: { include: { account: true } },
        insurancePolicy: true,
        homeAssets: { include: { tasks: true } },
      },
    });

    expect(residence).toMatchObject({
      tenure: 'OWNED',
      type: 'HOUSE',
      isPrimaryResidence: true,
      isActive: true,
      householdOwnershipScope: 'SHARED',
    });
    expect(
      residence.ownershipMembers.map(({ householdMember }) => householdMember.displayName).sort(),
    ).toEqual(['Alex Morgan', 'Jamie Morgan']);
    expect(
      residence.ownershipMembers.every(
        ({ householdMember }) => householdMember.household.displayName === 'The Morgan Household',
      ),
    ).toBe(true);

    expect(residence.realEstateProfile).toMatchObject({
      account: { userId: user.id, type: 'REAL_ESTATE', name: 'Morgan Primary Home' },
    });
    const profiles = await prisma.realEstateProfile.findMany({
      where: { account: { userId: user.id, name: 'Morgan Primary Home' } },
    });
    expect(profiles).toHaveLength(1);
    expect(residence.realEstateProfileId).toBe(profiles[0]!.id);
    const mortgage = await prisma.account.findUniqueOrThrow({
      where: { id: residence.realEstateProfile!.mortgageAccountId! },
      include: { debtProfile: true },
    });
    expect(mortgage).toMatchObject({
      userId: user.id,
      type: 'MORTGAGE',
      debtProfile: { userId: user.id },
    });

    expect(residence.insurancePolicy).toMatchObject({
      userId: user.id,
      type: 'HOME',
      isActive: true,
      provider: 'Travelers',
    });
    expect(
      await prisma.insurancePolicy.count({
        where: { userId: user.id, type: 'HOME', isActive: true },
      }),
    ).toBe(1);

    const hvac = residence.homeAssets.find((asset) => asset.name === 'Main HVAC');
    expect(hvac).toMatchObject({
      residenceId: residence.id,
      type: 'Heating and cooling',
      replacementCost: expect.anything(),
    });
    expect(hvac?.tasks).toHaveLength(1);
    expect(hvac?.tasks[0]).toMatchObject({
      homeAssetId: hvac?.id,
      name: 'Replace HVAC filter',
      completedAt: null,
      estimatedCost: expect.anything(),
    });

    expect(
      await prisma.plannedExpense.count({
        where: { userId: user.id, name: 'Property tax installment' },
      }),
    ).toBe(1);
    expect(residence).not.toHaveProperty('recordedValue');
    expect(residence).not.toHaveProperty('propertyValue');
    expect(residence).not.toHaveProperty('equity');
    expect(residence).not.toHaveProperty('mortgageBalance');
    expect(residence).not.toHaveProperty('propertyTaxAmount');
    expect(residence).not.toHaveProperty('insurancePremium');
  });
});
