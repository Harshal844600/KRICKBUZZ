'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser } from '@krikbuzz/shared';
import { api } from '@/lib/api';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  hydrated: boolean;
  setSession: (session: { token: string; refreshToken?: string | null; user: AuthUser }) => void;
  setUser: (user: AuthUser) => void;
  clearSession: () => void;
  setHydrated: (value: boolean) => void;
  verifyOrRefresh: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      refreshToken: null,
      user: null,
      hydrated: false,

      setSession: ({ token, refreshToken, user }) =>
        set({ token, refreshToken: refreshToken ?? get().refreshToken, user }),

      setUser: (user) => set({ user }),

      clearSession: () => set({ token: null, refreshToken: null, user: null }),

      setHydrated: (hydrated) => set({ hydrated }),

      verifyOrRefresh: async () => {
        const { token, refreshToken } = get();
        if (!token) return;
        try {
          const { user } = await api.me(token);
          set({ user });
        } catch {
          if (refreshToken) {
            try {
              const refreshed = await api.refresh(refreshToken);
              set({
                token: refreshed.token,
                refreshToken: refreshed.refreshToken ?? refreshToken,
                user: refreshed.user,
              });
              return;
            } catch {
              set({ token: null, refreshToken: null, user: null });
            }
          } else {
            set({ token: null, refreshToken: null, user: null });
          }
        }
      },
    }),
    {
      name: 'krikbuzz-auth',
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
