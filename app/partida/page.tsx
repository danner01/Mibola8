'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRightIcon,
  CircleDotIcon,
  MapPinIcon,
  PlusIcon,
  ZapIcon,
} from '@/components/Icons';
import { TeamBuilder } from '@/components/TeamBuilder';
import { useToast } from '@/components/Toast';
import { Avatar, EmptyState, PageSkeleton, Segmented, Stepper } from '@/components/ui';
import { useStore } from '@/lib/store';
import type { MatchMode } from '@/lib/types';
import { toDatetimeLocal, playerName } from '@/lib/utils';

export default function NewMatchPage() {
  const { db, ready, addMatch } = useStore();
  const toast = useToast();
  const router = useRouter();

  const [mode, setMode] = useState<MatchMode>('1v1');
  const [teamA, setTeamA] = useState<string[]>([]);
  const [teamB, setTeamB] = useState<string[]>([]);
  const [scoreA, setScoreA] = useState(5);
  const [scoreB, setScoreB] = useState(3);
  const [date, setDate] = useState<number | null>(null);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const initialized = useRef(false);

  useEffect(() => {
    setDate(Date.now());
  }, []);

  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    const target = db.settings.defaultTarget;
    setMode(db.settings.defaultMode);
    setScoreA(target);
    setScoreB(Math.max(0, target - 2));
  }, [ready, db.settings.defaultMode, db.settings.defaultTarget]);

  const teamSize = mode === '1v1' ? 1 : 2;
  const needed = teamSize * 2;

  const changeMode = (next: MatchMode) => {
    setMode(next);
    const size = next === '1v1' ? 1 : 2;
    setTeamA((current) => current.slice(0, size));
    setTeamB((current) => current.slice(0, size));
    setError('');
  };

  if (!ready) return <PageSkeleton />;

  const playerById = (id: string) => db.players.find((p) => p.id === id);

  const submit = () => {
    if (teamA.length !== teamSize || teamB.length !== teamSize) {
      setError(`Elegí ${teamSize} jugador${teamSize > 1 ? 'es' : ''} por equipo.`);
      return;
    }
    if (scoreA === scoreB) {
      setError('El marcador no puede quedar empatado.');
      return;
    }
    const winner = scoreA > scoreB ? 'A' : 'B';
    addMatch({
      mode,
      teamA: { playerIds: teamA },
      teamB: { playerIds: teamB },
      scoreA,
      scoreB,
      winner,
      date: date ?? Date.now(),
      location: location.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    toast.push('Partido registrado. ¡Actualizado el ranking!');
    router.push('/historial');
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <CircleDotIcon size={15} /> A la mesa
          </span>
          <h1 className="page-title">Nueva partida</h1>
          <p className="page-sub">Elegí modalidad, jugadores y marcador. El ranking se actualiza solo.</p>
        </div>
      </header>

      <div className="match-layout">
        <section className="card card--pad form">
          <div className="field">
            <span className="field__label">Modalidad</span>
            <Segmented<MatchMode>
              value={mode}
              onChange={changeMode}
              options={[
                { value: '1v1', label: '1 vs 1' },
                { value: '2v2', label: '2 vs 2' },
              ]}
            />
          </div>

          {db.players.length < needed ? (
            <div className="notice notice--warn">
              <ZapIcon size={18} />
              <span>
                Para {mode} necesitás al menos {needed} jugadores. Tenés {db.players.length}.
              </span>
            </div>
          ) : null}

          <div className="teamgrid">
            <TeamBuilder
              label="Equipo A"
              players={db.players}
              selectedIds={teamA}
              excludeIds={teamB}
              max={teamSize}
              onChange={setTeamA}
            />
            <div className="teamgrid__vs">
              <ZapIcon size={20} />
              <span>VS</span>
            </div>
            <TeamBuilder
              label="Equipo B"
              players={db.players}
              selectedIds={teamB}
              excludeIds={teamA}
              max={teamSize}
              onChange={setTeamB}
            />
          </div>

          <div className="score-row">
            <div className="score-side">
              <span className="score-side__label">Puntos A</span>
              <Stepper value={scoreA} onChange={setScoreA} ariaLabel="puntos del equipo A" />
            </div>
            <span className="score-row__sep">:</span>
            <div className="score-side">
              <span className="score-side__label">Puntos B</span>
              <Stepper value={scoreB} onChange={setScoreB} ariaLabel="puntos del equipo B" />
            </div>
          </div>
          <p className="muted-note">
            Objetivo configurado: {db.settings.defaultTarget} fichas. Podés cambiarlo en{' '}
            <Link href="/ajustes">Ajustes</Link>.
          </p>

          <div className="form__grid form__grid--2">
            <div className="field">
              <label className="field__label" htmlFor="m-date">
                Fecha
              </label>
              <input
                id="m-date"
                className="input"
                type="datetime-local"
                value={date ? toDatetimeLocal(date) : ''}
                onChange={(e) => {
                  const parsed = Date.parse(e.target.value);
                  setDate(Number.isFinite(parsed) ? parsed : null);
                }}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="m-loc">
                Lugar <span className="field__optional">(opcional)</span>
              </label>
              <div className="input-with-icon">
                <MapPinIcon size={16} />
                <input
                  id="m-loc"
                  className="input"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej. Salón MiBola8"
                  maxLength={40}
                />
              </div>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="m-notes">
              Notas <span className="field__optional">(opcional)</span>
            </label>
            <textarea
              id="m-notes"
              className="input textarea"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Final de la noche, mesa 4…"
              maxLength={140}
            />
          </div>

          {error ? <p className="form__error">{error}</p> : null}

          <button type="button" className="btn btn--primary btn--block btn--lg" onClick={submit}>
            <PlusIcon size={20} /> Registrar partida
          </button>
        </section>

        <aside className="match-side">
          <div className="card match-preview">
            <div className="match-preview__top">
              <span className="chip chip--accent">{mode}</span>
              <span className="match-preview__label">
                {mode === '1v1' ? 'Mano a mano' : 'En parejas'}
              </span>
            </div>
            <div className="match-preview__teams">
              <div className="preview-team">
                <span className="preview-team__name">Equipo A</span>
                <div className="preview-team__avatars">
                  {teamA.length ? (
                    teamA.map((id) => {
                      const p = playerById(id);
                      return p ? <Avatar key={id} player={p} size="md" /> : null;
                    })
                  ) : (
                    <span className="avatar avatar--md avatar--ghost">?</span>
                  )}
                </div>
                <span className="preview-team__score">{scoreA}</span>
              </div>
              <span className="match-preview__vs">VS</span>
              <div className="preview-team">
                <span className="preview-team__name">Equipo B</span>
                <div className="preview-team__avatars">
                  {teamB.length ? (
                    teamB.map((id) => {
                      const p = playerById(id);
                      return p ? <Avatar key={id} player={p} size="md" /> : null;
                    })
                  ) : (
                    <span className="avatar avatar--md avatar--ghost">?</span>
                  )}
                </div>
                <span className="preview-team__score">{scoreB}</span>
              </div>
            </div>
            <p className="match-preview__result">
              {scoreA === scoreB ? (
                'Definí un ganador'
              ) : (
                <>
                  Gana <strong>{scoreA > scoreB ? 'Equipo A' : 'Equipo B'}</strong>
                </>
              )}
            </p>
            <div className="match-preview__players">
              {[...teamA, ...teamB].map((id) => {
                const p = playerById(id);
                return p ? (
                  <span key={id} className="chip">
                    {playerName(p)}
                  </span>
                ) : null;
              })}
            </div>
          </div>

          {db.players.length === 0 ? (
            <EmptyState
              icon={<CircleDotIcon size={26} />}
              title="Sin jugadores"
              text="Creá jugadores para armar el partido."
              action={
                <Link href="/jugadores" className="btn btn--soft">
                  Ir a jugadores <ArrowRightIcon size={16} />
                </Link>
              }
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
}
