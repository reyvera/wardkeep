import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiClient, getApiBase } from './api-client';

describe('API base URL', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses the same-origin API proxy in browser contexts', () => {
    vi.stubGlobal('window', { location: { origin: 'https://wardkeep.example' } });

    expect(getApiBase()).toBe('/api');
  });

  it('uses the internal API address outside the browser', () => {
    vi.stubGlobal('window', undefined);
    const original = process.env.INTERNAL_API_URL;
    process.env.INTERNAL_API_URL = 'http://api:4000/api';

    expect(getApiBase()).toBe('http://api:4000/api');

    if (original === undefined) delete process.env.INTERNAL_API_URL;
    else process.env.INTERNAL_API_URL = original;
  });

  it.each(['/auth/login', '/auth/register', '/accounts', '/readiness/scenario'])(
    'rejects an offline write to %s without persisting its body',
    async (path) => {
      const setItem = vi.fn();
      vi.stubGlobal('localStorage', { setItem });
      vi.stubGlobal('navigator', { onLine: false });
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

      await expect(apiClient.post(path, { password: 'test-only' })).rejects.toThrow('offline');
      expect(setItem).not.toHaveBeenCalled();
    },
  );
});
