import { describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service';
import { VehiclesService } from './vehicles.service';

describe('VehiclesService authorization scope', () => {
  it('lists only vehicles belonging to the authenticated user', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { vehicle: { findMany } } as unknown as PrismaService;

    await new VehiclesService(prisma).list('user-a');

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a' } }));
  });

  it('does not update a vehicle when it is owned by another user', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn();
    const prisma = { vehicle: { findFirst, update } } as unknown as PrismaService;

    await expect(
      new VehiclesService(prisma).update('user-a', 'vehicle-owned-by-user-b', { mileage: 12000 }),
    ).rejects.toThrow('Vehicle not found');

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'vehicle-owned-by-user-b', userId: 'user-a' },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('does not update maintenance when its vehicle is owned by another user', async () => {
    const findFirstVehicle = vi.fn().mockResolvedValue(null);
    const findFirstMaintenance = vi.fn();
    const update = vi.fn();
    const prisma = {
      vehicle: { findFirst: findFirstVehicle },
      vehicleMaintenance: { findFirst: findFirstMaintenance, update },
    } as unknown as PrismaService;

    await expect(
      new VehiclesService(prisma).updateMaintenance(
        'user-a',
        'vehicle-owned-by-user-b',
        'maintenance-b',
        { name: 'Oil change' },
      ),
    ).rejects.toThrow('Vehicle not found');

    expect(findFirstVehicle).toHaveBeenCalledWith({
      where: { id: 'vehicle-owned-by-user-b', userId: 'user-a' },
    });
    expect(findFirstMaintenance).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
