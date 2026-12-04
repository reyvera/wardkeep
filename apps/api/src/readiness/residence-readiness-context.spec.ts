import { describe, expect, it, vi } from 'vitest';
import { residenceCheckOverrides } from './residence-readiness-context';

const residence = (overrides: Record<string, unknown> = {}) => ({
  id: 'res-1', label: 'Primary Home', tenure: 'OWNED', isPrimaryResidence: true,
  insurancePolicy: null, homeAssets: [], ...overrides,
});
const context = async (records: unknown[]) => residenceCheckOverrides({ residence: { findMany: vi.fn().mockResolvedValue(records) } } as never, 'user-1');

describe('residence readiness context', () => {
  it('records a compatible owned-home policy without treating it as a coverage claim', async () => {
    const checks = await context([residence({ insurancePolicy: { id: 'policy-1', type: 'HOME', renewalDate: new Date('2027-01-01'), propertyTaxEscrow: null } })]);
    expect(checks['residence-insurance-relationship']).toMatchObject({ applicable: true, status: 'HEALTHY', historicalFacts: { residenceId: 'res-1', insurancePolicyId: 'policy-1', insurancePolicyType: 'HOME', relationshipState: 'RECORDED' } });
  });

  it('keeps an absent owned or rented policy relationship unknown with a property action', async () => {
    const owned = await context([residence()]);
    const rented = await context([residence({ tenure: 'RENTED', label: 'Rental Home' })]);
    expect(owned['residence-insurance-relationship']).toMatchObject({ status: 'UNKNOWN', actionTarget: { href: '/properties/res-1' }, historicalFacts: { relationshipState: 'UNKNOWN' } });
    expect(rented['residence-insurance-relationship']).toMatchObject({ status: 'UNKNOWN', historicalFacts: { tenure: 'RENTED' } });
  });

  it('uses only escrow facts for property-tax awareness and makes rented tax not applicable', async () => {
    const escrowed = await context([residence({ insurancePolicy: { id: 'policy-1', type: 'HOME', renewalDate: null, propertyTaxEscrow: '420.00' } })]);
    const rented = await context([residence({ tenure: 'RENTED' })]);
    expect(escrowed['residence-property-tax']).toMatchObject({ status: 'INFO', historicalFacts: { taxSource: 'ESCROWED', escrowed: true } });
    expect(rented['residence-property-tax']).toMatchObject({ applicable: false });
  });

  it('aggregates approaching and overdue maintenance without using asset lifespan facts', async () => {
    const now = new Date(); now.setDate(now.getDate() - 2);
    const checks = await context([residence({ homeAssets: [{ id: 'asset-1', name: 'Main HVAC', tasks: [{ id: 'task-1', name: 'Replace filter', dueDate: now }] }] })]);
    expect(checks['residence-maintenance-timing']).toMatchObject({ status: 'WARNING', actionTarget: { href: '/home-maintenance' }, historicalFacts: { overdueTaskCount: 1, nextTask: { assetName: 'Main HVAC', status: 'OVERDUE' } } });
  });
});
