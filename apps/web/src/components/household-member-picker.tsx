'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
type Member = { id: string; displayName: string; role: 'ADULT' | 'DEPENDENT'; isActive: boolean };
type Household = { householdMembers: Member[] };
export function HouseholdMemberPicker({ value, onChange, multiple = false, label = 'Household member', hint }: { value: string[]; onChange: (ids: string[]) => void; multiple?: boolean; label?: string; hint?: string }) {
  const household = useQuery({ queryKey: ['household'], queryFn: () => apiClient.get<Household>('/household') });
  const members = household.data?.householdMembers.filter((member) => member.isActive) ?? [];
  return <div><label className="input-label">{label}</label><div className="mt-1 space-y-2">{members.map((member) => { const checked = value.includes(member.id); return <label key={member.id} className="flex items-center justify-between rounded-lg border border-edge bg-surface-secondary px-3 py-2 text-sm text-content-primary"><span>{member.displayName}<span className="ml-2 text-xs text-content-tertiary">{member.role === 'ADULT' ? 'Adult' : 'Dependent'}</span></span><input aria-label={member.displayName} type={multiple ? 'checkbox' : 'radio'} checked={checked} onChange={() => onChange(multiple ? (checked ? value.filter((id) => id !== member.id) : [...value, member.id]) : [member.id])} /></label>; })}</div>{value.length > 0 && <button type="button" className="btn-ghost mt-2 px-0 text-xs text-content-tertiary" onClick={() => onChange([])}>Clear selection</button>}{hint && <p className="mt-2 text-xs leading-5 text-content-secondary">{hint}</p>}</div>;
}
