import { PrismaClient } from '@prisma/client';
import type { ReadinessCheckOverride } from '@wardkeep/readiness';

const DAY = 86_400_000;
const daysUntil = (date: Date, now: Date) => Math.ceil((date.getTime() - now.getTime()) / DAY);

/** Audit-only Residence checks. They publish structured check evidence but no Model 2 signals. */
export async function residenceCheckOverrides(prisma: PrismaClient, userId: string): Promise<Record<string, ReadinessCheckOverride>> {
  const residences = await prisma.residence.findMany({
    where: { userId, isActive: true },
    include: {
      insurancePolicy: { select: { id: true, type: true, renewalDate: true, propertyTaxEscrow: true } },
      homeAssets: { include: { tasks: { where: { completedAt: null }, select: { id: true, name: true, dueDate: true } } } },
    },
  });
  if (residences.length === 0) return {
    'residence-insurance-relationship': { applicable: false },
    'residence-property-tax': { applicable: false },
    'residence-maintenance-timing': { applicable: false },
  };

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const primary = residences.find((residence) => residence.isPrimaryResidence) ?? residences[0]!;
  const expectedPolicyType = primary.tenure === 'OWNED' ? 'HOME' : primary.tenure === 'RENTED' ? 'RENTERS' : null;
  const compatiblePolicy = expectedPolicyType && primary.insurancePolicy?.type === expectedPolicyType ? primary.insurancePolicy : null;
  const insurance: ReadinessCheckOverride = expectedPolicyType === null
    ? { applicable: false }
    : compatiblePolicy
      ? { applicable: true, status: 'HEALTHY', historicalFacts: { residenceId: primary.id, residenceLabel: primary.label, tenure: primary.tenure, isPrimaryResidence: primary.isPrimaryResidence, insurancePolicyId: compatiblePolicy.id, insurancePolicyType: compatiblePolicy.type, relationshipState: 'RECORDED', renewalDate: compatiblePolicy.renewalDate?.toISOString().slice(0, 10) ?? null }, supportingEvidence: [`${primary.label} is linked to a recorded ${compatiblePolicy.type.toLowerCase()} policy.`], explanation: `Wardkeep can evaluate the recorded insurance relationship for ${primary.label}.` }
      : { applicable: true, status: 'UNKNOWN', missingInputs: [`${expectedPolicyType} policy relationship`], historicalFacts: { residenceId: primary.id, residenceLabel: primary.label, tenure: primary.tenure, isPrimaryResidence: primary.isPrimaryResidence, insurancePolicyId: null, insurancePolicyType: null, relationshipState: 'UNKNOWN', renewalDate: null }, explanation: `Wardkeep does not have a recorded ${expectedPolicyType.toLowerCase()} policy relationship for ${primary.label}. This does not mean the residence is uninsured.`, recommendedAction: `Link insurance for ${primary.label}.`, actionTarget: { href: `/properties/${primary.id}` } };

  const tax: ReadinessCheckOverride = primary.tenure === 'RENTED' || primary.tenure === 'OTHER'
    ? { applicable: false }
    : compatiblePolicy?.propertyTaxEscrow !== null && compatiblePolicy?.propertyTaxEscrow !== undefined
      ? { applicable: true, status: 'INFO', historicalFacts: { residenceId: primary.id, residenceLabel: primary.label, taxSource: 'ESCROWED', escrowed: true }, supportingEvidence: [`Property tax for ${primary.label} is recorded as mortgage-escrowed.`], explanation: `Property tax for ${primary.label} is recorded as mortgage-escrowed.` }
      : { applicable: true, status: 'UNKNOWN', missingInputs: ['Recorded property-tax handling'], historicalFacts: { residenceId: primary.id, residenceLabel: primary.label, taxSource: 'UNKNOWN', escrowed: false }, explanation: `Wardkeep cannot determine how property tax for ${primary.label} is handled from the recorded information.`, recommendedAction: `Record how property tax is handled for ${primary.label}.`, actionTarget: { href: `/properties/${primary.id}` } };

  const tasks = primary.homeAssets.flatMap((asset) => asset.tasks.map((task) => ({ ...task, assetId: asset.id, assetName: asset.name, days: task.dueDate ? daysUntil(task.dueDate, now) : null })));
  const dated = tasks.filter((task) => task.dueDate !== null).sort((left, right) => left.days! - right.days!);
  const overdue = dated.filter((task) => task.days! < 0);
  const due = dated.filter((task) => task.days === 0);
  const approaching = dated.filter((task) => task.days! > 0 && task.days! <= 30);
  const next = dated[0];
  const taskFacts = { residenceId: primary.id, residenceLabel: primary.label, dueTaskCount: due.length, overdueTaskCount: overdue.length, approachingTaskCount: approaching.length, nextTask: next ? { taskId: next.id, taskName: next.name, assetId: next.assetId, assetName: next.assetName, dueDate: next.dueDate!.toISOString().slice(0, 10), status: next.days! < 0 ? 'OVERDUE' : next.days === 0 ? 'DUE' : 'APPROACHING' } : null };
  const maintenance: ReadinessCheckOverride = tasks.length === 0
    ? { applicable: true, status: 'HEALTHY', historicalFacts: taskFacts, explanation: `No active home-maintenance tasks are recorded for ${primary.label}.` }
    : dated.length === 0
      ? { applicable: true, status: 'UNKNOWN', missingInputs: ['Home-maintenance due date'], historicalFacts: taskFacts, explanation: `Wardkeep cannot evaluate maintenance timing for ${primary.label} until a due date is recorded.` }
      : overdue.length > 0 || due.length > 0
        ? { applicable: true, status: 'WARNING', historicalFacts: taskFacts, supportingEvidence: [`${primary.label} has ${overdue.length} overdue and ${due.length} due maintenance task${overdue.length + due.length === 1 ? '' : 's'}.`], explanation: overdue.length > 0 ? `${primary.label} has ${overdue.length} overdue maintenance task${overdue.length === 1 ? '' : 's'}.` : `${next!.name} for ${primary.label} is due today.`, recommendedAction: `Review ${next!.name} for ${primary.label}.`, actionTarget: { href: '/home-maintenance' } }
        : approaching.length > 0
          ? { applicable: true, status: 'ATTENTION', historicalFacts: taskFacts, explanation: `${next!.name} for ${primary.label} is due in ${next!.days} days.`, recommendedAction: `Review ${next!.name} for ${primary.label}.`, actionTarget: { href: '/home-maintenance' } }
          : { applicable: true, status: 'HEALTHY', historicalFacts: taskFacts, explanation: `No recorded home-maintenance task for ${primary.label} is due within 30 days.` };

  return { 'residence-insurance-relationship': insurance, 'residence-property-tax': tax, 'residence-maintenance-timing': maintenance };
}
