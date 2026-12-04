import { describe, expect, it, vi } from 'vitest';

import { NotificationsGateway } from './notifications.gateway';

function client(input: { token?: unknown; authorization?: string } = {}) {
  return {
    id: 'socket-1',
    handshake: {
      auth: input.token === undefined ? {} : { token: input.token },
      headers: input.authorization === undefined ? {} : { authorization: input.authorization },
    },
    data: {},
    disconnect: vi.fn(),
    join: vi.fn(),
  };
}

describe('NotificationsGateway authorization', () => {
  it('does not join a caller-selected user room without a valid session', async () => {
    const auth = { validateSession: vi.fn() };
    const gateway = new NotificationsGateway(auth as never);
    const socket = client();

    await gateway.handleConnection(socket as never);

    expect(auth.validateSession).not.toHaveBeenCalled();
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('joins only the user resolved from the validated session token', async () => {
    const auth = { validateSession: vi.fn().mockResolvedValue({ id: 'user-a', email: 'a@example.test' }) };
    const gateway = new NotificationsGateway(auth as never);
    const socket = client({ token: 'valid-session' });

    await gateway.handleConnection(socket as never);

    expect(auth.validateSession).toHaveBeenCalledWith('valid-session');
    expect(socket.data).toEqual({ userId: 'user-a' });
    expect(socket.join).toHaveBeenCalledWith('user:user-a');
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects when session validation fails', async () => {
    const auth = { validateSession: vi.fn().mockRejectedValue(new Error('expired')) };
    const gateway = new NotificationsGateway(auth as never);
    const socket = client({ authorization: 'Bearer expired-session' });

    await gateway.handleConnection(socket as never);

    expect(auth.validateSession).toHaveBeenCalledWith('expired-session');
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });
});
