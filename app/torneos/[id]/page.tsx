'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowLeftIcon,
  BracketIcon,
  CalendarIcon,
  CrownIcon,
  EditIcon,
  MapPinIcon,
  MedalIcon,
  SwordsIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { PhotoPicker } from '@/components/PhotoPicker';
import { useToast } from '@/components/Toast';
import {
  Avatar,
  Confetti,
  EmptyState,
  PageSkeleton,
  SectionHead,
  Stepper,
} from '@/components/ui';
import {
  entrantById,
  isMatchPlayable,
  thirdPlaceEntrants,
  tournamentProgress,
} from '@/lib/tournament';
import { useStore } from '@/lib/store';
import { cx, formatDate } from '@/lib/utils';

type ScoringKind = 'round' | 'third';

interface ScoringTarget {
  kind: ScoringKind;
  roundIndex: number;
  matchIndex: number;
  editing: boolean;
}

export default function TournamentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const {
    db,
    ready,
    recordTournamentResult,
    editTournamentResult,
    reopenTournamentMatch,
    recordThirdPlaceResult,
    reopenThirdPlace,
    updateTournament,
    deleteTournament,
  } = useStore();

  const raw = params?.id;
  const id = Array.isArray(raw) ? raw[0] : raw ?? '';

  const [scoring, setScoring] = useState<ScoringTarget | null>(null);
  const [scoreA, setScoreA] = useState(5);
  const [scoreB, setScoreB] = useState(3);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftLocation, setDraftLocation] = useState('');

  if (!ready) return <PageSkeleton />;

  const tournament = db.tournaments.find((t) => t.id === id);

  if (!tournament) {
    return (
      <EmptyState
        icon={<BracketIcon size={30} />}
        title="Torneo no encontrado"
        text="Puede que lo hayas eliminado o el enlace esté roto."
        action={
          <Link href="/torneos" className="btn btn--primary">
            Volver a torneos
          </Link>
        }
      />
    );
  }

  const defaultTarget = db.settings.defaultTarget;
  const defaultLoser = Math.max(0, defaultTarget - 2);
  const progress = tournamentProgress(tournament);
  const champion = entrantById(tournament, tournament.championId);
  const third = tournament.thirdPlace;
  const thirdPlayers = thirdPlaceEntrants(tournament);
  const thirdWinner = third ? entrantById(tournament, third.winnerId) : undefined;

  const openScore = (roundIndex: number, matchIndex: number) => {
    const match = tournament.rounds[roundIndex]?.matches[matchIndex];
    if (!match) return;
    const editing = !!match.winnerId && match.scoreA !== null;
    setScoring({ kind: 'round', roundIndex, matchIndex, editing });
    setScoreA(editing ? match.scoreA ?? defaultTarget : defaultTarget);
    setScoreB(editing ? match.scoreB ?? defaultLoser : defaultLoser);
  };

  const openThirdPlace = () => {
    if (!third || !third.aId || !third.bId) return;
    const editing = !!third.winnerId && third.scoreA !== null;
    setScoring({ kind: 'third', roundIndex: -1, matchIndex: -1, editing });
    setScoreA(editing ? third.scoreA ?? defaultTarget : defaultTarget);
    setScoreB(editing ? third.scoreB ?? defaultLoser : defaultLoser);
  };

  const saveScore = () => {
    if (!scoring) return;
    if (scoreA === scoreB) {
      toast.push('El resultado no puede ser empate.', 'error');
      return;
    }
    const result =
      scoring.kind === 'third'
        ? recordThirdPlaceResult(tournament.id, scoreA, scoreB)
        : scoring.editing
          ? editTournamentResult(
              tournament.id,
              scoring.roundIndex,
              scoring.matchIndex,
              scoreA,
              scoreB,
            )
          : recordTournamentResult(
              tournament.id,
              scoring.roundIndex,
              scoring.matchIndex,
              scoreA,
              scoreB,
            );
    if (result.ok) {
      toast.push(
        scoring.editing ? 'Resultado actualizado. Llave recalculada.' : 'Resultado cargado. Llave actualizada.',
      );
      setScoring(null);
    } else {
      toast.push(result.reason ?? 'No se pudo guardar.', 'error');
    }
  };

  const reopenScore = () => {
    if (!scoring) return;
    const result =
      scoring.kind === 'third'
        ? reopenThirdPlace(tournament.id)
        : reopenTournamentMatch(tournament.id, scoring.roundIndex, scoring.matchIndex);
    if (result.ok) {
      toast.push('Resultado anulado. Podés cargarlo de nuevo.', 'info');
      setScoring(null);
    } else {
      toast.push(result.reason ?? 'No se pudo anular.', 'error');
    }
  };

  const openEditInfo = () => {
    setDraftName(tournament.name);
    setDraftLocation(tournament.location ?? '');
    setEditOpen(true);
  };

  const saveInfo = () => {
    const result = updateTournament(tournament.id, {
      name: draftName,
      location: draftLocation,
    });
    if (result.ok) {
      toast.push('Torneo actualizado.');
      setEditOpen(false);
    } else {
      toast.push(result.reason ?? 'No se pudo actualizar.', 'error');
    }
  };

  const bracketMatch = scoring
    ? tournament.rounds[scoring.roundIndex]?.matches[scoring.matchIndex]
    : undefined;
  const scoringA =
    scoring?.kind === 'third'
      ? thirdPlayers.a
      : bracketMatch
        ? entrantById(tournament, bracketMatch.aId)
        : undefined;
  const scoringB =
    scoring?.kind === 'third'
      ? thirdPlayers.b
      : bracketMatch
        ? entrantById(tournament, bracketMatch.bId)
        : undefined;

  const playerById = (pid: string) => db.players.find((p) => p.id === pid);

  const saveChampionPhoto = (photo: string) => {
    const result = updateTournament(tournament.id, { photo });
    if (!result.ok) toast.push(result.reason ?? 'No se pudo guardar la foto.', 'error');
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <Link href="/torneos" className="back-link">
            <ArrowLeftIcon size={16} /> Torneos
          </Link>
          <span className="eyebrow">
            <BracketIcon size={15} /> Llave eliminatoria
          </span>
          <h1 className="page-title">{tournament.name}</h1>
          <p className="page-sub">
            <span className="inline-icon">
              <UsersIcon size={15} /> {tournament.entrants.length} participantes
            </span>
            <span className="inline-icon">
              <CalendarIcon size={15} /> {formatDate(tournament.createdAt)}
            </span>
            {tournament.location ? (
              <span className="inline-icon">
                <MapPinIcon size={15} /> {tournament.location}
              </span>
            ) : null}
          </p>
        </div>
        <div className="row row--wrap">
          <span
            className={
              tournament.status === 'completed' ? 'chip chip--accent' : 'chip chip--gold'
            }
          >
            {tournament.status === 'completed' ? 'Finalizado' : 'En juego'}
          </span>
          <button
            type="button"
            className="iconbtn"
            onClick={openEditInfo}
            aria-label="Editar torneo"
          >
            <EditIcon size={18} />
          </button>
          <button
            type="button"
            className="iconbtn iconbtn--danger"
            onClick={() => setDeleteOpen(true)}
            aria-label="Eliminar torneo"
          >
            <TrashIcon size={18} />
          </button>
        </div>
      </header>

      {champion ? (
        <div className="champion card">
          <Confetti count={80} />
          <span className="champion__crown">
            <CrownIcon size={30} />
          </span>
          <div className="champion__body">
            <span className="eyebrow">Campeón del torneo</span>
            <h2 className="champion__name">{champion.name}</h2>
            <div className="champion__players">
              {champion.playerIds.map((pid) => {
                const player = playerById(pid);
                return player ? (
                  <span key={pid} className="champion__player">
                    <Avatar player={player} size="sm" /> {player.name}
                  </span>
                ) : null;
              })}
            </div>
          </div>
          <div className="champion__media">
            <span className="champion__media-label">Foto del ganador</span>
            <PhotoPicker
              value={tournament.photo ?? ''}
              onChange={saveChampionPhoto}
              label="Subir foto del ganador"
              hint="Queda guardada junto al campeón."
            />
          </div>
        </div>
      ) : null}

      <section>
        <SectionHead
          title="Llave"
          subtitle={`${progress.played} de ${progress.total} partidos jugados`}
          action={<span className="chip chip--muted">{tournament.mode}</span>}
        />
        <div className="bracket-scroll">
          <div className="bracket">
            {tournament.rounds.map((round, roundIndex) => (
              <div key={round.title} className="round">
                <div className="round__title">{round.title}</div>
                <div className="round__matches">
                  {round.matches.map((match, matchIndex) => {
                    const a = entrantById(tournament, match.aId);
                    const b = entrantById(tournament, match.bId);
                    const playable = isMatchPlayable(match);
                    const done = !!match.winnerId;
                    const editable = done && match.scoreA !== null;
                    const aWin = done && match.winnerId === match.aId;
                    const bWin = done && match.winnerId === match.bId;
                    return (
                      <div
                        key={match.id}
                        className={cx('bracketmatch', done && 'is-done', playable && 'is-playable')}
                      >
                        <div className={cx('bracketmatch__row', aWin && 'is-win')}>
                          <span className="bracketmatch__name">
                            {a ? a.name : 'Por definir'}
                          </span>
                          <span className="bracketmatch__score">
                            {match.scoreA ?? (aWin ? '·' : '—')}
                          </span>
                        </div>
                        <div className={cx('bracketmatch__row', bWin && 'is-win')}>
                          <span className="bracketmatch__name">
                            {b ? b.name : 'Por definir'}
                          </span>
                          <span className="bracketmatch__score">
                            {match.scoreB ?? (bWin ? '·' : '—')}
                          </span>
                        </div>
                        {playable ? (
                          <button
                            type="button"
                            className="bracketmatch__play"
                            onClick={() => openScore(roundIndex, matchIndex)}
                          >
                            <SwordsIcon size={14} /> Registrar resultado
                          </button>
                        ) : editable ? (
                          <div className="bracketmatch__tools">
                            <span className="bracketmatch__tag">Finalizado</span>
                            <button
                              type="button"
                              className="bracketmatch__edit"
                              onClick={() => openScore(roundIndex, matchIndex)}
                              aria-label="Editar resultado"
                            >
                              <EditIcon size={13} />
                            </button>
                          </div>
                        ) : done ? (
                          <span className="bracketmatch__tag">Pase libre</span>
                        ) : (
                          <span className="bracketmatch__tag bracketmatch__tag--wait">
                            Esperando rival
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {third ? (
        <section>
          <SectionHead
            title={
              <span className="inline-icon">
                <MedalIcon size={20} /> Tercer puesto
              </span>
            }
            subtitle={
              third.winnerId
                ? `Ganador: ${thirdWinner?.name ?? 'Por definir'}`
                : 'Se definen los perdedores de las semifinales'
            }
          />
          <div className="third-place card">
            {third.aId && third.bId ? (
              <div className="bracketmatch is-done">
                <div
                  className={cx(
                    'bracketmatch__row',
                    third.winnerId === third.aId && 'is-win',
                  )}
                >
                  <span className="bracketmatch__name">
                    {thirdPlayers.a?.name ?? 'Por definir'}
                  </span>
                  <span className="bracketmatch__score">
                    {third.scoreA ?? (third.winnerId === third.aId ? '·' : '—')}
                  </span>
                </div>
                <div
                  className={cx(
                    'bracketmatch__row',
                    third.winnerId === third.bId && 'is-win',
                  )}
                >
                  <span className="bracketmatch__name">
                    {thirdPlayers.b?.name ?? 'Por definir'}
                  </span>
                  <span className="bracketmatch__score">
                    {third.scoreB ?? (third.winnerId === third.bId ? '·' : '—')}
                  </span>
                </div>
                {third.winnerId ? (
                  <div className="bracketmatch__tools">
                    <span className="bracketmatch__tag">Finalizado</span>
                    <button
                      type="button"
                      className="bracketmatch__edit"
                      onClick={openThirdPlace}
                      aria-label="Editar tercer puesto"
                    >
                      <EditIcon size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="bracketmatch__play"
                    onClick={openThirdPlace}
                  >
                    <SwordsIcon size={14} /> Registrar resultado
                  </button>
                )}
              </div>
            ) : (
              <p className="muted-note">
                Se habilita cuando estén jugadas las dos semifinales.
              </p>
            )}
          </div>
        </section>
      ) : null}

      <section>
        <SectionHead title="Participantes" subtitle="Quiénes entraron a la mesa" />
        <div className="grid grid--auto">
          {tournament.entrants.map((entrant) => (
            <div key={entrant.id} className="entrant card">
              <div className="entrant__avatars">
                {entrant.playerIds.map((pid) => {
                  const player = playerById(pid);
                  return player ? <Avatar key={pid} player={player} size="sm" /> : null;
                })}
              </div>
              <span className="entrant__name">{entrant.name}</span>
              {entrant.id === tournament.championId ? (
                <span className="chip chip--gold">
                  <CrownIcon size={12} /> Campeón
                </span>
              ) : entrant.id === third?.winnerId ? (
                <span className="chip chip--blue">
                  <MedalIcon size={12} /> 3.º
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <Modal
        open={!!scoring}
        onClose={() => setScoring(null)}
        title={scoring?.editing ? 'Editar resultado' : 'Registrar resultado'}
        size="sm"
        footer={
          <div className="row row--end row--wrap">
            {scoring?.editing ? (
              <button type="button" className="btn btn--danger" onClick={reopenScore}>
                Anular
              </button>
            ) : null}
            <button type="button" className="btn btn--ghost" onClick={() => setScoring(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" onClick={saveScore}>
              {scoring?.editing ? 'Guardar cambios' : 'Guardar'}
            </button>
          </div>
        }
      >
        <div className="score-modal">
          <div className="score-modal__side">
            <span className="score-modal__name">{scoringA?.name ?? 'Equipo A'}</span>
            <Stepper value={scoreA} onChange={setScoreA} ariaLabel="puntos del equipo A" />
          </div>
          <span className="score-modal__sep">vs</span>
          <div className="score-modal__side">
            <span className="score-modal__name">{scoringB?.name ?? 'Equipo B'}</span>
            <Stepper value={scoreB} onChange={setScoreB} ariaLabel="puntos del equipo B" />
          </div>
        </div>
        <p className="muted-note">
          {scoring?.kind === 'third'
            ? 'El resultado también se suma al historial general y a las estadísticas.'
            : 'El resultado también se suma al historial general y a las estadísticas. Si editás un cruce, se recalculan las rondas siguientes.'}
        </p>
      </Modal>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Editar torneo"
        size="sm"
        footer={
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setEditOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" onClick={saveInfo}>
              Guardar
            </button>
          </div>
        }
      >
        <div className="form">
          <div className="field">
            <label className="field__label" htmlFor="te-name">
              Nombre del torneo
            </label>
            <input
              id="te-name"
              className="input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={40}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="te-location">
              Lugar <span className="field__optional">(opcional)</span>
            </label>
            <input
              id="te-location"
              className="input"
              value={draftLocation}
              onChange={(e) => setDraftLocation(e.target.value)}
              maxLength={40}
              placeholder="Ej. Mesa 4"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Eliminar torneo"
        size="sm"
        footer={
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteOpen(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                deleteTournament(tournament.id);
                router.push('/torneos');
              }}
            >
              Eliminar
            </button>
          </div>
        }
      >
        <p>
          ¿Eliminar <strong>{tournament.name}</strong>?
        </p>
        <p className="muted-note">
          Se borrarán también los partidos que se registraron dentro del torneo.
        </p>
      </Modal>
    </div>
  );
}
