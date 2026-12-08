'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  CloudIcon,
  DownloadIcon,
  FingerprintIcon,
  InfoIcon,
  LogOutIcon,
  RefreshIcon,
  SlidersIcon,
  SparklesIcon,
  UploadIcon,
} from '@/components/Icons';
import { useToast } from '@/components/Toast';
import { PageSkeleton, SectionHead, Segmented, Stepper } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  biometricAvailable,
  biometricEnabled,
  clearUnlocked,
  disableBiometric,
  enableBiometric,
  markUnlocked,
} from '@/lib/biometrics';
import { useStore } from '@/lib/store';
import { cloudEnabled } from '@/lib/supabase';
import { DEFAULT_SETTINGS, type MatchMode } from '@/lib/types';
import { downloadJson, readFileAsText } from '@/lib/utils';

export default function SettingsPage() {
  const { db, ready, syncStatus, syncError, syncNow, updateSettings, loadDemo, importDb } =
    useStore();
  const { enabled: authEnabled, user, signOut } = useAuth();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioError, setBioError] = useState('');

  useEffect(() => {
    if (!user) return;
    setBioEnabled(biometricEnabled(user.id));
    void biometricAvailable().then(setBioSupported);
  }, [user]);

  if (!ready) return <PageSkeleton />;

  const settings = db.settings;

  const toggleBio = async (next: boolean) => {
    if (!user) return;
    setBioError('');
    setBioBusy(true);
    if (next) {
      const result = await enableBiometric(user.id, user.email ?? undefined);
      if (result.ok) {
        setBioEnabled(true);
        markUnlocked(user.id);
        toast.push('Desbloqueo con huella activado.');
      } else {
        setBioError(result.reason ?? 'No se pudo activar la huella.');
      }
    } else {
      disableBiometric(user.id);
      setBioEnabled(false);
      toast.push('Desbloqueo con huella desactivado.', 'info');
    }
    setBioBusy(false);
  };

  const handleSignOut = async () => {
    if (user) clearUnlocked(user.id);
    await signOut();
  };


  const exportData = () => {
    downloadJson(`mibola8-${new Date().toISOString().slice(0, 10)}.json`, db);
    toast.push('Copia de seguridad descargada.', 'info');
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text) as unknown;
      if (importDb(parsed)) toast.push('Respaldo importado correctamente.');
      else toast.push('El archivo no parece un respaldo válido de MiBola8.', 'error');
    } catch {
      toast.push('No se pudo leer el archivo.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const restoreDefaults = () => {
    updateSettings({ ...DEFAULT_SETTINGS });
    toast.push('Ajustes restablecidos.', 'info');
  };

  const syncLabel: Record<typeof syncStatus, string> = {
    off: 'Solo local',
    syncing: 'Sincronizando…',
    synced: 'Sincronizado',
    error: 'Error de sync',
  };
  const syncTone: Record<typeof syncStatus, string> = {
    off: 'chip--muted',
    syncing: 'chip--gold',
    synced: 'chip--accent',
    error: 'chip--danger',
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <SlidersIcon size={15} /> Tu mesa, tus reglas
          </span>
          <h1 className="page-title">Ajustes</h1>
          <p className="page-sub">
            Configurá los valores por defecto de tus partidas y gestioná tus datos.
          </p>
        </div>
      </header>

      {authEnabled && user ? (
        <section className="card card--pad settings">
          <SectionHead
            title="Cuenta y seguridad"
            subtitle="Sesión iniciada y desbloqueo del dispositivo"
          />

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">Sesión</span>
              <span className="setting-row__desc">{user.email}</span>
            </div>
            <div className="setting-row__control">
              <button type="button" className="btn btn--danger" onClick={handleSignOut}>
                <LogOutIcon size={17} /> Cerrar sesión
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title inline-icon">
                <FingerprintIcon size={18} /> Huella o Face ID
              </span>
              <span className="setting-row__desc">
                Pedir desbloqueo biométrico al abrir la app en este dispositivo. La huella
                nunca sale del teléfono.
              </span>
            </div>
            <div className="setting-row__control">
              {bioSupported ? (
                <label className="toggle" aria-label="Desbloquear con huella">
                  <input
                    type="checkbox"
                    checked={bioEnabled}
                    disabled={bioBusy}
                    onChange={(e) => void toggleBio(e.target.checked)}
                  />
                  <span className="toggle__slider" />
                </label>
              ) : (
                <span className="chip chip--muted">No disponible</span>
              )}
            </div>
          </div>
          {bioError ? (
            <p className="muted-note">
              <InfoIcon size={14} /> {bioError}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="card card--pad settings">
        <SectionHead
          title="Reglas de la casa"
          subtitle="Se guardan automáticamente en este dispositivo"
        />

        <div className="setting-row">
          <div className="setting-row__text">
            <span className="setting-row__title">Puntaje objetivo</span>
            <span className="setting-row__desc">
              Cuántas fichas hay que meter para ganar una partida. Se usa como valor inicial al
              registrar resultados.
            </span>
          </div>
          <div className="setting-row__control">
            <Stepper
              value={settings.defaultTarget}
              min={1}
              max={21}
              ariaLabel="puntaje objetivo"
              onChange={(value) => updateSettings({ defaultTarget: value })}
            />
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row__text">
            <span className="setting-row__title">Modalidad preferida</span>
            <span className="setting-row__desc">
              Se presecciona al crear una partida o un torneo.
            </span>
          </div>
          <div className="setting-row__control">
            <Segmented<MatchMode>
              value={settings.defaultMode}
              onChange={(value) => updateSettings({ defaultMode: value })}
              options={[
                { value: '1v1', label: '1 vs 1' },
                { value: '2v2', label: '2 vs 2' },
              ]}
            />
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row__text">
            <span className="setting-row__title">Partido por el tercer puesto</span>
            <span className="setting-row__desc">
              Incluí automáticamente la definición del 3.º puesto en torneos de 4 o más
              participantes.
            </span>
          </div>
          <div className="setting-row__control">
            <label className="toggle" aria-label="Incluir partido por el tercer puesto">
              <input
                type="checkbox"
                checked={settings.includeThirdPlace}
                onChange={(e) => updateSettings({ includeThirdPlace: e.target.checked })}
              />
              <span className="toggle__slider" />
            </label>
          </div>
        </div>

        <div className="row row--end row--wrap">
          <button type="button" className="btn btn--ghost" onClick={restoreDefaults}>
            <RefreshIcon size={17} /> Valores por defecto
          </button>
        </div>
      </section>

      <section className="card card--pad settings">
        <SectionHead
          title={
            <span className="inline-icon">
              <CloudIcon size={18} /> Nube (Supabase)
            </span>
          }
          subtitle={
            cloudEnabled
              ? 'Tus datos se sincronizan entre dispositivos'
              : 'Sin configurar: todo queda en este dispositivo'
          }
        />
        {cloudEnabled ? (
          <>
            <div className="setting-row">
              <div className="setting-row__text">
                <span className="setting-row__title">Estado</span>
                <span className="setting-row__desc">
                  Los cambios se suben solos tras unos segundos. Si abrís la app en otro
                  dispositivo con la misma liga, se mantiene todo al día.
                </span>
              </div>
              <div className="setting-row__control">
                <span className={`chip ${syncTone[syncStatus]}`}>{syncLabel[syncStatus]}</span>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => {
                    syncNow();
                    toast.push('Sincronizando con la nube…', 'info');
                  }}
                >
                  <RefreshIcon size={15} /> Sincronizar ahora
                </button>
              </div>
            </div>
            {syncError ? (
              <p className="muted-note">
                <InfoIcon size={14} /> {syncError}
              </p>
            ) : null}
          </>
        ) : (
          <p className="muted-note">
            <InfoIcon size={14} /> Para activar el login y la nube, creá un proyecto en Supabase,
            ejecutá <code>supabase/schema.sql</code> en el SQL Editor y definí{' '}
            <code>NEXT_PUBLIC_SUPABASE_URL</code> y{' '}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> en <code>.env.local</code> o en Vercel.
            Sin esas variables la app funciona 100% local.
          </p>
        )}
      </section>

      <section className="card card--pad settings">
        <SectionHead
          title="Datos y respaldo"
          subtitle="Todo se guarda localmente; exportá para no perder nada"
        />

        <div className="setting-row">
          <div className="setting-row__text">
            <span className="setting-row__title">Exportar respaldo</span>
            <span className="setting-row__desc">
              Descargá un archivo JSON con jugadores, partidas y torneos.
            </span>
          </div>
          <div className="setting-row__control">
            <button type="button" className="btn btn--soft" onClick={exportData}>
              <DownloadIcon size={17} /> Exportar
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row__text">
            <span className="setting-row__title">Importar respaldo</span>
            <span className="setting-row__desc">
              Reemplazá los datos actuales por los de un archivo exportado.
            </span>
          </div>
          <div className="setting-row__control">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => fileRef.current?.click()}
            >
              <UploadIcon size={17} /> Importar
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row__text">
            <span className="setting-row__title">Datos de ejemplo</span>
            <span className="setting-row__desc">
              Cargá jugadores, partidas y un torneo de práctica. Reemplaza lo actual.
            </span>
          </div>
          <div className="setting-row__control">
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => {
                loadDemo();
                toast.push('Datos de ejemplo cargados.', 'info');
              }}
            >
              <SparklesIcon size={17} /> Cargar demo
            </button>
          </div>
        </div>

        <div className="setting-row setting-row--danger">
          <div className="setting-row__text">
            <span className="setting-row__title">Borrar todo</span>
            <span className="setting-row__desc">
              Se elimina todo lo guardado en este dispositivo. Exportá antes de continuar.
            </span>
          </div>
          <div className="setting-row__control">
            <Link href="/historial" className="btn btn--danger">
              Ir a zona de peligro <ArrowRightIcon size={16} />
            </Link>
          </div>
        </div>
      </section>

      <section className="card card--pad settings">
        <SectionHead title="Acerca de MiBola8" />
        <p className="muted-note">
          <InfoIcon size={14} /> MiBola8 v0.1 · PWA offline-first. Tus datos viven en el
          almacenamiento del navegador, nunca en un servidor.
        </p>
        <p className="muted-note">
          El asistente AR procesa la cámara localmente. Para usarlo necesitás HTTPS (o
          localhost) y dar permiso de cámara.
        </p>
        <div className="row row--wrap">
          <Link href="/jugadores" className="btn btn--ghost btn--sm">
            Jugadores
          </Link>
          <Link href="/torneos" className="btn btn--ghost btn--sm">
            Torneos
          </Link>
          <Link href="/ranking" className="btn btn--ghost btn--sm">
            Ranking
          </Link>
          <Link href="/ar" className="btn btn--ghost btn--sm">
            Cámara AR
          </Link>
        </div>
      </section>
    </div>
  );
}
