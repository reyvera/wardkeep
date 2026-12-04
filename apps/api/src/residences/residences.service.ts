import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Input = { label?: string; type?: 'HOUSE'|'CONDO'|'TOWNHOME'|'MOBILE_HOME'|'OTHER'; tenure?: 'OWNED'|'RENTED'|'OTHER'; isPrimaryResidence?: boolean; householdOwnershipScope?: 'HOUSEHOLD'|'MEMBER'|'SHARED'|'UNKNOWN'; householdMemberIds?: string[]; homeAssetIds?: string[]; realEstateProfileId?: string | null; insurancePolicyId?: string | null; isActive?: boolean };

@Injectable()
export class ResidencesService {
  constructor(private readonly prisma: PrismaService) {}
  private readonly include = { ownershipMembers: { include: { householdMember: { select: { id: true, displayName: true } } } }, realEstateProfile: { include: { account: true } }, insurancePolicy: { select: { id: true, provider: true, type: true, renewalDate: true } }, homeAssets: { include: { tasks: { where: { completedAt: null } } } } } as const;
  list(userId: string) { return this.prisma.residence.findMany({ where: { userId }, include: this.include, orderBy: [{ isActive: 'desc' }, { isPrimaryResidence: 'desc' }, { label: 'asc' }] }); }
  async get(userId: string, id: string) { return this.residence(userId, id, this.include); }
  async create(userId: string, input: Input & { label: string; type: NonNullable<Input['type']>; tenure: NonNullable<Input['tenure']> }) {
    await this.validate(userId, input);
    return this.prisma.$transaction(async (tx) => {
      if (input.isPrimaryResidence) await tx.residence.updateMany({ where: { userId, isActive: true }, data: { isPrimaryResidence: false } });
      return tx.residence.create({ data: { userId, label: input.label, type: input.type, tenure: input.tenure, isPrimaryResidence: input.isPrimaryResidence ?? false, householdOwnershipScope: input.householdOwnershipScope ?? 'UNKNOWN', realEstateProfileId: input.realEstateProfileId ?? null, insurancePolicyId: input.insurancePolicyId ?? null, ownershipMembers: input.householdMemberIds?.length ? { create: input.householdMemberIds.map((householdMemberId) => ({ householdMemberId })) } : undefined, homeAssets: input.homeAssetIds?.length ? { connect: input.homeAssetIds.map((id) => ({ id })) } : undefined }, include: this.include });
    });
  }
  async update(userId: string, id: string, input: Input) {
    const existing = await this.residence(userId, id);
    // PATCH validation must use the persisted tenure when the caller only
    // changes a dependent relationship such as the insurance policy.
    await this.validate(userId, { ...input, tenure: input.tenure ?? existing.tenure });
    return this.prisma.$transaction(async (tx) => {
      if (input.isPrimaryResidence) await tx.residence.updateMany({ where: { userId, isActive: true, id: { not: id } }, data: { isPrimaryResidence: false } });
      const clearsOwnershipMembers = input.householdMemberIds !== undefined || input.householdOwnershipScope === 'HOUSEHOLD' || input.householdOwnershipScope === 'UNKNOWN';
      return tx.residence.update({ where: { id }, data: { ...(input.label !== undefined ? { label: input.label } : {}), ...(input.type !== undefined ? { type: input.type } : {}), ...(input.tenure !== undefined ? { tenure: input.tenure } : {}), ...(input.isPrimaryResidence !== undefined ? { isPrimaryResidence: input.isPrimaryResidence } : {}), ...(input.householdOwnershipScope !== undefined ? { householdOwnershipScope: input.householdOwnershipScope } : {}), ...(input.realEstateProfileId !== undefined ? { realEstateProfileId: input.realEstateProfileId } : {}), ...(input.insurancePolicyId !== undefined ? { insurancePolicyId: input.insurancePolicyId } : {}), ...(input.isActive !== undefined ? { isActive: input.isActive, ...(input.isActive ? {} : { isPrimaryResidence: false }) } : {}), ...(clearsOwnershipMembers ? { ownershipMembers: { deleteMany: {}, create: input.householdMemberIds?.map((householdMemberId) => ({ householdMemberId })) ?? [] } } : {}), ...(input.homeAssetIds !== undefined ? { homeAssets: { set: input.homeAssetIds.map((id) => ({ id })) } } : {}) }, include: this.include });
    });
  }
  async remove(userId: string, id: string) { await this.residence(userId, id); return this.prisma.residence.update({ where: { id }, data: { isActive: false, isPrimaryResidence: false } }); }
  private async residence(userId: string, id: string, include?: typeof this.include) { const record = await this.prisma.residence.findFirst({ where: { id, userId }, ...(include ? { include } : {}) }); if (!record) throw new NotFoundException('Residence not found'); return record; }
  private async validate(userId: string, input: Input) {
    const ids = input.householdMemberIds;
    if (input.householdOwnershipScope === 'MEMBER' && (!ids || ids.length !== 1)) throw new NotFoundException('One active household member is required');
    if (input.householdOwnershipScope === 'SHARED' && (!ids || ids.length < 2)) throw new NotFoundException('Two active household members are required');
    if ((input.householdOwnershipScope === 'HOUSEHOLD' || input.householdOwnershipScope === 'UNKNOWN') && ids?.length) throw new NotFoundException('This ownership scope cannot include household members');
    if (ids?.length) { const records = await this.prisma.householdMember.findMany({ where: { id: { in: ids }, isActive: true, household: { ownerUserId: userId } }, select: { id: true } }); if (records.length !== new Set(ids).size) throw new NotFoundException('Household member not found'); }
    if (input.realEstateProfileId) { const profile = await this.prisma.realEstateProfile.findFirst({ where: { id: input.realEstateProfileId, account: { userId } }, select: { id: true } }); if (!profile) throw new NotFoundException('Real-estate profile not found'); }
    if (input.insurancePolicyId) { const policy = await this.prisma.insurancePolicy.findFirst({ where: { id: input.insurancePolicyId, userId, isActive: true, type: input.tenure === 'RENTED' ? 'RENTERS' : 'HOME' }, select: { id: true } }); if (!policy) throw new NotFoundException('Compatible insurance policy not found'); }
    if (input.homeAssetIds?.length) { const assets = await this.prisma.homeAsset.findMany({ where: { id: { in: input.homeAssetIds }, userId }, select: { id: true } }); if (assets.length !== new Set(input.homeAssetIds).size) throw new NotFoundException('Home asset not found'); }
  }
}
