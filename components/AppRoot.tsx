'use client';

import type { ReactNode } from 'react';
import {
  BallIcon,
  CloudIcon,
  InfoIcon,
} from '@/components/Icons';
import { RegisterSW } from '@/components/RegisterSW';
import { Shell } from '@/components/Shell';
import { useAuth } from '@/lib/auth';
import { StoreProvider } from '@/lib/store';
import { AuthScreen } from './AuthScreen';
import { BiometricLock } from './BiometricLock';

export function AppRoot({ children }: { children: ReactNode }) {
  const { enabled, loading, user, localMode, continueLocal } = useAuth();

  if (loading) {
    return (
      <div className="auth">
        <span className="auth__spinner" aria-label="Cargando" />
      </div>
    );
  }

  if (enabled) {
    if (!user) return <AuthScreen />;
    return (
      <BiometricLock userId={user.id} email={user.email ?? undefined}>
        <StoreProvider key={user.id} userId={user.id}>
          <Shell>{children}</Shell>
          <RegisterSW />
        </StoreProvider>
      </BiometricLock>
    );
  }

  if (!localMode) {
    return (
      <div className="auth">
        <div className="auth__card card auth__card--lock">
          <span className="auth__logo">
            <BallIcon size={30} />
          </span>
          <span className="eyebrow">
            <CloudIcon size={15} /> Falta configurar Supabase
          </span>
          <h1 className="auth__title">Activá el login</h1>
          <p className="auth__sub">
            El login, el registro y la sincronización entre dispositivos usan Supabase.
          </p>
          <ol className="steps">
            <li>Creá un proyecto gratis en supabase.com.</li>
            <li>
              Ejecutá <code>supabase/schema.sql</code> en el SQL Editor.
            </li>
            <li>
              Copiá <code>.env.example</code> a <code>.env.local</code> y completá la URL y la
              anon key.
            </li>
            <li>Reiniciá el servidor.</li>
          </ol>
          <button type="button" className="btn btn--ghost btn--block" onClick={continueLocal}>
            Continuar en modo local (sin cuenta)
          </button>
          <p className="muted-note">
            <InfoIcon size={14} /> En modo local los datos quedan solo en este dispositivo.
          </p>
        </div>
      </div>
    );
  }

  return (
    <StoreProvider>
      <Shell>{children}</Shell>
      <RegisterSW />
    </StoreProvider>
  );
}
