import type { BracketMatch, Entrant, MatchMode, Player, Tournament, TournamentRound } from './types';
import { shuffle, uid } from './utils';

export function nextPowerOfTwo(n: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(2, n)));
}

function roundTitle(roundIndex: number, roundCount: number): string {
  const remaining = roundCount - roundIndex;
  if (remaining === 1) return 'Final';
  if (remaining === 2) return 'Semifinales';
  if (remaining === 3) return 'Cuartos de final';
  if (remaining === 4) return 'Octavos de final';
  return `Ronda ${roundIndex + 1}`;
}

function seedRounds(entrants: Entrant[]): TournamentRound[] {
  const size = nextPowerOfTwo(entrants.length);
  const roundCount = Math.round(Math.log2(size));
  const matchesCount = size / 2;
  const byeCount = size - entrants.length;

  const shuffledIds = shuffle(entrants.map((e) => e.id));
  const byeMatches = new Set(
    shuffle(Array.from({ length: matchesCount }, (_, i) => i)).slice(0, byeCount),
  );

  const slots: Array<string | null> = new Array(size).fill(null);
  const positions: number[] = [];
  for (let m = 0; m < matchesCount; m += 1) {
    positions.push(m * 2);
    if (!byeMatches.has(m)) positions.push(m * 2 + 1);
  }
  positions.forEach((slotIndex, i) => {
    slots[slotIndex] = shuffledIds[i] ?? null;
  });

  const rounds: TournamentRound[] = [];

  const firstMatches = Array.from({ length: matchesCount }, (_, m) => {
    const aId = slots[m * 2];
    const bId = slots[m * 2 + 1];
    return {
      id: uid('bm'),
      aId,
      bId,
      winnerId: aId && !bId ? aId : !aId && bId ? bId : null,
      scoreA: null,
      scoreB: null,
    };
  });
  rounds.push({ title: roundTitle(0, roundCount), matches: firstMatches });

  for (let r = 1; r < roundCount; r += 1) {
    const prev = rounds[r - 1].matches;
    const count = prev.length / 2;
    const matches = Array.from({ length: count }, (_, i) => ({
      id: uid('bm'),
      aId: prev[i * 2]?.winnerId ?? null,
      bId: prev[i * 2 + 1]?.winnerId ?? null,
      winnerId: null,
      scoreA: null,
      scoreB: null,
    }));
    rounds.push({ title: roundTitle(r, roundCount), matches });
  }

  return rounds;
}

function createThirdPlaceMatch(): BracketMatch {
  return {
    id: uid('bm'),
    aId: null,
    bId: null,
    winnerId: null,
    scoreA: null,
    scoreB: null,
  };
}

function cloneRounds(rounds: TournamentRound[]): TournamentRound[] {
  return rounds.map((round) => ({
    title: round.title,
    matches: round.matches.map((match) => ({ ...match })),
  }));
}

function loserOf(match: BracketMatch | undefined): string | null {
  if (!match || !match.winnerId || !match.aId || !match.bId) return null;
  return match.winnerId === match.aId ? match.bId : match.aId;
}

/**
 * Recalcula los cruces de las rondas siguientes a partir de los ganadores.
 * Si un participante cambia y la partida ya tenía resultado, ese resultado y su
 * partida del historial general se marcan como eliminados.
 */
function refreshBracket(rounds: TournamentRound[], removedMatchIds: string[]): void {
  for (let r = 1; r < rounds.length; r += 1) {
    const prev = rounds[r - 1].matches;
    const curr = rounds[r].matches;
    curr.forEach((match, i) => {
      const expectedA = prev[i * 2]?.winnerId ?? null;
      const expectedB = prev[i * 2 + 1]?.winnerId ?? null;
      const changed = match.aId !== expectedA || match.bId !== expectedB;
      match.aId = expectedA;
      match.bId = expectedB;
      if (changed && match.winnerId) {
        if (match.matchId) removedMatchIds.push(match.matchId);
        match.winnerId = null;
        match.scoreA = null;
        match.scoreB = null;
        match.matchId = undefined;
      }
    });
  }
}

/** Sincroniza el partido por el tercer puesto con los perdedores de semifinales. */
function syncThirdPlace(
  rounds: TournamentRound[],
  current: BracketMatch | null | undefined,
  removedMatchIds: string[],
): BracketMatch | null | undefined {
  if (!current) return current;
  const semi = rounds.length >= 2 ? rounds[rounds.length - 2] : undefined;
  const loserA = semi?.matches[0] ? loserOf(semi.matches[0]) : null;
  const loserB = semi?.matches[1] ? loserOf(semi.matches[1]) : null;
  const bothKnown = !!loserA && !!loserB;
  const aId = bothKnown ? loserA : null;
  const bId = bothKnown ? loserB : null;
  const changed = current.aId !== aId || current.bId !== bId;
  const next: BracketMatch = { ...current, aId, bId };
  if (changed) {
    if (current.matchId) removedMatchIds.push(current.matchId);
    next.winnerId = null;
    next.scoreA = null;
    next.scoreB = null;
    next.matchId = undefined;
  }
  return next;
}

function finalize(
  tournament: Tournament,
  rounds: TournamentRound[],
  thirdPlace: BracketMatch | null | undefined,
): Tournament {
  const finalMatch = rounds[rounds.length - 1]?.matches[0];
  const championId = finalMatch?.winnerId ?? null;
  return {
    ...tournament,
    rounds,
    thirdPlace: thirdPlace ?? null,
    championId,
    status: championId ? 'completed' : 'active',
  };
}

export interface TournamentChange {
  tournament: Tournament;
  removedMatchIds: string[];
}

export function createTournament(input: {
  name: string;
  mode: MatchMode;
  entrants: Entrant[];
  location?: string;
  includeThirdPlace?: boolean;
}): Tournament {
  const entrants = [...input.entrants];
  const rounds = seedRounds(entrants);
  const finalMatch = rounds[rounds.length - 1]?.matches[0];
  const championId = finalMatch?.winnerId ?? null;
  const includeThirdPlace = input.includeThirdPlace ?? entrants.length >= 4;
  const thirdPlace =
    includeThirdPlace && rounds.length >= 2 ? createThirdPlaceMatch() : null;

  return {
    id: uid('t'),
    name: input.name.trim() || 'Torneo',
    mode: input.mode,
    status: championId ? 'completed' : 'active',
    createdAt: Date.now(),
    location: input.location?.trim() || undefined,
    entrants,
    rounds,
    thirdPlace,
    championId,
  };
}

export function applyRoundResult(
  tournament: Tournament,
  roundIndex: number,
  matchIndex: number,
  scoreA: number,
  scoreB: number,
  matchId: string,
): TournamentChange {
  if (scoreA === scoreB) return { tournament, removedMatchIds: [] };
  const rounds = cloneRounds(tournament.rounds);
  const match = rounds[roundIndex]?.matches[matchIndex];
  if (!match || !match.aId || !match.bId) return { tournament, removedMatchIds: [] };

  match.scoreA = scoreA;
  match.scoreB = scoreB;
  match.winnerId = scoreA > scoreB ? match.aId : match.bId;
  match.matchId = matchId;

  const removedMatchIds: string[] = [];
  refreshBracket(rounds, removedMatchIds);
  const thirdPlace = syncThirdPlace(rounds, tournament.thirdPlace, removedMatchIds);

  return { tournament: finalize(tournament, rounds, thirdPlace), removedMatchIds };
}

export function applyThirdPlaceResult(
  tournament: Tournament,
  scoreA: number,
  scoreB: number,
  matchId: string,
): TournamentChange {
  const current = tournament.thirdPlace;
  if (!current || !current.aId || !current.bId || scoreA === scoreB) {
    return { tournament, removedMatchIds: [] };
  }
  const next: BracketMatch = {
    ...current,
    scoreA,
    scoreB,
    winnerId: scoreA > scoreB ? current.aId : current.bId,
    matchId,
  };
  return { tournament: { ...tournament, thirdPlace: next }, removedMatchIds: [] };
}

export function clearRoundResult(
  tournament: Tournament,
  roundIndex: number,
  matchIndex: number,
): TournamentChange {
  const rounds = cloneRounds(tournament.rounds);
  const match = rounds[roundIndex]?.matches[matchIndex];
  if (!match) return { tournament, removedMatchIds: [] };

  const removedMatchIds: string[] = [];
  if (match.matchId) removedMatchIds.push(match.matchId);
  match.winnerId = null;
  match.scoreA = null;
  match.scoreB = null;
  match.matchId = undefined;

  refreshBracket(rounds, removedMatchIds);
  const thirdPlace = syncThirdPlace(rounds, tournament.thirdPlace, removedMatchIds);

  return { tournament: finalize(tournament, rounds, thirdPlace), removedMatchIds };
}

export function clearThirdPlaceResult(tournament: Tournament): TournamentChange {
  const current = tournament.thirdPlace;
  if (!current) return { tournament, removedMatchIds: [] };
  const removedMatchIds: string[] = [];
  if (current.matchId) removedMatchIds.push(current.matchId);
  const next: BracketMatch = {
    ...current,
    winnerId: null,
    scoreA: null,
    scoreB: null,
    matchId: undefined,
  };
  return { tournament: { ...tournament, thirdPlace: next }, removedMatchIds };
}

export function entrantById(tournament: Tournament, id: string | null): Entrant | undefined {
  if (!id) return undefined;
  return tournament.entrants.find((e) => e.id === id);
}

export function entrantLabel(
  tournament: Tournament,
  id: string | null,
  fallback = 'Por definir',
): string {
  if (!id) return fallback;
  return entrantById(tournament, id)?.name ?? fallback;
}

export function isMatchPlayable(match: {
  aId: string | null;
  bId: string | null;
  winnerId: string | null;
}): boolean {
  return !!match.aId && !!match.bId && !match.winnerId;
}

export function isBye(match: BracketMatch): boolean {
  return !!match.winnerId && match.scoreA === null && !match.bId;
}

export function tournamentProgress(tournament: Tournament): { played: number; total: number } {
  let played = 0;
  let total = 0;
  for (const round of tournament.rounds) {
    for (const match of round.matches) {
      if (match.aId && match.bId) {
        total += 1;
        if (match.winnerId) played += 1;
      }
    }
  }
  const third = tournament.thirdPlace;
  if (third && third.aId && third.bId) {
    total += 1;
    if (third.winnerId) played += 1;
  }
  return { played, total };
}

export function thirdPlaceEntrants(
  tournament: Tournament,
): { a: Entrant | undefined; b: Entrant | undefined } {
  const third = tournament.thirdPlace;
  return {
    a: third ? entrantById(tournament, third.aId) : undefined,
    b: third ? entrantById(tournament, third.bId) : undefined,
  };
}

export function makeSoloEntrants(players: Player[], ids: string[]): Entrant[] {
  return ids
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is Player => !!p)
    .map((p) => ({
      id: uid('e'),
      name: p.nickname?.trim() ? `${p.name} “${p.nickname.trim()}”` : p.name,
      playerIds: [p.id],
    }));
}

export function makePairEntrants(players: Player[], orderedIds: string[]): Entrant[] {
  const entrants: Entrant[] = [];
  for (let i = 0; i + 1 < orderedIds.length; i += 2) {
    const a = players.find((p) => p.id === orderedIds[i]);
    const b = players.find((p) => p.id === orderedIds[i + 1]);
    if (!a || !b) continue;
    entrants.push({
      id: uid('e'),
      name: `${a.name} + ${b.name}`,
      playerIds: [a.id, b.id],
    });
  }
  return entrants;
}
