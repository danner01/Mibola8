'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { BallIcon, FingerprintIcon } from '@/components/Icons';
import { useAuth } from '@/lib/auth';
import {
  biometricEnabled,
  clearUnlocked,
  isUnlockedThisSession,
  markUnlocked,
  unlockWithBiometric,
} from '@/lib/biometrics';

export function BiometricLock({
  userId,
  email,
  children,
}: {
  userId: string;
  email?: string;
  children: ReactNode;
}) {
  const { signOut } = useAuth();
  const [checking, setChecking] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setEnabled(biometricEnabled(userId));
    setUnlocked(isUnlockedThisSession(userId));
    setChecking(false);
  }, [userId]);

  if (checking) {
    return (
      <div className="auth">
        <span className="auth__spinner" aria-label="Cargando" />
      </div>
    );
  }

  if (!enabled || unlocked) return <>{children}</>;

  const unlock = async () => {
    setBusy(true);
    setError('');
    const result = await unlockWithBiometric(userId);
    setBusy(false);
    if (result.ok) {
      markUnlocked(userId);
      setUnlocked(true);
    } else {
      setError(result.reason ?? 'No se pudo desbloquear.');
    }
  };

  const usePassword = async () => {
    clearUnlocked(userId);
    await signOut();
  };

  return (
    <div className="auth">
      <div className="auth__card card auth__card--lock">
        <span className="auth__logo">
          <BallIcon size={30} />
        </span>
        <h1 className="auth__title">MiBola8 bloqueado</h1>
        <p className="auth__sub">
          {email ? (
            <>
              Cuenta <strong>{email}</strong>. Confirmá tu identidad para continuar.
            </>
          ) : (
            'Confirmá tu identidad para continuar.'
          )}
        </p>

        <button
          type="button"
          className="btn btn--primary btn--block auth__bio"
          onClick={unlock}
          disabled={busy}
        >
          <FingerprintIcon size={20} />
          {busy ? 'Esperando huella…' : 'Desbloquear con huella o Face ID'}
        </button>

        {error ? <p className="auth__error">{error}</p> : null}

        <button type="button" className="link-inline" onClick={usePassword} disabled={busy}>
          Usar contraseña
        </button>
        <p className="muted-note">
          El desbloqueo biométrico es local: la huella nunca sale de tu dispositivo.
        </p>
      </div>
    </div>
  );
}
