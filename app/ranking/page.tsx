'use client';

import { useMemo, useState } from 'react';
import {
  FlameIcon,
  MedalIcon,
  SwordsIcon,
  TrophyIcon,
  UsersIcon,
} from '@/components/Icons';
import { MatchCard } from '@/components/MatchCard';
import { Modal } from '@/components/Modal';
import {
  Avatar,
  EmptyState,
  PageSkeleton,
  SectionHead,
  Segmented,
} from '@/components/ui';
import {
  buildLeaderboard,
  computeStats,
  headToHead,
  type SortKey,
} from '@/lib/stats';
import { useStore } from '@/lib/store';
import { cx, formatDate, medalFor, playerName } from '@/lib/utils';

type Period = 'all' | '30' | '90' | '365';

const PERIOD_OPTIONS: Array<{ value: Period; label: string }> = [
  { value: 'all', label: 'Todo' },
  { value: '30', label: '30 días' },
  { value: '90', label: '90 días' },
  { value: '365', label: '1 año' },
];

export default function RankingPage() {
  const { db, ready } = useStore();
  const [sortKey, setSortKey] = useState<SortKey>('rating');
  const [period, setPeriod] = useState<Period>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [h2hA, setH2hA] = useState<string>('');
  const [h2hB, setH2hB] = useState<string>('');

  const playerIds = useMemo(() => db.players.map((p) => p.id), [db.players]);
  const filteredMatches = useMemo(() => {
    if (period === 'all') return db.matches;
    const cutoff = Date.now() - Number(period) * 24 * 60 * 60 * 1000;
    return db.matches.filter((m) => m.date >= cutoff);
  }, [db.matches, period]);
  const stats = useMemo(
    () => computeStats(playerIds, filteredMatches),
    [playerIds, filteredMatches],
  );
  const board = useMemo(
    () => buildLeaderboard(playerIds, stats, sortKey),
    [playerIds, stats, sortKey],
  );

  const playerById = (id: string) => db.players.find((p) => p.id === id);

  const effectiveA = db.players.some((p) => p.id === h2hA) ? h2hA : db.players[0]?.id ?? '';
  const fallbackB = db.players.find((p) => p.id !== effectiveA)?.id ?? '';
  const effectiveB =
    db.players.some((p) => p.id === h2hB) && h2hB !== effectiveA ? h2hB : fallbackB;

  const h2h = useMemo(
    () =>
      effectiveA && effectiveB ? headToHead(effectiveA, effectiveB, filteredMatches) : null,
    [effectiveA, effectiveB, filteredMatches],
  );

  if (!ready) return <PageSkeleton />;

  const selectedPlayer = selectedId ? playerById(selectedId) : undefined;
  const selectedStats = selectedId ? stats[selectedId] : undefined;
  const selectedMatches = selectedId
    ? filteredMatches
        .filter(
          (m) =>
            m.teamA.playerIds.includes(selectedId) || m.teamB.playerIds.includes(selectedId),
        )
        .sort((a, b) => b.date - a.date)
        .slice(0, 5)
    : [];

  const aPlayer = playerById(effectiveA);
  const bPlayer = playerById(effectiveB);
  const periodLabel = PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? 'Todo';

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <TrophyIcon size={15} /> La tabla
          </span>
          <h1 className="page-title">Ranking</h1>
          <p className="page-sub">
            ELO, victorias y efectividad. Toca un jugador para ver su historial.
          </p>
        </div>
        <Segmented<SortKey>
          value={sortKey}
          onChange={setSortKey}
          options={[
            { value: 'rating', label: 'ELO' },
            { value: 'wins', label: 'Victorias' },
            { value: 'winRate', label: '% Éxito' },
          ]}
        />
      </header>

      <div className="row row--between row--wrap rank-controls">
        <div className="row row--wrap">
          <span className="muted-note">Periodo</span>
          <Segmented<Period>
            value={period}
            onChange={setPeriod}
            options={PERIOD_OPTIONS}
          />
        </div>
        {period !== 'all' ? (
          <span className="muted-note">
            Estadísticas y ELO recalculados con las partidas del periodo.
          </span>
        ) : null}
      </div>

      {board.length === 0 ? (
        <EmptyState
          icon={<TrophyIcon size={30} />}
          title="El ranking está vacío"
          text="Registrá partidas para que los jugadores empiecen a sumar puntos ELO."
        />
      ) : (
        <section>
          <SectionHead
            title="Clasificación general"
            subtitle={`${board.length} jugador${board.length === 1 ? '' : 'es'} con partidas · ${periodLabel}`}
          />
          <div className="ranklist card">
            <div className="ranklist__head" aria-hidden="true">
              <span>#</span>
              <span>Jugador</span>
              <span>Partidos</span>
              <span>Efectividad</span>
              <span>ELO</span>
              <span>Racha</span>
              <span>Forma</span>
            </div>
            {board.map((row) => {
              const player = playerById(row.playerId);
              const s = row.stats;
              return (
                <button
                  key={row.playerId}
                  type="button"
                  className="rankrow"
                  onClick={() => setSelectedId(row.playerId)}
                >
                  <span className={cx('rankrow__pos', row.rank <= 3 && 'rankrow__pos--top')}>
                    {row.rank <= 3 ? medalFor(row.rank) : row.rank}
                  </span>
                  <span className="rankrow__who">
                    <Avatar player={player} size="md" />
                    <span className="rankrow__player">
                      <span className="rankrow__name">{player ? playerName(player) : 'Jugador'}</span>
                      {player?.nickname ? (
                        <span className="rankrow__sub">“{player.nickname}”</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="rankrow__record">
                    <strong>{s.played}</strong>
                    <span className="rankrow__sub">
                      {s.wins}V · {s.losses}D
                    </span>
                  </span>
                  <span className="rankrow__rate">
                    <span className="bar bar--sm">
                      <span className="bar__fill" style={{ width: `${s.winRate}%` }} />
                    </span>
                    <span className="rankrow__pct">{s.winRate}%</span>
                  </span>
                  <span className="rankrow__rating">
                    {s.rating}
                    <small>ELO</small>
                  </span>
                  <span className="rankrow__streak">
                    {s.streak > 0 ? (
                      <>
                        <FlameIcon size={14} /> {s.streak}
                      </>
                    ) : (
                      <span className="rankrow__sub">—</span>
                    )}
                  </span>
                  <span className="rankrow__form">
                    {s.form.length ? (
                      s.form.map((result, i) => (
                        <span
                          key={i}
                          className={cx('formdot', result === 'W' ? 'formdot--w' : 'formdot--l')}
                        >
                          {result}
                        </span>
                      ))
                    ) : (
                      <span className="rankrow__sub">—</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <SectionHead
          title={
            <span className="inline-icon">
              <SwordsIcon size={20} /> Cara a cara
            </span>
          }
          subtitle="Compará a dos jugadores y mirá su historial de cruces"
        />
        {db.players.length < 2 ? (
          <EmptyState
            icon={<UsersIcon size={28} />}
            title="Faltan jugadores"
            text="Necesitás al menos dos jugadores para comparar."
          />
        ) : (
          <div className="h2h card">
            <div className="h2h__selects">
              <label className="h2h__select">
                <span className="field__label">Jugador A</span>
                <select
                  className="input select"
                  value={effectiveA}
                  onChange={(e) => setH2hA(e.target.value)}
                >
                  {db.players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {playerName(p)}
                    </option>
                  ))}
                </select>
              </label>
              <span className="h2h__vs">VS</span>
              <label className="h2h__select">
                <span className="field__label">Jugador B</span>
                <select
                  className="input select"
                  value={effectiveB}
                  onChange={(e) => setH2hB(e.target.value)}
                >
                  {db.players.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.id === effectiveA}>
                      {playerName(p)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {h2h ? (
              <>
                <div className="h2h__score">
                  <span className="h2h__side">
                    <Avatar player={aPlayer} size="sm" />
                    {aPlayer ? playerName(aPlayer) : 'A'}
                  </span>
                  <span className="h2h__big">
                    {h2h.aWins}
                    <span className="h2h__dash">—</span>
                    {h2h.bWins}
                  </span>
                  <span className="h2h__side h2h__side--right">
                    {bPlayer ? playerName(bPlayer) : 'B'}
                    <Avatar player={bPlayer} size="sm" />
                  </span>
                </div>
                <div className="h2h__bar" aria-hidden="true">
                  <span
                    className="h2h__bar-a"
                    style={{ width: `${h2h.aWins + h2h.bWins ? h2h.aWinRate : 50}%` }}
                  />
                </div>
                <div className="h2h__meta">
                  <span>{h2h.encounters.length} cruces</span>
                  <span>
                    Como pareja: {h2h.asPartnersWins}V · {h2h.asPartnersLosses}D
                  </span>
                </div>

                {h2h.encounters.length ? (
                  <div className="h2h__list">
                    {h2h.encounters.slice(0, 4).map((match) => (
                      <div key={match.id} className="encounter">
                        <span className="encounter__date">{formatDate(match.date)}</span>
                        <span className="encounter__mode">{match.mode}</span>
                        <span className="encounter__score">
                          {match.scoreA} — {match.scoreB}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted-note">Todavía no jugaron en equipos rivales.</p>
                )}
              </>
            ) : null}
          </div>
        )}
      </section>

      <Modal
        open={!!selectedPlayer}
        onClose={() => setSelectedId(null)}
        title={selectedPlayer ? playerName(selectedPlayer) : 'Jugador'}
        size="lg"
      >
        {selectedPlayer && selectedStats ? (
          <div className="player-detail">
            <div className="player-detail__head">
              <Avatar player={selectedPlayer} size="xl" />
              <div>
                <h3 className="player-detail__name">{playerName(selectedPlayer)}</h3>
                {selectedPlayer.nickname ? (
                  <span className="player-detail__nick">“{selectedPlayer.nickname}”</span>
                ) : null}
                <div className="player-detail__elo">
                  {selectedStats.rating} <small>ELO</small>
                </div>
              </div>
            </div>

            <div className="detail-grid">
              <div className="detail-stat">
                <span className="detail-stat__value">{selectedStats.played}</span>
                <span className="detail-stat__label">Partidos</span>
              </div>
              <div className="detail-stat">
                <span className="detail-stat__value">{selectedStats.wins}</span>
                <span className="detail-stat__label">Victorias</span>
              </div>
              <div className="detail-stat">
                <span className="detail-stat__value">{selectedStats.winRate}%</span>
                <span className="detail-stat__label">Efectividad</span>
              </div>
              <div className="detail-stat">
                <span className="detail-stat__value inline-icon">
                  <FlameIcon size={18} /> {selectedStats.bestStreak}
                </span>
                <span className="detail-stat__label">Mejor racha</span>
              </div>
              <div className="detail-stat">
                <span className="detail-stat__value">
                  {selectedStats.wins1v1}V · {selectedStats.losses1v1}D
                </span>
                <span className="detail-stat__label">1 vs 1</span>
              </div>
              <div className="detail-stat">
                <span className="detail-stat__value">
                  {selectedStats.wins2v2}V · {selectedStats.losses2v2}D
                </span>
                <span className="detail-stat__label">2 vs 2</span>
              </div>
            </div>

            <div className="player-detail__form">
              <span className="field__label">Última forma</span>
              <div className="formdots">
                {selectedStats.form.length ? (
                  selectedStats.form.map((result, i) => (
                    <span
                      key={i}
                      className={cx('formdot', result === 'W' ? 'formdot--w' : 'formdot--l')}
                    >
                      {result}
                    </span>
                  ))
                ) : (
                  <span className="muted-note">Sin partidos todavía.</span>
                )}
              </div>
            </div>

            <div>
              <div className="field__label">Últimos partidos</div>
              {selectedMatches.length ? (
                <div className="list">
                  {selectedMatches.map((match) => (
                    <MatchCard key={match.id} match={match} players={db.players} />
                  ))}
                </div>
              ) : (
                <p className="muted-note">Este jugador todavía no jugó.</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
