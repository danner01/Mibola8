'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { MatchCard } from '@/components/MatchCard';
import { useToast } from '@/components/Toast';
import {
  ArrowRightIcon,
  BracketIcon,
  CameraIcon,
  ChartIcon,
  CircleDotIcon,
  CrownIcon,
  FlameIcon,
  SparklesIcon,
  TrophyIcon,
  UsersIcon,
} from '@/components/Icons';
import { Avatar, EmptyState, PageSkeleton, SectionHead, StatCard } from '@/components/ui';
import { buildLeaderboard, computeStats, getTotals, recentMatches } from '@/lib/stats';
import { useStore } from '@/lib/store';
import { cx, medalFor, playerName } from '@/lib/utils';

export default function DashboardPage() {
  const { db, ready, loadDemo } = useStore();
  const toast = useToast();

  const playerIds = useMemo(() => db.players.map((p) => p.id), [db.players]);
  const stats = useMemo(() => computeStats(playerIds, db.matches), [playerIds, db.matches]);
  const totals = useMemo(() => getTotals(db), [db]);
  const board = useMemo(() => buildLeaderboard(playerIds, stats, 'rating'), [playerIds, stats]);
  const top = board.slice(0, 3);
  const recent = recentMatches(db.matches, 4);
  const playerById = (id: string) => db.players.find((p) => p.id === id);

  if (!ready) return <PageSkeleton />;

  const podium = [top[1], top[0], top[2]].filter(Boolean);
  const placeFor = (row: (typeof top)[number]) =>
    row.playerId === top[0]?.playerId ? 1 : row.playerId === top[1]?.playerId ? 2 : 3;

  return (
    <div className="stack-lg">
      <section className="hero card">
        <div className="hero__content">
          <span className="eyebrow">
            <SparklesIcon size={15} /> Tu salón, tus reglas
          </span>
          <h1 className="hero__title">
            Domina la <span className="grad-text">mesa</span>
          </h1>
          <p className="hero__sub">
            Registra cada partido 1v1 y 2v2, mira quién manda en el ranking y organiza torneos
            entre tus amigos. Con asistente AR para apuntar mejor.
          </p>
          <div className="hero__actions">
            <Link href="/partida" className="btn btn--primary">
              <CircleDotIcon size={18} /> Registrar partida
            </Link>
            <Link href="/ar" className="btn btn--ghost">
              <CameraIcon size={18} /> Abrir cámara AR
            </Link>
            {db.players.length === 0 ? (
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => {
                  loadDemo();
                  toast.push('Datos de ejemplo cargados. ¡A romperla!', 'info');
                }}
              >
                <SparklesIcon size={18} /> Probar con demo
              </button>
            ) : null}
          </div>
        </div>
        <div className="hero__art" aria-hidden="true">
          <span className="hero__glow" />
          <span className="hero__ball hero__ball--8">8</span>
          <span className="hero__ball hero__ball--yellow" />
          <span className="hero__ball hero__ball--blue" />
          <span className="hero__ball hero__ball--red" />
          <span className="hero__cue" />
        </div>
      </section>

      <section className="statgrid">
        <StatCard
          label="Jugadores"
          value={totals.players}
          icon={<UsersIcon size={20} />}
          hint="en tu liga"
          accent="#5aa9ff"
          delay={0}
        />
        <StatCard
          label="Partidas"
          value={totals.matches}
          icon={<CircleDotIcon size={20} />}
          hint={`${totals.matches1v1} en 1v1 · ${totals.matches2v2} en 2v2`}
          accent="#2ee6a6"
          delay={60}
        />
        <StatCard
          label="Torneos"
          value={totals.tournaments}
          icon={<BracketIcon size={20} />}
          hint={`${totals.completedTournaments} finalizados`}
          accent="#f5c451"
          delay={120}
        />
        <StatCard
          label="Fichas"
          value={totals.totalPoints}
          icon={<FlameIcon size={20} />}
          hint="puntos anotados"
          accent="#ff8a5c"
          delay={180}
        />
      </section>

      <section>
        <SectionHead
          title={
            <span className="inline-icon">
              <CrownIcon size={20} /> Rey de la mesa
            </span>
          }
          subtitle="Los tres mejores según el rating ELO"
          action={
            board.length ? (
              <Link href="/ranking" className="link-arrow">
                Ver ranking <ArrowRightIcon size={16} />
              </Link>
            ) : null
          }
        />
        {top.length ? (
          <div className="podium-card card">
            <div className="podium">
              {podium.map((row) => {
                const player = playerById(row.playerId);
                const place = placeFor(row);
                return (
                  <div
                    key={row.playerId}
                    className={cx('podium__item', `podium__item--${place}`)}
                  >
                    <span className="podium__medal">{medalFor(place)}</span>
                    <Avatar player={player} size={place === 1 ? 'xl' : 'lg'} />
                    <span className="podium__name">{player ? playerName(player) : 'Jugador'}</span>
                    <span className="podium__rating">{row.stats.rating} ELO</span>
                    <div className={cx('podium__bar', `podium__bar--${place}`)}>
                      <span>{row.stats.wins}V</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<TrophyIcon size={30} />}
            title="Todavía no hay un rey"
            text={
              db.players.length
                ? 'Registrá la primera partida para empezar a mover el ranking.'
                : 'Sumá jugadores y jugá la primera partida para coronar al líder.'
            }
            action={
              <Link href={db.players.length ? '/partida' : '/jugadores'} className="btn btn--primary">
                {db.players.length ? 'Registrar partida' : 'Agregar jugadores'}
              </Link>
            }
          />
        )}
      </section>

      <div className="grid grid--2">
        <section>
          <SectionHead
            title="Últimos partidos"
            subtitle="Lo que pasó en la mesa"
            action={
              db.matches.length ? (
                <Link href="/historial" className="link-arrow">
                  Ver todo <ArrowRightIcon size={16} />
                </Link>
              ) : null
            }
          />
          {recent.length ? (
            <div className="list">
              {recent.map((match) => (
                <MatchCard key={match.id} match={match} players={db.players} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CircleDotIcon size={28} />}
              title="Sin partidos aún"
              text="Cuando registres partidas van a aparecer acá."
              action={
                <Link href="/partida" className="btn btn--soft">
                  Registrar la primera
                </Link>
              }
            />
          )}
        </section>

        <section>
          <SectionHead
            title="Top 5"
            subtitle="Clasificación rápida"
            action={
              board.length ? (
                <Link href="/ranking" className="link-arrow">
                  Ranking <ArrowRightIcon size={16} />
                </Link>
              ) : null
            }
          />
          {board.length ? (
            <div className="card ranklist">
              {board.slice(0, 5).map((row) => {
                const player = playerById(row.playerId);
                return (
                  <Link key={row.playerId} href="/ranking" className="rankrow rankrow--mini">
                    <span className={cx('rankrow__pos', row.rank <= 3 && 'rankrow__pos--top')}>
                      {row.rank <= 3 ? medalFor(row.rank) : row.rank}
                    </span>
                    <Avatar player={player} size="sm" />
                    <span className="rankrow__player">
                      <span className="rankrow__name">{player ? playerName(player) : 'Jugador'}</span>
                      <span className="rankrow__sub">
                        {row.stats.wins}V · {row.stats.losses}D
                      </span>
                    </span>
                    <span className="rankrow__rating">{row.stats.rating}</span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<UsersIcon size={28} />}
              title="Ranking vacío"
              text="Se arma solo con las partidas que registres."
              action={
                <Link
                  href={db.players.length ? '/partida' : '/jugadores'}
                  className="btn btn--soft"
                >
                  {db.players.length ? 'Registrar partida' : 'Agregar jugadores'}
                </Link>
              }
            />
          )}
        </section>
      </div>

      <section>
        <SectionHead title="Atajos" subtitle="Todo a un toque" />
        <div className="grid grid--auto">
          <Link href="/jugadores" className="quick card">
            <span className="quick__icon" style={{ color: '#5aa9ff' }}>
              <UsersIcon size={24} />
            </span>
            <span className="quick__title">Jugadores</span>
            <span className="quick__text">Altas, apodos y avatares.</span>
            <ArrowRightIcon size={18} className="quick__arrow" />
          </Link>
          <Link href="/torneos" className="quick card">
            <span className="quick__icon" style={{ color: '#f5c451' }}>
              <BracketIcon size={24} />
            </span>
            <span className="quick__title">Torneos</span>
            <span className="quick__text">Llaves y campeones.</span>
            <ArrowRightIcon size={18} className="quick__arrow" />
          </Link>
          <Link href="/estadisticas" className="quick card">
            <span className="quick__icon" style={{ color: '#b98bff' }}>
              <ChartIcon size={24} />
            </span>
            <span className="quick__title">Estadísticas</span>
            <span className="quick__text">Récords, parejas y actividad.</span>
            <ArrowRightIcon size={18} className="quick__arrow" />
          </Link>
          <Link href="/ar" className="quick card">
            <span className="quick__icon" style={{ color: '#2ee6a6' }}>
              <CameraIcon size={24} />
            </span>
            <span className="quick__title">Cámara AR</span>
            <span className="quick__text">Detecta bolas y sugiere tiros.</span>
            <ArrowRightIcon size={18} className="quick__arrow" />
          </Link>
        </div>
      </section>
    </div>
  );
}
