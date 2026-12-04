import { describe, expect, it, vi } from 'vitest';

import { SettingsService } from './settings.service';

describe('SettingsService operational status', () => {
  it('only returns durable operational evidence for the requested household', async () => {
    const userId = 'household-a';
    const prisma = {
      userSettings: {
        findUnique: vi.fn().mockResolvedValue({
          backupSchedule: 'DAILY',
          scheduledBackupLastRunAt: new Date('2026-09-09T04:00:00.000Z'),
        }),
      },
      backup: {
        findFirst: vi.fn().mockResolvedValue({
          createdAt: new Date('2026-09-09T04:00:00.000Z'),
          isAutomated: true,
        }),
      },
      readinessSnapshot: {
        findFirst: vi.fn().mockResolvedValue({
          recordedAt: new Date('2026-09-09T03:00:00.000Z'),
          modelVersion: 2,
        }),
      },
      dailyBrief: {
        findFirst: vi.fn().mockResolvedValue({
          briefingDate: new Date('2026-09-09T00:00:00.000Z'),
          createdAt: new Date('2026-09-09T03:15:00.000Z'),
        }),
      },
      remoteBackupPeer: { findMany: vi.fn().mockResolvedValue([]) },
      operationalHeartbeat: {
        findUnique: vi.fn().mockResolvedValue({ lastSeenAt: new Date('2026-09-09T04:01:00.000Z') }),
      },
    };
    const service = new SettingsService(prisma as never, { decrypt: vi.fn() } as never);

    await expect(service.getOperationalStatus(userId)).resolves.toMatchObject({
      readiness: { modelVersion: 2 },
      backups: { schedule: 'DAILY', latestBackupIsAutomated: true },
      remoteCopies: [],
      worker: { lastReportedAt: new Date('2026-09-09T04:01:00.000Z') },
    });

    expect(prisma.userSettings.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId } }),
    );
    for (const findFirst of [
      prisma.backup.findFirst,
      prisma.readinessSnapshot.findFirst,
      prisma.dailyBrief.findFirst,
    ]) {
      expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId } }));
    }
    expect(prisma.remoteBackupPeer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId } }),
    );
    expect(prisma.operationalHeartbeat.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { component: 'worker' } }),
    );
  });

  it('reports absent records as null instead of inventing health', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const findFirst = vi.fn().mockResolvedValue(null);
    const prisma = {
      userSettings: { findUnique },
      backup: { findFirst },
      readinessSnapshot: { findFirst },
      dailyBrief: { findFirst },
      remoteBackupPeer: { findMany: vi.fn().mockResolvedValue([]) },
      operationalHeartbeat: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const service = new SettingsService(prisma as never, { decrypt: vi.fn() } as never);

    await expect(service.getOperationalStatus('household-a')).resolves.toMatchObject({
      readiness: null,
      dailyBrief: null,
      backups: {
        schedule: null,
        lastScheduledRunAt: null,
        latestBackupAt: null,
        latestBackupIsAutomated: null,
      },
      worker: { lastReportedAt: null },
    });
  });
});
