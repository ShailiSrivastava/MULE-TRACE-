import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../services/api';
import { ApiError, setAccessToken, setUnauthorizedHandler } from '../services/http';
import type { User } from '../services/types';

interface AuthContextValue {
  user: User | null;
  isAuthenticating: boolean;
  sessionNotice: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const logout = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setSessionNotice(null);
    try { sessionStorage.removeItem('muletrace_active_dataset'); } catch { /* Storage is optional. */ }
  }, []);

  const expireSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setSessionNotice('Your session expired or is no longer authorized. Please sign in again.');
    try { sessionStorage.removeItem('muletrace_active_dataset'); } catch { /* Storage is optional. */ }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(expireSession);
    return () => setUnauthorizedHandler(null);
  }, [expireSession]);

  const login = useCallback(async (email: string, password: string) => {
    setIsAuthenticating(true);
    setSessionNotice(null);
    try {
      const token = await authApi.login(email, password);
      setAccessToken(token.access_token);
      try {
        setUser(await authApi.me());
      } catch (error) {
        logout();
        throw error;
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        throw new ApiError('Email or password is incorrect.', { status: 401, code: error.code, requestId: error.requestId });
      }
      throw error;
    } finally {
      setIsAuthenticating(false);
    }
  }, [logout]);

  const value = useMemo(() => ({ user, isAuthenticating, sessionNotice, login, logout }), [user, isAuthenticating, sessionNotice, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
