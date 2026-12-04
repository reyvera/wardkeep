'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { OfflineIndicator } from '@/components/offline-indicator';
import { ThemeProvider } from '@/components/theme-provider';
import { ToastProvider } from '@/components/toast';
import { registerServiceWorker } from '@/lib/register-sw';
import { createSessionQueryClient } from '@/lib/session-query-client';
import { useAuthStore } from '@/lib/auth-store';

export function Providers({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((state) => state.token);
  useEffect(() => {
    registerServiceWorker();
    const syncSession = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === 'token' || event.key === null)) {
        useAuthStore.getState().hydrate();
      }
    };
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, []);

  return <SessionProviders key={token ?? ''}>{children}</SessionProviders>;
}

function SessionProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createSessionQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          {children}
          <OfflineIndicator />
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
