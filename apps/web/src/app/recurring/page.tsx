'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { HouseholdContextEditor } from '@/components/household-context-editor';
import { RefreshCw, Check, X, CalendarClock, PauseCircle, CreditCard } from 'lucide-react';

interface Account {
  id: string;
  name: string;
  type: string;
  currentBalance: string;
}
interface RecurringTransaction {
  id: string;
  merchant: string;
  expectedAmount: string;
  frequency: string;
  nextExpected: string;
  isConfirmed: boolean;
  isSubscription: boolean;
  responsibility?: { scope: 'HOUSEHOLD' | 'MEMBER' | 'SHARED' | 'UNKNOWN'; members: Array<{ id: string }> } | null;
}
interface CashFlowProjection {
  date: string;
  balance: string;
  credits: string;
  debits: string;
}
interface CashFlowResult {
  projections: CashFlowProjection[];
  belowZeroNotifications: {
    accountId: string;
    accountName: string;
    date: string;
    projectedAmount: string;
  }[];
}
interface OneTimeEvent {
  id: string;
  accountId: string;
  date: string;
  amount: string;
  type: 'credit' | 'debit';
  description: string;
  isActive: boolean;
  completedAt: string | null;
}

function formatCurrency(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function RecurringPage() {
  const queryClient = useQueryClient();
  const [accountId, setAccountId] = useState('');
  const [oneTimeEvent, setOneTimeEvent] = useState({
    date: '',
    amount: '',
    type: 'debit' as 'credit' | 'debit',
    description: '',
  });
  const [editingOneTimeEventId, setEditingOneTimeEventId] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiClient.get<Account[]>('/accounts'),
  });

  // Auto-select the first account once accounts load
  useEffect(() => {
    if (accountsQuery.data && accountsQuery.data.length > 0 && !accountId) {
      setAccountId(accountsQuery.data[0].id);
    }
  }, [accountsQuery.data, accountId]);

  const recurringQuery = useQuery({
    queryKey: ['recurring'],
    queryFn: () => apiClient.get<RecurringTransaction[]>('/recurring'),
  });
  const detectedQuery = useQuery({
    queryKey: ['recurring', 'detected'],
    queryFn: () => apiClient.get<RecurringTransaction[]>('/recurring/detected'),
  });
  const cashFlowQuery = useQuery({
    queryKey: ['cashflow', accountId],
    queryFn: () => apiClient.get<CashFlowResult>(`/cashflow/forecast?accountId=${accountId}`),
    enabled: !!accountId,
  });
  const oneTimeEventsQuery = useQuery({
    queryKey: ['cashflow', 'one-time', accountId],
    queryFn: () => apiClient.get<OneTimeEvent[]>(`/cashflow/one-time?accountId=${accountId}`),
    enabled: !!accountId,
  });

  const refreshRecurring = () => queryClient.invalidateQueries({ queryKey: ['recurring'] });
  const confirmMutation = useMutation({
    mutationFn: (id: string) => apiClient.post('/recurring/confirm', { id }),
    onSuccess: refreshRecurring,
  });
  const dismissMutation = useMutation({
    mutationFn: (id: string) => apiClient.post('/recurring/dismiss', { id }),
    onSuccess: refreshRecurring,
  });
  const deactivateMutation = useMutation({
    mutationFn: (id: string) => apiClient.post('/recurring/deactivate', { id }),
    onSuccess: refreshRecurring,
  });
  const subscriptionMutation = useMutation({
    mutationFn: ({ id, isSubscription }: { id: string; isSubscription: boolean }) =>
      apiClient.patch(`/recurring/${id}/subscription`, { isSubscription }),
    onSuccess: refreshRecurring,
  });
  const refreshCashFlow = () => {
    queryClient.invalidateQueries({ queryKey: ['cashflow', accountId] });
    queryClient.invalidateQueries({ queryKey: ['cashflow', 'one-time', accountId] });
  };
  const saveOneTimeEventMutation = useMutation({
    mutationFn: () => {
      const payload = {
        date: new Date(`${oneTimeEvent.date}T12:00:00.000Z`).toISOString(),
        amount: oneTimeEvent.amount,
        type: oneTimeEvent.type,
        description: oneTimeEvent.description,
      };
      return editingOneTimeEventId
        ? apiClient.patch(`/cashflow/one-time/${editingOneTimeEventId}`, payload)
        : apiClient.post('/cashflow/one-time', { accountId, ...payload });
    },
    onSuccess: () => {
      setOneTimeEvent({ date: '', amount: '', type: 'debit', description: '' });
      setEditingOneTimeEventId(null);
      refreshCashFlow();
    },
  });
  const removeOneTimeEventMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/cashflow/one-time/${id}`),
    onSuccess: refreshCashFlow,
  });
  const completeOneTimeEventMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/cashflow/one-time/${id}/complete`),
    onSuccess: refreshCashFlow,
  });
  const reopenOneTimeEventMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/cashflow/one-time/${id}/reopen`),
    onSuccess: refreshCashFlow,
  });

  const confirmed = recurringQuery.data ?? [];
  const detected = detectedQuery.data ?? [];
  const activeOneTimeEvents = (oneTimeEventsQuery.data ?? []).filter((event) => event.isActive);
  const completedOneTimeEvents = (oneTimeEventsQuery.data ?? []).filter((event) => !event.isActive);
  const handleAddOneTimeEvent = (event: React.FormEvent) => {
    event.preventDefault();
    if (accountId && oneTimeEvent.date && oneTimeEvent.amount && oneTimeEvent.description) {
      saveOneTimeEventMutation.mutate();
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-page-title text-content-primary">Bills &amp; Money Flow</h1>

      {cashFlowQuery.data &&
        cashFlowQuery.data.projections.length > 0 &&
        (() => {
          const projections = cashFlowQuery.data.projections;
          const endBalance = Number(projections[projections.length - 1].balance);
          const lowest = projections.reduce(
            (min, p) => (Number(p.balance) < Number(min.balance) ? p : min),
            projections[0],
          );
          return (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="card">
                <span className="card-title">END BALANCE (90D)</span>
                <p className="text-2xl font-bold tabular-nums text-content-primary">
                  ${formatCurrency(endBalance)}
                </p>
              </div>
              <div className="card">
                <span className="card-title">LOWEST BALANCE</span>
                <p className="text-2xl font-bold tabular-nums text-accent-red">
                  ${formatCurrency(Number(lowest.balance))}
                </p>
              </div>
              <div className="card">
                <span className="card-title">LOWEST DATE</span>
                <p className="text-2xl font-bold text-content-primary">
                  {new Date(lowest.date).toLocaleDateString()}
                </p>
              </div>
            </div>
          );
        })()}

      <div className="space-y-4">
        <h2 className="text-section text-content-primary">Recurring Transactions</h2>

        {(recurringQuery.isLoading || detectedQuery.isLoading) && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card flex items-center gap-4 py-4">
                <div className="skeleton w-8 h-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-36" />
                  <div className="skeleton h-3 w-48" />
                </div>
                <div className="skeleton h-5 w-20" />
              </div>
            ))}
          </div>
        )}
        {recurringQuery.isError && (
          <div className="card">
            <p className="text-accent-red text-sm">{recurringQuery.error.message}</p>
          </div>
        )}

        {detected.length > 0 && (
          <div className="card border-accent-yellow/30">
            <span className="card-title text-accent-yellow">DETECTED PATTERNS</span>
            <div className="space-y-3 mt-3">
              {detected.map((r) => (
                <div key={r.id} className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent-yellow/10">
                    <RefreshCw size={14} className="text-accent-yellow" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-content-primary">{r.merchant}</p>
                    <p className="text-xs text-content-tertiary">
                      ${formatCurrency(Number(r.expectedAmount))} · {r.frequency} · Next expected{' '}
                      {new Date(r.nextExpected).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => confirmMutation.mutate(r.id)}
                      className="btn-ghost p-2 text-content-tertiary hover:text-accent-green"
                      title="Confirm"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      onClick={() => dismissMutation.mutate(r.id)}
                      className="btn-ghost p-2 text-content-tertiary hover:text-accent-red"
                      title="Dismiss"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {confirmed.length > 0 && (
          <div className="space-y-2">
            {confirmed.map((r) => (
              <div
                key={r.id}
                className="card flex items-center gap-4 py-4 hover:border-edge-hover transition-colors duration-150"
              >
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-accent-green/10">
                  <RefreshCw size={14} className="text-accent-green" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-content-primary">{r.merchant}</p>
                  <p className="text-xs text-content-tertiary">
                    {r.frequency} · Next expected {new Date(r.nextExpected).toLocaleDateString()}
                  </p>
                </div>
                <div className="w-full"><HouseholdContextEditor endpoint={`/household-record-relationships/recurring/${r.id}`} label="Responsibility" initialScope={r.responsibility?.scope ?? 'UNKNOWN'} initialMemberIds={r.responsibility?.members.map((member) => member.id) ?? []} /></div>
                <p className="text-sm font-bold tabular-nums text-content-primary">
                  ${formatCurrency(Number(r.expectedAmount))}
                </p>
                <button
                  type="button"
                  onClick={() => deactivateMutation.mutate(r.id)}
                  className="btn-ghost p-2 text-content-tertiary hover:text-accent-yellow"
                  title="Stop monitoring this recurring bill"
                  aria-label={`Stop monitoring ${r.merchant}`}
                  disabled={deactivateMutation.isPending}
                >
                  <PauseCircle size={15} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    subscriptionMutation.mutate({ id: r.id, isSubscription: !r.isSubscription })
                  }
                  className={`btn-ghost p-2 ${r.isSubscription ? 'text-accent-purple' : 'text-content-tertiary hover:text-accent-purple'}`}
                  title={r.isSubscription ? 'Remove subscription label' : 'Mark as subscription'}
                  aria-label={
                    r.isSubscription
                      ? `Remove subscription label from ${r.merchant}`
                      : `Mark ${r.merchant} as a subscription`
                  }
                  disabled={subscriptionMutation.isPending}
                >
                  <CreditCard size={15} />
                </button>
              </div>
            ))}
          </div>
        )}

        {recurringQuery.data &&
          detectedQuery.data &&
          confirmed.length === 0 &&
          detected.length === 0 && (
            <div className="card text-center py-12">
              <RefreshCw size={40} className="mx-auto text-content-tertiary mb-3" />
              <p className="text-content-secondary text-sm">
                No recurring transactions detected yet
              </p>
              <p className="text-content-tertiary text-xs mt-1">
                Add more transactions and patterns will be automatically detected
              </p>
            </div>
          )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-section text-content-primary">Money Flow Forecast (90 days)</h2>
          <div className="w-56">
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="input"
            >
              {accountsQuery.isLoading && <option value="">Loading accounts...</option>}
              {accountsQuery.data && accountsQuery.data.length === 0 && (
                <option value="">No accounts</option>
              )}
              {accountsQuery.data?.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="card space-y-4">
          <div>
            <h3 className="card-title mb-0">ONE-TIME FUTURE EVENTS</h3>
            <p className="mt-1 text-xs text-content-secondary">Add or correct a known bill or deposit that should affect this account’s 90-day forecast.</p>
          </div>
          <form onSubmit={handleAddOneTimeEvent} className="grid gap-3 md:grid-cols-4">
            <input type="date" value={oneTimeEvent.date} onChange={(event) => setOneTimeEvent({ ...oneTimeEvent, date: event.target.value })} className="input" required />
            <input type="number" min="0.01" step="0.01" inputMode="decimal" value={oneTimeEvent.amount} onChange={(event) => setOneTimeEvent({ ...oneTimeEvent, amount: event.target.value })} placeholder="Amount" className="input" required />
            <select value={oneTimeEvent.type} onChange={(event) => setOneTimeEvent({ ...oneTimeEvent, type: event.target.value as 'credit' | 'debit' })} className="input">
              <option value="debit">Money out</option>
              <option value="credit">Money in</option>
            </select>
            <input value={oneTimeEvent.description} onChange={(event) => setOneTimeEvent({ ...oneTimeEvent, description: event.target.value })} placeholder="What is this for?" maxLength={200} className="input" required />
            <div className="flex gap-2 md:col-span-4">
              <button type="submit" className="btn-secondary" disabled={saveOneTimeEventMutation.isPending || !accountId}>
                <CalendarClock size={16} /> {saveOneTimeEventMutation.isPending ? 'Saving event…' : editingOneTimeEventId ? 'Save future event' : 'Add future event'}
              </button>
              {editingOneTimeEventId && <button type="button" className="btn-ghost text-xs" onClick={() => { setEditingOneTimeEventId(null); setOneTimeEvent({ date: '', amount: '', type: 'debit', description: '' }); }}>Cancel</button>}
            </div>
          </form>
          {saveOneTimeEventMutation.isError && <p className="text-xs text-accent-red">{saveOneTimeEventMutation.error.message}</p>}
          {oneTimeEventsQuery.isError && <p className="text-xs text-accent-red">{oneTimeEventsQuery.error.message}</p>}
          {activeOneTimeEvents.length > 0 && (
            <div className="space-y-2 border-t border-edge pt-3">
              {activeOneTimeEvents.map((event) => (
                <div key={event.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-secondary px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-content-primary">{event.description}</p>
                    <p className="text-xs text-content-secondary">{new Date(event.date).toLocaleDateString()} · {event.type === 'credit' ? 'Money in' : 'Money out'} · ${formatCurrency(Number(event.amount))}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" className="btn-ghost px-2 text-xs text-content-tertiary hover:text-accent-blue" onClick={() => { setEditingOneTimeEventId(event.id); setOneTimeEvent({ date: event.date.slice(0, 10), amount: event.amount, type: event.type, description: event.description }); }}>
                      Edit
                    </button>
                    <button type="button" className="btn-ghost px-2 text-xs text-content-tertiary hover:text-accent-green" disabled={completeOneTimeEventMutation.isPending} onClick={() => completeOneTimeEventMutation.mutate(event.id)}>
                      Mark resolved
                    </button>
                    <button type="button" className="btn-ghost p-2 text-content-tertiary hover:text-accent-red" aria-label={`Remove ${event.description}`} title="Remove future event" disabled={removeOneTimeEventMutation.isPending} onClick={() => {
                      if (window.confirm(`Remove “${event.description}” from this forecast?`)) removeOneTimeEventMutation.mutate(event.id);
                    }}><X size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {completedOneTimeEvents.length > 0 && (
            <div className="space-y-2 border-t border-edge pt-3">
              <p className="input-label">Resolved events</p>
              {completedOneTimeEvents.map((event) => (
                <div key={event.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-secondary px-3 py-2 opacity-70">
                  <div className="min-w-0"><p className="text-sm font-medium text-content-primary">{event.description}</p><p className="text-xs text-content-secondary">Resolved {event.completedAt ? new Date(event.completedAt).toLocaleDateString() : ''} · no longer affects the forecast</p></div>
                  <div className="flex shrink-0 gap-1"><button type="button" className="btn-ghost px-2 text-xs text-content-tertiary hover:text-accent-blue" disabled={reopenOneTimeEventMutation.isPending} onClick={() => reopenOneTimeEventMutation.mutate(event.id)}>Restore</button><button type="button" className="btn-ghost p-2 text-content-tertiary hover:text-accent-red" aria-label={`Remove ${event.description}`} title="Remove saved event" disabled={removeOneTimeEventMutation.isPending} onClick={() => { if (window.confirm(`Permanently remove “${event.description}”?`)) removeOneTimeEventMutation.mutate(event.id); }}><X size={15} /></button></div>
                </div>
              ))}
            </div>
          )}
        </div>

        {cashFlowQuery.isLoading && (
          <div className="card space-y-3">
            <div className="skeleton h-6 w-48" />
            <div className="skeleton h-64 w-full" />
          </div>
        )}
        {cashFlowQuery.isError && (
          <div className="card">
            <p className="text-accent-red text-sm">{cashFlowQuery.error.message}</p>
          </div>
        )}

        {cashFlowQuery.data && cashFlowQuery.data.projections.length > 0 && (
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-edge">
                    <th className="px-6 py-3 text-xs font-medium text-content-tertiary uppercase">
                      Date
                    </th>
                    <th className="px-6 py-3 text-xs font-medium text-content-tertiary uppercase text-right">
                      Credits
                    </th>
                    <th className="px-6 py-3 text-xs font-medium text-content-tertiary uppercase text-right">
                      Debits
                    </th>
                    <th className="px-6 py-3 text-xs font-medium text-content-tertiary uppercase text-right">
                      Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge">
                  {cashFlowQuery.data.projections.slice(0, 30).map((p, i) => (
                    <tr key={i} className="hover:bg-surface-elevated transition-colors">
                      <td className="px-6 py-3 text-content-secondary">
                        {new Date(p.date).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums text-accent-green">
                        ${formatCurrency(Number(p.credits))}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums text-accent-red">
                        ${formatCurrency(Number(p.debits))}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums text-content-primary font-medium">
                        ${formatCurrency(Number(p.balance))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {cashFlowQuery.data && cashFlowQuery.data.projections.length === 0 && (
          <div className="card text-center py-12">
            <CalendarClock size={40} className="mx-auto text-content-tertiary mb-3" />
            <p className="text-content-secondary text-sm">No forecast data available</p>
            <p className="text-content-tertiary text-xs mt-1">
              Confirm your regular bills to see how money may move over time
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
