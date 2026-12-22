'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UiState {
  soundEnabled: boolean;
  clickFxEnabled: boolean;
  commandOpen: boolean;
  setSoundEnabled: (value: boolean) => void;
  toggleSound: () => void;
  toggleClickFx: () => void;
  setCommandOpen: (open: boolean) => void;
  toggleCommand: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      soundEnabled: false,
      clickFxEnabled: true,
      commandOpen: false,
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      toggleClickFx: () => set((s) => ({ clickFxEnabled: !s.clickFxEnabled })),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      toggleCommand: () => set((s) => ({ commandOpen: !s.commandOpen })),
    }),
    {
      name: 'krikbuzz-ui',
      partialize: (state) => ({
        soundEnabled: state.soundEnabled,
        clickFxEnabled: state.clickFxEnabled,
      }),
    },
  ),
);
