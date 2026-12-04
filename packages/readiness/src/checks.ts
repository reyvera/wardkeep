import type { ReadinessPillar, Signal } from './types';

/** Stable public identifiers for deterministic readiness checks. */
export type ReadinessCheckId = `WK-${string}`;

/** Future-ready domains; only the current pillars are scored in Model 2. */
export type ReadinessDomain = 'FINANCIAL_HEALTH' | 'PROTECTION' | 'PROVISION' | 'PROSPERITY' | 'PEACE' | 'PROPERTY' | 'VEHICLES' | 'DOCUMENTS' | 'OBLIGATIONS' | 'PREPAREDNESS';
export type ReadinessCheckStatus = 'HEALTHY' | 'INFO' | 'ATTENTION' | 'WARNING' | 'CRITICAL' | 'UNKNOWN' | 'NOT_APPLICABLE';
export type ReadinessCheckApplicability = 'required' | 'optional' | 'conditional';

export interface ReadinessCheckDefinition {
  id: ReadinessCheckId;
  version: number;
  pillar: ReadinessPillar;
  domain: ReadinessDomain;
  title: string;
  description: string;
  capabilityId: string;
  requiredInputs: string[];
  recommendedAction: string;
  /** Optional/conditional checks do not reduce coverage when not applicable. */
  applicability?: ReadinessCheckApplicability;
}

export interface ReadinessCheckResult {
  id: ReadinessCheckId;
  version: number;
  calculationVersion: string;
  pillar: ReadinessPillar;
  domain: ReadinessDomain;
  applicability: ReadinessCheckApplicability;
  title: string;
  description: string;
  status: ReadinessCheckStatus;
  severity: number;
  confidence: number;
  requiredInputs: string[];
  missingInputs: string[];
  supportingEvidence: string[];
  explanation: string;
  recommendedAction: string | null;
  /** Optional runtime navigation metadata; it is never persisted or scored. */
  actionTarget?: { href: string } | null;
  relevanceDate: Date | null;
  sourceCalculation: { capabilityId: string; signalCount: number; weightedImpact: number | null };
  /** Optional compact source facts for historical explanation. */
  historicalFacts?: Record<string, unknown>;
}
export interface ReadinessCheckOverride {
  applicable: boolean;
  status?: ReadinessCheckStatus;
  missingInputs?: string[];
  supportingEvidence?: string[];
  explanation?: string;
  recommendedAction?: string | null;
  actionTarget?: { href: string } | null;
  historicalFacts?: Record<string, unknown>;
}

/**
 * The public, versioned catalog of checks. A new first-party domain joins this
 * registry only when its observation can change readiness or an action.
 */
export const READINESS_CHECK_REGISTRY: readonly ReadinessCheckDefinition[] = [
  { id: 'WK-PROT-001', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Emergency reserve coverage', description: 'Compares recorded liquid reserves with ordinary household spending.', capabilityId: 'emergency-fund', requiredInputs: ['Liquid account balances', 'Recorded ordinary expenses'], recommendedAction: 'Review liquid reserves and your recorded ordinary spending.' },
  { id: 'WK-PROT-004', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Insurance renewal timing', description: 'Checks renewal timing for active recorded insurance policies.', capabilityId: 'insurance', requiredInputs: ['Active insurance policies', 'Policy renewal dates'], recommendedAction: 'Review the policy renewal and reserve funds or contact the provider.' },
  { id: 'WK-PROT-005', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Insurance deductible resilience', description: 'Compares recorded deductibles with liquid reserves.', capabilityId: 'insurance-deductibles', requiredInputs: ['Policy deductibles', 'Liquid account balances'], recommendedAction: 'Review deductibles and the cash available for a covered loss.' },
  { id: 'WK-PROT-006', version: 1, pillar: 'protection', domain: 'DOCUMENTS', title: 'Estate document review', description: 'Checks recorded estate documents and review dates; it does not assess legal adequacy.', capabilityId: 'estate-documents', requiredInputs: ['Estate-planning records', 'Document review dates'], recommendedAction: 'Record document locations or schedule an appropriate professional review.' },
  { id: 'WK-PROT-007', version: 1, pillar: 'protection', domain: 'PREPAREDNESS', title: 'Emergency preparedness checklist', description: 'Checks completion of household-recorded preparedness items.', capabilityId: 'emergency-preparedness', requiredInputs: ['Preparedness checklist items'], recommendedAction: 'Review the incomplete household preparedness items.', applicability: 'optional' },
  { id: 'WK-PROT-009', version: 1, pillar: 'protection', domain: 'OBLIGATIONS', title: 'Recorded fixed obligations', description: 'Compares known debt minimums, recurring bills, and entered commitments with liquid reserves.', capabilityId: 'fixed-obligations', requiredInputs: ['Debt minimums', 'Confirmed recurring bills', 'External commitments', 'Liquid account balances'], recommendedAction: 'Review recorded commitments before adding discretionary obligations.' },
  { id: 'WK-PROT-010', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Income context review', description: 'Checks review timing for recorded income sources; it does not predict job security.', capabilityId: 'income-sources', requiredInputs: ['Active income sources', 'Review dates'], recommendedAction: 'Review whether your recorded income context is current.' },
  { id: 'WK-PROT-011', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Dependent planning review', description: 'Checks review timing for recorded dependents; it does not assess care adequacy.', capabilityId: 'dependents', requiredInputs: ['Dependent records', 'Review dates'], recommendedAction: 'Review the household planning context for recorded dependents.' },
  { id: 'WK-PROT-012', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Secondary liquidity', description: 'Flags nearly exhausted recorded credit capacity without treating credit as cash.', capabilityId: 'secondary-liquidity', requiredInputs: ['Credit limits', 'Recorded credit balances'], recommendedAction: 'Review available credit and avoid relying on it as an emergency reserve.' },
  { id: 'WK-PROT-013', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Dependent household income protection', description: 'Uses recorded household members and policy relationships; it never infers coverage or adequacy.', capabilityId: 'dependent-income-protection', requiredInputs: ['Active household members', 'Income contributors', 'Life policy-to-member relationships'], recommendedAction: 'Record which household member each life policy insures.', applicability: 'conditional' },
  { id: 'WK-PROT-014', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Household income concentration', description: 'Shows recorded income-contributor concentration without estimating income shares.', capabilityId: 'income-concentration', requiredInputs: ['Active household members', 'Income contributors'], recommendedAction: 'Review protection information for the recorded income contributor.', applicability: 'conditional' },
  { id: 'WK-PROT-015', version: 1, pillar: 'protection', domain: 'PROTECTION', title: 'Disability coverage completeness', description: 'Uses recorded policy-to-member relationships; it does not evaluate adequacy or claims eligibility.', capabilityId: 'disability-coverage-completeness', requiredInputs: ['Active household members', 'Income contributors', 'Disability policy-to-member relationships'], recommendedAction: 'Add disability coverage information for the recorded income contributor.', applicability: 'conditional' },
  { id: 'WK-PROV-001', version: 1, pillar: 'provision', domain: 'PROVISION', title: 'Budget pace', description: 'Compares current-month spending with recorded budget allocations.', capabilityId: 'budgets', requiredInputs: ['Current budget allocations', 'Current-month transactions'], recommendedAction: 'Review the budget and remaining planned spending.' },
  { id: 'WK-PROV-003', version: 1, pillar: 'provision', domain: 'PROVISION', title: 'Projected cash window', description: 'Checks the deterministic short-term cash-flow projection from recorded events.', capabilityId: 'cashflow', requiredInputs: ['Account balances', 'Confirmed recurring transactions', 'Saved cash-flow events'], recommendedAction: 'Review the projected cash window and upcoming recorded obligations.' },
  { id: 'WK-PROV-005', version: 1, pillar: 'provision', domain: 'OBLIGATIONS', title: 'Upcoming recurring bills', description: 'Compares upcoming recorded recurring bills with liquid funds.', capabilityId: 'recurring', requiredInputs: ['Confirmed recurring bills', 'Liquid account balances'], recommendedAction: 'Review upcoming recurring bills and the funds available for them.' },
  { id: 'WK-PROV-006', version: 1, pillar: 'provision', domain: 'OBLIGATIONS', title: 'Planned expense funding', description: 'Compares recorded planned expenses with amounts explicitly set aside.', capabilityId: 'planned-expenses', requiredInputs: ['Planned expenses', 'Amounts set aside'], recommendedAction: 'Reserve funds for the recorded upcoming expense.', applicability: 'conditional' },
  { id: 'WK-PROV-007', version: 1, pillar: 'provision', domain: 'VEHICLES', title: 'Vehicle lease timing', description: 'Flags recorded leases ending soon; it does not estimate replacement cost.', capabilityId: 'vehicle-lease', requiredInputs: ['Vehicle lease end dates'], recommendedAction: 'Review the recorded lease end date and household vehicle plan.', applicability: 'conditional' },
  { id: 'WK-PROS-001', version: 1, pillar: 'prosperity', domain: 'FINANCIAL_HEALTH', title: 'Recorded net worth position', description: 'Evaluates recorded assets and liabilities using deterministic balance calculations.', capabilityId: 'accounts', requiredInputs: ['Account balances', 'Recorded asset values'], recommendedAction: 'Review recorded assets, liabilities, and account balances.' },
  { id: 'WK-PROS-003', version: 1, pillar: 'prosperity', domain: 'FINANCIAL_HEALTH', title: 'Debt burden and payoff progress', description: 'Evaluates recorded debt obligations and payoff-plan progress.', capabilityId: 'debt', requiredInputs: ['Debt accounts', 'Debt profiles', 'Recorded income or payoff plans'], recommendedAction: 'Review debt obligations and the recorded payoff plan.' },
  { id: 'WK-PEACE-005', version: 1, pillar: 'peace', domain: 'PEACE', title: 'Household attention load', description: 'Derives a summary from direct readiness, stability, and recorded attention items.', capabilityId: 'derived-peace', requiredInputs: ['Direct readiness pillars', 'Readiness history'], recommendedAction: 'Address the highest-priority deterministic household action.' },
  { id: 'WK-PEACE-007', version: 1, pillar: 'peace', domain: 'VEHICLES', title: 'Vehicle maintenance timing', description: 'Flags recorded maintenance that is due or overdue; it does not assess vehicle safety.', capabilityId: 'vehicle-maintenance', requiredInputs: ['Vehicle maintenance records'], recommendedAction: 'Review the recorded vehicle maintenance item.', applicability: 'conditional' },
  { id: 'WK-VEH-001', version: 1, pillar: 'protection', domain: 'VEHICLES', title: 'Vehicle registration timing', description: 'Uses a recorded registration expiration date; it does not verify DMV status.', capabilityId: 'vehicle-registration', requiredInputs: ['Active vehicle registration expiration date'], recommendedAction: 'Review the recorded vehicle registration.', applicability: 'conditional' },
  { id: 'WK-VEH-002', version: 1, pillar: 'protection', domain: 'VEHICLES', title: 'Vehicle insurance relationship', description: 'Uses a user-recorded auto-policy link; an absent link is not evidence of no insurance.', capabilityId: 'vehicle-insurance-relationship', requiredInputs: ['Active vehicle', 'Recorded auto policy relationship'], recommendedAction: 'Link the relevant auto policy to this vehicle.', applicability: 'conditional' },
  { id: 'WK-HOME-001', version: 1, pillar: 'peace', domain: 'PROPERTY', title: 'Residence insurance relationship', description: 'Uses a recorded residence-policy relationship; an absent link is not evidence of no insurance.', capabilityId: 'residence-insurance-relationship', requiredInputs: ['Active residence', 'Recorded compatible insurance policy relationship'], recommendedAction: 'Link the relevant insurance policy to this residence.', applicability: 'conditional' },
  { id: 'WK-HOME-002', version: 1, pillar: 'peace', domain: 'PROPERTY', title: 'Property-tax awareness', description: 'Uses recorded mortgage-escrow property-tax facts; it does not infer tax obligations from expense names.', capabilityId: 'residence-property-tax', requiredInputs: ['Active owned residence', 'Recorded property-tax handling'], recommendedAction: 'Record how property tax is handled for this residence.', applicability: 'conditional' },
  { id: 'WK-HOME-003', version: 1, pillar: 'peace', domain: 'PROPERTY', title: 'Home maintenance timing', description: 'Aggregates due dates from recorded home-maintenance tasks; it does not assess asset lifespan or replacement risk.', capabilityId: 'residence-maintenance-timing', requiredInputs: ['Active residence', 'Recorded home-maintenance due dates'], recommendedAction: 'Review the recorded home-maintenance tasks.', applicability: 'conditional' },
] as const;

export function checkDefinitionForCapability(capabilityId: string): ReadinessCheckDefinition | undefined { return READINESS_CHECK_REGISTRY.find((check) => check.capabilityId === capabilityId); }
export function checkIdsForSignal(signal: Pick<Signal, 'capabilityId'>): ReadinessCheckId[] { const definition = checkDefinitionForCapability(signal.capabilityId); return definition ? [definition.id] : []; }

function statusFor(signals: readonly Signal[]): ReadinessCheckStatus {
  if (signals.length === 0) return 'UNKNOWN';
  const magnitude = Math.max(...signals.map((signal) => Math.abs(signal.magnitude)));
  if (signals.some((signal) => signal.type === 'risk') && magnitude >= 7) return 'CRITICAL';
  if (signals.some((signal) => signal.type === 'risk')) return 'WARNING';
  if (signals.some((signal) => signal.type === 'warning')) return magnitude >= 5 ? 'WARNING' : 'ATTENTION';
  if (signals.some((signal) => signal.type === 'positive' || signal.type === 'milestone')) return 'HEALTHY';
  return 'INFO';
}

/** Adapts published deterministic signals into a complete, stable check catalog. */
export function evaluateReadinessChecks(signals: readonly Signal[], overrides: Record<string, ReadinessCheckOverride> = {}): ReadinessCheckResult[] {
  return READINESS_CHECK_REGISTRY.map((definition) => {
    const matches = signals.filter((signal) => signal.capabilityId === definition.capabilityId);
    const totalWeight = matches.reduce((sum, signal) => sum + (signal.weight ?? 1), 0);
    const weightedImpact = totalWeight === 0 ? null : matches.reduce((sum, signal) => sum + signal.magnitude * (signal.weight ?? 1), 0) / totalWeight;
    const override = overrides[definition.capabilityId];
    const applicability = definition.applicability ?? 'required';
    const status = override ? (override.applicable ? (override.status ?? 'UNKNOWN') : 'NOT_APPLICABLE') : (matches.length === 0 && applicability !== 'required' ? 'NOT_APPLICABLE' : statusFor(matches));
    return { id: definition.id, version: definition.version, calculationVersion: `${definition.id.toLowerCase()}-v${definition.version}`, pillar: definition.pillar, domain: definition.domain, applicability, title: definition.title, description: definition.description, status, severity: matches.length === 0 ? 0 : Math.max(...matches.map((signal) => Math.min(10, Math.abs(signal.magnitude)))), confidence: status === 'UNKNOWN' || status === 'NOT_APPLICABLE' ? 0 : 1, requiredInputs: definition.requiredInputs, missingInputs: override?.missingInputs ?? (status === 'UNKNOWN' ? definition.requiredInputs : []), supportingEvidence: override?.supportingEvidence ?? matches.map((signal) => signal.summary), explanation: override?.explanation ?? (status === 'NOT_APPLICABLE' ? 'This optional or conditional check is not applicable from the current recorded household profile.' : matches.length === 0 ? `Wardkeep cannot evaluate this check until it has: ${definition.requiredInputs.join(', ')}.` : matches.map((signal) => signal.summary).join(' ')), recommendedAction: override?.recommendedAction ?? (status === 'HEALTHY' || status === 'INFO' || status === 'UNKNOWN' || status === 'NOT_APPLICABLE' ? null : definition.recommendedAction), actionTarget: override?.actionTarget ?? null, historicalFacts: override?.historicalFacts ?? matches[0]?.historicalFacts, relevanceDate: matches.reduce<Date | null>((soonest, signal) => !signal.relevanceDate || (soonest && signal.relevanceDate >= soonest) ? soonest : signal.relevanceDate, null), sourceCalculation: { capabilityId: definition.capabilityId, signalCount: matches.length, weightedImpact } };
  });
}

export function coverageForChecks(checks: readonly ReadinessCheckResult[]): number {
  const applicable = checks.filter((check) => check.status !== 'NOT_APPLICABLE');
  return applicable.length === 0 ? 0 : Math.round((applicable.filter((check) => check.status !== 'UNKNOWN').length / applicable.length) * 100);
}
