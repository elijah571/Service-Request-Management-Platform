import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { authApi } from "../api/endpoints/auth";
import { ApiError } from "../api/client";
import { refreshSession } from "../api/refresh";
import { onSessionExpired } from "../api/sessionExpiry";
import { queryClient } from "../app/queryClient";
import type { User } from "../api/types";

type Status = "loading" | "authed" | "anon";

interface AuthValue {
  user: User | null;
  status: Status;
  setUser: (u: User | null) => void;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const setUser = useCallback((u: User | null) => {
    setUserState(u);
    setStatus(u ? "authed" : "anon");
  }, []);

  // Loads /me. On 401 it attempts a single refresh (AuthGuard behaviour) and
  // retries once before giving up.
  const reload = useCallback(async () => {
    try {
      setUser(await authApi.me());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        const ok = await refreshSession();
        if (ok) {
          try {
            setUser(await authApi.me());
            return;
          } catch {
            /* fall through */
          }
        }
      }
      setUser(null);
    }
  }, [setUser]);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      queryClient.clear();
      setUser(null);
    }
  }, [setUser]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // A failed refresh (session truly over) drops the user, which the guards turn
  // into a redirect to /login.
  useEffect(() => {
    onSessionExpired(() => {
      queryClient.clear();
      setUser(null);
    });
  }, [setUser]);

  return (
    <AuthContext.Provider value={{ user, status, setUser, reload, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
