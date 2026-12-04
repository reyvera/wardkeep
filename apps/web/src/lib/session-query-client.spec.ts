import { MutationObserver, onlineManager } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { createSessionQueryClient } from './session-query-client';

it('fails an offline mutation in its original session and starts the next session empty', async () => {
  const first = createSessionQueryClient();
  const second = createSessionQueryClient();
  const submit = vi.fn().mockRejectedValue(new Error('offline'));
  const originalOnline = onlineManager.isOnline();
  first.mount();
  try {
    first.setQueryData(['accounts'], ['Private A']);
    onlineManager.setOnline(false);
    const mutation = new MutationObserver(first, { mutationFn: submit });
    const result = mutation.mutate(undefined).catch((error: Error) => error.message);
    await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(await result).toBe('offline');
    first.unmount();
    second.mount();
    expect(second.getQueryData(['accounts'])).toBeUndefined();
    expect(second.getMutationCache().getAll()).toHaveLength(0);
    onlineManager.setOnline(true);
    await second.resumePausedMutations();
    expect(submit).toHaveBeenCalledTimes(1);
  } finally {
    second.unmount();
    onlineManager.setOnline(originalOnline);
  }
});
