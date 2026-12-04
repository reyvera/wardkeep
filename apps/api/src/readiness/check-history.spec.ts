import { describe, expect, it } from 'vitest';
import { canonicalEvidenceHash, compareCheckSnapshots, explainCheckChange, historicalChangeImportance } from './check-history';
const base = { checkId: 'WK-PROT-015', checkVersion: 1, status: 'UNKNOWN', scoreEffect: null, evidenceHash: 'a', missingInputs: ['Coverage'] };
describe('deterministic check history', () => {
  it('canonicalizes equivalent evidence without ordering noise', () => expect(canonicalEvidenceHash({ b: [2, 1], a: 'x' })).toBe(canonicalEvidenceHash({ a: 'x', b: [1, 2] })));
  it('hashes structured facts rather than display formatting for persisted high-value checks', () => {
    const first = canonicalEvidenceHash({ facts: { coverageMonths: 3.9, liquidReserves: 20450 }, missingInputs: [], status: 'ATTENTION' });
    const sameFacts = canonicalEvidenceHash({ status: 'ATTENTION', missingInputs: [], facts: { liquidReserves: 20450, coverageMonths: 3.9 } });
    const changedFacts = canonicalEvidenceHash({ facts: { coverageMonths: 4.2, liquidReserves: 20450 }, missingInputs: [], status: 'ATTENTION' });
    expect(first).toBe(sameFacts);
    expect(first).not.toBe(changedFacts);
  });
  it('classifies known/unknown and resolution transitions without prose inference', () => { expect(compareCheckSnapshots(base, { ...base, status: 'HEALTHY', evidenceHash: 'b', missingInputs: [] })).toBe('BECAME_KNOWN'); expect(compareCheckSnapshots({ ...base, status: 'ATTENTION' }, { ...base, status: 'HEALTHY', evidenceHash: 'b', missingInputs: [] })).toBe('RESOLVED'); });
  it('does not compare logic versions as household changes', () => expect(compareCheckSnapshots(base, { ...base, checkVersion: 2 })).toBe('VERSION_CHANGED'));
  it('explains deterministic reserve and known-coverage changes from facts, not display strings', () => { expect(explainCheckChange('WK-PROT-001', { facts: { coverageMonths: 4.2 }, supportingEvidence: ['unrelated'] }, { facts: { coverageMonths: 3.9 }, supportingEvidence: ['different formatting'] }, 'EVIDENCE_CHANGED')).toBe('Emergency reserves fell from 4.2 to 3.9 months of essential expenses.'); expect(explainCheckChange('WK-PROT-015', {}, { facts: { disabilityCoverage: [{ displayName: 'Alex Morgan', relationship: 'RECORDED' }] } }, 'BECAME_KNOWN')).toContain('Alex Morgan'); });
  it('uses deterministic high-value explanations and a calm fallback', () => {
    expect(explainCheckChange('WK-PROV-001', { facts: { overspentCategoryCount: 4, overPlanAmount: 1220 } }, { facts: { overspentCategoryCount: 8, overPlanAmount: 3068 } }, 'EVIDENCE_CHANGED')).toContain('increased from 4 to 8');
    expect(explainCheckChange('WK-PROS-003', { facts: { projectedPayoffMonths: 31 } }, { facts: { projectedPayoffMonths: 27 } }, 'EVIDENCE_CHANGED')).toContain('31 to 27 months');
    expect(explainCheckChange('WK-PROT-015', {}, {}, 'BECAME_UNKNOWN')).toBe('Wardkeep can no longer evaluate this area from the recorded information.');
  });
  it('ranks an issue above a generic evidence difference without changing recommendation priority', () => {
    expect(historicalChangeImportance('NEW_ISSUE', 'CRITICAL')).toBeGreaterThan(historicalChangeImportance('EVIDENCE_CHANGED', 'HEALTHY'));
  });
});
