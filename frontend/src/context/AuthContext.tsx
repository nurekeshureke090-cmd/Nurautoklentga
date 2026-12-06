'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { authApi, tryRefreshToken } from '@/lib/api';
import { getAccessToken, setAccessToken, clearAccessToken, generateCsrfToken, rememberAuthIdentity, hadRealLogin, clearAuthIdentity } from '@/lib/security';
import { DEMO, demoUser } from '@/lib/demo';
import type { User } from '@/types';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const token = getAccessToken();
      if (!token) {
        // Demo mode: skip real auth so the UI can be reviewed locally
        if (DEMO) {
          setUser(demoUser);
          return;
        }
        setUser(null);
        return;
      }
      const userData = await authApi.getMe();
      setUser(userData);
    } catch {
      setUser(null);
      clearAccessToken();
    }
  }, []);

  // Check auth on mount
  useEffect(() => {
    const initAuth = async () => {
      // Ensure CSRF token exists
      generateCsrfToken();

      // Check for token in URL (from OAuth callback)
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('token');
        if (token && window.location.pathname === '/auth/callback') {
          setAccessToken(token);
          // Clean URL
          window.history.replaceState({}, '', '/dashboard');
        }
      }

      const existingToken = getAccessToken();
      if (existingToken) rememberAuthIdentity(existingToken);

      // Doimiy login: access token yo'q bo'lsa ham httpOnly refresh-cookie
      // (365 kun saqlanadi) orqali avtomatik qayta kirishga harakat qilamiz.
      // Shu tufayli sahifa yangilansa ham, brauzer 100 marta yopilsa ham
      // qayta login so'ralmaydi.
      if (!getAccessToken()) {
        try {
          await tryRefreshToken();
        } catch {
          // refresh-cookie yo'q yoki muddati o'tgan
        }
      }

      // Mehmon rejimi: server GUEST_MODE=true bo'lsa login oynasi
      // umuman ko'rsatilmaydi — token shu yerda avtomatik olinadi.
      // Rejim o'chiq bo'lsa null qaytadi va oddiy login oqimi davom etadi.
      if (!getAccessToken() && !hadRealLogin()) {
        const guestToken = await authApi.guestLogin();
        if (guestToken) setAccessToken(guestToken);
      }

      await refreshUser();
      setIsLoading(false);
    };

    initAuth();
  }, [refreshUser]);

  const login = useCallback(() => {
    window.location.href = authApi.getGoogleAuthUrl();
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      clearAccessToken();
      clearAuthIdentity();
      window.location.href = '/login';
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
