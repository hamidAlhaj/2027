import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import { AuthContext, type AuthStatus } from "./AuthContext";
import {
  loginAccount,
  logoutAccount,
  refreshSession,
  registerAccount,
} from "../../services/api/auth";
import { setAccessToken, setAuthFailureHandler } from "../../services/api/client";
import type { AuthSessionResponse, AuthUser } from "../../types/api";

// Module-level promise dedupes the initial refresh call under React StrictMode
// so the same rotating refresh cookie is never submitted twice.
let bootstrapPromise: Promise<AuthSessionResponse | null> | null = null;

function loadInitialSession(): Promise<AuthSessionResponse | null> {
  if (!bootstrapPromise) {
    bootstrapPromise = refreshSession().catch(() => null);
  }

  return bootstrapPromise;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const handleAuthFailure = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setAuthFailureHandler(handleAuthFailure);

    return () => setAuthFailureHandler(null);
  }, [handleAuthFailure]);

  useEffect(() => {
    let cancelled = false;

    void loadInitialSession().then((session) => {
      if (cancelled) return;

      if (session) {
        setAccessToken(session.accessToken);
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
      setAccessToken(session.accessToken);
      setUser(session.user);
      setStatus("authenticated");
    },
    [queryClient],
  );

  const register = useCallback(
    async (email: string, password: string) => {
      const session = await registerAccount({ email, password });
      queryClient.clear();
      setAccessToken(session.accessToken);
      setUser(session.user);
      setStatus("authenticated");
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      queryClient.clear();
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({ status, user, login, register, logout }),
    [status, user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
