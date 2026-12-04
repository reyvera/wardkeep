import { createHash } from 'crypto';

export type CheckHistoryState = { checkId: string; checkVersion: number; status: string; scoreEffect: number | null; evidenceHash: string; missingInputs: string[] };
export type CheckChangeKind = 'UNCHANGED' | 'VERSION_CHANGED' | 'BECAME_KNOWN' | 'BECAME_UNKNOWN' | 'RESOLVED' | 'NEW_ISSUE' | 'IMPROVED' | 'WORSENED' | 'EVIDENCE_CHANGED';
export function canonicalEvidenceHash(value: unknown) { return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex'); }
function canonical(value: unknown): unknown { if (Array.isArray(value)) return value.map(canonical).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))); if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => [key, canonical(entry)])); return value; }
export function compareCheckSnapshots(previous: CheckHistoryState | null, current: CheckHistoryState): CheckChangeKind { if (!previous) return 'EVIDENCE_CHANGED'; if (previous.checkVersion !== current.checkVersion) return 'VERSION_CHANGED'; if (previous.status === current.status && previous.scoreEffect === current.scoreEffect && previous.evidenceHash === current.evidenceHash && JSON.stringify(previous.missingInputs) === JSON.stringify(current.missingInputs)) return 'UNCHANGED'; if (previous.status === 'UNKNOWN' && current.status !== 'UNKNOWN') return 'BECAME_KNOWN'; if (previous.status !== 'UNKNOWN' && current.status === 'UNKNOWN') return 'BECAME_UNKNOWN'; if (previous.status === 'HEALTHY' && ['ATTENTION', 'WARNING', 'CRITICAL'].includes(current.status)) return 'NEW_ISSUE'; if (['ATTENTION', 'WARNING', 'CRITICAL'].includes(previous.status) && current.status === 'HEALTHY') return 'RESOLVED'; return 'EVIDENCE_CHANGED'; }

function objectFields(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

export function explainCheckChange(checkId: string, previousEvidence: unknown, currentEvidence: unknown, kind: CheckChangeKind) {
  if (kind === 'VERSION_CHANGED') return 'Wardkeep updated how this area is evaluated.';
  const previousFacts = objectFields(objectFields(previousEvidence).facts);
  const currentFacts = objectFields(objectFields(currentEvidence).facts);
  if (checkId === 'WK-HOME-001' && currentFacts?.residenceLabel) {
    if (kind === 'BECAME_KNOWN') return `Wardkeep can now evaluate insurance for ${currentFacts.residenceLabel}.`;
    if (kind === 'BECAME_UNKNOWN') return `Insurance relationship information for ${currentFacts.residenceLabel} is no longer recorded.`;
  }
  if (checkId === 'WK-HOME-002' && currentFacts?.residenceLabel) {
    if (currentFacts.taxSource === 'ESCROWED') return `Property tax for ${currentFacts.residenceLabel} is recorded as mortgage-escrowed.`;
    if (kind === 'BECAME_KNOWN') return `Wardkeep can now determine how property tax for ${currentFacts.residenceLabel} is handled.`;
  }
  if (checkId === 'WK-HOME-003' && currentFacts?.residenceLabel) {
    const task = objectFields(currentFacts.nextTask);
    if (kind === 'RESOLVED') return `Recorded maintenance for ${currentFacts.residenceLabel} is no longer due.`;
    if (typeof currentFacts.overdueTaskCount === 'number' && currentFacts.overdueTaskCount > 0) return `${currentFacts.residenceLabel} now has ${currentFacts.overdueTaskCount} overdue maintenance task${currentFacts.overdueTaskCount === 1 ? '' : 's'}.`;
    if (task?.taskName && task?.status === 'APPROACHING') return `${task.taskName} for ${currentFacts.residenceLabel} is approaching its due date.`;
  }
  if (checkId === 'WK-VEH-002' && kind === 'BECAME_KNOWN' && Array.isArray(currentFacts.vehicles)) {
    const vehicle = objectFields(currentFacts.vehicles[0]);
    if (vehicle.vehicleLabel) return `Wardkeep can now evaluate insurance coverage for the ${vehicle.vehicleLabel}.`;
  }
  if (kind === 'BECAME_KNOWN') {
    const recorded = Array.isArray(currentFacts.disabilityCoverage) && currentFacts.disabilityCoverage.map(objectFields).find((item) => item.relationship === 'RECORDED');
    return recorded ? `Wardkeep can now evaluate disability coverage for ${recorded.displayName}.` : 'Wardkeep can now evaluate this area.';
  }
  if (checkId === 'WK-VEH-001' && currentFacts?.vehicleLabel) {
    if (typeof currentFacts.daysUntilExpiration === 'number' && currentFacts.daysUntilExpiration < 0) return `Registration for the ${currentFacts.vehicleLabel} is now overdue.`;
    if (typeof currentFacts.daysUntilExpiration === 'number' && currentFacts.daysUntilExpiration <= 30 && (typeof previousFacts.daysUntilExpiration !== 'number' || previousFacts.daysUntilExpiration > 30)) return `Registration for the ${currentFacts.vehicleLabel} entered its renewal window.`;
  }
  if (checkId === 'WK-PEACE-007' && currentFacts?.vehicleLabel && currentFacts?.maintenanceType) {
    if (currentFacts.status === 'OVERDUE') return `The ${currentFacts.vehicleLabel} ${currentFacts.maintenanceType} is now overdue.`;
    if (typeof currentFacts.milesRemaining === 'number') return `The ${currentFacts.vehicleLabel} ${currentFacts.maintenanceType} is due in ${currentFacts.milesRemaining} miles.`;
    if (kind === 'RESOLVED') return `The ${currentFacts.vehicleLabel} ${currentFacts.maintenanceType} is no longer due.`;
  }
  if (checkId === 'WK-PROT-001') { const previous = previousFacts?.coverageMonths; const current = currentFacts?.coverageMonths; if (typeof previous === 'number' && typeof current === 'number') return `Emergency reserves ${current < previous ? 'fell' : 'rose'} from ${previous.toFixed(1)} to ${current.toFixed(1)} months of essential expenses.`; }
  if (checkId === 'WK-PROV-001') {
    const previousCategories = previousFacts?.overspentCategoryCount;
    const currentCategories = currentFacts?.overspentCategoryCount;
    const previousAmount = previousFacts?.overPlanAmount;
    const currentAmount = currentFacts?.overPlanAmount;
    if (typeof previousCategories === 'number' && typeof currentCategories === 'number' && typeof previousAmount === 'number' && typeof currentAmount === 'number') {
      return `Overspent categories ${currentCategories > previousCategories ? 'increased' : 'decreased'} from ${previousCategories} to ${currentCategories}, and spending above plan ${currentAmount > previousAmount ? 'increased' : 'decreased'} from ${currency(previousAmount)} to ${currency(currentAmount)}.`;
    }
  }
  if (checkId === 'WK-PROV-003') {
    const previousMinimum = previousFacts?.minimumProjectedCash;
    const currentMinimum = currentFacts?.minimumProjectedCash;
    if (typeof previousMinimum === 'number' && typeof currentMinimum === 'number') return `Projected minimum cash ${currentMinimum > previousMinimum ? 'improved' : 'declined'} from ${currency(previousMinimum)} to ${currency(currentMinimum)}.`;
    if (typeof currentFacts?.firstNegativeDate === 'string' && currentFacts.firstNegativeDate !== previousFacts?.firstNegativeDate) return `Projected cash flow now falls below zero on ${formatDate(currentFacts.firstNegativeDate)}.`;
  }
  if (checkId === 'WK-PROS-003') {
    const previousMonths = previousFacts?.projectedPayoffMonths;
    const currentMonths = currentFacts?.projectedPayoffMonths;
    if (typeof previousMonths === 'number' && typeof currentMonths === 'number') return `Projected debt payoff ${currentMonths < previousMonths ? 'improved' : 'extended'} from ${previousMonths} to ${currentMonths} months.`;
    const previousDebt = previousFacts?.highInterestDebt;
    const currentDebt = currentFacts?.highInterestDebt;
    if (typeof previousDebt === 'number' && typeof currentDebt === 'number') return `High-interest debt ${currentDebt > previousDebt ? 'increased' : 'decreased'} from ${currency(previousDebt)} to ${currency(currentDebt)}.`;
  }
  if (checkId === 'WK-PEACE-005') {
    const previousCount = previousFacts?.activeAttentionCount;
    const currentCount = currentFacts?.activeAttentionCount;
    if (typeof previousCount === 'number' && typeof currentCount === 'number') return `Areas needing attention ${currentCount > previousCount ? 'increased' : 'decreased'} from ${previousCount} to ${currentCount}.`;
  }
  const previousUnattributed = previousFacts?.unattributedIncome; const currentUnattributed = currentFacts?.unattributedIncome;
  if (typeof previousUnattributed === 'number' && typeof currentUnattributed === 'number' && currentUnattributed === 0 && previousUnattributed > 0) return 'All recorded household income is now attributed to known contributors.';
  if (kind === 'RESOLVED') return 'This issue is no longer detected.';
  if (kind === 'BECAME_UNKNOWN') return 'Wardkeep can no longer evaluate this area from the recorded information.';
  if (kind === 'NEW_ISSUE') return 'This area now needs attention based on the recorded household information.';
  if (kind === 'EVIDENCE_CHANGED') return 'Evidence for this check changed.';
  return null;
}

function currency(value: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
}

/** Presentation-only ranking. It never affects readiness or recommendation priority. */
export function historicalChangeImportance(kind: CheckChangeKind, status: string) {
  if (kind === 'NEW_ISSUE' && status === 'CRITICAL') return 100;
  if (kind === 'NEW_ISSUE') return 90;
  if (kind === 'RESOLVED') return 80;
  if (kind === 'BECAME_KNOWN') return 70;
  if (kind === 'BECAME_UNKNOWN') return 60;
  if (kind === 'EVIDENCE_CHANGED') return 50;
  if (kind === 'VERSION_CHANGED') return 10;
  return 0;
}
