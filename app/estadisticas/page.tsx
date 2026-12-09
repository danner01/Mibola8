'use client';

import Link from 'next/link';
import {
  BallIcon,
  ChartIcon,
  CrownIcon,
  FlameIcon,
  TrophyIcon,
  UsersIcon,
  ZapIcon,
} from '@/components/Icons';
import { Avatar, EmptyState, PageSkeleton, SectionHead } from '@/components/ui';
import { useStore } from '@/lib/store';
import {
  activityByMonth,
  averagePointsPerMatch,
  biggestWin,
  buildLeaderboard,
  championTitles,
  computeStats,
  getTotals,
  highestScoringMatch,
  matchMargin,
  pairRecords,
  topLocations,
} from '@/lib/stats';
import { formatDate, teamLabel } from '@/lib/utils';

export default function StatsPage() {
  const { db, ready } = useStore();

  if (!ready) return <PageSkeleton />;

  const playerIds = db.players.map((p) => p.id);
  const stats = computeStats(playerIds, db.matches);
  const board = buildLeaderboard(playerIds, stats, 'rating');
  const totals = getTotals(db);

  const playersById = new Map(db.players.map((p) => [p.id, p]));
  const nameOf = (id: string) => playersById.get(id)?.name ?? 'Jugador';

  const average = averagePointsPerMatch(db.matches);
  const blowout = biggestWin(db.matches);
  const highScore = highestScoringMatch(db.matches);
  const pairs = pairRecords(db.matches, 2);
  const pairList = (pairs.length ? pairs : pairRecords(db.matches, 1)).slice(0, 6);
  const locations = topLocations(db.matches, 6);
  const months = activityByMonth(db.matches, 6);
  const champions = championTitles(db.tournaments);
  const maxMonth = Math.max(1, ...months.map((m) => m.matches));
  const maxLocation = Math.max(1, ...locations.map((l) => l.count));

  const activeLeader = Object.values(stats)
    .filter((s) => s.played > 0)
    .sort((a, b) => b.played - a.played || b.wins - a.wins)[0];
  const streakLeader = Object.values(stats)
    .filter((s) => s.played > 0)
    .sort((a, b) => b.bestStreak - a.bestStreak || b.wins - a.wins)[0];
  const topPair = pairList[0];
  const topChampion = champions[0];

  const hasData = db.matches.length > 0 || db.tournaments.length > 0;

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <ChartIcon size={15} /> Todos los números
          </span>
          <h1 className="page-title">Estadísticas</h1>
          <p className="page-sub">
            Rendimiento, parejas, récords, actividad y campeones de tu liga.
          </p>
        </div>
        <Link href="/ranking" className="btn btn--soft">
          Ver ranking
        </Link>
      </header>

      {!hasData ? (
        <EmptyState
          icon={<ChartIcon size={30} />}
          title="Todavía no hay datos para analizar"
          text="Registrá partidas o armá un torneo y acá vas a ver todas las estadísticas."
          action={
            <div className="row row--center row--wrap">
              <Link href="/partida" className="btn btn--primary">
                Nueva partida
              </Link>
              <Link href="/torneos" className="btn btn--soft">
                Crear torneo
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <section className="stats-grid">
            <article className="card statcard">
              <span className="statcard__icon">
                <BallIcon size={18} />
              </span>
              <span className="statcard__label">Partidas</span>
              <strong className="statcard__value">{totals.matches}</strong>
              <span className="statcard__hint">
                {totals.matches1v1} 1v1 · {totals.matches2v2} 2v2
              </span>
            </article>

            <article className="card statcard">
              <span className="statcard__icon">
                <UsersIcon size={18} />
              </span>
              <span className="statcard__label">Jugadores</span>
              <strong className="statcard__value">{totals.players}</strong>
              <span className="statcard__hint">{board.length} con partidas jugadas</span>
            </article>

            <article className="card statcard">
              <span className="statcard__icon">
                <TrophyIcon size={18} />
              </span>
              <span className="statcard__label">Torneos</span>
              <strong className="statcard__value">{totals.tournaments}</strong>
              <span className="statcard__hint">{totals.completedTournaments} finalizados</span>
            </article>

            <article className="card statcard">
              <span className="statcard__icon">
                <ChartIcon size={18} />
              </span>
              <span className="statcard__label">Promedio</span>
              <strong className="statcard__value">{average}</strong>
              <span className="statcard__hint">fichas por partida</span>
            </article>

            <article className="card statcard">
              <span className="statcard__icon">
                <ZapIcon size={18} />
              </span>
              <span className="statcard__label">Racha récord</span>
              <strong className="statcard__value">
                {streakLeader ? streakLeader.bestStreak : 0}
              </strong>
              <span className="statcard__hint">
                {streakLeader ? `seguidas de ${nameOf(streakLeader.playerId)}` : 'sin partidas'}
              </span>
            </article>

            <article className="card statcard">
              <span className="statcard__icon">
                <FlameIcon size={18} />
              </span>
              <span className="statcard__label">Más activo</span>
              <strong className="statcard__value">
                {activeLeader ? activeLeader.played : 0}
              </strong>
              <span className="statcard__hint">
                {activeLeader ? `partidas de ${nameOf(activeLeader.playerId)}` : 'sin partidas'}
              </span>
            </article>
          </section>

          <section>
            <SectionHead
              title="Rendimiento por jugador"
              subtitle="Ordenado por ELO. Incluye récord por modalidad y mejor racha."
              action={<span className="chip chip--muted">{board.length} jugadores</span>}
            />
            {board.length ? (
              <div className="table-wrap card">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Jugador</th>
                      <th>ELO</th>
                      <th>PJ</th>
                      <th>G</th>
                      <th>P</th>
                      <th>%</th>
                      <th>1v1</th>
                      <th>2v2</th>
                      <th>Racha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {board.map((row) => {
                      const player = playersById.get(row.playerId);
                      const s = row.stats;
                      return (
                        <tr key={row.playerId}>
                          <td>
                            <span className="stats-table__rank">{row.rank}</span>
                          </td>
                          <td>
                            <span className="stats-table__player">
                              {player ? <Avatar player={player} size="sm" /> : null}
                              <span className="stats-table__names">
                                <span>{player ? player.name : 'Jugador'}</span>
                                {player?.nickname ? <small>“{player.nickname}”</small> : null}
                              </span>
                            </span>
                          </td>
                          <td>
                            <strong>{s.rating}</strong>
                          </td>
                          <td>{s.played}</td>
                          <td>{s.wins}</td>
                          <td>{s.losses}</td>
                          <td>{s.winRate}%</td>
                          <td>
                            {s.wins1v1}-{s.losses1v1}
                          </td>
                          <td>
                            {s.wins2v2}-{s.losses2v2}
                          </td>
                          <td>{s.bestStreak}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted-note">Registrá partidas para ver el rendimiento individual.</p>
            )}
          </section>

          <div className="stats-columns">
            <section>
              <SectionHead title="Parejas 2v2" subtitle="Mejor efectividad jugando en dupla." />
              {pairList.length ? (
                <div className="pairlist card">
                  {pairList.map((pair) => (
                    <div className="pairlist__row" key={pair.key}>
                      <span className="pairlist__who">
                        {pair.playerIds.map((id) => {
                          const player = playersById.get(id);
                          return player ? <Avatar key={id} player={player} size="sm" /> : null;
                        })}
                        <span>{pair.playerIds.map(nameOf).join(' + ')}</span>
                      </span>
                      <span className="pairlist__record">
                        {pair.wins}-{pair.losses}
                      </span>
                      <span className="bar bar--sm">
                        <span className="bar__fill" style={{ width: `${pair.winRate}%` }} />
                      </span>
                      <strong className="pairlist__pct">{pair.winRate}%</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted-note">Todavía no hay partidas 2v2.</p>
              )}
            </section>

            <section>
              <SectionHead title="Récords" subtitle="Las marcas más destacadas de la liga." />
              <div className="recordlist card">
                <div className="record">
                  <span className="record__label">Mayor paliza</span>
                  <span className="record__value">
                    {blowout
                      ? `${teamLabel(blowout.teamA, db.players)} ${blowout.scoreA}–${blowout.scoreB} ${teamLabel(blowout.teamB, db.players)}`
                      : '—'}
                  </span>
                  <span className="record__meta">
                    {blowout
                      ? `${matchMargin(blowout)} de diferencia · ${formatDate(blowout.date)}`
                      : 'Sin partidas'}
                  </span>
                </div>
                <div className="record">
                  <span className="record__label">Partida más anotadora</span>
                  <span className="record__value">
                    {highScore
                      ? `${teamLabel(highScore.teamA, db.players)} ${highScore.scoreA}–${highScore.scoreB} ${teamLabel(highScore.teamB, db.players)}`
                      : '—'}
                  </span>
                  <span className="record__meta">
                    {highScore
                      ? `${highScore.scoreA + highScore.scoreB} fichas en total · ${formatDate(highScore.date)}`
                      : 'Sin partidas'}
                  </span>
                </div>
                <div className="record">
                  <span className="record__label">Mejor racha</span>
                  <span className="record__value">
                    {streakLeader ? nameOf(streakLeader.playerId) : '—'}
                  </span>
                  <span className="record__meta">
                    {streakLeader ? `${streakLeader.bestStreak} victorias seguidas` : 'Sin partidas'}
                  </span>
                </div>
                <div className="record">
                  <span className="record__label">Pareja top</span>
                  <span className="record__value">
                    {topPair ? topPair.playerIds.map(nameOf).join(' + ') : '—'}
                  </span>
                  <span className="record__meta">
                    {topPair
                      ? `${topPair.winRate}% en ${topPair.played} partidas`
                      : 'Sin partidas 2v2'}
                  </span>
                </div>
                <div className="record">
                  <span className="record__label">Más títulos</span>
                  <span className="record__value">
                    {topChampion ? topChampion.playerIds.map(nameOf).join(' + ') : '—'}
                  </span>
                  <span className="record__meta">
                    {topChampion
                      ? `${topChampion.titles} torneo${topChampion.titles === 1 ? '' : 's'} ganado${topChampion.titles === 1 ? '' : 's'}`
                      : 'Sin torneos finalizados'}
                  </span>
                </div>
              </div>
            </section>
          </div>

          <div className="stats-columns">
            <section>
              <SectionHead title="Actividad" subtitle="Partidas registradas en los últimos 6 meses." />
              <div className="barlist card">
                {months.map((month) => (
                  <div className="barlist__row" key={month.key}>
                    <span className="barlist__label">{month.label}</span>
                    <span className="bar bar--sm">
                      <span
                        className="bar__fill"
                        style={{ width: `${(month.matches / maxMonth) * 100}%` }}
                      />
                    </span>
                    <span className="barlist__value">{month.matches}</span>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <SectionHead title="Lugares" subtitle="Dónde se juega más." />
              {locations.length ? (
                <div className="barlist card">
                  {locations.map((location) => (
                    <div className="barlist__row" key={location.location}>
                      <span className="barlist__label">{location.location}</span>
                      <span className="bar bar--sm">
                        <span
                          className="bar__fill"
                          style={{ width: `${(location.count / maxLocation) * 100}%` }}
                        />
                      </span>
                      <span className="barlist__value">{location.count}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted-note">Cargá el lugar en tus partidas para ver este ranking.</p>
              )}
            </section>
          </div>

          <section>
            <SectionHead
              title="Salón de campeones"
              subtitle="Títulos ganados por jugador o pareja."
              action={<TrophyIcon size={18} />}
            />
            {champions.length ? (
              <div className="champgrid">
                {champions.map((champion) => (
                  <div className="champ card" key={champion.key}>
                    <span className="champ__crown">
                      <CrownIcon size={20} />
                    </span>
                    <div className="champ__who">
                      {champion.playerIds.map((id) => {
                        const player = playersById.get(id);
                        return player ? (
                          <span className="champ__player" key={id}>
                            <Avatar player={player} size="sm" />
                            {player.name}
                          </span>
                        ) : null;
                      })}
                    </div>
                    <strong className="champ__titles">
                      {champion.titles} título{champion.titles === 1 ? '' : 's'}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted-note">Finalizá un torneo para coronar al primer campeón.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
