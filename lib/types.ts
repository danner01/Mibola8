export type MatchMode = '1v1' | '2v2';

export type MatchWinner = 'A' | 'B';

export interface Player {
  id: string;
  name: string;
  nickname?: string;
  emoji: string;
  color: string;
  photo?: string;
  createdAt: number;
  userId?: string;
}

export interface Pair {
  id: string;
  name?: string;
  playerIds: [string, string];
  createdAt: number;
}

export interface Team {
  name?: string;
  playerIds: string[];
}

export interface Match {
  id: string;
  mode: MatchMode;
  teamA: Team;
  teamB: Team;
  scoreA: number;
  scoreB: number;
  winner: MatchWinner;
  date: number;
  location?: string;
  notes?: string;
  photo?: string;
  tournamentId?: string;
}

export interface Entrant {
  id: string;
  name: string;
  playerIds: string[];
}

export interface BracketMatch {
  id: string;
  aId: string | null;
  bId: string | null;
  winnerId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  matchId?: string;
}

export interface TournamentRound {
  title: string;
  matches: BracketMatch[];
}

export type TournamentStatus = 'active' | 'completed';

export interface Tournament {
  id: string;
  name: string;
  mode: MatchMode;
  status: TournamentStatus;
  createdAt: number;
  location?: string;
  entrants: Entrant[];
  rounds: TournamentRound[];
  thirdPlace?: BracketMatch | null;
  championId: string | null;
  photo?: string;
}

export interface Settings {
  defaultTarget: number;
  defaultMode: MatchMode;
  includeThirdPlace: boolean;
}

export interface Db {
  version: number;
  players: Player[];
  pairs: Pair[];
  matches: Match[];
  tournaments: Tournament[];
  settings: Settings;
}

export const STORAGE_KEY = 'mibola8:v1';
export const DB_VERSION = 2;

export const DEFAULT_SETTINGS: Settings = {
  defaultTarget: 5,
  defaultMode: '1v1',
  includeThirdPlace: true,
};

export const AVATAR_COLORS = [
  '#2ee6a6',
  '#5aa9ff',
  '#f5c451',
  '#ff7ab6',
  '#b98bff',
  '#ff8a5c',
  '#7ce38b',
  '#4dd0e1',
  '#f07167',
  '#c9d6cf',
];

export const AVATAR_EMOJIS = [
  '🎱',
  '🦊',
  '🐺',
  '🐯',
  '🦁',
  '🐼',
  '🐸',
  '🐲',
  '🦅',
  '🦈',
  '🐙',
  '🐻',
  '🦉',
  '👑',
  '🔥',
  '⚡',
  '🎯',
  '🧠',
  '😎',
  '🤠',
  '🍀',
  '⭐',
  '💎',
  '🚀',
  '🥊',
  '🎸',
  '🃏',
  '🦂',
];

export function emptyDb(): Db {
  return {
    version: DB_VERSION,
    players: [],
    pairs: [],
    matches: [],
    tournaments: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function normalizeDb(input: unknown): Db {
  const base = emptyDb();
  if (!input || typeof input !== 'object') return base;
  const raw = input as Partial<Db> & Record<string, unknown>;

  if (Array.isArray(raw.players)) {
    base.players = raw.players
      .filter((p): p is Player => !!p && typeof p === 'object' && typeof (p as Player).id === 'string')
      .map((p) => ({
        id: p.id,
        name: String(p.name ?? 'Jugador'),
        nickname: p.nickname ? String(p.nickname) : undefined,
        emoji: p.emoji || '🎱',
        color: p.color || '#2ee6a6',
        photo: typeof p.photo === 'string' && p.photo ? p.photo : undefined,
        createdAt: Number(p.createdAt) || Date.now(),
        userId: p.userId ? String(p.userId) : undefined,
      }));
  }

  if (Array.isArray(raw.pairs)) {
    base.pairs = raw.pairs
      .filter(
        (p): p is Pair =>
          !!p &&
          typeof p === 'object' &&
          typeof (p as Pair).id === 'string' &&
          Array.isArray((p as Pair).playerIds) &&
          (p as Pair).playerIds.length === 2 &&
          (p as Pair).playerIds.every((id) => typeof id === 'string') &&
          (p as Pair).playerIds[0] !== (p as Pair).playerIds[1],
      )
      .map((p) => ({
        id: p.id,
        name: p.name ? String(p.name) : undefined,
        playerIds: [p.playerIds[0], p.playerIds[1]],
        createdAt: Number(p.createdAt) || Date.now(),
      }));
  }

  if (Array.isArray(raw.matches)) {
    base.matches = raw.matches
      .filter(
        (m): m is Match =>
          !!m &&
          typeof m === 'object' &&
          typeof (m as Match).id === 'string' &&
          !!(m as Match).teamA &&
          !!(m as Match).teamB,
      )
      .map((m) => ({
        ...m,
        photo: typeof m.photo === 'string' && m.photo ? m.photo : undefined,
      }));
  }

  if (Array.isArray(raw.tournaments)) {
    base.tournaments = raw.tournaments
      .filter(
        (t): t is Tournament =>
          !!t && typeof t === 'object' && typeof (t as Tournament).id === 'string' && Array.isArray((t as Tournament).rounds),
      )
      .map((t) => ({
        ...t,
        photo: typeof t.photo === 'string' && t.photo ? t.photo : undefined,
      }));
  }

  if (raw.settings && typeof raw.settings === 'object') {
    const settings = raw.settings as Partial<Settings>;
    const target = Number(settings.defaultTarget);
    base.settings = {
      defaultTarget:
        Number.isFinite(target) && target >= 1 ? Math.min(99, Math.round(target)) : DEFAULT_SETTINGS.defaultTarget,
      defaultMode: settings.defaultMode === '2v2' ? '2v2' : '1v1',
      includeThirdPlace:
        typeof settings.includeThirdPlace === 'boolean'
          ? settings.includeThirdPlace
          : DEFAULT_SETTINGS.includeThirdPlace,
    };
  }

  return base;
}
