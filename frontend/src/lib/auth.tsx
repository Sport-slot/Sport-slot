"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  clearToken,
  getCurrentUser,
  onSessionExpired,
  setToken,
  type CurrentUser,
  type GoogleSignIn,
  type Role,
} from "@/lib/api";

export const loginPath = "/login";

export const roleLabels: Record<Role, string> = {
  PLAYER: "Hráč",
  MANAGER: "Správce",
  ADMIN: "Administrátor",
};

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toLocaleUpperCase("cs");
}

const sameSiteBase = "http://same-site.invalid";

export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) {
    return "/";
  }
  try {
    const url = new URL(next, sameSiteBase);
    const path = url.pathname + url.search + url.hash;
    return url.origin === sameSiteBase && !path.startsWith("//") ? path : "/";
  } catch {
    return "/";
  }
}

type AuthState = {
  user: CurrentUser | null;
  loading: boolean;
  failed: boolean;
  sessionExpired: boolean;
  signInCount: number;
  retry: () => void;
  setUser: (user: CurrentUser | null) => void;
  signIn: (signIn: GoogleSignIn) => void;
  loginOpen: boolean;
  loginReason: string | null;
  openLogin: (reason?: string) => void;
  closeLogin: () => void;
};

const retryDelaysMs = [1000, 3000, 6000];
const sessionExpiredReason = "Přihlášení vypršelo. Po přihlášení budete pokračovat tady.";

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Pick<AuthState, "user" | "loading" | "failed" | "sessionExpired">>({
    user: null,
    loading: true,
    failed: false,
    sessionExpired: false,
  });
  const [attempt, setAttempt] = useState(0);
  const [signInCount, setSignInCount] = useState(0);
  const userSetManually = useRef(false);
  const [login, setLogin] = useState<{ open: boolean; reason: string | null }>({
    open: false,
    reason: null,
  });

  const openLogin = useCallback((reason?: string) => {
    setLogin({ open: true, reason: reason ?? null });
  }, []);

  const closeLogin = useCallback(() => {
    setLogin((current) => ({ ...current, open: false }));
    setState((current) => (current.sessionExpired ? { ...current, user: null, sessionExpired: false } : current));
  }, []);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const settle = (user: CurrentUser | null, failed: boolean) => {
      if (active && !userSetManually.current) {
        setState({ user, loading: false, failed, sessionExpired: false });
      }
    };
    const load = (tryIndex: number) => {
      getCurrentUser().then(
        (user) => settle(user, false),
        () => {
          if (!active) return;
          if (tryIndex >= retryDelaysMs.length) settle(null, true);
          else timer = window.setTimeout(() => load(tryIndex + 1), retryDelaysMs[tryIndex]);
        },
      );
    };
    load(0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [attempt]);

  useEffect(
    () =>
      onSessionExpired((signInNeeded) => {
        if (!signInNeeded) {
          setState((current) => ({ ...current, user: null }));
          return;
        }
        setState((current) => ({ ...current, sessionExpired: true }));
        openLogin(sessionExpiredReason);
      }),
    [openLogin],
  );

  const retry = useCallback(() => {
    setState((current) => ({ ...current, loading: true, failed: false }));
    setAttempt((count) => count + 1);
  }, []);

  const setUser = useCallback((user: CurrentUser | null) => {
    userSetManually.current = true;
    setState({ user, loading: false, failed: false, sessionExpired: false });
  }, []);

  const signIn = useCallback(
    ({ token, user }: GoogleSignIn) => {
      setToken(token);
      setUser(user);
      setSignInCount((count) => count + 1);
    },
    [setUser],
  );

  return (
    <AuthContext.Provider
      value={{
        ...state,
        signInCount,
        retry,
        setUser,
        signIn,
        loginOpen: login.open,
        loginReason: login.reason,
        openLogin,
        closeLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}

export function logout(): void {
  clearToken();
  window.location.assign("/");
}
