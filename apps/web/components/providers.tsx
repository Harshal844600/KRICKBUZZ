'use client';

import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { useAuthStore } from '@/stores/auth-store';
import { Toaster } from '@/components/ui/toaster';
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register';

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
        {children}
        <Toaster />
      </MotionConfig>
    </QueryClientProvider>
  );
}
