import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { AuthGuard } from './auth.guard';

function contextFor(
  headers: Record<string, string | undefined>,
  request: Record<string, unknown> = {},
) {
  request.headers = headers;
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  };
}

describe('AuthGuard', () => {
  it('rejects a request with no bearer credential before session validation', async () => {
    const validateSession = vi.fn();
    const guard = new AuthGuard({ validateSession } as never);

    await expect(guard.canActivate(contextFor({}) as never)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(validateSession).not.toHaveBeenCalled();
  });

  it('attaches only the validated session user to the request', async () => {
    const request: Record<string, unknown> = {};
    const validateSession = vi.fn().mockResolvedValue({ id: 'user-a', email: 'a@example.com' });
    const guard = new AuthGuard({ validateSession } as never);

    await expect(
      guard.canActivate(
        contextFor({ authorization: 'Bearer valid-session-token' }, request) as never,
      ),
    ).resolves.toBe(true);

    expect(validateSession).toHaveBeenCalledWith('valid-session-token');
    expect(request).toMatchObject({ user: { id: 'user-a', email: 'a@example.com' } });
  });
});
