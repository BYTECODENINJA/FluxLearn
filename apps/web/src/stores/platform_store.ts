import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type SchoolStatusFilter =
  "all" | "pending_approval" | "active" | "suspended" | "rejected";

// Client-only UI state that should survive route changes and tab
// reloads. We persist it to localStorage so a super admin's filter choices
// don't reset every time they navigate. Never put server data here.
interface PlatformState {
  schoolStatusFilter: SchoolStatusFilter;
  searchQuery: string;
  setSchoolStatusFilter: (s: SchoolStatusFilter) => void;
  setSearchQuery: (q: string) => void;
  resetFilters: () => void;
}

export const usePlatformStore = create<PlatformState>()(
  persist(
    (set) => ({
      schoolStatusFilter: "all",
      searchQuery: "",
      setSchoolStatusFilter: (schoolStatusFilter) =>
        set({ schoolStatusFilter }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      resetFilters: () => set({ schoolStatusFilter: "all", searchQuery: "" }),
    }),
    {
      name: "fluxlearn:platform",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        schoolStatusFilter: s.schoolStatusFilter,
        searchQuery: s.searchQuery,
      }),
    }
  )
);
