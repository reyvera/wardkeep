'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import {
  Shield,
  TrendingUp,
  Wallet,
  PiggyBank,
  AlertTriangle,
  Lightbulb,
  Activity,
  BarChart3,
  Check,
  X,
  CalendarDays,
  ChevronRight,
} from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────────────

interface PillarScores {
  protection: number;
  provision: number;
  prosperity: number;
  peace: number;
}

interface Signal {
  capabilityId: string;
  type: 'risk' | 'opportunity' | 'milestone' | 'warning' | 'positive';
  magnitude: number;
  pillar: string;
  summary: string;
  weight?: number;
}

interface ReadinessResponse {
  evaluatedAt: string;
  modelVersion: number;
  model: {
    effectiveDate: string;
    directWeights: { protection: number; provision: number; prosperity: number };
    peaceIsDerived: boolean;
  };
  overall: number;
  pillars: PillarScores;
  signals: Signal[];
  topRisks: Signal[];
  topOpportunities: Signal[];
  history: Array<{
    overall: number;
    pillars: PillarScores;
    recordedAt: string;
    modelVersion: number;
  }>;
  trendWindows: Array<{
    days: 7 | 30 | 90;
    delta: number | null;
    comparedTo: string | null;
    elapsedDays: number | null;
  }>;
  pillarTrends: Record<
    string,
    {
      direction: 'improving' | 'declining' | 'steady' | 'not_enough_history';
      label: string;
      delta: number | null;
      comparedTo: string | null;
      elapsedDays: number | null;
    }
  >;
  overallAssessment: {
    state: 'known' | 'partial' | 'not_evaluated';
    score: number | null;
    coverage: number;
    evaluatedCapabilities: string[];
  };
  coverage: number;
  pillarCoverage: Record<'protection' | 'provision' | 'prosperity', number>;
  pillarAssessments: Record<
    string,
    {
      state: 'known' | 'partial' | 'not_evaluated';
      score: number | null;
      coverage: number;
      evaluatedCapabilities: string[];
    }
  >;
  dataFreshness: {
    synchronizedAccounts: number;
    manualAccounts: number;
    staleAccounts: number;
    lastSynchronizedAt: string | null;
  };
  recentChanges: Array<{
    pillar: string;
    previous: number;
    current: number;
    delta: number;
    comparedTo: string;
    reason: string | null;
  }>;
  changeWindow: 'since_last_visit' | 'since_last_snapshot' | 'none';
}

interface InsurancePolicySummary {
  id: string;
  provider: string;
  type: string;
  nickname: string | null;
  premium: string | null;
  premiumFrequency: 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL' | string;
  renewalDate: string | null;
  deductible: string | null;
  coverageAmount: string | null;
  isActive: boolean;
}

interface IncomeSourceSummary {
  id: string;
  name: string;
  nextExpectedDate: string | null;
  expectedNetAmount: string | null;
}
interface SpendingStatsSummary {
  monthlyTrend: Array<{ month: string; income: number; expenses: number }>;
  categoryChanges: Array<{
    categoryId: string | null;
    name: string;
    amount: number;
    previousAmount: number;
    change: number;
  }>;
}
interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  detail: string;
  href: string;
}

interface HistoryModel {
  modelVersion: number;
  snapshotCount: number;
  firstRecordedAt: string;
  lastRecordedAt: string;
  isActive: boolean;
}

interface LegacyHistoryPoint {
  overall: number;
  recordedAt: string;
  modelVersion: number;
}

interface Recommendation {
  id: string;
  capabilityId: string;
  signalSummary: string;
  action: string;
  actionHref: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  priority: 'critical' | 'high' | 'medium' | 'low';
  priorityExplanation: string;
  confidence: string;
  supportingData: string[];
  supportingCheckIds: string[];
  relevanceDate: string | null;
  assumptions: string;
  impactPreview: string;
  projectedPillarDelta: number | null;
  estimatedAmount: string | null;
  estimatedMonthlyAmount: string | null;
  estimatedAmountLabel: string | null;
  estimatedCompletionDays: number | null;
  status: 'ACTIVE' | 'DISMISSED' | 'COMPLETED' | 'RESOLVED';
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getScoreColor(score: number): string {
  if (score >= 85) return 'var(--status-positive)';
  if (score >= 60) return 'var(--status-attention)';
  return 'var(--status-critical)';
}

function actionPillar(capabilityId: string) {
  return capabilityId === 'insurance' || capabilityId === 'emergency-fund'
    ? 'Protection'
    : capabilityId === 'budgets' || capabilityId === 'cashflow' || capabilityId === 'planned-expenses'
      ? 'Provision'
      : capabilityId === 'accounts' || capabilityId === 'debt'
        ? 'Prosperity'
        : 'Household readiness';
}

function getScoreLabel(score: number): string {
  if (score >= 85) return 'Strong';
  if (score >= 80) return 'Generally well prepared';
  if (score >= 60) return 'Attention';
  if (score >= 40) return 'Warning';
  return 'Critical';
}

function getSignalIcon(type: Signal['type']) {
  switch (type) {
    case 'risk':
      return AlertTriangle;
    case 'warning':
      return AlertTriangle;
    case 'opportunity':
      return Lightbulb;
    case 'positive':
      return TrendingUp;
    case 'milestone':
      return Activity;
  }
}

function getSignalColor(type: Signal['type']): string {
  switch (type) {
    case 'risk':
      return 'var(--accent-red)';
    case 'warning':
      return 'var(--status-attention)';
    case 'opportunity':
      return 'var(--accent-blue)';
    case 'positive':
      return 'var(--accent-green)';
    case 'milestone':
      return 'var(--accent-green)';
  }
}

function coverageLabel(coverage: number, staleAccounts = 0): string {
  if (staleAccounts > 0) return 'Some account info may be out of date';
  if (coverage >= 75) return 'Most of your picture is filled in';
  if (coverage >= 40) return 'Some of your picture is filled in';
  if (coverage > 0) return 'Just a little information so far';
  return 'Not enough information yet';
}

function formatMoney(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

function daysUntilDate(value: string | null): number | null {
  if (!value) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(value).getTime() - today.getTime()) / 86_400_000);
}

function readinessSummary(score: number | null): string {
  if (score === null) return 'Add a few household records to begin your readiness assessment.';
  if (score >= 80) return 'Your household is generally well prepared.';
  if (score >= 60) return 'Your household is on a solid footing, with a few areas to strengthen.';
  return 'A few household areas deserve closer attention.';
}

const PILLAR_META: Record<string, { label: string; icon: typeof Shield; description: string }> = {
  protection: {
    label: 'Protection',
    icon: Shield,
    description: 'Money for surprises, insurance, and backup plans',
  },
  provision: {
    label: 'Provision',
    icon: Wallet,
    description: 'Day-to-day money, bills, and spending plan',
  },
  prosperity: {
    label: 'Prosperity',
    icon: TrendingUp,
    description: 'What you own, what you owe, and long-term progress',
  },
  peace: {
    label: 'Peace',
    icon: PiggyBank,
    description: 'A derived view of unresolved household attention, not a separate life score',
  },
};

const SIGNAL_ACTIONS: Record<string, { href: string; label: string }> = {
  'emergency-fund': { href: '/accounts', label: 'Review money available now' },
  insurance: { href: '/insurance', label: 'Review policies' },
  'insurance-record-details': { href: '/insurance', label: 'Complete policy details' },
  'insurance-deductibles': { href: '/insurance', label: 'Review deductibles' },
  'estate-documents': { href: '/estate-documents', label: 'Review estate plans' },
  'income-sources': { href: '/income-sources', label: 'Review income sources' },
  'secondary-liquidity': { href: '/accounts', label: 'Review available credit' },
  'fixed-obligations': { href: '/external-commitments', label: 'Review external commitments' },
  dependents: { href: '/dependents', label: 'Review dependents' },
  'planned-expenses': { href: '/planned-expenses', label: 'Review planned expenses' },
  'vehicle-lease': { href: '/vehicles', label: 'Review vehicle plan' },
  'vehicle-maintenance': { href: '/vehicles', label: 'Review vehicle maintenance' },
  'home-assets': { href: '/home-maintenance', label: 'Review home maintenance' },
  budgets: { href: '/budget', label: 'Review budget' },
  cashflow: { href: '/dashboard/details', label: 'Review money flow' },
  recurring: { href: '/recurring', label: 'Review recurring bills' },
  accounts: { href: '/accounts', label: 'Review accounts' },
  debt: { href: '/debt', label: 'Review debt' },
};

function signalAction(signal: Signal): { href: string; label: string } {
  return (
    SIGNAL_ACTIONS[signal.capabilityId] ?? {
      href: `/dashboard/readiness/${signal.pillar}`,
      label: 'See what affects this',
    }
  );
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const [trendRange, setTrendRange] = useState<7 | 30 | 90>(30);
  const [selectedHistoryModel, setSelectedHistoryModel] = useState<number | null>(null);
  const readinessQuery = useQuery({
    queryKey: ['readiness'],
    queryFn: () => apiClient.get<ReadinessResponse>('/readiness'),
  });
  const insuranceQuery = useQuery({
    queryKey: ['insurance-policies'],
    queryFn: () => apiClient.get<InsurancePolicySummary[]>('/insurance/policies'),
  });
  const incomeSourcesQuery = useQuery({
    queryKey: ['income-sources'],
    queryFn: () => apiClient.get<IncomeSourceSummary[]>('/income-sources'),
  });
  const spendingStatsQuery = useQuery({
    queryKey: ['spending-stats'],
    queryFn: () => apiClient.get<SpendingStatsSummary>('/transactions/stats'),
  });
  const timelineQuery = useQuery({
    queryKey: ['timeline', 30],
    queryFn: () => apiClient.get<TimelineEvent[]>('/timeline/upcoming?days=30'),
  });
  const recommendationsQuery = useQuery({
    queryKey: ['recommendations'],
    queryFn: () => apiClient.get<Recommendation[]>('/recommendations'),
    enabled: readinessQuery.isSuccess,
  });
  const historyModelsQuery = useQuery({
    queryKey: ['readiness-history-models'],
    queryFn: () => apiClient.get<HistoryModel[]>('/readiness/history/models'),
    enabled: readinessQuery.isSuccess,
  });
  const legacyHistoryQuery = useQuery({
    queryKey: ['readiness-history', selectedHistoryModel],
    queryFn: () =>
      apiClient.get<LegacyHistoryPoint[]>(
        `/readiness/history?days=90&modelVersion=${selectedHistoryModel}`,
      ),
    enabled:
      selectedHistoryModel !== null && selectedHistoryModel !== readinessQuery.data?.modelVersion,
  });
  const updateRecommendationMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'COMPLETED' | 'DISMISSED' }) =>
      apiClient.patch(`/recommendations/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recommendations'] }),
  });

  if (readinessQuery.isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-page-title">Dashboard</h1>
          <Link href="/dashboard/details" className="btn-ghost text-xs">
            <BarChart3 size={14} />
            Spending Details
          </Link>
        </div>
        <div className="grid gap-6">
          <div className="card">
            <div className="skeleton h-32 w-full" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="card">
                <div className="skeleton h-20 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (readinessQuery.isError) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-page-title">Dashboard</h1>
          <Link href="/dashboard/details" className="btn-ghost text-xs">
            <BarChart3 size={14} />
            Spending Details
          </Link>
        </div>
        <div className="card text-center py-12">
          <p className="text-content-secondary">
            Unable to compute readiness. Make sure you have accounts and transactions set up.
          </p>
        </div>
      </div>
    );
  }

  const data = readinessQuery.data!;
  const observedOverall = data.overallAssessment.score;
  const scoreColor =
    observedOverall === null ? 'var(--text-tertiary)' : getScoreColor(observedOverall);
  const scoreLabel = observedOverall === null ? 'Unknown' : getScoreLabel(observedOverall);
  const scoredPillars = Object.entries(data.pillars).filter(
    ([key]) => key !== 'peace' && data.pillarAssessments[key]?.score !== null,
  );
  const strongest = scoredPillars.sort((a, b) => b[1] - a[1])[0];
  const weakest = scoredPillars.sort((a, b) => a[1] - b[1])[0];
  const history = data.history.slice(-90);
  const historyModels = historyModelsQuery.data ?? [];
  const hasMultipleHistoryModels = historyModels.length > 1;
  const viewingLegacyHistory =
    selectedHistoryModel !== null && selectedHistoryModel !== data.modelVersion;
  const selectedTrendWindow = data.trendWindows.find((trend) => trend.days === trendRange) ?? {
    days: trendRange,
    delta: null,
    comparedTo: null,
    elapsedDays: null,
  };
  const canCompareTrend =
    data.overallAssessment.state !== 'not_evaluated' &&
    observedOverall !== null &&
    selectedTrendWindow?.delta !== null &&
    selectedTrendWindow.comparedTo !== null &&
    selectedTrendWindow.elapsedDays !== null;
  const visibleTrendHistory = canCompareTrend
    ? [
        ...history.filter(
          (point) =>
            new Date(point.recordedAt).getTime() >=
            new Date(selectedTrendWindow.comparedTo!).getTime(),
        ),
        { overall: observedOverall!, pillars: data.pillars, recordedAt: data.evaluatedAt },
      ]
    : [];
  const activeRecommendations = (recommendationsQuery.data ?? [])
    .filter((recommendation) => recommendation.status === 'ACTIVE')
    .slice(0, 3);
  const [recommendedNextStep, ...additionalRecommendations] = activeRecommendations;
  const activePolicies = insuranceQuery.data?.filter((policy) => policy.isActive) ?? [];
  const policyDetailsNeeded = activePolicies.filter(
    (policy) => !policy.renewalDate || !policy.deductible || !policy.coverageAmount,
  ).length;
  const policyRenewalsNeedingAttention = activePolicies.filter((policy) => {
    if (!policy.renewalDate) return false;
    return new Date(policy.renewalDate).getTime() - Date.now() <= 30 * 86_400_000;
  }).length;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntil = (date: string) =>
    Math.ceil((new Date(date).getTime() - today.getTime()) / 86_400_000);
  const comingUp = (timelineQuery.data ?? []).slice(0, 5);
  const nextExpectedIncome = (incomeSourcesQuery.data ?? [])
    .filter((source) => source.nextExpectedDate && daysUntil(source.nextExpectedDate) >= 0)
    .sort(
      (a, b) => new Date(a.nextExpectedDate!).getTime() - new Date(b.nextExpectedDate!).getTime(),
    )[0];
  const recentSpending = spendingStatsQuery.data?.monthlyTrend.slice(-2) ?? [];
  const currentSpending = recentSpending[1];
  const previousSpending = recentSpending[0];
  const spendingDelta =
    currentSpending && previousSpending
      ? currentSpending.expenses - previousSpending.expenses
      : null;
  const largestCategoryChange = spendingStatsQuery.data?.categoryChanges[0];
  const recordedNet = currentSpending ? currentSpending.income - currentSpending.expenses : null;
  const savingsRate =
    currentSpending && currentSpending.income > 0 ? recordedNet! / currentSpending.income : null;
  const incompletePillars = Object.entries(data.pillarAssessments).filter(
    ([pillar, assessment]) => pillar !== 'peace' && assessment.state !== 'known',
  );
  const evaluatedChecks = data.overallAssessment.evaluatedCapabilities.length;
  const totalChecks =
    data.coverage > 0 ? Math.max(evaluatedChecks, Math.round(evaluatedChecks / (data.coverage / 100))) : 0;
  const unknownChecks = Math.max(0, totalChecks - evaluatedChecks);
  const nearestRenewal = activePolicies
    .filter((policy) => policy.renewalDate && (daysUntilDate(policy.renewalDate) ?? -1) >= 0)
    .sort((a, b) => new Date(a.renewalDate!).getTime() - new Date(b.renewalDate!).getTime())[0];
  const nextAction = recommendedNextStep;
  const attentionCount = data.topRisks.length;
  const actionAmount = nextAction?.estimatedAmount
    ? Number(nextAction.estimatedAmount)
    : nearestRenewal?.premium
      ? Number(nearestRenewal.premium) * (nearestRenewal.premiumFrequency === 'MONTHLY' ? 12 : 1)
      : null;
  const actionTitle =
    nextAction?.capabilityId === 'insurance' && actionAmount !== null && nearestRenewal?.type === 'AUTO'
      ? `Reserve ${formatMoney(actionAmount)} for auto insurance`
      : nextAction?.action ?? 'Review household readiness';

  return (
    <div>
      <section className="mx-auto max-w-2xl pb-10">
        <header className="border-b border-edge pb-6">
          <div className="flex items-center gap-3 text-content-primary">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-surface-elevated"><Shield size={18} className="text-content-primary" /></span>
            <span className="font-serif text-2xl font-semibold tracking-tight">Wardkeep</span>
            <span className="hidden h-6 border-l border-edge sm:block" />
            <span className="hidden text-sm italic text-content-secondary sm:block">Guard your ground.</span>
          </div>
          <div className="mt-6 flex items-start justify-between gap-4">
            <div><h1 className="text-2xl font-semibold tracking-[-0.03em]">Good morning.</h1><p className="mt-1 text-base text-content-secondary">Here’s your household today.</p></div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-elevated text-sm font-medium text-content-secondary" aria-label="Household profile">WK</span>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-6 border-b border-edge py-6 sm:grid-cols-2">
          <div>
            <p className="finance-section-title">Household readiness</p>
            <div className="mt-2 flex items-end gap-2"><span className="text-6xl font-semibold leading-none tracking-[-0.07em] tabular-nums">{observedOverall ?? '—'}</span><span className="mb-1 text-2xl text-content-tertiary">/100</span></div>
            <p className="mt-2 text-sm font-medium text-content-primary">{readinessSummary(observedOverall).replace('Your household is ', '').replace('.', '')}.</p>
            {selectedTrendWindow?.delta !== null && selectedTrendWindow?.delta !== undefined && <p className={`mt-2 text-sm ${selectedTrendWindow.delta >= 0 ? 'status-positive' : 'status-critical'}`}>{selectedTrendWindow.delta >= 0 ? '↑' : '↓'} {Math.abs(selectedTrendWindow.delta)} since last week</p>}
          </div>
          <div className="border-l border-edge pl-5">
            <p className="finance-section-title">Coverage</p>
            <p className="mt-2 text-4xl font-semibold leading-none tabular-nums">{data.coverage}%</p>
            <p className="mt-2 text-sm leading-5 text-content-secondary">Wardkeep can assess most of your household picture.</p>
            <p className="mt-2 text-xs text-content-tertiary">{evaluatedChecks} checks evaluated{unknownChecks > 0 ? ` · ${unknownChecks} area${unknownChecks === 1 ? '' : 's'} unknown` : ''}</p>
          </div>
        </section>

        <section className="py-6">
          <h2 className="finance-section-title">The four pillars</h2>
          <div className="mt-2">
            {Object.entries(data.pillars).map(([key, score]) => {
              const assessment = data.pillarAssessments[key];
              const visualScore = assessment?.score === null || !assessment ? 0 : score;
              const color = assessment?.score === null || !assessment ? 'var(--status-unknown)' : getScoreColor(score);
              const Icon = PILLAR_META[key]?.icon ?? Shield;
              const state = assessment?.score === null ? 'Unknown' : key === 'protection' && score >= 70 ? 'Good, with gaps' : key === 'provision' && score < 85 ? 'Needs attention' : getScoreLabel(score);
              return <Link key={key} href={`/dashboard/readiness/${key}`} className="group grid grid-cols-[3.4rem_minmax(0,1fr)_1.15rem] items-center gap-3 border-b border-edge py-3 first:border-t hover:bg-surface-elevated">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-elevated"><Icon size={21} className="text-content-secondary" /></span>
                <span className="min-w-0"><span className="flex items-baseline gap-3"><span className="text-base font-semibold text-content-primary">{PILLAR_META[key]?.label ?? key}</span><span className="text-lg font-semibold tabular-nums text-content-primary">{assessment?.score === null ? '—' : score}</span><span className="min-w-0 truncate text-xs font-medium" style={{ color }}>{state}</span></span><span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-elevated"><span className="block h-full rounded-full" style={{ width: `${visualScore}%`, backgroundColor: color }} /></span></span>
                <ChevronRight size={18} className="text-content-tertiary transition-transform group-hover:translate-x-0.5" />
              </Link>;
            })}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-accent-yellow/25 bg-accent-yellow/5">
          <div className="flex items-center justify-between gap-3 px-5 py-4"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-yellow/15"><AlertTriangle size={18} className="status-attention" /></span><div><h2 className="finance-section-title text-accent-yellow">Needs attention</h2><p className="mt-1 text-sm text-content-primary">{attentionCount} area{attentionCount === 1 ? '' : 's'} currently have the biggest impact on readiness.</p></div></div><Link href="/recommendations" className="text-sm text-accent-blue">View all</Link></div>
          {nextAction && <div className="flex flex-col gap-4 border-t border-accent-yellow/15 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="finance-section-title text-accent-yellow">Next best action</p><h3 className="mt-1 text-base font-semibold text-content-primary">{actionTitle}</h3><p className="mt-1 text-xs text-content-secondary">{actionPillar(nextAction.capabilityId)} · {nextAction.priority === 'critical' ? 'Urgent' : `${nextAction.priority[0].toUpperCase()}${nextAction.priority.slice(1)} impact`}{nextAction.estimatedCompletionDays ? ` · ~${nextAction.estimatedCompletionDays} minutes` : ''}</p></div><Link href={nextAction.actionHref} className="btn-primary shrink-0 text-sm">{nextAction.action}<ChevronRight size={15} /></Link></div>}
        </section>

        <section className="mt-6 rounded-2xl border border-edge px-5 py-4">
          <div className="flex items-center justify-between"><div className="flex items-center gap-2"><CalendarDays size={17} className="status-info" /><h2 className="finance-section-title">Coming up</h2></div><Link href="/timeline" className="text-sm text-accent-blue">View all</Link></div>
          <div className="mt-3 divide-y divide-edge">{comingUp.slice(0, 3).map((event) => <Link key={event.id} href={event.href} className="grid grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-3 py-3 first:pt-0"><span className="min-w-0 text-sm text-content-primary">{event.title}</span><span className="text-xs text-content-secondary">{new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span><ChevronRight size={15} className="text-content-tertiary" /></Link>)}{comingUp.length === 0 && <p className="py-2 text-sm text-content-secondary">No recorded household events are coming up.</p>}</div>
        </section>
      </section>

      <div className="hidden">
      {/* Header with link to detailed analytics */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-page-title">Dashboard</h1>
        <div className="flex items-center gap-2">
          <Link href="/dashboard/scenarios" className="btn-ghost text-xs">
            Compare readiness
          </Link>
          <Link href="/dashboard/details" className="btn-ghost text-xs">
            <BarChart3 size={14} />
            Financial overview
          </Link>
        </div>
      </div>

      {/* Overall score and explainable trend */}
      <div className="card mb-6">
        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* Score ring */}
          <div className="relative w-36 h-36 flex-shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="var(--bg-elevated)"
                strokeWidth="8"
              />
              {observedOverall !== null && (
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke={scoreColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${observedOverall * 2.64} 264`}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold text-content-primary">
                {observedOverall === null ? '—' : `${observedOverall}%`}
              </span>
              <span className="text-xs font-medium" style={{ color: scoreColor }}>
                {scoreLabel}
              </span>
            </div>
          </div>

          {/* Summary text */}
          <div className="flex-1 text-center md:text-left">
            <h2 className="text-xl font-semibold text-content-primary mb-1">
              Your household picture
            </h2>
            <p className="text-sm text-content-secondary">
              {observedOverall === null ? (
                'Add your accounts and everyday spending so Wardkeep can give you a useful picture.'
              ) : (
                <>
                  {strongest && (
                    <>
                      Looking strongest:{' '}
                      <span className="text-content-primary">
                        {PILLAR_META[strongest[0]]?.label} {strongest[1]}
                      </span>
                      .{' '}
                    </>
                  )}
                  {weakest && (
                    <>
                      Needs the most attention:{' '}
                      <span className="text-content-primary">
                        {PILLAR_META[weakest[0]]?.label} {weakest[1]}
                      </span>
                      .{' '}
                    </>
                  )}
                  {data.overallAssessment.state === 'partial'
                    ? 'Wardkeep is still missing some information.'
                    : 'This is based on the information you have added so far.'}
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-4 mt-3 text-xs text-content-tertiary">
              <span className={data.dataFreshness.staleAccounts > 0 ? 'text-accent-yellow' : ''}>
                {coverageLabel(data.coverage, data.dataFreshness.staleAccounts)} · Wardkeep has{' '}
                {data.coverage}% of the information it checks
              </span>
              <span className={data.dataFreshness.staleAccounts > 0 ? 'text-accent-yellow' : ''}>
                {data.dataFreshness.staleAccounts > 0
                  ? `${data.dataFreshness.staleAccounts} account${data.dataFreshness.staleAccounts === 1 ? '' : 's'} may be outdated`
                  : `${data.dataFreshness.synchronizedAccounts} synced · ${data.dataFreshness.manualAccounts} manual`}
              </span>
              <span>
                Model v{data.modelVersion} · Protection {data.model.directWeights.protection * 100}%
                · Provision {data.model.directWeights.provision * 100}% · Prosperity{' '}
                {data.model.directWeights.prosperity * 100}% · Peace derived
              </span>
            </div>
            <div className="mt-3">
              <div className="flex items-center gap-1" aria-label="Readiness trend range">
                {([7, 30, 90] as const).map((days) => {
                  const isSelected = trendRange === days;
                  const isAvailable = data.trendWindows.some(
                    (trend) => trend.days === days && trend.delta !== null,
                  );
                  return (
                    <button
                      type="button"
                      key={days}
                      onClick={() => setTrendRange(days)}
                      className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-accent-blue text-white'
                          : 'text-content-tertiary hover:bg-surface-tertiary hover:text-content-primary'
                      }`}
                      aria-pressed={isSelected}
                    >
                      {days}d{!isAvailable ? ' ·' : ''}
                    </button>
                  );
                })}
              </div>
              {canCompareTrend ? (
                <>
                  {data.overallAssessment.state === 'partial' && (
                    <p className="mt-2 text-xs text-content-tertiary">
                      How this picture has changed based on what Wardkeep can check so far.
                    </p>
                  )}
                  <p
                    className={`text-xs font-medium ${
                      data.overallAssessment.state === 'partial' ? 'mt-1' : 'mt-2'
                    } ${selectedTrendWindow.delta! >= 0 ? 'text-accent-green' : 'text-accent-red'}`}
                  >
                    {selectedTrendWindow.delta! >= 0 ? '↑' : '↓'}{' '}
                    {Math.abs(selectedTrendWindow.delta!)} over {selectedTrendWindow.elapsedDays}{' '}
                    days
                  </p>
                  <svg
                    viewBox="0 0 180 36"
                    className="w-full max-w-xs h-9 mt-2"
                    aria-label={`${trendRange}-day readiness trend`}
                  >
                    <polyline
                      fill="none"
                      stroke={scoreColor}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={visibleTrendHistory
                        .map(
                          (point, index) =>
                            `${(index / (visibleTrendHistory.length - 1)) * 180},${34 - point.overall * 0.32}`,
                        )
                        .join(' ')}
                    />
                  </svg>
                </>
              ) : (
                <p className="mt-2 text-xs text-content-tertiary">
                  No recorded comparison is available for this period yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {hasMultipleHistoryModels && (
        <section className="card mb-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="card-title">READINESS HISTORY</h2>
              <p className="mt-1 text-sm text-content-secondary">
                Each scoring model is shown as its own series. Wardkeep does not compare scores
                across model versions.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {historyModels.map((model) => {
                const selected = (selectedHistoryModel ?? data.modelVersion) === model.modelVersion;
                const label = model.isActive
                  ? `Current model v${model.modelVersion}`
                  : model.modelVersion === 1
                    ? 'Legacy five-pillar model'
                    : `Legacy model v${model.modelVersion}`;
                return (
                  <button
                    key={model.modelVersion}
                    type="button"
                    className={selected ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
                    aria-pressed={selected}
                    onClick={() =>
                      setSelectedHistoryModel(model.isActive ? null : model.modelVersion)
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          {viewingLegacyHistory && (
            <div className="mt-4 border-t border-edge pt-4">
              {legacyHistoryQuery.isLoading ? (
                <div className="skeleton h-16 w-full" />
              ) : legacyHistoryQuery.isError ? (
                <p className="text-sm text-content-secondary">
                  That legacy history is unavailable right now.
                </p>
              ) : (legacyHistoryQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-content-secondary">
                  No snapshots are available in the last 90 days for this legacy model.
                </p>
              ) : (
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-content-secondary">
                  {legacyHistoryQuery.data!.slice(-5).map((point) => (
                    <span key={point.recordedAt}>
                      {new Date(point.recordedAt).toLocaleDateString()} ·{' '}
                      <strong className="text-content-primary">{point.overall}%</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Pillar Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
        {Object.entries(data.pillars).map(([key, score]) => {
          const meta = PILLAR_META[key];
          if (!meta) return null;
          const Icon = meta.icon;
          const assessment = data.pillarAssessments[key];
          const color =
            assessment?.score === null || !assessment
              ? 'var(--text-tertiary)'
              : getScoreColor(score);
          const coverage = assessment?.coverage ?? 0;
          const pillarSignals = data.signals.filter((signal) => signal.pillar === key).slice(0, 2);
          const trend = data.pillarTrends[key];
          return (
            <Link
              href={`/dashboard/readiness/${key}`}
              key={key}
              className="card block transition-colors hover:border-[var(--accent-blue)]"
            >
              <div className="flex items-center gap-2 mb-3">
                <Icon size={16} style={{ color }} />
                <span className="text-sm font-medium text-content-primary">{meta.label}</span>
              </div>
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-2xl font-bold" style={{ color }}>
                  {assessment?.score === null || !assessment ? '—' : `${score}%`}
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${assessment?.score === null ? 0 : score}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
              <p className="text-xs text-content-tertiary mt-2">
                {key === 'peace'
                  ? 'Based on the other areas above'
                  : `${coverageLabel(coverage, data.dataFreshness.staleAccounts)} · Wardkeep can check ${coverage}% here`}
              </p>
              {trend && (
                <p
                  className={`text-xs mt-1 ${
                    trend.direction === 'improving'
                      ? 'text-accent-green'
                      : trend.direction === 'declining'
                        ? 'text-accent-red'
                        : 'text-content-tertiary'
                  }`}
                >
                  {trend.direction === 'improving'
                    ? '↑'
                    : trend.direction === 'declining'
                      ? '↓'
                      : '•'}{' '}
                  {trend.label}
                  {trend.elapsedDays ? ` over ${trend.elapsedDays} days` : ''}
                </p>
              )}
              {pillarSignals.map((signal, index) => (
                <p
                  key={`${signal.capabilityId}-${signal.type}-${index}`}
                  className="text-xs text-content-secondary mt-1 line-clamp-2"
                >
                  {signal.summary}
                </p>
              ))}
            </Link>
          );
        })}
      </div>

      </div>

      <div className="hidden">
      {incompletePillars.length > 0 && (
        <section className="card mb-6 border-accent-blue/20 bg-accent-blue/5">
          <h2 className="card-title">COMPLETE YOUR HOUSEHOLD PICTURE</h2>
          <p className="mt-1 text-sm text-content-secondary">
            These areas are not fully evaluated yet. Adding records improves what Wardkeep can
            explain; it does not assume an unrecorded area is healthy or unhealthy.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {incompletePillars.map(([pillar, assessment]) => (
              <Link
                key={pillar}
                href={`/dashboard/readiness/${pillar}`}
                className="btn-secondary text-xs"
              >
                {PILLAR_META[pillar]?.label ?? pillar} · {assessment.coverage}% checked
              </Link>
            ))}
          </div>
        </section>
      )}

      {recommendedNextStep && (
        <section className="card mb-6 border-accent-blue/30 bg-accent-blue/5">
          <p className="card-title text-accent-blue">Recommended next step</p>
          <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-content-primary">
                {recommendedNextStep.signalSummary}
              </h2>
              <p className="mt-1 text-sm text-content-secondary">
                {recommendedNextStep.impactPreview}
              </p>
              <p className="mt-2 text-xs text-content-tertiary">
                How serious: {recommendedNextStep.severity} · Needs attention:{' '}
                {recommendedNextStep.priority} · Info quality:{' '}
                {Math.round(Number(recommendedNextStep.confidence) * 100)}%
                {recommendedNextStep.relevanceDate
                  ? ` · relevant by ${new Date(recommendedNextStep.relevanceDate).toLocaleDateString()}`
                  : ''}
              </p>
              {recommendedNextStep.priorityExplanation && (
                <p className="mt-1 text-xs text-content-tertiary">
                  Why this is suggested: {recommendedNextStep.priorityExplanation}
                </p>
              )}
              {recommendedNextStep.supportingCheckIds.length > 0 && (
                <p className="mt-1 text-xs text-content-tertiary">
                  Triggered by: {recommendedNextStep.supportingCheckIds.join(' · ')}
                </p>
              )}
              {recommendedNextStep.supportingData.length > 0 && (
                <details className="mt-1 text-xs text-content-tertiary">
                  <summary className="cursor-pointer">Supporting data</summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {recommendedNextStep.supportingData.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link href={recommendedNextStep.actionHref} className="btn-primary text-sm">
                {recommendedNextStep.action}
              </Link>
              <button
                onClick={() =>
                  updateRecommendationMutation.mutate({
                    id: recommendedNextStep.id,
                    status: 'COMPLETED',
                  })
                }
                className="btn-ghost p-2 text-content-tertiary hover:text-accent-green"
                title="Mark recommendation complete"
                aria-label="Mark recommendation complete"
              >
                <Check size={15} />
              </button>
            </div>
          </div>
        </section>
      )}

      {!insuranceQuery.isLoading && (
        <section className="card mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Shield size={20} className="mt-0.5 text-accent-blue" />
            <div>
              <h2 className="text-base font-semibold text-content-primary">Policy records</h2>
              {activePolicies.length === 0 ? (
                <p className="mt-1 text-sm text-content-secondary">
                  No active policies recorded. Add the policies you want Wardkeep to track.
                </p>
              ) : (
                <p className="mt-1 text-sm text-content-secondary">
                  {activePolicies.length} active · {policyRenewalsNeedingAttention} renewal
                  {policyRenewalsNeedingAttention === 1 ? '' : 's'} needing attention ·{' '}
                  {policyDetailsNeeded} record{policyDetailsNeeded === 1 ? '' : 's'} missing key
                  details
                </p>
              )}
            </div>
          </div>
          <Link href="/insurance" className="btn-secondary whitespace-nowrap">
            Review policies
          </Link>
        </section>
      )}

      {!incomeSourcesQuery.isLoading && (
        <section className="card mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-content-primary">Next expected income</h2>
            {nextExpectedIncome?.nextExpectedDate ? (
              <p className="mt-1 text-sm text-content-secondary">
                {nextExpectedIncome.name} ·{' '}
                {new Date(nextExpectedIncome.nextExpectedDate).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                })}
                {nextExpectedIncome.expectedNetAmount
                  ? ` · $${Number(nextExpectedIncome.expectedNetAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : ''}
              </p>
            ) : (
              <p className="mt-1 text-sm text-content-secondary">
                No next expected income date recorded.
              </p>
            )}
            <p className="mt-1 text-xs text-content-tertiary">
              Recorded household planning context; not a predicted paycheck.
            </p>
          </div>
          <Link href="/income-sources" className="btn-secondary whitespace-nowrap">
            Review income
          </Link>
        </section>
      )}

      {!spendingStatsQuery.isLoading && currentSpending && (
        <section className="card mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-content-primary">
              This month’s recorded spending
            </h2>
            <p className="mt-1 text-sm text-content-secondary">
              $
              {currentSpending.expenses.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
              {spendingDelta === null
                ? ''
                : ` · ${spendingDelta >= 0 ? '$' : '-$'}${Math.abs(spendingDelta).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${spendingDelta >= 0 ? 'more' : 'less'} than last month`}
            </p>
            {recordedNet !== null && (
              <p
                className={`mt-1 text-xs ${recordedNet >= 0 ? 'text-accent-green' : 'text-accent-red'}`}
              >
                Recorded net: {recordedNet >= 0 ? '+' : '-'}$
                {Math.abs(recordedNet).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                {savingsRate !== null
                  ? ` · ${(savingsRate * 100).toFixed(0)}% of recorded income`
                  : ''}
              </p>
            )}
            {largestCategoryChange && (
              <p className="mt-1 text-xs text-content-secondary">
                Largest category change: {largestCategoryChange.name} ·{' '}
                {largestCategoryChange.change >= 0 ? '$' : '-$'}
                {Math.abs(largestCategoryChange.change).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
            )}
            <p className="mt-1 text-xs text-content-tertiary">
              Based on recorded debit and credit transactions; incomplete imports can change the
              comparison.
            </p>
          </div>
          <Link href="/dashboard/details" className="btn-secondary whitespace-nowrap">
            View trends
          </Link>
        </section>
      )}

      {/* Action-oriented next steps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="card-title">Needs attention</h3>
          {data.topRisks.length === 0 ? (
            <p className="text-sm text-content-tertiary">
              Nothing needs attention from the information Wardkeep has so far. Adding more details
              can make this more useful.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.topRisks.map((signal, i) => {
                const Icon = getSignalIcon(signal.type);
                const color = getSignalColor(signal.type);
                const action = signalAction(signal);
                return (
                  <li key={i} className="flex items-start gap-3">
                    <Icon size={16} className="mt-0.5 flex-shrink-0" style={{ color }} />
                    <div>
                      <p className="text-sm text-content-primary">{signal.summary}</p>
                      <Link
                        href={action.href}
                        className="mt-1 inline-block text-xs text-accent-blue hover:underline"
                      >
                        {action.label}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">More recommended actions</h3>
          {recommendationsQuery.isLoading ? (
            <p className="text-sm text-content-tertiary">Updating your recommendations…</p>
          ) : additionalRecommendations.length === 0 ? (
            <p className="text-sm text-content-tertiary">
              {recommendationsQuery.isError
                ? 'Recommendations are unavailable right now. Review the readiness factors above for current next steps.'
                : recommendedNextStep
                  ? 'No additional actions need attention right now.'
                  : 'No active recommendations right now. Add more household information for a broader assessment.'}
            </p>
          ) : (
            <ul className="space-y-3">
              {additionalRecommendations.map((recommendation) => {
                const priorityColor =
                  recommendation.priority === 'critical'
                    ? 'var(--accent-red)'
                    : recommendation.priority === 'high'
                      ? 'var(--accent-orange)'
                      : recommendation.priority === 'medium'
                        ? 'var(--accent-yellow)'
                        : 'var(--accent-blue)';
                return (
                  <li key={recommendation.id} className="flex items-start gap-3">
                    <Lightbulb
                      size={16}
                      className="mt-0.5 flex-shrink-0"
                      style={{ color: priorityColor }}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="text-sm text-content-primary">
                        {recommendation.signalSummary}
                      </span>
                      <p className="text-xs text-content-tertiary mt-0.5">
                        How serious: {recommendation.severity} · Needs attention:{' '}
                        {recommendation.priority} · Info quality:{' '}
                        {Math.round(Number(recommendation.confidence) * 100)}%
                      </p>
                      {recommendation.relevanceDate && (
                        <p className="mt-0.5 text-xs text-content-secondary">
                          Relevant by {new Date(recommendation.relevanceDate).toLocaleDateString()}.
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-content-tertiary">
                        Assumption: {recommendation.assumptions}
                      </p>
                      {recommendation.priorityExplanation && (
                        <p className="mt-0.5 text-xs text-content-tertiary">
                          Why this is suggested: {recommendation.priorityExplanation}
                        </p>
                      )}
                      {recommendation.supportingData.length > 0 && (
                        <details className="mt-1 text-xs text-content-tertiary">
                          <summary className="cursor-pointer">Supporting data</summary>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4">
                            {recommendation.supportingData.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                      <p className="mt-1 text-xs text-content-secondary">
                        {recommendation.impactPreview}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Link
                          href={recommendation.actionHref}
                          className="text-xs text-accent-blue hover:underline"
                        >
                          {recommendation.action}
                        </Link>
                        <button
                          onClick={() =>
                            updateRecommendationMutation.mutate({
                              id: recommendation.id,
                              status: 'COMPLETED',
                            })
                          }
                          className="btn-ghost p-1 text-content-tertiary hover:text-accent-green"
                          title="Mark recommendation complete"
                          aria-label="Mark recommendation complete"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          onClick={() =>
                            updateRecommendationMutation.mutate({
                              id: recommendation.id,
                              status: 'DISMISSED',
                            })
                          }
                          className="btn-ghost p-1 text-content-tertiary hover:text-content-primary"
                          title="Dismiss recommendation"
                          aria-label="Dismiss recommendation"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-6">
        <h3 className="card-title">
          {data.changeWindow === 'since_last_visit'
            ? 'SINCE YOUR LAST VISIT'
            : 'SINCE YOUR LAST RECORDED CHECK'}
        </h3>
        {data.recentChanges.length === 0 ? (
          <p className="text-sm text-content-tertiary">
            No changes in this picture have been recorded yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {data.recentChanges.map((change) => {
              const label = PILLAR_META[change.pillar]?.label ?? change.pillar;
              return (
                <li key={change.pillar} className="flex items-start justify-between gap-4 text-sm">
                  <div>
                    <p className="text-content-primary">
                      {label} changed from {change.previous} to {change.current}
                    </p>
                    {change.reason && (
                      <p className="text-xs text-content-tertiary mt-1">{change.reason}</p>
                    )}
                  </div>
                  <span
                    className={
                      change.delta > 0
                        ? 'text-accent-green font-medium'
                        : 'text-accent-red font-medium'
                    }
                  >
                    {change.delta > 0 ? '↑' : '↓'} {Math.abs(change.delta)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-content-tertiary mt-4">
          Compared with the nearest daily check-in Wardkeep has for this period. Wardkeep explains a
          change when it can connect it to information you entered.
        </p>
      </div>

      <div className="card mt-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="card-title">COMING UP</h3>
            <p className="text-xs text-content-tertiary">Recorded dates in the next 30 days</p>
          </div>
          <Link
            href="/timeline"
            className="flex items-center gap-2 text-xs text-accent-blue hover:underline"
          >
            View timeline
            <CalendarDays size={19} />
          </Link>
        </div>
        {timelineQuery.isLoading ? (
          <div className="skeleton mt-4 h-16 w-full" />
        ) : comingUp.length === 0 ? (
          <p className="mt-4 text-sm text-content-tertiary">
            No upcoming recorded bills, future cash-flow events, income dates, planned expenses, or
            policy renewals in the next 30 days.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {comingUp.map((event) => (
              <li key={event.id} className="flex items-start justify-between gap-4 text-sm">
                <div>
                  <p className="text-content-primary">{event.title}</p>
                  <p className="mt-0.5 text-xs text-content-tertiary">{event.detail}</p>
                </div>
                <Link
                  href={event.href}
                  className="whitespace-nowrap text-xs text-accent-blue hover:underline"
                >
                  {new Date(event.date).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
    </div>
  );
}
