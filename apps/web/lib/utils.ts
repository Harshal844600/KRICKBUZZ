import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function isBackendConfigured(): boolean {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) return false;
  if (typeof window !== 'undefined') {
    const isRemoteSite =
      window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
    const pointsToLocal = /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(configured);
    if (isRemoteSite && pointsToLocal) return false;
  }
  return true;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
}

export function getWsBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL.replace(/\/$/, '');
  }
  const api = getApiBaseUrl();
  return `${api.replace(/^http/i, 'ws')}/ws`;
}

export function ballBadgeClasses(params: {
  wicket?: boolean;
  batterRuns?: number;
  extraType?: string | null;
}): string {
  if (params.wicket) return 'bg-[#EF4444] text-white border-[#EF4444]';
  if (params.batterRuns === 6) return 'bg-[#FDE047] text-[#0A0A0A] border-[#FDE047]';
  if (params.batterRuns === 4) return 'bg-[#22C55E] text-[#0A0A0A] border-[#22C55E]';
  if (params.extraType === 'wide' || params.extraType === 'noball') {
    return 'bg-[#F59E0B]/20 text-[#FDE047] border-[#F59E0B]/50';
  }
  return 'bg-white/10 text-white border-white/20';
}

export function ballTokenLabel(params: {
  wicket?: boolean;
  batterRuns: number;
  extras: number;
  extraType?: string | null;
}): string {
  if (params.wicket) return 'W';
  if (params.extraType === 'wide') return params.extras > 1 ? `${params.extras}Wd` : 'Wd';
  if (params.extraType === 'noball') return params.batterRuns > 0 ? `Nb+${params.batterRuns}` : 'Nb';
  if (params.extraType === 'bye') return `${params.extras}B`;
  if (params.extraType === 'legbye') return `${params.extras}Lb`;
  return String(params.batterRuns);
}
