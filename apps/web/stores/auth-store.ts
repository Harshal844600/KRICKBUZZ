'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { supabaseClient } from '@/lib/supabase';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  authProvider: 'api' | 'supabase' | null;
  hydrated: boolean;
  setSession: (session: {
    token: string;
    refreshToken?: string | null;
    user: AuthUser;
    authProvider?: 'api' | 'supabase';
  }) => void;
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
      authProvider: null,
      hydrated: false,

      setSession: ({ token, refreshToken, user, authProvider = 'api' }) =>
        set({
          token,
          refreshToken: refreshToken ?? get().refreshToken,
          user,
          authProvider,
        }),

      setUser: (user) => set({ user }),

      clearSession: () => {
        if (get().authProvider === 'supabase' && supabaseClient) {
          void supabaseClient.auth.signOut().catch(() => {});
        }
        set({ token: null, refreshToken: null, user: null, authProvider: null });
      },

      setHydrated: (hydrated) => set({ hydrated }),

      verifyOrRefresh: async () => {
        const { token, refreshToken, authProvider } = get();
        if (!token) return;

        // If session was created directly via cloud Supabase Auth (e.g. mobile/Vercel fallback), verify or refresh with Supabase
        if (authProvider === 'supabase' && supabaseClient) {
          const { data, error } = await supabaseClient.auth.getUser(token);
          if (!error && data.user) {
            set({
              user: {
                id: data.user.id,
                email: data.user.email ?? '',
                name: String(
                  data.user.user_metadata?.name ?? data.user.email?.split('@')[0] ?? 'Fan',
                ),
                role: 'fan',
                avatarUrl: null,
              },
            });
            return;
          }
          if (refreshToken) {
            const { data: refData, error: refErr } = await supabaseClient.auth.refreshSession({
              refresh_token: refreshToken,
            });
            if (!refErr && refData.session && refData.user) {
              set({
                token: refData.session.access_token,
                refreshToken: refData.session.refresh_token,
                user: {
                  id: refData.user.id,
                  email: refData.user.email ?? '',
                  name: String(
                    refData.user.user_metadata?.name ??
                      refData.user.email?.split('@')[0] ??
                      'Fan',
                  ),
                  role: 'fan',
                  avatarUrl: null,
                },
                authProvider: 'supabase',
              });
              return;
            }
          }
          set({ token: null, refreshToken: null, user: null, authProvider: null });
          return;
        }

        try {
          const { user } = await api.me(token);
          set({ user });
        } catch (err) {
          // Keep cached session on transient offline / network errors instead of logging users out on mobile!
          if (err instanceof ApiError && err.status === 0) {
            return;
          }
          if (refreshToken) {
            try {
              const refreshed = await api.refresh(refreshToken);
              set({
                token: refreshed.token,
                refreshToken: refreshed.refreshToken ?? refreshToken,
                user: refreshed.user,
              });
              return;
            } catch (refreshErr) {
              if (refreshErr instanceof ApiError && refreshErr.status === 0) return;
              set({ token: null, refreshToken: null, user: null, authProvider: null });
            }
          } else {
            set({ token: null, refreshToken: null, user: null, authProvider: null });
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
