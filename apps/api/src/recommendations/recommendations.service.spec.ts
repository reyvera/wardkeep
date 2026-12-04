import { describe, expect, it, vi } from 'vitest';

import { RecommendationsService, recommendationCandidate } from './recommendations.service';

describe('recommendationCandidate', () => {
  it('creates a stable, high-priority action for a confirmed risk', () => {
    const signal = {
      capabilityId: 'emergency-fund',
      type: 'risk' as const,
      magnitude: -7,
      pillar: 'protection' as const,
      summary: 'Liquid reserves are limited.',
      provenance: {
        limitation: 'This measures cash resilience only.',
        evidenceState: 'synchronized' as const,
      },
    };

    const first = recommendationCandidate(signal);
    const second = recommendationCandidate(signal);

    expect(first).toMatchObject({
      action: 'Review liquid accounts',
      actionHref: '/accounts',
      severity: 'critical',
      priority: 'critical',
    });
    expect(first.confidence.toFixed(2)).toBe('1.00');
    expect(first.supportingData).toContain('Current Wardkeep records');
    expect(first.supportingCheckIds).toEqual(['WK-PROT-001']);
    expect(first.priorityExplanation).toContain('7/10 observed severity');
    expect(first.fingerprint).toBe(second.fingerprint);
  });

  it('reduces priority when the source evidence is stale', () => {
    const current = recommendationCandidate({
      capabilityId: 'budgets',
      type: 'warning',
      magnitude: -5,
      pillar: 'provision',
      summary: 'Budget pace needs review.',
      provenance: { limitation: 'Transactions can be incomplete.', evidenceState: 'synchronized' },
    });
    const stale = recommendationCandidate({
      capabilityId: 'budgets',
      type: 'warning',
      magnitude: -5,
      pillar: 'provision',
      summary: 'Budget pace needs review.',
      provenance: { limitation: 'Transactions can be incomplete.', evidenceState: 'stale' },
    });

    expect(stale.priorityScore).toBeLessThan(current.priorityScore);
    expect(stale.confidence.toFixed(2)).toBe('0.50');
  });

  it('previews a pillar-only improvement when other observed factors remain', () => {
    const risk = {
      capabilityId: 'emergency-fund',
      type: 'risk' as const,
      magnitude: -6,
      pillar: 'protection' as const,
      summary: 'Reserves are limited.',
      provenance: { limitation: 'Cash resilience only.', evidenceState: 'synchronized' as const },
    };
    const candidate = recommendationCandidate(risk, [
      risk,
      {
        capabilityId: 'insurance',
        type: 'positive',
        magnitude: 1,
        pillar: 'protection',
        summary: 'Policy recorded.',
      },
    ]);

    expect(candidate.projectedPillarDelta).toBeGreaterThan(0);
    expect(candidate.impactPreview).toContain('could increase');
  });

  it('persists recorded financial context without inventing missing timing', () => {
    const candidate = recommendationCandidate({
      capabilityId: 'emergency-fund',
      type: 'warning',
      magnitude: -4,
      pillar: 'protection',
      summary: 'Reserves need attention.',
      financialImpact: { amount: '1200.00', label: 'Recorded reserve target gap' },
      provenance: { limitation: 'Cash resilience only.', evidenceState: 'synchronized' },
    });

    expect(candidate.estimatedAmount?.toFixed(2)).toBe('1200.00');
    expect(candidate.estimatedAmountLabel).toBe('Recorded reserve target gap');
    expect(candidate.estimatedCompletionDays).toBeNull();
  });

  it('links a planned household obligation to its direct workflow', () => {
    const candidate = recommendationCandidate({
      capabilityId: 'planned-expenses',
      type: 'warning',
      magnitude: -3,
      pillar: 'preparation',
      summary: 'Property tax is due soon.',
      provenance: { limitation: 'Recorded planning input only.', evidenceState: 'manual' },
    });

    expect(candidate).toMatchObject({
      action: 'Review planned expenses',
      actionHref: '/planned-expenses',
    });
  });

  it('raises urgency for a recorded relevance date that is imminent', () => {
    const now = new Date('2026-08-29T00:00:00.000Z');
    const later = recommendationCandidate(
      {
        capabilityId: 'planned-expenses',
        type: 'warning',
        magnitude: -3,
        pillar: 'preparation',
        summary: 'Later obligation.',
        relevanceDate: new Date('2026-10-15T00:00:00.000Z'),
        provenance: { limitation: 'Recorded planning input only.', evidenceState: 'manual' },
      },
      undefined,
      now,
    );
    const imminent = recommendationCandidate(
      {
        capabilityId: 'planned-expenses',
        type: 'warning',
        magnitude: -3,
        pillar: 'preparation',
        summary: 'Imminent obligation.',
        relevanceDate: new Date('2026-08-31T00:00:00.000Z'),
        provenance: { limitation: 'Recorded planning input only.', evidenceState: 'manual' },
      },
      undefined,
      now,
    );

    expect(imminent.priorityScore).toBeGreaterThan(later.priorityScore);
  });

  it('favors an action with a direct Wardkeep workflow', () => {
    const direct = recommendationCandidate({
      capabilityId: 'planned-expenses',
      type: 'warning',
      magnitude: -3,
      pillar: 'preparation',
      summary: 'Direct action.',
      provenance: { limitation: 'Recorded planning input only.', evidenceState: 'manual' },
    });
    const generic = recommendationCandidate({
      capabilityId: 'unmapped-capability',
      type: 'warning',
      magnitude: -3,
      pillar: 'preparation',
      summary: 'Generic action.',
      provenance: { limitation: 'Recorded planning input only.', evidenceState: 'manual' },
    });

    expect(direct.priorityScore).toBeGreaterThan(generic.priorityScore);
  });

  it('does not project a direct pillar delta for a derived Peace signal', () => {
    const candidate = recommendationCandidate({
      capabilityId: 'vehicle-maintenance',
      type: 'risk',
      magnitude: -4,
      pillar: 'peace',
      summary: 'Service is overdue.',
      provenance: { limitation: 'Recorded maintenance reminder.', evidenceState: 'manual' },
    });

    expect(candidate.projectedPillarDelta).toBeNull();
    expect(candidate.impactPreview).toContain('cannot reliably project a numeric change');
  });
});

describe('RecommendationsService completion observations', () => {
  it('suppresses a recently dismissed non-critical capability without hiding a critical current risk', async () => {
    const create = vi.fn();
    const updateMany = vi.fn();
    const prisma = {
      recommendation: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ capabilityId: 'budgets' }])
          .mockResolvedValueOnce([]),
        create,
        updateMany,
      },
    };
    const service = new RecommendationsService(prisma as never);
    const signals = [
      {
        capabilityId: 'budgets', type: 'warning' as const, magnitude: -2, pillar: 'provision' as const,
        summary: 'Budget category needs review.',
        provenance: { limitation: 'Recorded allocations only.', evidenceState: 'manual' as const },
      },
      {
        capabilityId: 'emergency-fund', type: 'risk' as const, magnitude: -8, pillar: 'protection' as const,
        summary: 'Liquid reserves are materially below the recorded target.',
        provenance: { limitation: 'Recorded liquid balances only.', evidenceState: 'synchronized' as const },
      },
    ];

    await service.synchronize('user-1', signals);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ capabilityId: 'emergency-fund', priority: 'critical' }),
    }));
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ fingerprint: expect.objectContaining({ notIn: expect.any(Array) }) }),
    }));
  });

  it('records the latest observed readiness score when an action is completed', async () => {
    const prisma = {
      recommendation: {
        findFirst: vi.fn().mockResolvedValue({ id: 'rec-1' }),
        update: vi.fn().mockResolvedValue({ id: 'rec-1' }),
      },
      readinessSnapshot: {
        findFirst: vi.fn().mockResolvedValue({ overall: 64, recordedAt: new Date('2026-08-26') }),
      },
      advisorMemory: { create: vi.fn().mockResolvedValue({ id: 'memory-1' }) },
    };
    const service = new RecommendationsService(prisma as never);

    await service.updateStatus('user-1', 'rec-1', 'COMPLETED');

    expect(prisma.recommendation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ scoreAtCompletion: 64 }),
      }),
    );
    expect(prisma.advisorMemory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ kind: 'RECOMMENDATION_OUTCOME' }) }),
    );
  });

  it('reports observed score movement since completion without attributing causation', async () => {
    const prisma = {
      recommendation: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: 'rec-1', status: 'COMPLETED', scoreAtCompletion: 64 }]),
      },
      readinessSnapshot: {
        findFirst: vi.fn().mockResolvedValue({ overall: 67, recordedAt: new Date('2026-08-27') }),
      },
    };
    const service = new RecommendationsService(prisma as never);

    await expect(service.list('user-1')).resolves.toMatchObject([
      { id: 'rec-1', scoreChangeSinceCompletion: 3 },
    ]);
  });
});
