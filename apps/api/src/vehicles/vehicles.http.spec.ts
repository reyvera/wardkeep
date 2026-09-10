import { Test } from '@nestjs/testing';
import { GUARDS_METADATA, PARAMTYPES_METADATA } from '@nestjs/common/constants';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../auth/auth.service';
import { AuthGuard } from '../common/guards/auth.guard';
import { UserScopeInterceptor } from '../common/interceptors/user-scope.interceptor';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

describe('vehicles HTTP authorization boundary', () => {
  let close: (() => Promise<void>) | undefined;

  afterEach(async () => close?.());

  it('rejects an unauthenticated request and forwards only the authenticated user scope', async () => {
    const list = vi.fn().mockResolvedValue([]);
    const auth = {
      validateSession: vi.fn(async (token: string) => {
        if (token === 'session-for-a') return { id: 'user-a', email: 'a@example.test' };
        if (token === 'session-for-b') return { id: 'user-b', email: 'b@example.test' };
        throw new Error('unexpected test token');
      }),
    };
    // Vitest's transform does not preserve constructor metadata for the guard
    // or controller in this isolated module. Restore it explicitly and install
    // the production guard with its real dependency so this remains an
    // HTTP-boundary test, not a mock-only test.
    Reflect.defineMetadata(PARAMTYPES_METADATA, [VehiclesService], VehiclesController);
    Reflect.defineMetadata(GUARDS_METADATA, [new AuthGuard(auth as AuthService)], VehiclesController);
    const module = await Test.createTestingModule({
      controllers: [VehiclesController],
      providers: [
        UserScopeInterceptor,
        { provide: AuthService, useValue: auth },
        { provide: VehiclesService, useValue: { list } },
      ],
    }).compile();
    const app = module.createNestApplication();
    await app.listen(0, '127.0.0.1');
    close = () => app.close();
    const { port } = app.getHttpServer().address() as { port: number };
    const endpoint = `http://127.0.0.1:${port}/vehicles`;

    expect((await fetch(endpoint)).status).toBe(401);

    expect((await fetch(endpoint, { headers: { authorization: 'Bearer session-for-a' } })).status).toBe(200);
    expect((await fetch(endpoint, { headers: { authorization: 'Bearer session-for-b' } })).status).toBe(200);

    expect(list).toHaveBeenNthCalledWith(1, 'user-a');
    expect(list).toHaveBeenNthCalledWith(2, 'user-b');
    expect(auth.validateSession).toHaveBeenCalledTimes(2);
  });
});
