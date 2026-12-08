'use client';

import { useState, type FormEvent } from 'react';
import { BallIcon, CloudIcon, InfoIcon } from '@/components/Icons';
import { useAuth } from '@/lib/auth';

type Mode = 'login' | 'register';

export function AuthScreen() {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setInfo('');
    setConfirm('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');

    if (!email.trim() || !email.includes('@')) {
      setError('Ingresá un email válido.');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (mode === 'register' && password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setBusy(true);
    const result =
      mode === 'login'
        ? await signIn(email, password)
        : await signUp(email, password);
    setBusy(false);

    if (!result.ok) {
      setError(result.reason ?? 'No se pudo completar la operación.');
      return;
    }
    if (mode === 'register' && result.needsConfirmation) {
      setInfo('Te enviamos un email para confirmar la cuenta. Después podés entrar.');
      setMode('login');
      setPassword('');
      setConfirm('');
    }
  };

  const forgot = async () => {
    setError('');
    setInfo('');
    if (!email.trim() || !email.includes('@')) {
      setError('Escribí tu email para enviarte el enlace de recuperación.');
      return;
    }
    setBusy(true);
    const result = await resetPassword(email);
    setBusy(false);
    if (result.ok) setInfo('Si el email existe, te llegará un enlace para restablecer la contraseña.');
    else setError(result.reason ?? 'No se pudo enviar el email.');
  };

  return (
    <div className="auth">
      <div className="auth__panel">
        <span className="auth__logo">
          <BallIcon size={30} />
        </span>
        <span className="eyebrow">Tu liga de billar</span>
        <h1 className="auth__title">MiBola8</h1>
        <p className="auth__sub">
          Partidos, ranking y torneos sincronizados. Entrá desde cualquier dispositivo.
        </p>
        <ul className="auth__features">
          <li>
            <CloudIcon size={16} /> Tus datos en la nube, siempre al día.
          </li>
          <li>
            <InfoIcon size={16} /> Huella o Face ID para abrir la app en el móvil.
          </li>
        </ul>
      </div>

      <div className="auth__card card">
        <div className="auth__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'is-active' : ''}
            onClick={() => switchMode('login')}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'is-active' : ''}
            onClick={() => switchMode('register')}
          >
            Crear cuenta
          </button>
        </div>

        <form className="auth__form" onSubmit={submit}>
          <label className="field">
            <span className="field__label">Email</span>
            <input
              className="input"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vos@ejemplo.com"
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Contraseña</span>
            <input
              className="input"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              minLength={6}
              required
            />
          </label>

          {mode === 'register' ? (
            <label className="field">
              <span className="field__label">Repetí la contraseña</span>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Otra vez"
                minLength={6}
                required
              />
            </label>
          ) : null}

          {error ? <p className="auth__error">{error}</p> : null}
          {info ? <p className="auth__info">{info}</p> : null}

          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy
              ? 'Un momento…'
              : mode === 'login'
                ? 'Entrar'
                : 'Crear mi cuenta'}
          </button>
        </form>

        <div className="auth__foot">
          {mode === 'login' ? (
            <button type="button" className="link-inline" onClick={forgot} disabled={busy}>
              ¿Olvidaste tu contraseña?
            </button>
          ) : (
            <span className="muted-note">
              Al crear la cuenta aceptás que tus datos se guarden en tu proyecto Supabase.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
