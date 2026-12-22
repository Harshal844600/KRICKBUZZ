'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, Share, X, Zap } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'krikbuzz-install-dismissed';

/**
 * Native-style "Add Krikbuzz App to Home Screen" prompt for Android Chrome & iOS Safari.
 * Automatically stays hidden when already running as an installed standalone PWA.
 */
export function InstallAppPrompt() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // ignore storage failure
    }
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    setDismissed(false);

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIos && isSafari) {
      setShowIosTip(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
    };
  }, []);

  function dismiss() {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }

  async function installNow() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      dismiss();
    } else {
      setDeferredPrompt(null);
    }
  }

  const hideOnRoute = pathname === '/live' || pathname === '/chat' || pathname.startsWith('/matches/');
  const visible = !dismissed && !hideOnRoute && (Boolean(deferredPrompt) || showIosTip);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.aside
          role="region"
          aria-label="Install Krikbuzz Live app"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-40 flex items-center justify-between gap-3 rounded-2xl border border-[#FDE047]/45 bg-[#141414]/96 px-3.5 py-2.5 text-white shadow-glass backdrop-blur-xl md:hidden"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDE047] text-[#0A0A0A]">
              <Zap className="h-4 w-4 fill-[#0A0A0A]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-black uppercase tracking-tight text-white">
                Install Krikbuzz App
              </p>
              <p className="truncate text-[10px] text-[#A3A3A3]">
                {showIosTip ? (
                  <span className="inline-flex items-center gap-1">
                    Tap <Share className="inline h-3 w-3 text-[#FDE047]" /> then Add to Home Screen
                  </span>
                ) : (
                  'Faster scores, full-screen & offline mode'
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {deferredPrompt ? (
              <button
                type="button"
                onClick={() => void installNow()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#FDE047] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#0A0A0A]"
              >
                <Download className="h-3 w-3" aria-hidden="true" /> Install
              </button>
            ) : null}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install prompt"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
