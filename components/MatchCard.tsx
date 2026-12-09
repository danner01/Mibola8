'use client';

import { useState } from 'react';
import type { Match, Player } from '@/lib/types';
import { cx, formatDateTime, teamLabel } from '@/lib/utils';
import { TrashIcon } from './Icons';
import { Modal } from './Modal';
import { Avatar } from './ui';

function TeamSide({
  players,
  label,
  score,
  won,
}: {
  players: Player[];
  label: string;
  score: number;
  won: boolean;
}) {
  return (
    <div className={cx('team', won && 'team--win')}>
      <div className="team__avatars">
        {players.length ? (
          players.map((p) => <Avatar key={p.id} player={p} size="sm" />)
        ) : (
          <span className="avatar avatar--sm avatar--ghost">👤</span>
        )}
      </div>
      <div className="team__main">
        <span className="team__name">{label}</span>
        {won ? <span className="team__winbadge">Ganó</span> : null}
      </div>
      <span className="team__score">{score}</span>
    </div>
  );
}

export function MatchCard({
  match,
  players,
  onDelete,
  showDate = true,
}: {
  match: Match;
  players: Player[];
  onDelete?: (match: Match) => void;
  showDate?: boolean;
}) {
  const aPlayers = match.teamA.playerIds
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is Player => !!p);
  const bPlayers = match.teamB.playerIds
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is Player => !!p);
  const [photoOpen, setPhotoOpen] = useState(false);

  return (
    <article className="matchcard">
      <div className="matchcard__meta">
        <span className={cx('chip', match.mode === '1v1' ? 'chip--blue' : 'chip--accent')}>
          {match.mode}
        </span>
        {match.tournamentId ? <span className="chip chip--gold">Torneo</span> : null}
        {showDate ? <span className="matchcard__date">{formatDateTime(match.date)}</span> : null}
        {match.location ? <span className="matchcard__loc">{match.location}</span> : null}
        {onDelete ? (
          <button
            type="button"
            className="iconbtn iconbtn--sm matchcard__del"
            aria-label="Eliminar partida"
            onClick={() => onDelete(match)}
          >
            <TrashIcon size={15} />
          </button>
        ) : null}
      </div>
      <div className="matchcard__teams">
        <TeamSide
          players={aPlayers}
          label={teamLabel(match.teamA, players)}
          score={match.scoreA}
          won={match.winner === 'A'}
        />
        <span className="matchcard__vs">vs</span>
        <TeamSide
          players={bPlayers}
          label={teamLabel(match.teamB, players)}
          score={match.scoreB}
          won={match.winner === 'B'}
        />
      </div>
      {match.photo ? (
        <button
          type="button"
          className="matchcard__photo"
          onClick={() => setPhotoOpen(true)}
          aria-label="Ver foto de la mesa"
        >
          <img src={match.photo} alt="Foto de la mesa" loading="lazy" />
        </button>
      ) : null}
      {match.notes ? <p className="matchcard__notes">{match.notes}</p> : null}

      <Modal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        title="Foto de la mesa"
        size="md"
      >
        {match.photo ? (
          <img className="photo-full" src={match.photo} alt="Foto de la mesa" />
        ) : null}
      </Modal>
    </article>
  );
}
