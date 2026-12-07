"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

// Zustand owns cross-tree UI flags. The desktop sidebar's collapsed
// state (256px ↔ 64px,) is remembered across reloads.
interface UiState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: "fluxlearn.ui",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    }
  )
);
