import { describe, expect, it } from 'vitest';
import { householdCheckOverrides, HouseholdReadinessContext } from './household-readiness-context';

function context(overrides: Partial<HouseholdReadinessContext> = {}): HouseholdReadinessContext {
  return { householdId: 'h', adults: [{ id: 'alex', displayName: 'Alex', contributesIncome: true, isFinanciallyResponsible: true }], dependents: [{ id: 'kid', displayName: 'Kid' }], incomeContributors: [{ id: 'alex', displayName: 'Alex', hasRecordedIncomeSource: true, annualRecordedAmount: 96000 }], annualIncome: { total: 120000, attributed: 96000, unattributed: 24000, hasAmounts: true }, unknownFacts: [], protectionByMember: new Map(), accountOwnership: { household: 0, member: 0, shared: 0, unknown: 0 }, debtResponsibility: { household: 0, member: 0, shared: 0, unknown: 0 }, obligationResponsibility: { household: 0, member: 0, shared: 0, unknown: 0 }, ...overrides };
}
describe('household protection evidence', () => {
  it('uses total recorded income as the attribution denominator and keeps unknown coverage explicit', () => {
    const checks = householdCheckOverrides(context());
    expect(checks['dependent-income-protection'].status).toBe('UNKNOWN');
    expect(checks['dependent-income-protection'].supportingEvidence).toContain('Alex: $96,000/year · 80% of recorded household income.');
    expect(checks['dependent-income-protection'].supportingEvidence).toContain('Unattributed recorded income: $24,000/year · 20% of recorded household income.');
    expect(checks['disability-coverage-completeness'].supportingEvidence).toContain('Disability coverage · Alex: relationship unknown.');
    expect(checks['disability-coverage-completeness'].actionTarget).toEqual({ href: '/insurance' });
  });
  it('marks a typed insured relationship recorded without treating an untyped policy as absence', () => {
    const checks = householdCheckOverrides(context({ protectionByMember: new Map([['alex', new Set(['LIFE'])]]) }));
    expect(checks['dependent-income-protection'].status).toBe('HEALTHY');
    expect(checks['dependent-income-protection'].supportingEvidence).toContain('Life coverage · Alex: recorded.');
    expect(checks['disability-coverage-completeness'].status).toBe('UNKNOWN');
  });
  it('keeps actions without a target compatible while income-information gaps link to Income Sources', () => {
    const checks = householdCheckOverrides(context({ incomeContributors: [] }));
    expect(checks['income-concentration'].actionTarget).toEqual({ href: '/income-sources' });
  });
});
