'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, Check, ChevronRight, Lightbulb, Sun, X } from 'lucide-react';

import { apiClient } from '@/lib/api-client';

interface MorningBrief {
  greeting: string;
  readiness: { score: number | null; state: 'known' | 'partial' | 'not_evaluated'; coverage: number };
  priority: { id?: string; summary: string; action: string; href: string; pillar?: string; priorityExplanation?: string; impactPreview?: string; supportingCheckIds?: string[] } | null;
  attentionCount?: number;
  currentRisk: string | null;
  observations?: Array<{ kind: 'budget_warning' | 'budget_overspent' | 'unusual_charge' | 'spending_shift' | 'categorization_review'; summary: string; action: string; href: string }>;
  annualContext?: Array<{ summary: string; date: string }>;
  seasonalContext?: string[];
  whatChanged?: {
    detailedHistoryAvailable: boolean;
    previousRecordedAt: string | null;
    changes: Array<{ checkId: string; title: string; pillar: string; status: string; previousStatus: string | null; classification: string; explanation: string | null; versionTransition: boolean }>;
    pillars: Array<{ pillar: string; previousScore: number; currentScore: number; delta: number }>;
  };
  upcoming: Array<{ id: string; date: string; title: string; detail: string; href: string }>;
}

interface AdvisorInsight {
  id: string;
  summary: string;
  action: string;
  actionHref: string;
  sourceCapabilities: string[];
}

interface RecommendationStatus {
  id: string;
  status: 'ACTIVE' | 'DISMISSED' | 'COMPLETED' | 'RESOLVED';
}

interface PeriodicBrief {
  periodDays: 7 | 30;
  readiness: { score: number | null; state: 'known' | 'partial' | 'not_evaluated'; coverage: number };
  scoreChange: { delta: number | null; comparedTo: string | null; elapsedDays: number | null };
  actionsCompleted: number;
  completedRecommendations: Array<{ summary: string; action: string; completedAt: string }>;
  observedRisks: string[];
  newRisks: string[];
  upcoming: Array<{ id: string; date: string; title: string; detail: string; href: string }>;
}

function readinessLabel(brief: MorningBrief) {
  if (brief.readiness.state === 'not_evaluated') return 'NOT ENOUGH INFORMATION YET';
  if (brief.readiness.state === 'partial') return 'PARTIAL PICTURE';
  return 'YOUR HOUSEHOLD PICTURE';
}

function coverageSummary(brief: MorningBrief) {
  if (brief.readiness.state === 'not_evaluated') {
    return 'Add a few more household details so Wardkeep can give you a useful picture.';
  }
  return `Wardkeep has ${brief.readiness.coverage}% of the information it checks.`;
}

function pillarLabel(pillar?: string) {
  if (!pillar) return null;
  return pillar.charAt(0).toUpperCase() + pillar.slice(1);
}

function normaliseSummary(value: string) {
  return value.trim().toLocaleLowerCase();
}

export default function BriefPage() {
  const [reviewPeriod, setReviewPeriod] = useState<7 | 30>(7);
  const [handledRecommendationId, setHandledRecommendationId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const brief = useQuery({
    queryKey: ['advisor', 'morning-brief'],
    queryFn: () => apiClient.get<MorningBrief>('/advisor/brief/daily'),
  });
  const insights = useQuery({
    queryKey: ['advisor', 'insights'],
    queryFn: () => apiClient.get<AdvisorInsight[]>('/advisor/insights'),
  });
  const recommendationStatuses = useQuery({
    queryKey: ['recommendations'],
    queryFn: () => apiClient.get<RecommendationStatus[]>('/recommendations'),
    enabled: Boolean(brief.data?.priority?.id),
  });
  const periodicBrief = useQuery({
    queryKey: ['advisor', 'periodic-brief', reviewPeriod],
    queryFn: () =>
      apiClient.get<PeriodicBrief>(
        `/advisor/brief/${reviewPeriod === 7 ? 'weekly' : 'monthly'}`,
      ),
  });
  const updateRecommendation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'COMPLETED' | 'DISMISSED' }) =>
      apiClient.patch(`/recommendations/${id}`, { status }),
    onSuccess: (_result, variables) => {
      setHandledRecommendationId(variables.id);
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    },
  });

  if (brief.isLoading) {
    return <div className="card"><div className="skeleton h-48 w-full" /></div>;
  }
  if (brief.isError || !brief.data) {
    return <div className="card py-12 text-center text-sm text-content-secondary">Your morning brief is unavailable right now.</div>;
  }

  const data = brief.data;
  const observations = (data.observations ?? []).filter((observation) =>
    normaliseSummary(observation.summary) !== normaliseSummary(data.currentRisk ?? '') &&
    normaliseSummary(observation.summary) !== normaliseSummary(data.priority?.summary ?? ''),
  );
  const annualContext = data.annualContext ?? [];
  const seasonalContext = data.seasonalContext ?? [];
  const priorityStatus = data.priority?.id
    ? recommendationStatuses.data?.find((recommendation) => recommendation.id === data.priority?.id)?.status
    : undefined;
  const canUpdatePriority = data.priority?.id && priorityStatus !== undefined && priorityStatus === 'ACTIVE';
  const attentionCount = data.attentionCount ?? (data.currentRisk ? 1 : 0);
  const historicalChanges = data.whatChanged;
  const hasHistoricalChanges = historicalChanges?.detailedHistoryAvailable && historicalChanges.changes.length > 0;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <div className="flex items-center gap-2 text-accent-yellow"><Sun size={20} /><span className="text-sm font-medium">MORNING BRIEF</span></div>
        <h1 className="mt-2 text-page-title">{data.greeting}</h1>
        <p className="mt-1 text-sm text-content-secondary">Your household today: what needs attention and what to do next.</p>
      </div>

      <section className="border-y border-edge py-4">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-content-tertiary">{readinessLabel(data)}</p>
            <p className="mt-1 text-sm leading-5 text-content-secondary">Current household strength.</p>
          </div>
          <div className="shrink-0 border-l border-edge pl-4 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-content-tertiary">Readiness</p>
            <p className="mt-1 text-4xl font-semibold leading-none tracking-[-0.05em] text-content-primary tabular-nums">
              {data.readiness.score === null ? '—' : data.readiness.score}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-edge pt-3 text-sm">
          <div><p className="font-semibold text-content-primary tabular-nums">Coverage {data.readiness.coverage}%</p><p className="mt-1 text-xs leading-5 text-content-secondary">Wardkeep can assess most of your household picture.</p></div>
          <div><p className="font-semibold text-content-primary">{attentionCount} area{attentionCount === 1 ? '' : 's'} need attention</p><p className="mt-1 text-xs leading-5 text-content-secondary">{data.priority ? '1 priority is ready for today.' : coverageSummary(data)}</p></div>
        </div>
      </section>

      <section className="border-b border-edge pb-6">
        <div className="flex items-start gap-3">
          <Lightbulb size={20} className="mt-0.5 text-accent-blue" />
          <div className="min-w-0">
            <h2 className="card-title">TODAY’S PRIORITY</h2>
            {data.priority ? (
              <>
                <p className="mt-2 text-base leading-6 text-content-primary">{data.priority.summary}</p>
                {data.priority.pillar && (
                  <p className="mt-2 text-sm leading-6 text-content-secondary">
                    This currently affects your <span className="font-medium text-content-primary">{pillarLabel(data.priority.pillar)} readiness</span>.
                    {data.priority.impactPreview ? ` ${data.priority.impactPreview}` : ''}
                  </p>
                )}
                <Link href={data.priority.href} className="btn-primary mt-4 text-sm">{data.priority.action}<ChevronRight size={15} /></Link>
                {canUpdatePriority && handledRecommendationId !== data.priority.id && (
                  <div className="mt-4 flex flex-wrap gap-1">
                    <button
                      onClick={() => updateRecommendation.mutate({ id: data.priority!.id!, status: 'COMPLETED' })}
                      disabled={updateRecommendation.isPending}
                      className="btn-ghost text-xs"
                    ><Check size={14} /> Mark complete</button>
                    <button
                      onClick={() => updateRecommendation.mutate({ id: data.priority!.id!, status: 'DISMISSED' })}
                      disabled={updateRecommendation.isPending}
                      className="btn-ghost text-xs"
                    ><X size={14} /> Not relevant</button>
                  </div>
                )}
                {canUpdatePriority && handledRecommendationId === data.priority.id && (
                  <p className="mt-3 text-xs text-content-secondary">Action status updated.</p>
                )}
                {priorityStatus && priorityStatus !== 'ACTIVE' && (
                  <p className="mt-3 text-xs text-content-secondary">
                    This action is {priorityStatus.toLowerCase()}.
                  </p>
                )}
              </>
            ) : <p className="mt-2 text-sm text-content-secondary">Nothing stands out from the information Wardkeep has right now.</p>}
          </div>
        </div>
      </section>

      {(hasHistoricalChanges || data.currentRisk || observations.length > 0) && (
          <section className="border-b border-edge pb-6">
          <div className="flex items-start gap-3">
            <AlertTriangle size={20} className="mt-0.5 text-accent-yellow" />
            <div className="min-w-0 flex-1"><h2 className="card-title">WHAT CHANGED</h2>
              {hasHistoricalChanges && (
                <>
                  {historicalChanges.pillars.slice(0, 1).map((pillar) => (
                    <p key={pillar.pillar} className="mt-2 text-sm text-content-primary">
                      {pillarLabel(pillar.pillar)} {pillar.delta > 0 ? 'increased' : 'decreased'} from {pillar.previousScore} to {pillar.currentScore}.
                    </p>
                  ))}
                  <ul className="mt-3 divide-y divide-edge">
                    {historicalChanges.changes.map((change) => (
                      <li key={`${change.checkId}-${change.status}`} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-sm font-medium text-content-primary">{change.title}</p>
                        <p className="mt-1 text-xs text-content-tertiary">
                          {change.versionTransition ? 'Evaluation updated' : `${change.previousStatus?.replace(/_/g, ' ') ?? 'Previously recorded'} → ${change.status.replace(/_/g, ' ')}`}
                        </p>
                        {change.explanation && <p className="mt-1 text-sm leading-6 text-content-secondary">{change.explanation}</p>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {historicalChanges && !historicalChanges.detailedHistoryAvailable && (
                <p className="mt-2 text-sm text-content-secondary">Detailed check history was not recorded for the previous update.</p>
              )}
              {periodicBrief.data?.scoreChange.delta !== null && periodicBrief.data?.scoreChange.delta !== undefined && (
                <p className="mt-2 text-sm text-content-primary">
                  Readiness {periodicBrief.data.scoreChange.delta >= 0 ? 'increased' : 'decreased'} by {Math.abs(periodicBrief.data.scoreChange.delta)} points{periodicBrief.data.scoreChange.elapsedDays ? ` over ${periodicBrief.data.scoreChange.elapsedDays} recorded days` : ''}.
                </p>
              )}
              {data.currentRisk && normaliseSummary(data.currentRisk) !== normaliseSummary(data.priority?.summary ?? '') && <p className="mt-2 text-sm leading-6 text-content-secondary">{data.currentRisk}</p>}
              {observations.length > 0 && <ul className="mt-3 divide-y divide-edge">{observations.map((observation) => <li key={observation.summary} className="py-3 first:pt-0 last:pb-0"><Link href={observation.href} className="group flex items-start justify-between gap-3 text-sm text-content-primary"><span>{observation.summary}</span><ChevronRight size={15} className="mt-0.5 shrink-0 text-content-tertiary" /></Link><p className="mt-1 text-xs text-content-secondary">{observation.action}</p></li>)}</ul>}
            </div>
          </div>
        </section>
      )}

      <section className="border-b border-edge pb-6">
        <div className="flex items-center gap-2"><CalendarDays size={20} className="text-accent-blue" /><h2 className="card-title">COMING UP</h2></div>
        {data.upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-content-secondary">No recorded events are coming up in the next seven days.</p>
        ) : (
          <ul className="mt-3 divide-y divide-edge">
            {data.upcoming.map((event) => (
              <li key={event.id} className="py-3 first:pt-0 last:pb-0">
                <Link href={event.href} className="group flex items-start justify-between gap-3"><div><p className="text-sm font-medium text-content-primary">{event.title}</p><p className="mt-1 text-xs text-content-secondary">{new Date(event.date).toLocaleDateString()} · {event.detail}</p></div><ChevronRight size={15} className="mt-0.5 shrink-0 text-content-tertiary" /></Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="card-title">REVIEW</h2>
            <p className="mt-1 text-sm text-content-secondary">
              Recorded changes and completed actions for the selected period.
            </p>
          </div>
          <div className="flex gap-2">
            {([7, 30] as const).map((period) => (
              <button
                key={period}
                className={reviewPeriod === period ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
                onClick={() => setReviewPeriod(period)}
              >
                {period === 7 ? 'Week' : 'Month'}
              </button>
            ))}
          </div>
        </div>
        {periodicBrief.isLoading ? (
          <div className="skeleton mt-4 h-20 w-full" />
        ) : periodicBrief.isError || !periodicBrief.data ? (
          <p className="mt-4 text-sm text-content-secondary">This review is unavailable right now.</p>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-content-primary">
              {periodicBrief.data.scoreChange.delta === null
                ? 'There is no earlier check-in to compare with yet.'
                : `Your household picture ${periodicBrief.data.scoreChange.delta >= 0 ? 'improved' : 'dropped'} by ${Math.abs(periodicBrief.data.scoreChange.delta)} points over ${periodicBrief.data.scoreChange.elapsedDays} days.`}
            </p>
            <p className="text-content-secondary">
              {periodicBrief.data.actionsCompleted === 0
                ? 'No actions were marked complete in this period.'
                : `${periodicBrief.data.actionsCompleted} action${periodicBrief.data.actionsCompleted === 1 ? '' : 's'} marked complete.`}
            </p>
            {periodicBrief.data.completedRecommendations.length > 0 && (
              <ul className="space-y-1 text-content-secondary">
                {periodicBrief.data.completedRecommendations.map((recommendation) => (
                  <li key={`${recommendation.summary}-${recommendation.completedAt}`}>
                    {recommendation.summary}
                  </li>
                ))}
              </ul>
            )}
            {periodicBrief.data.newRisks.length > 0 && (
              <div>
                <p className="font-medium text-content-primary">New things that need attention</p>
                <ul className="mt-1 space-y-1 text-content-secondary">
                  {periodicBrief.data.newRisks.map((risk) => (
                    <li key={risk}>{risk}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {!insights.isError && (insights.data?.length ?? 0) > 0 && (
        <section className="card">
          <div className="flex items-start gap-3">
            <Lightbulb size={20} className="mt-0.5 text-accent-blue" />
            <div className="min-w-0 flex-1">
              <h2 className="card-title">CONNECTED INSIGHTS</h2>
              <p className="mt-1 text-sm text-content-secondary">
                Helpful connections Wardkeep found across more than one part of your household information.
              </p>
              <ul className="mt-4 space-y-4">
                {insights.data!.map((insight) => (
                  <li key={insight.id} className="border-t border-edge pt-4 first:border-t-0 first:pt-0">
                    <p className="text-sm text-content-primary">{insight.summary}</p>
                    <p className="mt-1 text-xs text-content-tertiary">
                      Based on: {insight.sourceCapabilities.join(' · ')}
                    </p>
                    <Link href={insight.actionHref} className="btn-secondary mt-3 text-xs">
                      {insight.action}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {annualContext.length > 0 && (
        <section className="card">
          <div className="flex items-start gap-3">
            <CalendarDays size={20} className="mt-0.5 text-accent-blue" />
            <div className="min-w-0 flex-1">
              <h2 className="card-title">ANNUAL CONTEXT</h2>
              <p className="mt-1 text-sm text-content-secondary">Your locally recorded annual reminders. Wardkeep does not predict an expense or outcome from these entries.</p>
              <ul className="mt-4 space-y-3">
                {annualContext.map((memory) => (
                  <li key={`${memory.summary}-${memory.date}`} className="border-t border-edge pt-3 first:border-t-0 first:pt-0">
                    <p className="text-sm text-content-primary">{memory.summary}</p>
                    <p className="mt-1 text-xs text-content-secondary">{new Date(memory.date).toLocaleDateString()}</p>
                  </li>
                ))}
              </ul>
              <Link href="/advisor-memory" className="btn-secondary mt-4 text-xs">Review local memory</Link>
            </div>
          </div>
        </section>
      )}

      {seasonalContext.length > 0 && (
        <section className="card">
          <div className="flex items-start gap-3">
            <CalendarDays size={20} className="mt-0.5 text-accent-blue" />
            <div className="min-w-0 flex-1">
              <h2 className="card-title">RECORDED SEASONAL CONTEXT</h2>
              <p className="mt-1 text-sm text-content-secondary">Prior-year records for this calendar month. These are not a prediction or a spending target.</p>
              <ul className="mt-4 space-y-2 text-sm text-content-primary">
                {seasonalContext.map((summary) => <li key={summary}>{summary}</li>)}
              </ul>
            </div>
          </div>
        </section>
      )}

    </div>
  );
}
