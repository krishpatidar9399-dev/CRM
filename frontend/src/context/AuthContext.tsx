import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import type { MainGroup, UserRole } from '@/types/crm';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  mainGroup: MainGroup | null;
  isActive: boolean;
}

export interface ImpersonationInfo {
  adminId: string;
  adminName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  impersonation: ImpersonationInfo | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [impersonation, setImpersonation] = useState<ImpersonationInfo | null>(null);
  const [loading, setLoading] = useState(true);

  async function refreshUser() {
    try {
      const res = await fetch(`${API_URL}/auth/me`, { credentials: 'include' });
      if (!res.ok) {
        setUser(null);
        setImpersonation(null);
        return;
      }
      const data = await res.json();
      setUser(data.user ?? null);
      setImpersonation(data.impersonation ?? null);
    } catch {
      setUser(null);
      setImpersonation(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshUser();
  }, []);

  async function login(identifier: string, password: string): Promise<AuthUser> {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ identifier, password }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.user) {
      throw new Error(data?.message || 'Login failed');
    }
    setUser(data.user);
    setImpersonation(null);
    return data.user as AuthUser;
  }

  async function logout() {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setUser(null);
      setImpersonation(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, impersonation, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
