'use client';

import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function ServiceWorkerRegister() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update())
        .catch(() => {
          // Non-fatal registration failure
        });
    }

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 bg-[#F59E0B] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#0A0A0A]"
    >
      <WifiOff className="h-4 w-4" />
      <span>Offline — viewing cached snapshot. Data may be stale until reconnected.</span>
    </div>
  );
}
