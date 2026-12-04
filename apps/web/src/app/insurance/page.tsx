'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { PolicyHouseholdContextEditor } from '@/components/policy-household-context-editor';

type PolicyType =
  'AUTO' | 'HOME' | 'RENTERS' | 'HEALTH' | 'LIFE' | 'DISABILITY' | 'UMBRELLA' | 'OTHER';
interface Policy {
  id: string;
  type: PolicyType;
  provider: string;
  nickname: string | null;
  premium: string | null;
  premiumFrequency: string;
  paymentArrangement: string;
  paymentAccountId: string | null;
  paymentAccount: { name: string } | null;
  propertyTaxEscrow: string | null;
  deductible: string | null;
  coverageAmount: string | null;
  coverageTargetAmount: string | null;
  renewalDate: string | null;
  notes: string | null;
  isActive: boolean;
  memberRelationships?: Array<{ householdMemberId: string; role: 'POLICY_HOLDER' | 'INSURED_PERSON' | 'BENEFICIARY' }>;
}
interface Account {
  id: string;
  name: string;
  type: string;
}
const TYPES: PolicyType[] = [
  'AUTO',
  'HOME',
  'RENTERS',
  'HEALTH',
  'LIFE',
  'DISABILITY',
  'UMBRELLA',
  'OTHER',
];
const label = (value: string) =>
  value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
const monthlyPremium = (policy: Policy) => {
  if (!policy.premium) return null;
  const divisor =
    policy.premiumFrequency === 'ANNUAL'
      ? 12
      : policy.premiumFrequency === 'SEMI_ANNUAL'
        ? 6
        : policy.premiumFrequency === 'QUARTERLY'
          ? 3
          : 1;
  return Number(policy.premium) / divisor;
};
const monthlyMortgageEscrow = (policy: Policy) => {
  const premium = monthlyPremium(policy);
  if (
    premium === null ||
    !policy.propertyTaxEscrow ||
    policy.paymentArrangement !== 'MORTGAGE_ESCROW'
  ) {
    return null;
  }
  return premium + Number(policy.propertyTaxEscrow);
};
const renewalStatus = (policy: Policy) => {
  if (!policy.renewalDate) return null;
  const days = Math.ceil((new Date(policy.renewalDate).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { label: 'Renewal overdue', className: 'text-accent-red' };
  if (days <= 30)
    return {
      label: days === 0 ? 'Renews today' : `Renews in ${days} days`,
      className: 'text-accent-yellow',
    };
  return null;
};
const emptyForm = {
  type: 'AUTO' as PolicyType,
  provider: '',
  nickname: '',
  renewalDate: '',
  premium: '',
  premiumFrequency: 'MONTHLY',
  deductible: '',
  coverageAmount: '',
  coverageTargetAmount: '',
  paymentArrangement: 'SEPARATE',
  paymentAccountId: '',
  propertyTaxEscrow: '',
  notes: '',
};

export default function InsurancePage() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Policy | null>(null);
  const policies = useQuery({
    queryKey: ['insurance-policies'],
    queryFn: () => apiClient.get<Policy[]>('/insurance/policies'),
  });
  const accounts = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiClient.get<Account[]>('/accounts'),
  });
  const policyPayload = () => {
    const payload: Record<string, string | null> = Object.fromEntries(
      Object.entries(form).filter(([, value]) => value !== ''),
    );
    if (!editing) return payload;

    for (const field of [
      'nickname',
      'renewalDate',
      'premium',
      'deductible',
      'coverageAmount',
      'coverageTargetAmount',
      'notes',
    ]) {
      payload[field] = form[field as keyof typeof form] || null;
    }
    if (form.paymentArrangement === 'SEPARATE') payload.paymentAccountId = null;
    if (form.paymentArrangement !== 'MORTGAGE_ESCROW') payload.propertyTaxEscrow = null;
    else payload.propertyTaxEscrow = form.propertyTaxEscrow || null;
    return payload;
  };
  const save = useMutation({
    mutationFn: () =>
      editing
        ? apiClient.patch(`/insurance/policies/${editing.id}`, policyPayload())
        : apiClient.post('/insurance/policies', policyPayload()),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['insurance-policies'] });
      setOpen(false);
      setEditing(null);
      setForm(emptyForm);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/insurance/policies/${id}`),
    onSuccess: () => client.invalidateQueries({ queryKey: ['insurance-policies'] }),
  });
  const setActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.patch(`/insurance/policies/${id}`, { isActive }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['insurance-policies'] }),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  const activePolicies = policies.data?.filter((policy) => policy.isActive) ?? [];
  const detailsNeeded = activePolicies.filter(
    (policy) => !policy.renewalDate || !policy.deductible || !policy.coverageAmount,
  ).length;
  const renewalsNeedingAttention = activePolicies.filter((policy) => {
    if (!policy.renewalDate) return false;
    const days = (new Date(policy.renewalDate).getTime() - Date.now()) / 86_400_000;
    return days <= 30;
  }).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-page-title">Insurance policies</h1>
          <p className="mt-1 max-w-2xl text-sm text-content-secondary">
            Policy details, coverage, premiums, and renewal timing in one place.
          </p>
        </div>
        <button
          className="btn-primary w-fit"
          onClick={() => {
            setEditing(null);
            setForm(emptyForm);
            setOpen(!open);
          }}
        >
          <Plus size={16} />
          Add policy
        </button>
      </div>
      {policies.data && activePolicies.length > 0 && (
        <section className="finance-summary">
          <div className="finance-metric">
            <p className="finance-section-title">Active policies</p>
            <p className="mt-2 text-2xl font-semibold text-content-primary">{activePolicies.length}</p>
          </div>
          <div className="finance-metric">
            <p className="finance-section-title">Renewal attention</p>
            <p
              className={`mt-2 text-2xl font-semibold ${renewalsNeedingAttention > 0 ? 'status-attention' : 'text-content-primary'}`}
            >
              {renewalsNeedingAttention}
            </p>
            <p className="mt-1 text-xs text-content-tertiary">Due within 30 days or overdue</p>
          </div>
          <div className="finance-metric">
            <p className="finance-section-title">Details still needed</p>
            <p
              className={`mt-2 text-2xl font-semibold ${detailsNeeded > 0 ? 'status-attention' : 'text-content-primary'}`}
            >
              {detailsNeeded}
            </p>
            <p className="mt-1 text-xs text-content-tertiary">
              Missing renewal, deductible, or limit
            </p>
          </div>
        </section>
      )}
      {open && (
        <form onSubmit={submit} className="card grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="input-label">Policy type</label>
            <select
              className="input"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as PolicyType })}
            >
              {TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="input-label">Provider</label>
            <input
              className="input"
              required
              value={form.provider}
              onChange={(e) => setForm({ ...form, provider: e.target.value })}
              placeholder="e.g. State Farm"
            />
          </div>
          <div>
            <label className="input-label">Nickname (optional)</label>
            <input
              className="input"
              value={form.nickname}
              onChange={(e) => setForm({ ...form, nickname: e.target.value })}
              placeholder="Family car"
            />
          </div>
          <div>
            <label className="input-label">Renewal date (optional)</label>
            <input
              className="input"
              type="date"
              value={form.renewalDate}
              onChange={(e) => setForm({ ...form, renewalDate: e.target.value })}
            />
          </div>
          <div>
            <label className="input-label">Premium (optional)</label>
            <input
              className="input"
              inputMode="decimal"
              value={form.premium}
              onChange={(e) => setForm({ ...form, premium: e.target.value })}
              placeholder="0.00"
            />
          </div>
          <div>
            <label className="input-label">Deductible (optional)</label>
            <input
              className="input"
              inputMode="decimal"
              value={form.deductible}
              onChange={(e) => setForm({ ...form, deductible: e.target.value })}
              placeholder="0.00"
            />
          </div>
          <div>
            <label className="input-label">Premium frequency</label>
            <select
              className="input"
              value={form.premiumFrequency}
              onChange={(e) => setForm({ ...form, premiumFrequency: e.target.value })}
            >
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="SEMI_ANNUAL">Semi-annual</option>
              <option value="ANNUAL">Annual</option>
            </select>
          </div>
          <div>
            <label className="input-label">Coverage amount (optional)</label>
            <input
              className="input"
              inputMode="decimal"
              value={form.coverageAmount}
              onChange={(e) => setForm({ ...form, coverageAmount: e.target.value })}
              placeholder="0.00"
            />
          </div>
          <div>
            <label className="input-label">Your coverage target (optional)</label>
            <input
              className="input"
              inputMode="decimal"
              value={form.coverageTargetAmount}
              onChange={(e) => setForm({ ...form, coverageTargetAmount: e.target.value })}
              placeholder="0.00"
            />
            <p className="mt-1 text-xs text-content-tertiary">
              Your planning target, not advice from Wardkeep.
            </p>
          </div>
          <div className="md:col-span-2">
            <label className="input-label">Notes (optional)</label>
            <textarea
              className="input min-h-20 resize-y"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              maxLength={1000}
              placeholder="Renewal instructions, policy document location, or other context"
            />
          </div>
          <div>
            <label className="input-label">How is this premium paid?</label>
            <select
              className="input"
              value={form.paymentArrangement}
              onChange={(e) => setForm({ ...form, paymentArrangement: e.target.value })}
            >
              <option value="SEPARATE">Paid separately</option>
              <option value="MORTGAGE_ESCROW">Included in mortgage escrow</option>
              <option value="LOAN_OR_LEASE">Included in loan or lease payment</option>
              <option value="OTHER_BUNDLED">Included in another payment</option>
            </select>
          </div>
          {form.paymentArrangement !== 'SEPARATE' && (
            <>
              <div>
                <label className="input-label">Bundled payment account</label>
                <select
                  className="input"
                  required
                  value={form.paymentAccountId}
                  onChange={(e) => setForm({ ...form, paymentAccountId: e.target.value })}
                >
                  <option value="">Select an account</option>
                  {accounts.data?.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} · {label(account.type)}
                    </option>
                  ))}
                </select>
              </div>
              {form.type === 'HOME' && (
                <div>
                  <label className="input-label">Monthly property-tax escrow (optional)</label>
                  <input
                    className="input"
                    inputMode="decimal"
                    value={form.propertyTaxEscrow}
                    onChange={(e) => setForm({ ...form, propertyTaxEscrow: e.target.value })}
                    placeholder="0.00"
                  />
                </div>
              )}
            </>
          )}
          <div className="flex items-end gap-2">
            <button className="btn-primary" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Save policy'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
          {save.isError && (
            <p className="text-sm text-accent-red md:col-span-2">
              Unable to save this policy. Check the entered values and try again.
            </p>
          )}
        </form>
      )}
      {policies.isLoading && (
        <div className="card">
          <div className="skeleton h-24 w-full" />
        </div>
      )}
      {policies.data?.length === 0 && (
        <div className="card py-12 text-center">
          <ShieldCheck size={40} className="mx-auto mb-3 text-content-tertiary" />
          <p className="text-sm text-content-secondary">No policies recorded yet</p>
          <p className="mt-1 text-xs text-content-tertiary">
            Adding a policy lets Wardkeep flag approaching renewals. Missing policy types remain
            unknown.
          </p>
        </div>
      )}
      <div>
        {policies.data?.map((policy) => (
          <article key={policy.id} className={`border-b border-edge py-4 first:border-t ${policy.isActive ? '' : 'opacity-70'}`}>
            <div className="flex gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-blue/10">
                <ShieldCheck size={18} className="text-accent-blue" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-content-primary">
                      {policy.nickname || label(policy.type)}
                      {!policy.isActive && (
                        <span className="ml-2 text-xs font-normal text-content-tertiary">
                          Inactive
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-content-secondary">
                      {policy.provider} · {label(policy.type)}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditing(policy);
                        setForm({
                          type: policy.type,
                          provider: policy.provider,
                          nickname: policy.nickname ?? '',
                          renewalDate: policy.renewalDate?.slice(0, 10) ?? '',
                          premium: policy.premium ?? '',
                          premiumFrequency: policy.premiumFrequency,
                          deductible: policy.deductible ?? '',
                          coverageAmount: policy.coverageAmount ?? '',
                          coverageTargetAmount: policy.coverageTargetAmount ?? '',
                          paymentArrangement: policy.paymentArrangement,
                          paymentAccountId: policy.paymentAccountId ?? '',
                          propertyTaxEscrow: policy.propertyTaxEscrow ?? '',
                          notes: policy.notes ?? '',
                        });
                        setOpen(true);
                      }}
                      className="btn-ghost p-1 text-content-tertiary hover:text-accent-blue"
                      aria-label={`Edit ${policy.provider} policy`}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() =>
                        setActive.mutate({ id: policy.id, isActive: !policy.isActive })
                      }
                      className="btn-ghost p-1 text-content-tertiary hover:text-accent-blue"
                      aria-label={`${policy.isActive ? 'Mark inactive' : 'Restore'} ${policy.provider} policy`}
                      title={policy.isActive ? 'Mark inactive' : 'Restore policy'}
                    >
                      {policy.isActive ? <Archive size={16} /> : <RotateCcw size={16} />}
                    </button>
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete ${policy.nickname || `${policy.provider} ${label(policy.type)}`} permanently? This cannot be undone.`,
                          )
                        ) {
                          remove.mutate(policy.id);
                        }
                      }}
                      className="btn-ghost p-1 text-content-tertiary hover:text-accent-red"
                      aria-label={`Delete ${policy.provider} policy`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-content-secondary">
                  <span>
                    Renewal
                    <br />
                    <b className="text-content-primary">
                      {policy.renewalDate
                        ? new Date(policy.renewalDate).toLocaleDateString()
                        : 'Not recorded'}
                    </b>
                    {renewalStatus(policy) && (
                      <small className={`mt-1 block ${renewalStatus(policy)!.className}`}>
                        {renewalStatus(policy)!.label}
                      </small>
                    )}
                  </span>
                  <span>
                    Premium
                    <br />
                    <b className="text-content-primary">
                      {policy.premium
                        ? `$${policy.premium} / ${policy.premiumFrequency.toLowerCase()}`
                        : 'Not recorded'}
                    </b>
                  </span>
                  {policy.paymentArrangement !== 'SEPARATE' && (
                    <span className="col-span-2">
                      Payment
                      <br />
                      <b className="text-content-primary">
                        Included in {policy.paymentAccount?.name ?? 'a bundled payment'}
                        {policy.propertyTaxEscrow
                          ? ` · $${policy.propertyTaxEscrow} property-tax escrow`
                          : ''}
                      </b>
                    </span>
                  )}
                  {monthlyPremium(policy) !== null && (
                    <span className="col-span-2">
                      Monthly equivalent
                      <br />
                      <b className="text-content-primary">
                        ${monthlyPremium(policy)!.toFixed(2)} / month
                        {policy.paymentArrangement !== 'SEPARATE'
                          ? ' · already included above'
                          : ''}
                      </b>
                    </span>
                  )}
                  {policy.coverageTargetAmount && (
                    <span className="col-span-2">
                      Coverage target
                      <br />
                      <b className="text-content-primary">
                        ${policy.coverageTargetAmount}
                        {policy.coverageAmount && Number(policy.coverageAmount) < Number(policy.coverageTargetAmount)
                          ? ` · $${policy.coverageAmount} recorded`
                          : ''}
                      </b>
                      <small className="mt-1 block text-content-tertiary">
                        A household-entered comparison, not an adequacy determination
                      </small>
                    </span>
                  )}
                  {monthlyMortgageEscrow(policy) !== null && (
                    <span className="col-span-2">
                      Estimated monthly escrow
                      <br />
                      <b className="text-content-primary">
                        ${monthlyMortgageEscrow(policy)!.toFixed(2)} / month · insurance + property
                        tax
                      </b>
                      <small className="mt-1 block text-content-tertiary">
                        Included in the linked mortgage payment
                      </small>
                    </span>
                  )}
                  {policy.notes && (
                    <span className="col-span-2">
                      Notes
                      <br />
                      <span className="whitespace-pre-wrap text-content-primary">
                        {policy.notes}
                      </span>
                    </span>
                  )}
                </div>
                <PolicyHouseholdContextEditor policyId={policy.id} policyType={policy.type} relationships={policy.memberRelationships ?? []} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
