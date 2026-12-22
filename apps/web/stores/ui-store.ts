'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UiState {
  soundEnabled: boolean;
  commandOpen: boolean;
  setSoundEnabled: (value: boolean) => void;
  toggleSound: () => void;
  setCommandOpen: (open: boolean) => void;
  toggleCommand: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      soundEnabled: false,
      commandOpen: false,
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      toggleCommand: () => set((s) => ({ commandOpen: !s.commandOpen })),
    }),
    {
      name: 'krikbuzz-ui',
      partialize: (state) => ({ soundEnabled: state.soundEnabled }),
    },
  ),
);
