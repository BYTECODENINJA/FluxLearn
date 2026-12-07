"use client";

import { createContext, useContext, useEffect, useCallback } from "react";
import { api, ApiError } from "@/lib/api_client";
import type { AuthUser } from "@/lib/permissions";
import { useSessionStore } from "@/stores/session_store";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const user = useSessionStore((s) => s.user);
  const loading = useSessionStore((s) => s.loading);
  const setUser = useSessionStore((s) => s.setUser);
  const setLoading = useSessionStore((s) => s.setLoading);
  const markHydrated = useSessionStore((s) => s.markHydrated);
  const reset = useSessionStore((s) => s.reset);

  const refresh = useCallback(async () => {
    // Don't flip loading=true if we already have a persisted user - keeps the
    // header from flashing logged-out while /auth/me revalidates in the
    // background. We only show loading on the truly-cold start.
    const cached = useSessionStore.getState().user;
    if (!cached) setLoading(true);
    try {
      const data = await api.get<AuthUser>("/auth/me");
      setUser(data);
    } catch (err) {
      // 401 is the normal "no session" outcome. Anything else (CORS, network,
      // account suspended) is worth surfacing so the "I'm logged in but the
      // header shows logged-out" class of bug doesn't hide.
      if (!(err instanceof ApiError) || err.status !== 401) {
        console.error("[auth] /auth/me failed:", err);
        // Network / unknown failure: keep the cached user - we don't have
        // evidence the session is actually invalid, just that the network is
        // unhappy. The header stays sane until we get a clean answer.
      } else {
        // Definitive 401 from the server - session really is gone. Clear.
        setUser(null);
      }
    } finally {
      markHydrated();
    }
  }, [setUser, setLoading, markHydrated]);

  // Decide whether the user might have a session worth checking. If neither
  // the persisted store nor the CSRF cookie shows any sign of one, we're
  // demonstrably logged out - skip /auth/me. Avoids noisy 401s on /login,
  // /signup, and every marketing page.
  const hasSessionHint = useCallback((): boolean => {
    if (useSessionStore.getState().user) return true;
    if (typeof document === "undefined") return false;
    return /(?:^|; )fluxlearn_csrf=/u.test(document.cookie);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post<{ ok: true }>("/auth/logout");
    } catch {
      // Even if the server-side logout fails (already-expired session, network
      // down), we still wipe the client. Stale state is worse than nothing.
    } finally {
      // 1. Drop the in-memory Zustand state (persist middleware mirrors this
      // to localStorage automatically - sets `fluxlearn.session` to null).
      reset();
      // 2. Belt-and-suspenders: nuke the persist key directly in case anyone
      // has tampered with it. This also tears down any stray Zustand
      // persisted state from older versions of the schema.
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem("fluxlearn.session");
        } catch {
          // localStorage can be disabled - not fatal.
        }
        // Best-effort client-readable cookie cleanup. httpOnly cookies
        // (fluxlearn_access, fluxlearn_refresh) are torn down by the API's
        // clearAuthCookies() in /auth/logout; only fluxlearn_csrf is reachable
        // from JS, so clear that explicitly too in case the server response
        // didn't land.
        document.cookie = "fluxlearn_csrf=; Max-Age=0; Path=/; SameSite=Lax";
      }
    }
  }, [reset]);

  // Bootstrap once on mount. Three branches:
  // 1. Persisted user -> show them immediately, revalidate in background
  // 2. No persisted user but CSRF cookie present -> cold check via /auth/me
  // 3. Neither -> we're clearly logged out, skip the network call entirely
  useEffect(() => {
    if (useSessionStore.getState().user) {
      setLoading(false);
      void refresh();
      return;
    }
    if (hasSessionHint()) {
      void refresh();
      return;
    }
    // Truly logged out - mark hydrated so consumers stop waiting on `loading`.
    markHydrated();
  }, [refresh, setLoading, markHydrated, hasSessionHint]);

  // Revalidate when the tab regains focus or comes back online - catches the
  // case where the session expired or was just minted on another tab. Skip
  // when there's no plausible session so public pages don't refetch.
  useEffect(() => {
    const onFocus = (): void => {
      if (!hasSessionHint()) return;
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [refresh, hasSessionHint]);

  return (
    <AuthContext.Provider value={{ user, loading, refresh, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
