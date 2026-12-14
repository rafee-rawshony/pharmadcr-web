'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import {
  clearAuthSession,
  getStoredSession,
} from '@/lib/auth-storage';
import { AuthUser, isWebPortalRole } from '@/types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const session = getStoredSession();
    if (session && isWebPortalRole(session.user.role)) {
      setToken(session.token);
      setUser(session.user);
    } else {
      clearAuthSession();
      setToken(null);
      setUser(null);
    }
    setIsLoading(false);
  }, []);

  const isAuthenticated = Boolean(token && user && isWebPortalRole(user.role));

  useEffect(() => {
    if (isLoading) return;

    const isLoginPage = pathname === '/login';

    if (!isAuthenticated && !isLoginPage) {
      router.replace('/login');
      return;
    }

    if (isAuthenticated && isLoginPage) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, isLoading, pathname, router]);

  const login = useCallback(
    async (username: string, password: string) => {
      const session = await authApi.login(username, password);
      setToken(session.token);
      setUser(session.user);
      router.replace('/dashboard');
    },
    [router],
  );

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
    router.replace('/login');
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated,
      login,
      logout,
    }),
    [user, token, isLoading, isAuthenticated, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
