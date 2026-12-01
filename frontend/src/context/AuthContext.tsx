import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import api, { getToken, setToken, clearToken } from '../lib/api';
import type { Profile, Lang } from '../types';

import { useCartStore } from '../store/cartStore';
import { useWishlistStore } from '../store/wishlistStore';

// Backend's raw Mongo user document shape (camelCase, _id).
interface RawUser {
  _id: string; email?: string; name: string; phone?: string;
  role: 'customer' | 'admin' | 'manager' | 'delivery_agent'; language: Lang;
  notifyEmail?: boolean; notifySms?: boolean;
  createdAt: string; updatedAt: string;
}

// Adapts the MongoDB user document to the Profile shape the rest of the
// app already expects
function toProfile(u: RawUser): Profile {
  return {
    id: u._id, role: u.role, full_name: u.name, phone: u.phone ?? null,
    avatar_url: null, language: u.language || 'en',
    notify_email: u.notifyEmail ?? false, notify_whatsapp: u.notifySms ?? true, notify_promo: true,
    created_at: u.createdAt, updated_at: u.updatedAt,
  };
}

interface AuthUser { id: string; phone?: string; email?: string; }

interface AuthContextValue {
  user: AuthUser | null; profile: Profile | null;
  loading: boolean; isAdmin: boolean; isAuthenticated: boolean;
  lang: Lang; setLang: (l: Lang) => void;
  sendRegistrationOtp: (data: { name: string; email: string; phone?: string; password?: string }) => Promise<any>;
  signUp: (email: string, password: string, fullName: string, extra?: { phone?: string; otp?: string; notify_email?: boolean; language?: Lang }) => Promise<void>;
  signUpWithFirebase: (phone: string, password: string, fullName: string, extra?: { notify_whatsapp?: boolean; language?: Lang }) => Promise<void>;
  signIn: (identifier: string, password: string) => Promise<Profile>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('velan_lang');
    if (saved === 'ta' || saved === 'en') return saved;
    try { localStorage.setItem('velan_lang', 'en'); } catch {}
    return 'en';
  });

  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('velan_lang', l); } catch {}
    if (profile) api.patch('/auth/me', { language: l }).catch(() => {});
  };

  const fetchMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      const raw = data.data as RawUser;
      setUser({ id: raw._id, phone: raw.phone, email: raw.email });
      setProfile(toProfile(raw));

      // Strictly preserve the user's active language in this browser
      const savedLang = localStorage.getItem('velan_lang') as Lang | null;
      if (savedLang === 'ta' || savedLang === 'en') {
        setLangState(savedLang);
      }

      useCartStore.getState().setUser(raw._id);
      useWishlistStore.getState().syncFromServer(raw._id).catch(() => {});
    } catch (err) {
      clearToken();
      setUser(null);
      setProfile(null);
      useCartStore.getState().setUser(null);
      useWishlistStore.getState().clearLocal();
      const savedLang = localStorage.getItem('velan_lang') as Lang | null;
      if (savedLang === 'ta' || savedLang === 'en') {
        setLangState(savedLang);
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => { await fetchMe(); }, [fetchMe]);

  const updateProfile = useCallback(async (updates: Partial<Profile>) => {
    const payload: Record<string, unknown> = {};
    if (updates.full_name !== undefined) payload.name = updates.full_name;
    if (updates.phone !== undefined) payload.phone = updates.phone;
    if (updates.language !== undefined) payload.language = updates.language;
    if (updates.notify_email !== undefined) payload.notifyEmail = updates.notify_email;
    if (updates.notify_whatsapp !== undefined) payload.notifySms = updates.notify_whatsapp;
    await api.patch('/auth/me', payload);
    await fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    if (getToken()) {
      fetchMe().finally(() => setLoading(false));
    } else {
      useCartStore.getState().setUser(null);
      setLoading(false);
    }
  }, [fetchMe]);

  const sendRegistrationOtp = async (data: { name: string; email: string; phone?: string; password?: string }) => {
    const { data: res } = await api.post('/auth/send-registration-otp', data);
    return res;
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    extra?: { phone?: string; otp?: string; notify_email?: boolean; language?: Lang }
  ) => {
    const { data } = await api.post('/auth/register', {
      email,
      password,
      name: fullName,
      phone: extra?.phone,
      otp: extra?.otp,
      notifyEmail: extra?.notify_email ?? true,
      language: extra?.language ?? lang,
    });
    setToken(data.data.token);
    await fetchMe();
  };

  const signUpWithFirebase = async (
    phone: string,
    password: string,
    fullName: string,
    extra?: { notify_whatsapp?: boolean; language?: Lang }
  ) => {
    const { data } = await api.post('/auth/register-firebase', {
      phone,
      password,
      name: fullName,
      notifySms: extra?.notify_whatsapp ?? true,
      language: extra?.language ?? lang,
    });
    setToken(data.data.token);
    await fetchMe();
  };

  const signIn = async (identifier: string, password: string): Promise<Profile> => {
    const { data } = await api.post('/auth/login', { email: identifier, phone: identifier, password });
    const token = data.data.token;
    const raw = data.data.user as RawUser;
    setToken(token, raw.role);

    if (raw.role === 'delivery_agent') {
      sessionStorage.setItem('ecocrisp_delivery_token', token);
      sessionStorage.setItem('ecocrisp_delivery_agent', JSON.stringify({
        _id: raw._id,
        id: raw._id,
        name: raw.name,
        phone: raw.phone,
        email: raw.email,
        hasCompletedFirstLoginOtp: true,
      }));
    } else if (raw.role === 'admin' || raw.role === 'manager') {
      sessionStorage.setItem('ecocrisp_admin_token', token);
    }

    const p = toProfile(raw);
    setUser({ id: raw._id, phone: raw.phone, email: raw.email });
    setProfile(p);
    
    const savedLang = localStorage.getItem('velan_lang') as Lang | null;
    if (savedLang === 'ta' || savedLang === 'en') {
      setLangState(savedLang);
    }

    useCartStore.getState().setUser(raw._id);
    useWishlistStore.getState().syncFromServer(raw._id).catch(() => {});

    return p;
  };

  const signOut = async () => {
    clearToken();
    localStorage.removeItem('ecocrisp_token');
    localStorage.removeItem('ecocrisp_admin_token');
    localStorage.removeItem('ecocrisp_delivery_token');
    localStorage.removeItem('ecocrisp_delivery_agent');
    sessionStorage.removeItem('ecocrisp_token');
    sessionStorage.removeItem('ecocrisp_admin_token');
    setUser(null);
    setProfile(null);
    useCartStore.getState().setUser(null);
    useWishlistStore.getState().clearLocal();

    const savedLang = localStorage.getItem('velan_lang') as Lang | null;
    if (savedLang === 'ta' || savedLang === 'en') {
      setLangState(savedLang);
    }
  };

  const isAdmin = profile?.role === 'admin' || profile?.role === 'manager';
  const isAuthenticated = !!user;

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAdmin, isAuthenticated, lang, setLang, sendRegistrationOtp, signUp, signUpWithFirebase, signIn, signOut, refreshProfile, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
