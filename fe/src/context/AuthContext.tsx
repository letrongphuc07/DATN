import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AuthResponse, MeResponse, me } from '../api/auth';

type AuthState = {
  token: string | null;
  user: MeResponse | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  loginSuccess: (payload: AuthResponse) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('accessToken'));
  const [user, setUser] = useState<MeResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(!!token);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await me();
        if (!cancelled) setUser(data);
      } catch (e) {
        // token invalid
        localStorage.removeItem('accessToken');
        if (!cancelled) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const loginSuccess = (payload: AuthResponse) => {
    localStorage.setItem('accessToken', payload.accessToken);
    setToken(payload.accessToken);
    setUser({ userId: payload.userId, email: payload.email, roles: payload.roles });
  };

  const logout = () => {
    localStorage.removeItem('accessToken');
    setToken(null);
    setUser(null);
  };

  const value = useMemo<AuthState>(() => ({
    token,
    user,
    isLoading,
    isAuthenticated: !!token,
    loginSuccess,
    logout,
  }), [token, user, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};


