import { PrismaClient } from '@prisma/client';
import type { ReadinessCheckOverride } from '@wardkeep/readiness';

/** Normalized, user-recorded household facts consumed by readiness checks. */
export type HouseholdReadinessContext = {
  householdId: string | null;
  adults: Array<{ id: string; displayName: string; contributesIncome: boolean; isFinanciallyResponsible: boolean }>;
  dependents: Array<{ id: string; displayName: string }>;
  incomeContributors: Array<{ id: string; displayName: string; hasRecordedIncomeSource: boolean; annualRecordedAmount: number | null }>;
  annualIncome: { total: number; attributed: number; unattributed: number; hasAmounts: boolean };
  unknownFacts: string[];
  protectionByMember: Map<string, Set<string>>;
  accountOwnership: { household: number; member: number; shared: number; unknown: number };
  debtResponsibility: { household: number; member: number; shared: number; unknown: number };
  obligationResponsibility: { household: number; member: number; shared: number; unknown: number };
};

export async function buildHouseholdReadinessContext(prisma: PrismaClient, userId: string): Promise<HouseholdReadinessContext> {
  const household = await prisma.household.findUnique({
    where: { ownerUserId: userId },
    select: { id: true, householdMembers: { where: { isActive: true }, select: { id: true, displayName: true, role: true, contributesIncome: true, isFinanciallyResponsible: true } } },
  });
  if (!household) return { householdId: null, adults: [], dependents: [], incomeContributors: [], annualIncome: { total: 0, attributed: 0, unattributed: 0, hasAmounts: false }, unknownFacts: ['Household members'], protectionByMember: new Map(), accountOwnership: emptyScopes(), debtResponsibility: emptyScopes(), obligationResponsibility: emptyScopes() };
  const members = household.householdMembers;
  const [incomeSources, accounts, debts, recurring, obligations] = await Promise.all([
    prisma.incomeSource.findMany({ where: { userId, isActive: true }, select: { householdMemberId: true, expectedNetAmount: true, frequency: true } }),
    prisma.account.findMany({ where: { userId, isArchived: false }, select: { ownershipScope: true } }),
    prisma.debtProfile.findMany({ where: { userId }, select: { responsibilityScope: true } }),
    prisma.recurringTransaction.findMany({ where: { userId, isActive: true }, select: { responsibilityScope: true } }),
    prisma.householdObligation.findMany({ where: { userId, isActive: true }, select: { responsibilityScope: true } }),
  ]);
  const policyRelationships = await prisma.insurancePolicyMember.findMany({
    where: { householdMember: { householdId: household.id }, insurancePolicy: { userId, isActive: true }, role: 'INSURED_PERSON' },
    select: { householdMemberId: true, insurancePolicy: { select: { type: true } } },
  });
  const protectionByMember = new Map<string, Set<string>>();
  for (const relation of policyRelationships) {
    const types = protectionByMember.get(relation.householdMemberId) ?? new Set<string>();
    types.add(relation.insurancePolicy.type); protectionByMember.set(relation.householdMemberId, types);
  }
  const adults = members.filter((member) => member.role === 'ADULT');
  const incomeContributors = adults.filter((member) => member.contributesIncome).map((member) => ({
    id: member.id, displayName: member.displayName,
    hasRecordedIncomeSource: incomeSources.some((source) => source.householdMemberId === member.id), annualRecordedAmount: (() => { const sources = incomeSources.filter((source) => source.householdMemberId === member.id); return sources.some((source) => source.expectedNetAmount !== null) ? sumAnnual(sources) : null; })(),
  }));
  const unknownFacts: string[] = [];
  if (members.length === 0) unknownFacts.push('Household members');
  if (adults.length > 0 && incomeContributors.length === 0) unknownFacts.push('Which adults contribute household income');
  if (incomeContributors.some((member) => !member.hasRecordedIncomeSource)) unknownFacts.push('Income-source attribution for one or more contributors');
  const total = sumAnnual(incomeSources); const attributed = sumAnnual(incomeSources.filter((source) => source.householdMemberId !== null));
  return { householdId: household.id, adults, dependents: members.filter((member) => member.role === 'DEPENDENT'), incomeContributors, annualIncome: { total, attributed, unattributed: total - attributed, hasAmounts: incomeSources.some((source) => source.expectedNetAmount !== null) }, unknownFacts, protectionByMember, accountOwnership: scopeCounts(accounts.map((record) => record.ownershipScope)), debtResponsibility: scopeCounts(debts.map((record) => record.responsibilityScope)), obligationResponsibility: scopeCounts([...recurring, ...obligations].map((record) => record.responsibilityScope)) };
}

function sumAnnual(sources: Array<{ expectedNetAmount: { toString(): string } | null; frequency: string }>) { const multiplier: Record<string, number> = { WEEKLY: 52, BIWEEKLY: 26, SEMI_MONTHLY: 24, MONTHLY: 12, CUSTOM: 12 }; return sources.reduce((sum, source) => sum + (source.expectedNetAmount ? Number(source.expectedNetAmount.toString()) * (multiplier[source.frequency] ?? 0) : 0), 0); }

function emptyScopes() { return { household: 0, member: 0, shared: 0, unknown: 0 }; }
function scopeCounts(scopes: string[]) { const counts = emptyScopes(); for (const scope of scopes) { if (scope === 'HOUSEHOLD') counts.household++; else if (scope === 'MEMBER') counts.member++; else if (scope === 'SHARED') counts.shared++; else counts.unknown++; } return counts; }

/** Explicit facts decide applicability; unrecorded policy relationships remain UNKNOWN, never FAIL. */
export function householdCheckOverrides(context: HouseholdReadinessContext): Record<string, ReadinessCheckOverride> {
  const dependentCount = context.dependents.length;
  const contributors = context.incomeContributors;
  const needsDependentProtection = dependentCount > 0 && contributors.length > 0;
  const protectionEvidence = (type: 'LIFE' | 'DISABILITY') => contributors.filter((member) => context.protectionByMember.get(member.id)?.has(type));
  const lifeKnown = protectionEvidence('LIFE');
  const disabilityKnown = protectionEvidence('DISABILITY');
  const incomeEvidence = context.annualIncome.hasAmounts ? [
    `Recorded household income: $${context.annualIncome.total.toLocaleString()}/year.`,
    ...contributors.map((member) => member.annualRecordedAmount === null ? `${member.displayName}: income source recorded; amount not entered.` : `${member.displayName}: $${member.annualRecordedAmount.toLocaleString()}/year${context.annualIncome.total > 0 ? ` · ${Math.round(member.annualRecordedAmount / context.annualIncome.total * 100)}% of recorded household income.` : ''}`),
    ...(context.annualIncome.unattributed > 0 ? [`Unattributed recorded income: $${context.annualIncome.unattributed.toLocaleString()}/year${context.annualIncome.total > 0 ? ` · ${Math.round(context.annualIncome.unattributed / context.annualIncome.total * 100)}% of recorded household income.` : ''}`] : []),
  ] : contributors.map((member) => `${member.displayName}: ${member.hasRecordedIncomeSource ? 'income source recorded; amount not entered.' : 'contributes income, but no income source is attributed.'}`);
  const historicalFacts = {
    adults: context.adults.length,
    dependents: dependentCount,
    recordedIncome: context.annualIncome.total,
    attributedIncome: context.annualIncome.attributed,
    unattributedIncome: context.annualIncome.unattributed,
    contributors: contributors.map((member) => ({ memberId: member.id, displayName: member.displayName, annualIncome: member.annualRecordedAmount })),
  };
  return {
    'dependent-income-protection': !needsDependentProtection
      ? { applicable: false, explanation: dependentCount === 0 ? 'This check does not apply because no active dependents are recorded.' : 'This check needs a recorded income contributor before it can apply.', missingInputs: contributors.length === 0 ? ['Which adults contribute household income'] : [] }
      : { applicable: true, status: lifeKnown.length === contributors.length ? 'HEALTHY' : 'UNKNOWN', historicalFacts: { ...historicalFacts, lifeCoverage: contributors.map((member) => ({ memberId: member.id, displayName: member.displayName, relationship: lifeKnown.includes(member) ? 'RECORDED' : 'UNKNOWN' })) }, supportingEvidence: [`${context.adults.length} adults · ${dependentCount} dependents.`, ...incomeEvidence, ...contributors.map((member) => `Life coverage · ${member.displayName}: ${lifeKnown.includes(member) ? 'recorded.' : 'relationship unknown.'}`)], missingInputs: lifeKnown.length === contributors.length ? [] : ['Life coverage relationship for each income contributor'], explanation: lifeKnown.length === contributors.length ? 'Recorded life coverage is linked to each recorded income contributor.' : `Wardkeep knows this household has dependents, but life coverage applicability is unknown for ${contributors.filter((member) => !lifeKnown.includes(member)).map((member) => member.displayName).join(', ')}.`, recommendedAction: lifeKnown.length === contributors.length ? null : 'Assign the insured person for the relevant life policy in Policies.', actionTarget: lifeKnown.length === contributors.length ? null : { href: '/insurance' } },
    'income-concentration': contributors.length === 0
      ? { applicable: true, status: 'UNKNOWN', missingInputs: ['Which adults contribute household income'], explanation: 'Wardkeep cannot determine income concentration until income contributors are recorded.', recommendedAction: 'Identify the adults who contribute household income.', actionTarget: { href: '/income-sources' } }
      : { applicable: true, status: contributors.length === 1 ? 'ATTENTION' : 'HEALTHY', historicalFacts, supportingEvidence: [`${contributors.length} recorded income contributor${contributors.length === 1 ? '' : 's'} across ${context.adults.length} recorded adult${context.adults.length === 1 ? '' : 's'}.`, ...incomeEvidence], explanation: contributors.length === 1 ? `One recorded income contributor currently supports this household${dependentCount ? `, including ${dependentCount} dependent${dependentCount === 1 ? '' : 's'}` : ''}.` : 'More than one household income contributor is recorded.', recommendedAction: contributors.length === 1 ? `Review protection information for ${contributors[0].displayName}.` : null },
    'disability-coverage-completeness': !needsDependentProtection
      ? { applicable: false, explanation: dependentCount === 0 ? 'This check does not apply because no active dependents are recorded.' : 'This check needs a recorded income contributor before it can apply.', missingInputs: contributors.length === 0 ? ['Which adults contribute household income'] : [] }
      : { applicable: true, status: disabilityKnown.length === contributors.length ? 'HEALTHY' : 'UNKNOWN', historicalFacts: { ...historicalFacts, disabilityCoverage: contributors.map((member) => ({ memberId: member.id, displayName: member.displayName, relationship: disabilityKnown.includes(member) ? 'RECORDED' : 'UNKNOWN' })) }, supportingEvidence: [`${context.adults.length} adults · ${dependentCount} dependents.`, ...incomeEvidence, ...contributors.map((member) => `Disability coverage · ${member.displayName}: ${disabilityKnown.includes(member) ? 'recorded.' : 'relationship unknown.'}`)], missingInputs: disabilityKnown.length === contributors.length ? [] : ['Disability coverage relationship for each income contributor'], explanation: disabilityKnown.length === contributors.length ? 'Recorded disability coverage is linked to each recorded income contributor.' : `Wardkeep knows this household has dependents and recorded income contributors, but disability coverage information has not been recorded for ${contributors.filter((member) => !disabilityKnown.includes(member)).map((member) => member.displayName).join(', ')}.`, recommendedAction: disabilityKnown.length === contributors.length ? null : `Add disability coverage information for ${contributors.filter((member) => !disabilityKnown.includes(member)).map((member) => member.displayName).join(', ')}.`, actionTarget: disabilityKnown.length === contributors.length ? null : { href: '/insurance' } },
  };
}
