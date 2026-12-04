import { describe, expect, it, vi } from 'vitest';

import { ReadinessService } from './readiness.service';

const unknownEvidence = { facts: { disabilityCoverage: [{ displayName: 'Alex Morgan', relationship: 'UNKNOWN' }] }, supportingEvidence: ['different display copy'] };
const recordedEvidence = { facts: { disabilityCoverage: [{ displayName: 'Alex Morgan', relationship: 'RECORDED' }] }, supportingEvidence: ['another display copy'] };

describe('ReadinessService historical read models', () => {
  it('returns presentation-ready, newest-first check history without exposing another user’s rows', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { checkId: 'WK-PROT-015', checkVersion: 1, pillar: 'PROTECTION', status: 'HEALTHY', applicability: 'conditional', evidence: recordedEvidence, evidenceHash: 'new', missingInputs: [], action: null, actionTarget: null, evaluatedAt: new Date('2026-09-10'), readinessSnapshotId: 'new' },
      { checkId: 'WK-PROT-015', checkVersion: 1, pillar: 'PROTECTION', status: 'UNKNOWN', applicability: 'conditional', evidence: unknownEvidence, evidenceHash: 'old', missingInputs: ['Disability coverage'], action: null, actionTarget: null, evaluatedAt: new Date('2026-09-07'), readinessSnapshotId: 'old' },
    ]);
    const service = new ReadinessService({ readinessCheckSnapshot: { findMany } } as never, {} as never);
    const history = await service.getCheckHistory('user-a', 'WK-PROT-015');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a', checkId: 'WK-PROT-015' } }));
    expect(history[0]).toMatchObject({ title: 'Disability coverage completeness', classification: 'BECAME_KNOWN', previousStatus: 'UNKNOWN' });
    expect(history[0].explanation).toContain('Alex Morgan');
  });

  it('keeps a version transition separate from a household state change', async () => {
    const snapshots = [
      { id: 'current', recordedAt: new Date('2026-09-10'), protection: 72, provision: 70, prosperity: 70, peace: 70, checkSnapshots: [{ checkId: 'WK-PROT-015', checkVersion: 2, pillar: 'PROTECTION', status: 'ATTENTION', evidence: {}, evidenceHash: 'new', missingInputs: [], evaluatedAt: new Date('2026-09-10') }] },
      { id: 'previous', recordedAt: new Date('2026-09-07'), protection: 76, provision: 70, prosperity: 70, peace: 70, checkSnapshots: [{ checkId: 'WK-PROT-015', checkVersion: 1, pillar: 'PROTECTION', status: 'UNKNOWN', evidence: {}, evidenceHash: 'old', missingInputs: [], evaluatedAt: new Date('2026-09-07') }] },
    ];
    const service = new ReadinessService({ readinessSnapshot: { findMany: vi.fn().mockResolvedValue(snapshots) } } as never, {} as never);
    const changes = await service.getLatestHistoricalChanges('user-a');
    expect(changes).toMatchObject({ detailedHistoryAvailable: true, pillars: [{ pillar: 'protection', previousScore: 76, currentScore: 72, delta: -4 }] });
    expect(changes.changes[0]).toMatchObject({ classification: 'VERSION_CHANGED', versionTransition: true, explanation: 'Wardkeep updated how this area is evaluated.' });
  });

  it('reports legacy snapshots as unavailable rather than fabricating detailed history', async () => {
    const service = new ReadinessService({ readinessSnapshot: { findMany: vi.fn().mockResolvedValue([{ id: 'legacy', recordedAt: new Date(), protection: 70, provision: 70, prosperity: 70, peace: 70, checkSnapshots: [] }]) } } as never, {} as never);
    await expect(service.getLatestHistoricalChanges('user-a')).resolves.toMatchObject({ detailedHistoryAvailable: false, changes: [] });
  });
});
