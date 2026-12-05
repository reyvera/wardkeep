import { access, readFile, writeFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { BackupService } from '../backup/backup.service';
import { RemoteBackupRecoveryImportService } from './remote-backup-recovery-import.service';

vi.mock('./remote-backup-recovery-client', () => ({
  redeemRemoteBackupRecoveryOffer: async () => ({ remoteBackupId: 'archive' }),
  downloadRemoteBackupRecoveryArchive: ({ destinationPath }: { destinationPath: string }) =>
    writeFile(destinationPath, 'encrypted fixture'),
}));

describe('portable recovery import', () => {
  it('retains the download until the restore has read it, then removes it', async () => {
    let downloadedFile = '';
    const backups = {
      restoreRemoteArchive: vi.fn(async (_user: string, path: string) => {
        downloadedFile = path;
        // The production restore awaits a database write before reading the archive.
        await new Promise((resolve) => setTimeout(resolve, 30));
        return readFile(path, 'utf8');
      }),
    };
    const service = new RemoteBackupRecoveryImportService(backups as unknown as BackupService);
    await expect(service.importPortableArchive({
      userId: 'owner', peerUrl: 'https://peer.test', offerId: 'offer',
      secret: 'fixture', passphrase: 'fixture',
    })).resolves.toBe('encrypted fixture');
    await expect(access(downloadedFile)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
