import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  bootstrapSession,
  loginAccount,
  logoutAccount,
  registerAccount,
} from "../../services/api/auth";
import {
  saveRefreshToken,
  setAccessToken,
  setAuthFailureHandler,
} from "../../services/api/client";
import type { AuthUser } from "../../types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const clearLocalSession = useCallback(() => {
    setAccessToken(null);
    void saveRefreshToken(null);
    setUser(null);
    setStatus("unauthenticated");
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setAuthFailureHandler(clearLocalSession);

    return () => setAuthFailureHandler(null);
  }, [clearLocalSession]);

  useEffect(() => {
    let cancelled = false;

    void bootstrapSession().then((session) => {
      if (cancelled) return;

      if (session) {
        setUser(session.user);
        setStatus("authenticated");
      } else {
        setAccessToken(null);
        setUser(null);
        setStatus("unauthenticated");
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await loginAccount({ email, password });
      queryClient.clear();
      setUser(session.user);
      setStatus("authenticated");
    },
    [queryClient],
  );

  const register = useCallback(
    async (email: string, password: string) => {
      const session = await registerAccount({ email, password });
      queryClient.clear();
      setUser(session.user);
      setStatus("authenticated");
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
      queryClient.clear();
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({ status, user, login, register, logout }),
    [status, user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
