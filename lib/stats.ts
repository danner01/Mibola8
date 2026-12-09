import type { Db, Match } from './types';
import { pct } from './utils';

export interface PlayerStats {
  playerId: string;
  played: number;
  wins: number;
  losses: number;
  winRate: number;
  streak: number;
  bestStreak: number;
  played1v1: number;
  wins1v1: number;
  losses1v1: number;
  played2v2: number;
  wins2v2: number;
  losses2v2: number;
  rating: number;
  form: Array<'W' | 'L'>;
  pointsFor: number;
  pointsAgainst: number;
  lastPlayed: number | null;
}

interface WorkingStats extends Omit<PlayerStats, 'winRate' | 'form'> {
  rawForm: Array<'W' | 'L'>;
}

const START_RATING = 1200;

function blankStats(playerId: string): WorkingStats {
  return {
    playerId,
    played: 0,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    played1v1: 0,
    wins1v1: 0,
    losses1v1: 0,
    played2v2: 0,
    wins2v2: 0,
    losses2v2: 0,
    rating: START_RATING,
    pointsFor: 0,
    pointsAgainst: 0,
    lastPlayed: null,
    rawForm: [],
  };
}

export function computeStats(
  playerIds: string[],
  matches: Match[],
): Record<string, PlayerStats> {
  const work: Record<string, WorkingStats> = {};
  for (const id of playerIds) work[id] = blankStats(id);

  const ordered = [...matches].sort((a, b) => a.date - b.date);

  for (const match of ordered) {
    const aIds = match.teamA.playerIds.filter((id) => work[id]);
    const bIds = match.teamB.playerIds.filter((id) => work[id]);

    // Ratings only make sense when both teams have at least one tracked player.
    if (aIds.length && bIds.length) {
      const avgA = aIds.reduce((acc, id) => acc + work[id].rating, 0) / aIds.length;
      const avgB = bIds.reduce((acc, id) => acc + work[id].rating, 0) / bIds.length;
      const expectedA = 1 / (1 + Math.pow(10, (avgB - avgA) / 400));
      const scoreA = match.winner === 'A' ? 1 : 0;
      const k = match.mode === '2v2' ? 24 : 32;
      const deltaA = k * (scoreA - expectedA);
      const deltaB = k * (1 - scoreA - (1 - expectedA));
      for (const id of aIds) work[id].rating += deltaA;
      for (const id of bIds) work[id].rating += deltaB;
    }

    const register = (ids: string[], won: boolean, scored: number, conceded: number, mode: Match['mode']) => {
      for (const id of ids) {
        const s = work[id];
        s.played += 1;
        if (mode === '1v1') s.played1v1 += 1;
        else s.played2v2 += 1;
        if (won) {
          s.wins += 1;
          if (mode === '1v1') s.wins1v1 += 1;
          else s.wins2v2 += 1;
          s.streak += 1;
          if (s.streak > s.bestStreak) s.bestStreak = s.streak;
          s.rawForm.push('W');
        } else {
          s.losses += 1;
          if (mode === '1v1') s.losses1v1 += 1;
          else s.losses2v2 += 1;
          s.streak = 0;
          s.rawForm.push('L');
        }
        s.pointsFor += scored;
        s.pointsAgainst += conceded;
        s.lastPlayed = Math.max(s.lastPlayed ?? 0, match.date);
      }
    };

    register(aIds, match.winner === 'A', match.scoreA, match.scoreB, match.mode);
    register(bIds, match.winner === 'B', match.scoreB, match.scoreA, match.mode);
  }

  const result: Record<string, PlayerStats> = {};
  for (const [id, s] of Object.entries(work)) {
    const { rawForm, ...rest } = s;
    result[id] = {
      ...rest,
      rating: Math.round(rest.rating),
      winRate: pct(rest.wins, rest.played),
      form: rawForm.slice(-5).reverse(),
    };
  }
  return result;
}

export type SortKey = 'rating' | 'wins' | 'winRate';

export interface LeaderboardRow {
  rank: number;
  playerId: string;
  stats: PlayerStats;
}

export function buildLeaderboard(
  playerIds: string[],
  stats: Record<string, PlayerStats>,
  sortKey: SortKey = 'rating',
): LeaderboardRow[] {
  const rows = playerIds
    .map((id) => stats[id])
    .filter((s): s is PlayerStats => !!s && s.played > 0)
    .sort((a, b) => {
      if (sortKey === 'wins') {
        return b.wins - a.wins || b.rating - a.rating || b.winRate - a.winRate;
      }
      if (sortKey === 'winRate') {
        return b.winRate - a.winRate || b.wins - a.wins || b.rating - a.rating;
      }
      return b.rating - a.rating || b.wins - a.wins || b.winRate - a.winRate;
    });

  return rows.map((stats, index) => ({ rank: index + 1, playerId: stats.playerId, stats }));
}

export interface HeadToHead {
  encounters: Match[];
  aWins: number;
  bWins: number;
  aWinRate: number;
  asPartnersWins: number;
  asPartnersLosses: number;
}

function sides(match: Match, id: string): 'A' | 'B' | null {
  if (match.teamA.playerIds.includes(id)) return 'A';
  if (match.teamB.playerIds.includes(id)) return 'B';
  return null;
}

export function headToHead(aId: string, bId: string, matches: Match[]): HeadToHead {
  const encounters: Match[] = [];
  let aWins = 0;
  let bWins = 0;
  let asPartnersWins = 0;
  let asPartnersLosses = 0;

  for (const match of matches) {
    const sa = sides(match, aId);
    const sb = sides(match, bId);
    if (!sa || !sb) continue;

    if (sa === sb) {
      if (match.winner === sa) asPartnersWins += 1;
      else asPartnersLosses += 1;
      continue;
    }

    encounters.push(match);
    if (match.winner === sa) aWins += 1;
    else bWins += 1;
  }

  encounters.sort((a, b) => b.date - a.date);

  return {
    encounters,
    aWins,
    bWins,
    aWinRate: pct(aWins, aWins + bWins),
    asPartnersWins,
    asPartnersLosses,
  };
}

export interface Totals {
  players: number;
  matches: number;
  tournaments: number;
  completedTournaments: number;
  matches1v1: number;
  matches2v2: number;
  totalPoints: number;
}

export function getTotals(db: Db): Totals {
  return {
    players: db.players.length,
    matches: db.matches.length,
    tournaments: db.tournaments.length,
    completedTournaments: db.tournaments.filter((t) => t.status === 'completed').length,
    matches1v1: db.matches.filter((m) => m.mode === '1v1').length,
    matches2v2: db.matches.filter((m) => m.mode === '2v2').length,
    totalPoints: db.matches.reduce((acc, m) => acc + m.scoreA + m.scoreB, 0),
  };
}

export function recentMatches(matches: Match[], limit = 5): Match[] {
  return [...matches].sort((a, b) => b.date - a.date).slice(0, limit);
}

export function bestPlayerIds(stats: Record<string, PlayerStats>, limit = 3): string[] {
  return Object.values(stats)
    .filter((s) => s.played > 0)
    .sort((a, b) => b.rating - a.rating || b.wins - a.wins)
    .slice(0, limit)
    .map((s) => s.playerId);
}

export function matchMargin(match: Match): number {
  return Math.abs(match.scoreA - match.scoreB);
}

export interface PairRecord {
  key: string;
  playerIds: [string, string];
  played: number;
  wins: number;
  losses: number;
  winRate: number;
}

export function pairRecords(matches: Match[], minPlayed = 1): PairRecord[] {
  const map = new Map<string, PairRecord>();

  for (const match of matches) {
    if (match.mode !== '2v2') continue;
    const teams = [
      { ids: match.teamA.playerIds, won: match.winner === 'A' },
      { ids: match.teamB.playerIds, won: match.winner === 'B' },
    ];
    for (const team of teams) {
      if (team.ids.length !== 2) continue;
      const playerIds = [...team.ids].sort() as [string, string];
      const key = playerIds.join('|');
      const current =
        map.get(key) ??
        ({ key, playerIds, played: 0, wins: 0, losses: 0, winRate: 0 } satisfies PairRecord);
      current.played += 1;
      if (team.won) current.wins += 1;
      else current.losses += 1;
      map.set(key, current);
    }
  }

  return [...map.values()]
    .map((record) => ({ ...record, winRate: pct(record.wins, record.played) }))
    .filter((record) => record.played >= minPlayed)
    .sort((a, b) => b.winRate - a.winRate || b.played - a.played || b.wins - a.wins);
}

export interface LocationRecord {
  location: string;
  count: number;
}

export function topLocations(matches: Match[], limit = 6): LocationRecord[] {
  const map = new Map<string, LocationRecord>();

  for (const match of matches) {
    const raw = match.location?.trim();
    if (!raw) continue;
    const key = raw.toLocaleLowerCase('es');
    const current = map.get(key) ?? { location: raw, count: 0 };
    current.count += 1;
    map.set(key, current);
  }

  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

export interface MonthActivity {
  key: string;
  label: string;
  matches: number;
}

export function activityByMonth(matches: Match[], months = 6): MonthActivity[] {
  const now = new Date();
  const buckets: MonthActivity[] = [];
  const index = new Map<string, MonthActivity>();

  for (let i = months - 1; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const rawLabel = date.toLocaleDateString('es', { month: 'short' });
    const bucket: MonthActivity = {
      key,
      label: rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1),
      matches: 0,
    };
    buckets.push(bucket);
    index.set(key, bucket);
  }

  for (const match of matches) {
    const date = new Date(match.date);
    const bucket = index.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (bucket) bucket.matches += 1;
  }

  return buckets;
}

export interface ChampionRecord {
  key: string;
  playerIds: string[];
  titles: number;
}

export function championTitles(tournaments: Db['tournaments']): ChampionRecord[] {
  const map = new Map<string, ChampionRecord>();

  for (const tournament of tournaments) {
    if (!tournament.championId) continue;
    const entrant = tournament.entrants.find((e) => e.id === tournament.championId);
    if (!entrant) continue;
    const playerIds = [...entrant.playerIds].sort();
    const key = playerIds.join('|');
    const current = map.get(key) ?? { key, playerIds, titles: 0 };
    current.titles += 1;
    map.set(key, current);
  }

  return [...map.values()].sort((a, b) => b.titles - a.titles);
}

export function biggestWin(matches: Match[]): Match | null {
  return (
    matches.reduce<Match | null>(
      (best, match) => (!best || matchMargin(match) > matchMargin(best) ? match : best),
      null,
    ) ?? null
  );
}

export function highestScoringMatch(matches: Match[]): Match | null {
  return (
    matches.reduce<Match | null>(
      (best, match) =>
        !best || match.scoreA + match.scoreB > best.scoreA + best.scoreB ? match : best,
      null,
    ) ?? null
  );
}

export function averagePointsPerMatch(matches: Match[]): number {
  if (!matches.length) return 0;
  const total = matches.reduce((acc, match) => acc + match.scoreA + match.scoreB, 0);
  return Math.round((total / matches.length) * 10) / 10;
}
