"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AuthUser } from "@/lib/permissions";

// Zustand owns the session shape on the client. We persist just the
// `user` field to localStorage so a page reload doesn't flash the logged-out
// header while /auth/me re-validates. The server is still authoritative -
// AuthProvider revalidates in the background and clears the store on 401.
//
// What we deliberately do NOT persist:
// - loading / hydrated: must reset to "checking" on every fresh page load
// - tokens or session cookies: those live in httpOnly cookies, not here
interface SessionState {
  user: AuthUser | null;
  loading: boolean;
  hydrated: boolean;
  setUser: (user: AuthUser | null) => void;
  setLoading: (loading: boolean) => void;
  markHydrated: () => void;
  reset: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      user: null,
      loading: true,
      hydrated: false,
      setUser: (user) => set({ user }),
      setLoading: (loading) => set({ loading }),
      markHydrated: () => set({ hydrated: true, loading: false }),
      reset: () => set({ user: null, loading: false, hydrated: true }),
    }),
    {
      name: "fluxlearn.session",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ user: state.user }),
    }
  )
);

export const useSessionUser = (): AuthUser | null =>
  useSessionStore((s) => s.user);
export const useSessionLoading = (): boolean =>
  useSessionStore((s) => s.loading);
