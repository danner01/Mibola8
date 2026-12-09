'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  BracketIcon,
  CrownIcon,
  MapPinIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
  TrophyIcon,
  UsersIcon,
} from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/Toast';
import { TournamentForm } from '@/components/TournamentForm';
import { EmptyState, PageSkeleton, SectionHead } from '@/components/ui';
import { entrantById, tournamentProgress } from '@/lib/tournament';
import { useStore } from '@/lib/store';
import type { Tournament } from '@/lib/types';
import { formatDate } from '@/lib/utils';

export default function TournamentsPage() {
  const { db, ready, addTournament, deleteTournament, loadDemo } = useStore();
  const toast = useToast();
  const router = useRouter();

  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<Tournament | null>(null);

  if (!ready) return <PageSkeleton />;

  const tournaments = [...db.tournaments].sort((a, b) => b.createdAt - a.createdAt);

  const confirmDelete = () => {
    if (!deleting) return;
    deleteTournament(deleting.id);
    toast.push(`Torneo “${deleting.name}” eliminado.`, 'info');
    setDeleting(null);
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <TrophyIcon size={15} /> La competencia
          </span>
          <h1 className="page-title">Torneos</h1>
          <p className="page-sub">Armá llaves eliminatorias para 1v1 o 2v2 y coroná un campeón.</p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
          <PlusIcon size={18} /> Nuevo torneo
        </button>
      </header>

      {tournaments.length === 0 ? (
        <EmptyState
          icon={<BracketIcon size={30} />}
          title="Todavía no hay torneos"
          text="Creá una llave, cargá los resultados y dejá que la mesa hable."
          action={
            <div className="row row--center row--wrap">
              <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
                <PlusIcon size={18} /> Crear torneo
              </button>
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => {
                  loadDemo();
                  toast.push('Demo cargada con un torneo finalizado.', 'info');
                }}
              >
                <SparklesIcon size={18} /> Cargar demo
              </button>
            </div>
          }
        />
      ) : (
        <section>
          <SectionHead
            title="Todos los torneos"
            subtitle={`${tournaments.length} en total · ${tournaments.filter((t) => t.status === 'completed').length} finalizados`}
          />
          <div className="grid grid--auto">
            {tournaments.map((tournament, index) => {
              const progress = tournamentProgress(tournament);
              const champion = entrantById(tournament, tournament.championId);
              const pctValue = progress.total ? Math.round((progress.played / progress.total) * 100) : 0;
              return (
                <article
                  key={tournament.id}
                  className="tournament-card card reveal"
                  style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                >
                  <div className="tournament-card__top">
                    <span className="chip chip--gold">{tournament.mode}</span>
                    <span
                      className={
                        tournament.status === 'completed'
                          ? 'chip chip--accent'
                          : 'chip chip--muted'
                      }
                    >
                      {tournament.status === 'completed' ? 'Finalizado' : 'En juego'}
                    </span>
                  </div>

                  <h3 className="tournament-card__name">{tournament.name}</h3>
                  <p className="tournament-card__meta">
                    <span className="inline-icon">
                      <UsersIcon size={14} /> {tournament.entrants.length} participantes
                    </span>
                    {tournament.location ? (
                      <span className="inline-icon">
                        <MapPinIcon size={14} /> {tournament.location}
                      </span>
                    ) : null}
                  </p>

                  <div className="bar" aria-hidden="true">
                    <span className="bar__fill" style={{ width: `${pctValue}%` }} />
                  </div>
                  <p className="tournament-card__progress">
                    {progress.played}/{progress.total} partidos · {formatDate(tournament.createdAt)}
                  </p>

                  {champion ? (
                    <div className="tournament-card__champion">
                      {tournament.photo ? (
                        <img
                          className="tournament-card__photo"
                          src={tournament.photo}
                          alt={`Foto del campeón ${champion.name}`}
                          loading="lazy"
                        />
                      ) : (
                        <CrownIcon size={16} />
                      )}
                      Campeón: <strong>{champion.name}</strong>
                    </div>
                  ) : (
                    <div className="tournament-card__champion tournament-card__champion--pending">
                      <BracketIcon size={16} /> Llave en curso
                    </div>
                  )}

                  <div className="tournament-card__actions">
                    <Link href={`/torneos/${tournament.id}`} className="btn btn--primary btn--sm">
                      Abrir llave
                    </Link>
                    <button
                      type="button"
                      className="iconbtn iconbtn--danger"
                      onClick={() => setDeleting(tournament)}
                      aria-label={`Eliminar torneo ${tournament.name}`}
                    >
                      <TrashIcon size={17} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nuevo torneo"
        size="md"
      >
        <TournamentForm
          players={db.players}
          defaultMode={db.settings.defaultMode}
          initialIncludeThirdPlace={db.settings.includeThirdPlace}
          onCancel={() => setCreateOpen(false)}
          onSubmit={(data) => {
            if (data.entrants.length < 2) {
              toast.push('Necesitás al menos 2 participantes.', 'error');
              return;
            }
            const tournament = addTournament({
              name: data.name,
              mode: data.mode,
              entrants: data.entrants,
              location: data.location || undefined,
              includeThirdPlace: data.includeThirdPlace,
            });
            setCreateOpen(false);
            toast.push('Torneo creado. ¡Que ruede la bola!');
            router.push(`/torneos/${tournament.id}`);
          }}
        />
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Eliminar torneo"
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
        <p>
          ¿Eliminar <strong>{deleting?.name}</strong>?
        </p>
        <p className="muted-note">
          También se borrarán los partidos registrados dentro del torneo.
        </p>
      </Modal>
    </div>
  );
}
