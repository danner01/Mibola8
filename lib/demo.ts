import type { Db, Match, MatchMode, Player } from './types';
import { AVATAR_COLORS, AVATAR_EMOJIS } from './types';
import { applyRoundResult, applyThirdPlaceResult, createTournament, makeSoloEntrants, tournamentProgress } from './tournament';

const DAY = 24 * 60 * 60 * 1000;

export function buildDemoDb(): Db {
  const now = Date.now();

  const defs = [
    { name: 'Dani', emoji: '🦊' },
    { name: 'Rulo', emoji: '🐺' },
    { name: 'Vale', emoji: '🦁' },
    { name: 'Nico', emoji: '🐼' },
    { name: 'Sofi', emoji: '🦋' },
    { name: 'Tano', emoji: '🐸' },
  ];

  const players: Player[] = defs.map((d, i) => ({
    id: `demo_p${i + 1}`,
    name: d.name,
    emoji: d.emoji,
    color: AVATAR_COLORS[i % AVATAR_COLORS.length],
    createdAt: now - (30 - i) * DAY,
  }));

  const P = {
    dani: players[0].id,
    rulo: players[1].id,
    vale: players[2].id,
    nico: players[3].id,
    sofi: players[4].id,
    tano: players[5].id,
  };

  let seq = 0;
  const mk = (
    mode: MatchMode,
    aIds: string[],
    bIds: string[],
    scoreA: number,
    scoreB: number,
    daysAgo: number,
  ): Match => ({
    id: `demo_m${++seq}`,
    mode,
    teamA: { playerIds: aIds },
    teamB: { playerIds: bIds },
    scoreA,
    scoreB,
    winner: scoreA > scoreB ? 'A' : 'B',
    date: now - daysAgo * DAY,
    location: 'Salón MiBola8',
  });

  const matches: Match[] = [
    mk('1v1', [P.dani], [P.rulo], 5, 3, 18),
    mk('1v1', [P.vale], [P.nico], 5, 4, 17),
    mk('2v2', [P.dani, P.sofi], [P.rulo, P.vale], 5, 2, 16),
    mk('1v1', [P.rulo], [P.tano], 5, 1, 15),
    mk('1v1', [P.dani], [P.vale], 5, 4, 14),
    mk('2v2', [P.vale, P.nico], [P.sofi, P.tano], 5, 3, 13),
    mk('1v1', [P.nico], [P.sofi], 4, 5, 12),
    mk('1v1', [P.rulo], [P.dani], 5, 2, 11),
    mk('2v2', [P.dani, P.nico], [P.rulo, P.tano], 5, 4, 10),
    mk('1v1', [P.vale], [P.tano], 5, 0, 9),
    mk('1v1', [P.sofi], [P.dani], 3, 5, 8),
    mk('2v2', [P.rulo, P.sofi], [P.vale, P.tano], 5, 2, 7),
    mk('1v1', [P.tano], [P.nico], 5, 3, 6),
    mk('1v1', [P.dani], [P.nico], 5, 1, 5),
    mk('1v1', [P.rulo], [P.vale], 4, 5, 4),
    mk('2v2', [P.dani, P.vale], [P.nico, P.sofi], 5, 3, 3),
    mk('1v1', [P.sofi], [P.rulo], 5, 4, 2),
    mk('1v1', [P.dani], [P.tano], 5, 2, 1),
  ];

  let tournament = createTournament({
    name: 'Copa de la Casa',
    mode: '1v1',
    entrants: makeSoloEntrants(players, [P.dani, P.rulo, P.vale, P.nico]),
    location: 'Salón MiBola8',
  });

  const tournamentMatches: Match[] = [];
  let guard = 0;
  while (tournament.status === 'active' && guard < 20) {
    guard += 1;
    let roundIndex = -1;
    let matchIndex = -1;
    for (let r = 0; r < tournament.rounds.length && roundIndex === -1; r += 1) {
      const idx = tournament.rounds[r].matches.findIndex(
        (m) => m.aId && m.bId && !m.winnerId,
      );
      if (idx !== -1) {
        roundIndex = r;
        matchIndex = idx;
      }
    }
    if (roundIndex === -1) break;

    const bracketMatch = tournament.rounds[roundIndex].matches[matchIndex];
    const aEntrant = tournament.entrants.find((e) => e.id === bracketMatch.aId);
    const bEntrant = tournament.entrants.find((e) => e.id === bracketMatch.bId);
    if (!aEntrant || !bEntrant) break;

    const aWins = guard % 2 === 1;
    const scoreA = aWins ? 5 : 3;
    const scoreB = aWins ? 3 : 5;
    const match: Match = {
      id: `demo_tm${++seq}`,
      mode: '1v1',
      teamA: { name: aEntrant.name, playerIds: aEntrant.playerIds },
      teamB: { name: bEntrant.name, playerIds: bEntrant.playerIds },
      scoreA,
      scoreB,
      winner: aWins ? 'A' : 'B',
      date: now - (guard + 2) * DAY,
      location: tournament.location,
      tournamentId: tournament.id,
    };
    tournament = applyRoundResult(tournament, roundIndex, matchIndex, scoreA, scoreB, match.id).tournament;
    tournamentMatches.push(match);
  }

  const third = tournament.thirdPlace;
  if (third && third.aId && third.bId && !third.winnerId) {
    const aEntrant = tournament.entrants.find((e) => e.id === third.aId);
    const bEntrant = tournament.entrants.find((e) => e.id === third.bId);
    if (aEntrant && bEntrant) {
      const scoreA = 5;
      const scoreB = 4;
      const match: Match = {
        id: `demo_tm${++seq}`,
        mode: '1v1',
        teamA: { name: aEntrant.name, playerIds: aEntrant.playerIds },
        teamB: { name: bEntrant.name, playerIds: bEntrant.playerIds },
        scoreA,
        scoreB,
        winner: 'A',
        date: now - 2 * DAY,
        location: tournament.location,
        tournamentId: tournament.id,
      };
      tournament = applyThirdPlaceResult(tournament, scoreA, scoreB, match.id).tournament;
      tournamentMatches.push(match);
    }
  }

  tournament = {
    ...tournament,
    createdAt: now - 12 * DAY,
  };

  // Guarda contra torneos demo incompletos por cualquier motivo.
  if (tournamentProgress(tournament).played === 0) {
    tournament = { ...tournament, status: 'active' };
  }

  return {
    version: 2,
    players,
    pairs: [],
    matches: [...matches, ...tournamentMatches],
    tournaments: [tournament],
    settings: { defaultTarget: 5, defaultMode: '1v1', includeThirdPlace: true },
  };
}
