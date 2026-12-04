'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { apiClient } from '@/lib/api-client';

interface PillarHistory { changedChecks: Array<{ checkId: string; title: string }> }
interface CheckHistoryEntry {
  checkId: string; title: string; checkVersion: number; status: string; previousStatus: string | null;
  classification: string; explanation: string | null; versionTransition: boolean; currentEvaluatedAt: string;
}

export default function CheckHistoryPage() {
  const { pillar } = useParams<{ pillar: string }>();
  const search = useSearchParams();
  const requestedCheck = search.get('checkId');
  const pillarHistory = useQuery({ queryKey: ['readiness-pillar-history', pillar], queryFn: () => apiClient.get<PillarHistory[]>(`/readiness/history/pillars/${pillar}?limit=12`) });
  const checkId = requestedCheck ?? pillarHistory.data?.flatMap((entry) => entry.changedChecks).find(Boolean)?.checkId;
  const history = useQuery({ queryKey: ['readiness-check-history', checkId], queryFn: () => apiClient.get<CheckHistoryEntry[]>(`/readiness/history/checks/${checkId}`), enabled: Boolean(checkId) });
  return <div className="mx-auto max-w-2xl space-y-6">
    <Link href={`/dashboard/readiness/${pillar}`} className="btn-ghost w-fit text-xs"><ArrowLeft size={14} /> Readiness</Link>
    <section className="card">
      <h1 className="text-page-title">Check history</h1>
      {!checkId ? <p className="mt-3 text-sm text-content-secondary">No detailed check history is available yet.</p> : history.isLoading ? <div className="skeleton mt-4 h-28 w-full" /> : history.isError || !history.data ? <p className="mt-3 text-sm text-content-secondary">This history is unavailable right now.</p> : (
        <ul className="mt-5 divide-y divide-edge">
          {history.data.map((entry) => <li key={`${entry.checkId}-${entry.currentEvaluatedAt}`} className="py-4 first:pt-0 last:pb-0">
            <p className="text-sm font-medium text-content-primary">{entry.title}</p>
            <p className="mt-1 text-xs text-content-tertiary">{new Date(entry.currentEvaluatedAt).toLocaleDateString()} · {entry.versionTransition ? 'Evaluation updated' : `${entry.previousStatus?.replace(/_/g, ' ') ?? 'Recorded'} → ${entry.status.replace(/_/g, ' ')}`}</p>
            {entry.explanation && <p className="mt-2 text-sm leading-6 text-content-secondary">{entry.explanation}</p>}
            <details className="mt-2 text-xs text-content-tertiary"><summary className="cursor-pointer">Details</summary><p className="mt-1">Check ID: {entry.checkId} · version {entry.checkVersion}</p></details>
          </li>)}
        </ul>
      )}
    </section>
  </div>;
}
