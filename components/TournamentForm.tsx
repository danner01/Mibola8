'use client';

import { useMemo, useState, type FormEvent } from 'react';
import type { Entrant, MatchMode, Player } from '@/lib/types';
import { makePairEntrants, makeSoloEntrants } from '@/lib/tournament';
import { cx, playerName, shuffle } from '@/lib/utils';
import { SparklesIcon, TrophyIcon } from './Icons';
import { Avatar, Segmented } from './ui';

export interface TournamentFormValues {
  name: string;
  mode: MatchMode;
  entrants: Entrant[];
  location?: string;
  includeThirdPlace: boolean;
}

export function TournamentForm({
  players,
  submitLabel = 'Crear torneo',
  onSubmit,
  onCancel,
  defaultMode = '1v1',
  initialIncludeThirdPlace = true,
}: {
  players: Player[];
  submitLabel?: string;
  onSubmit: (values: TournamentFormValues) => void;
  onCancel?: () => void;
  defaultMode?: MatchMode;
  initialIncludeThirdPlace?: boolean;
}) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [mode, setMode] = useState<MatchMode>(defaultMode);
  const [includeThirdPlace, setIncludeThirdPlace] = useState(initialIncludeThirdPlace);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');

  const minPlayers = mode === '1v1' ? 2 : 4;

  const entrants = useMemo(
    () =>
      mode === '1v1'
        ? makeSoloEntrants(players, selected)
        : makePairEntrants(players, selected),
    [mode, players, selected],
  );

  const toggle = (id: string) => {
    setError('');
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const switchMode = (next: MatchMode) => {
    setMode(next);
    setError('');
    if (next === '2v2') {
      setSelected((prev) => (prev.length % 2 === 1 ? prev.slice(0, -1) : prev));
    }
  };

  const randomize = () => {
    setError('');
    const ids = shuffle(players.map((p) => p.id));
    const take =
      mode === '1v1'
        ? Math.min(ids.length, 8)
        : ids.length - (ids.length % 2);
    setSelected(ids.slice(0, Math.max(0, take)));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (selected.length < minPlayers) {
      setError(
        mode === '1v1'
          ? 'Elegí al menos 2 jugadores.'
          : 'Para 2v2 necesitás al menos 4 jugadores (2 parejas).',
      );
      return;
    }
    if (mode === '2v2' && selected.length % 2 !== 0) {
      setError('Elegí una cantidad par de jugadores para armar las parejas.');
      return;
    }
    if (entrants.length < 2) {
      setError('Necesitás al menos 2 participantes.');
      return;
    }
    onSubmit({
      name: name.trim(),
      mode,
      entrants,
      location: location.trim() || undefined,
      includeThirdPlace,
    });
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="form__grid form__grid--2">
        <div className="field">
          <label className="field__label" htmlFor="tf-name">
            Nombre del torneo
          </label>
          <input
            id="tf-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Copa del Salón"
            maxLength={40}
            autoFocus
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="tf-location">
            Lugar <span className="field__optional">(opcional)</span>
          </label>
          <input
            id="tf-location"
            className="input"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Ej. Mesa 4"
            maxLength={40}
          />
        </div>
      </div>

      <div className="field">
        <span className="field__label">Modalidad</span>
        <Segmented<MatchMode>
          value={mode}
          onChange={switchMode}
          options={[
            { value: '1v1', label: '1 vs 1' },
            { value: '2v2', label: '2 vs 2' },
          ]}
        />
      </div>

      <div className="field__row">
        <div className="setting-row__text">
          <span className="field__label">Partido por el tercer puesto</span>
          <span className="muted-note">Disponible para torneos de 4 o más participantes.</span>
        </div>
        <label className="toggle" aria-label="Incluir partido por el tercer puesto">
          <input
            type="checkbox"
            checked={includeThirdPlace}
            onChange={(e) => setIncludeThirdPlace(e.target.checked)}
          />
          <span className="toggle__slider" />
        </label>
      </div>

      <div className="field">
        <div className="field__row">
          <span className="field__label">
            Participantes <span className="field__optional">({selected.length})</span>
          </span>
          <button type="button" className="btn btn--soft btn--sm" onClick={randomize}>
            <SparklesIcon size={15} /> Sortear
          </button>
        </div>

        {players.length < minPlayers ? (
          <div className="notice notice--warn">
            <TrophyIcon size={18} />
            <span>
              Necesitás al menos {minPlayers} jugadores para un torneo {mode}. Tenés{' '}
              {players.length}.
            </span>
          </div>
        ) : (
          <div className="picker">
            {players.map((player) => {
              const index = selected.indexOf(player.id);
              const chosen = index >= 0;
              return (
                <button
                  key={player.id}
                  type="button"
                  className={cx('pick', chosen && 'is-selected')}
                  onClick={() => toggle(player.id)}
                  aria-pressed={chosen}
                >
                  <Avatar player={player} size="sm" />
                  <span className="pick__name">{playerName(player)}</span>
                  {chosen ? <span className="pick__order">{index + 1}</span> : null}
                </button>
              );
            })}
          </div>
        )}
        <p className="muted-note">
          {mode === '1v1'
            ? 'Cada jugador entra como participante individual.'
            : 'Se arman parejas en el orden elegido: 1-2, 3-4, 5-6…'}
        </p>
      </div>

      {entrants.length >= 2 ? (
        <div className="tournament-preview">
          <span className="field__label">
            Participantes armados <span className="field__optional">({entrants.length})</span>
          </span>
          <div className="entrant-preview">
            {entrants.map((entrant) => (
              <span key={entrant.id} className="chip chip--gold">
                <TrophyIcon size={12} /> {entrant.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="form__error">{error}</p> : null}

      <div className="form__actions">
        {onCancel ? (
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Cancelar
          </button>
        ) : null}
        <button type="submit" className="btn btn--primary">
          <TrophyIcon size={17} /> {submitLabel}
        </button>
      </div>
    </form>
  );
}
