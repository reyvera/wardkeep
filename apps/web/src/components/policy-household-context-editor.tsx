'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { HouseholdMemberPicker } from './household-member-picker';
type Relation = { householdMemberId: string; role: 'POLICY_HOLDER' | 'INSURED_PERSON' | 'BENEFICIARY' };
export function PolicyHouseholdContextEditor({ policyId, relationships, policyType }: { policyId: string; relationships: Relation[]; policyType: string }) {
  const client = useQueryClient(); const [open, setOpen] = useState(false); const [holder, setHolder] = useState(relationships.filter((item) => item.role === 'POLICY_HOLDER').map((item) => item.householdMemberId)); const [insured, setInsured] = useState(relationships.filter((item) => item.role === 'INSURED_PERSON').map((item) => item.householdMemberId));
  const save = useMutation({ mutationFn: () => apiClient.put(`/insurance/policies/${policyId}/member-relationships`, { relationships: [...holder.map((householdMemberId) => ({ householdMemberId, role: 'POLICY_HOLDER' })), ...insured.map((householdMemberId) => ({ householdMemberId, role: 'INSURED_PERSON' }))] }), onSuccess: () => { client.invalidateQueries({ queryKey: ['insurance-policies'] }); setOpen(false); } });
  const supportsInsured = ['LIFE', 'DISABILITY', 'HEALTH'].includes(policyType);
  return <div className="mt-3 border-t border-edge pt-3 text-xs"><button className="btn-ghost px-0 text-xs text-accent-blue" onClick={() => setOpen(!open)}>Household context · {open ? 'Close' : 'Edit'}</button>{open && <div className="mt-3 space-y-4"><HouseholdMemberPicker value={holder} onChange={setHolder} label="Policyholder" hint="Optional. Wardkeep does not infer this from the policy name." />{supportsInsured && <HouseholdMemberPicker multiple value={insured} onChange={setInsured} label="Insured person" hint="Not recorded means the insured relationship is unknown, not that coverage is absent." />}{save.isError && <p className="text-accent-red">{save.error.message}</p>}<button className="btn-secondary text-xs" onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save household context'}</button></div>}</div>;
}
