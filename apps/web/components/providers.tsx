'use client';

import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { useAuthStore } from '@/stores/auth-store';
import { Toaster } from '@/components/ui/toaster';
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register';
import { InstallAppPrompt } from '@/components/pwa/install-app-prompt';
import { CommandPalette } from '@/components/layout/command-palette';
import { BatBallClickFx } from '@/components/layout/bat-ball-click-fx';
import { QuickDock } from '@/components/layout/quick-dock';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const hydrated = useAuthStore((s) => s.hydrated);
  const verifyOrRefresh = useAuthStore((s) => s.verifyOrRefresh);

  useEffect(() => {
    if (hydrated) {
      void verifyOrRefresh();
    }
  }, [hydrated, verifyOrRefresh]);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ServiceWorkerRegister />
        <InstallAppPrompt />
        <BatBallClickFx />
        <CommandPalette />
        <QuickDock />
        {children}
        <Toaster />
      </MotionConfig>
    </QueryClientProvider>
  );
}
