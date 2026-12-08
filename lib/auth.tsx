'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { cloudEnabled, supabase } from './supabase';

export interface AuthResult {
  ok: boolean;
  reason?: string;
  needsConfirmation?: boolean;
}

interface AuthContextValue {
  enabled: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  localMode: boolean;
  continueLocal: () => void;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<AuthResult>;
}

const LOCAL_MODE_KEY = 'mibola8:local-mode';

const AuthContext = createContext<AuthContextValue | null>(null);

function translate(message: string): string {
  const map: Record<string, string> = {
    'Invalid login credentials': 'Email o contraseña incorrectos.',
    'Email not confirmed': 'Tenés que confirmar tu email antes de entrar.',
    'User already registered': 'Ese email ya tiene una cuenta.',
    'Password should be at least 6 characters':
      'La contraseña debe tener al menos 6 caracteres.',
    'Unable to validate email address: invalid format': 'El email no es válido.',
    'Email rate limit exceeded': 'Demasiados intentos. Esperá un momento.',
  };
  return map[message] ?? message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(cloudEnabled);
  const [localMode, setLocalMode] = useState(false);

  useEffect(() => {
    try {
      setLocalMode(window.localStorage.getItem(LOCAL_MODE_KEY) === '1');
    } catch {
      setLocalMode(false);
    }
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setLoading(false);
      return;
    }
    let active = true;

    void client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });

    const { data: subscription } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const continueLocal = useCallback(() => {
    try {
      window.localStorage.setItem(LOCAL_MODE_KEY, '1');
    } catch {
      // ignorar
    }
    setLocalMode(true);
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, reason: 'Supabase no está configurado.' };
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return error ? { ok: false, reason: translate(error.message) } : { ok: true };
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, reason: 'Supabase no está configurado.' };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) return { ok: false, reason: translate(error.message) };
    return { ok: true, needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, reason: 'Supabase no está configurado.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    return error ? { ok: false, reason: translate(error.message) } : { ok: true };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      enabled: cloudEnabled,
      loading,
      user: session?.user ?? null,
      session,
      localMode,
      continueLocal,
      signIn,
      signUp,
      signOut,
      resetPassword,
    }),
    [loading, session, localMode, continueLocal, signIn, signUp, signOut, resetPassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return context;
}
