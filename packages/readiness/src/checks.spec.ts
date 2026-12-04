import { describe, expect, it } from 'vitest';

import {
  checkIdsForSignal,
  coverageForChecks,
  evaluateReadinessChecks,
} from './checks';

describe('deterministic readiness check registry', () => {
  it('assigns a stable public check identifier without AI input', () => {
    expect(checkIdsForSignal({ capabilityId: 'emergency-fund' })).toEqual(['WK-PROT-001']);
    expect(checkIdsForSignal({ capabilityId: 'unregistered-capability' })).toEqual([]);
  });

  it('distinguishes an unknown check from an unhealthy observed check', () => {
    const checks = evaluateReadinessChecks([
      {
        capabilityId: 'emergency-fund',
        type: 'risk',
        magnitude: -7,
        pillar: 'protection',
        summary: 'Recorded reserves are below the calculated target.',
      },
    ]);
    const reserve = checks.find((check) => check.id === 'WK-PROT-001')!;
    const insurance = checks.find((check) => check.id === 'WK-PROT-004')!;

    expect(reserve).toMatchObject({ status: 'CRITICAL', calculationVersion: 'wk-prot-001-v1' });
    expect(reserve.missingInputs).toEqual([]);
    expect(insurance.status).toBe('UNKNOWN');
    expect(insurance.missingInputs).toContain('Active insurance policies');
  });

  it('calculates coverage from observed checks, never treating unknown as healthy', () => {
    const checks = evaluateReadinessChecks([
      { capabilityId: 'budgets', type: 'positive', magnitude: 2, pillar: 'provision', summary: 'On pace.' },
    ]).filter((check) => check.pillar === 'provision');

    expect(coverageForChecks(checks)).toBeGreaterThan(0);
    expect(coverageForChecks(checks)).toBeLessThan(100);
  });

  it('excludes an unrecorded conditional check from coverage without calling it healthy', () => {
    const lease = evaluateReadinessChecks([]).find((check) => check.id === 'WK-PROV-007')!;
    expect(lease).toMatchObject({ applicability: 'conditional', status: 'NOT_APPLICABLE' });
    expect(lease.missingInputs).toEqual([]);
  });

  it('uses explicit household facts to distinguish not applicable, unknown, and attention', () => {
    const checks = evaluateReadinessChecks([], {
      'dependent-income-protection': { applicable: false, explanation: 'No active dependents are recorded.' },
      'income-concentration': { applicable: true, status: 'ATTENTION', supportingEvidence: ['One recorded income contributor.'] },
      'disability-coverage-completeness': { applicable: true, status: 'UNKNOWN', missingInputs: ['Disability coverage relationship for each income contributor'], recommendedAction: 'Add disability coverage information.' },
    });
    expect(checks.find((check) => check.id === 'WK-PROT-013')).toMatchObject({ status: 'NOT_APPLICABLE' });
    expect(checks.find((check) => check.id === 'WK-PROT-014')).toMatchObject({ status: 'ATTENTION' });
    expect(checks.find((check) => check.id === 'WK-PROT-015')).toMatchObject({ status: 'UNKNOWN', recommendedAction: 'Add disability coverage information.' });
  });

  it('keeps the same result for identical deterministic inputs', () => {
    const signals = [{ capabilityId: 'debt', type: 'warning' as const, magnitude: -4, pillar: 'prosperity' as const, summary: 'Recorded debt burden needs review.', weight: 1 }];
    expect(evaluateReadinessChecks(signals)).toEqual(evaluateReadinessChecks(signals));
  });
  it('preserves non-clickable actions when no optional action target is supplied', () => {
    const check = evaluateReadinessChecks([], { 'income-concentration': { applicable: true, status: 'UNKNOWN', recommendedAction: 'Identify contributors.' } }).find((item) => item.id === 'WK-PROT-014')!;
    expect(check.recommendedAction).toBe('Identify contributors.');
    expect(check.actionTarget).toBeNull();
  });
});
