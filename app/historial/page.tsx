'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  CircleDotIcon,
  DownloadIcon,
  HistoryIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
} from '@/components/Icons';
import { MatchCard } from '@/components/MatchCard';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/Toast';
import { EmptyState, PageSkeleton, SectionHead, Segmented } from '@/components/ui';
import { useStore } from '@/lib/store';
import type { Match } from '@/lib/types';
import { downloadJson, readFileAsText, teamLabel } from '@/lib/utils';

type ModeFilter = 'all' | '1v1' | '2v2';

interface ImportPreview {
  data: unknown;
  players: number;
  matches: number;
  tournaments: number;
}

export default function HistoryPage() {
  const { db, ready, deleteMatch, importDb, reset } = useStore();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<ModeFilter>('all');
  const [search, setSearch] = useState('');
  const [deleting, setDeleting] = useState<Match | null>(null);
  const [pendingImport, setPendingImport] = useState<ImportPreview | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!ready) return <PageSkeleton />;

  const query = search.trim().toLowerCase();

  const filtered = db.matches
    .filter((match) => mode === 'all' || match.mode === mode)
    .filter((match) => {
      if (!query) return true;
      const haystack = [
        teamLabel(match.teamA, db.players),
        teamLabel(match.teamB, db.players),
        match.location ?? '',
        match.notes ?? '',
        ...match.teamA.playerIds.map((id) => {
          const p = db.players.find((x) => x.id === id);
          return `${p?.name ?? ''} ${p?.nickname ?? ''}`;
        }),
        ...match.teamB.playerIds.map((id) => {
          const p = db.players.find((x) => x.id === id);
          return `${p?.name ?? ''} ${p?.nickname ?? ''}`;
        }),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    })
    .sort((a, b) => b.date - a.date);

  const exportData = () => {
    downloadJson(`mibola8-${new Date().toISOString().slice(0, 10)}.json`, db);
    toast.push('Copia de seguridad descargada.', 'info');
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text) as {
        players?: unknown[];
        matches?: unknown[];
        tournaments?: unknown[];
      };
      if (!Array.isArray(parsed.players) || !Array.isArray(parsed.matches)) {
        toast.push('El archivo no parece un respaldo válido de MiBola8.', 'error');
        return;
      }
      setPendingImport({
        data: parsed,
        players: parsed.players.length,
        matches: parsed.matches.length,
        tournaments: Array.isArray(parsed.tournaments) ? parsed.tournaments.length : 0,
      });
    } catch {
      toast.push('No se pudo leer el archivo.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    if (importDb(pendingImport.data)) {
      toast.push('Respaldo importado correctamente.');
    } else {
      toast.push('No se pudo importar el respaldo.', 'error');
    }
    setPendingImport(null);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const result = deleteMatch(deleting.id);
    if (result.ok) toast.push('Partido eliminado.', 'info');
    else toast.push(result.reason ?? 'No se pudo eliminar.', 'error');
    setDeleting(null);
  };

  const confirmResetAll = () => {
    reset();
    setConfirmReset(false);
    toast.push('Datos borrados. Empezás de cero.', 'info');
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <HistoryIcon size={15} /> La memoria
          </span>
          <h1 className="page-title">Historial</h1>
          <p className="page-sub">Todos los partidos, con respaldo para no perder nada.</p>
        </div>
        <div className="row row--wrap">
          <button type="button" className="btn btn--soft" onClick={exportData}>
            <DownloadIcon size={17} /> Exportar
          </button>
          <button type="button" className="btn btn--soft" onClick={() => fileRef.current?.click()}>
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
      </header>

      {db.matches.length > 0 ? (
        <div className="filters">
          <Segmented<ModeFilter>
            value={mode}
            onChange={setMode}
            options={[
              { value: 'all', label: 'Todas' },
              { value: '1v1', label: '1v1' },
              { value: '2v2', label: '2v2' },
            ]}
          />
          <div className="search search--grow">
            <SearchIcon size={18} />
            <input
              className="search__input"
              placeholder="Buscar por jugador, lugar…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar partidos"
            />
          </div>
          <span className="filters__count">
            {filtered.length} de {db.matches.length}
          </span>
        </div>
      ) : null}

      {db.matches.length === 0 ? (
        <EmptyState
          icon={<CircleDotIcon size={30} />}
          title="Sin partidos registrados"
          text="Cada partido que cargues suma estadísticas, rachas y ELO."
          action={
            <Link href="/partida" className="btn btn--primary">
              Registrar partido
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<SearchIcon size={28} />}
          title="Sin resultados"
          text="Probá con otro filtro o búsqueda."
        />
      ) : (
        <section>
          <SectionHead
            title="Partidos"
            subtitle={`${filtered.length} resultado${filtered.length === 1 ? '' : 's'}`}
          />
          <div className="list">
            {filtered.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                players={db.players}
                onDelete={setDeleting}
              />
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHead
          title="Zona de peligro"
          subtitle="Borrar todo lo guardado en este dispositivo"
        />
        <div className="card danger-zone">
          <div>
            <h3 className="danger-zone__title">Reiniciar MiBola8</h3>
            <p className="muted-note">
              Se eliminan jugadores, partidos y torneos. Exportá un respaldo antes de continuar.
            </p>
          </div>
          <button type="button" className="btn btn--danger" onClick={() => setConfirmReset(true)}>
            <TrashIcon size={17} /> Borrar todo
          </button>
        </div>
      </section>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Eliminar partido"
        size="sm"
        footer={
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setDeleting(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={confirmDelete}>
              Eliminar
            </button>
          </div>
        }
      >
        <p>¿Eliminar este partido del historial? También se recalcularán las estadísticas.</p>
        {deleting?.tournamentId ? (
          <p className="muted-note">
            Pertenece a un torneo: para quitarlo desde ahí, eliminá el torneo.
          </p>
        ) : null}
      </Modal>

      <Modal
        open={!!pendingImport}
        onClose={() => setPendingImport(null)}
        title="Importar respaldo"
        size="sm"
        footer={
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setPendingImport(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" onClick={confirmImport}>
              Reemplazar datos
            </button>
          </div>
        }
      >
        <p>El archivo tiene:</p>
        <ul className="plain-list">
          <li>
            <strong>{pendingImport?.players ?? 0}</strong> jugadores
          </li>
          <li>
            <strong>{pendingImport?.matches ?? 0}</strong> partidos
          </li>
          <li>
            <strong>{pendingImport?.tournaments ?? 0}</strong> torneos
          </li>
        </ul>
        <p className="muted-note">Esto reemplaza todos los datos actuales de este dispositivo.</p>
      </Modal>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Borrar todos los datos"
        size="sm"
        footer={
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmReset(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={confirmResetAll}>
              Sí, borrar todo
            </button>
          </div>
        }
      >
        <p>Esta acción no se puede deshacer.</p>
        <p className="muted-note">Se van a eliminar todos los jugadores, partidos y torneos.</p>
      </Modal>
    </div>
  );
}
