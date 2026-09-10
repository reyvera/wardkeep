import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { EstateDocumentsService } from './estate-documents.service';

describe('EstateDocumentsService authorization scope', () => {
  it('does not update a record owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const service = new EstateDocumentsService({
      estateDocument: { findFirst, update },
    } as unknown as PrismaService);

    await expect(service.update('user-a', 'estate-b', { title: 'Updated' })).rejects.toThrow(
      'Estate-planning record not found',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'estate-b', userId: 'user-a' },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });
});
