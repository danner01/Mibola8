'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  Db,
  Entrant,
  Match,
  MatchMode,
  Pair,
  Player,
  Settings,
  Tournament,
} from './types';
import { emptyDb, normalizeDb, STORAGE_KEY } from './types';
import {
  applyRoundResult,
  applyThirdPlaceResult,
  clearRoundResult,
  clearThirdPlaceResult,
  createTournament,
} from './tournament';
import { buildDemoDb } from './demo';
import { supabase } from './supabase';
import { uid } from './utils';

const UPDATED_KEY = `${STORAGE_KEY}:updated`;

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'error';

export interface MutationResult {
  ok: boolean;
  reason?: string;
}

export interface RecordResult extends MutationResult {
  match?: Match;
}

interface PlayerInput {
  name: string;
  nickname?: string;
  emoji: string;
  color: string;
  photo?: string;
  userId?: string;
}

export interface ImportProfileInput {
  id: string;
  display_name: string;
  nickname?: string | null;
  emoji?: string | null;
  color?: string | null;
}

interface StoreContextValue {
  db: Db;
  ready: boolean;
  syncStatus: SyncStatus;
  syncError: string;
  syncNow: () => void;
  addPlayer: (input: PlayerInput) => Player;
  importProfile: (profile: ImportProfileInput) => Player;
  updatePlayer: (id: string, patch: Partial<PlayerInput>) => void;
  deletePlayer: (id: string) => MutationResult;
  addPair: (input: { name?: string; playerIds: string[] }) => Pair | null;
  updatePair: (id: string, patch: { name?: string }) => void;
  deletePair: (id: string) => void;
  addMatch: (input: Omit<Match, 'id'>) => Match;
  deleteMatch: (id: string) => MutationResult;
  addTournament: (input: {
    name: string;
    mode: MatchMode;
    entrants: Entrant[];
    location?: string;
    includeThirdPlace?: boolean;
  }) => Tournament;
  updateTournament: (
    id: string,
    patch: { name?: string; location?: string; photo?: string },
  ) => MutationResult;
  recordTournamentResult: (
    tournamentId: string,
    roundIndex: number,
    matchIndex: number,
    scoreA: number,
    scoreB: number,
  ) => RecordResult;
  editTournamentResult: (
    tournamentId: string,
    roundIndex: number,
    matchIndex: number,
    scoreA: number,
    scoreB: number,
  ) => RecordResult;
  reopenTournamentMatch: (
    tournamentId: string,
    roundIndex: number,
    matchIndex: number,
  ) => MutationResult;
  recordThirdPlaceResult: (
    tournamentId: string,
    scoreA: number,
    scoreB: number,
  ) => RecordResult;
  reopenThirdPlace: (tournamentId: string) => MutationResult;
  deleteTournament: (id: string) => void;
  importDb: (data: unknown) => boolean;
  loadDemo: () => void;
  reset: () => void;
  updateSettings: (patch: Partial<Settings>) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function validateScore(scoreA: number, scoreB: number): MutationResult | null {
  if (!Number.isFinite(scoreA) || !Number.isFinite(scoreB) || scoreA < 0 || scoreB < 0) {
    return { ok: false, reason: 'Puntajes inválidos.' };
  }
  if (scoreA === scoreB) {
    return { ok: false, reason: 'No puede haber empate en billar.' };
  }
  return null;
}

function buildTournamentMatch(
  tournament: Tournament,
  aEntrant: Entrant,
  bEntrant: Entrant,
  scoreA: number,
  scoreB: number,
  id: string,
): Match {
  return {
    id,
    mode: tournament.mode,
    teamA: { name: aEntrant.name, playerIds: [...aEntrant.playerIds] },
    teamB: { name: bEntrant.name, playerIds: [...bEntrant.playerIds] },
    scoreA,
    scoreB,
    winner: scoreA > scoreB ? 'A' : 'B',
    date: Date.now(),
    tournamentId: tournament.id,
    location: tournament.location,
  };
}

export function StoreProvider({
  children,
  userId,
}: {
  children: ReactNode;
  userId?: string;
}) {
  const storageKey = userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
  const updatedKey = userId ? `${UPDATED_KEY}:${userId}` : UPDATED_KEY;
  const cloudOn = Boolean(supabase && userId);

  const [db, setDb] = useState<Db>(() => emptyDb());
  const [ready, setReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(cloudOn ? 'syncing' : 'off');
  const [syncError, setSyncError] = useState('');

  const dbRef = useRef(db);
  const lastSyncedRef = useRef(0);
  const bootstrappedRef = useRef(false);
  const cloudReadyRef = useRef(false);
  const skipPushRef = useRef(false);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  useEffect(() => {
    try {
      const raw =
        window.localStorage.getItem(storageKey) ?? window.localStorage.getItem(STORAGE_KEY);
      if (raw) setDb(normalizeDb(JSON.parse(raw)));
    } catch {
      // datos corruptos: seguimos con una base vacía
    } finally {
      setReady(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(db));
    } catch {
      // almacenamiento lleno o no disponible
    }
  }, [db, ready, storageKey]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        setDb(normalizeDb(JSON.parse(event.newValue)));
      } catch {
        // ignorar
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [storageKey]);

  const pushCloud = useCallback(
    async (data: Db) => {
      if (!supabase || !userId) return;
      const now = Date.now();
      try {
        window.localStorage.setItem(updatedKey, String(now));
      } catch {
        // almacenamiento no disponible
      }
      setSyncStatus('syncing');
      const { error } = await supabase
        .from('league_state')
        .upsert(
          { user_id: userId, data, updated_at: new Date(now).toISOString() },
          { onConflict: 'user_id' },
        );
      if (error) {
        setSyncError(error.message);
        setSyncStatus('error');
        return;
      }
      lastSyncedRef.current = now;
      setSyncError('');
      setSyncStatus('synced');
    },
    [updatedKey, userId],
  );

  useEffect(() => {
    if (!ready || !supabase || !userId || bootstrappedRef.current) return;
    bootstrappedRef.current = true;
    let cancelled = false;

    void (async () => {
      setSyncStatus('syncing');
      const { data, error } = await supabase
        .from('league_state')
        .select('data, updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        setSyncError(error.message);
        setSyncStatus('error');
        cloudReadyRef.current = true;
        return;
      }

      const row = data as { data?: unknown; updated_at?: string } | null;
      let localUpdated = 0;
      try {
        localUpdated = Number(window.localStorage.getItem(updatedKey) ?? 0);
      } catch {
        localUpdated = 0;
      }
      const remoteUpdated = row?.updated_at ? Date.parse(row.updated_at) : 0;

      if (row?.data && remoteUpdated >= localUpdated) {
        lastSyncedRef.current = remoteUpdated;
        try {
          window.localStorage.setItem(updatedKey, String(remoteUpdated));
        } catch {
          // almacenamiento no disponible
        }
        skipPushRef.current = true;
        cloudReadyRef.current = true;
        setDb(normalizeDb(row.data));
        setSyncStatus('synced');
        return;
      }

      await pushCloud(dbRef.current);
      cloudReadyRef.current = true;
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, updatedKey, userId, pushCloud]);

  useEffect(() => {
    if (!ready || !cloudOn || !cloudReadyRef.current) return;
    if (skipPushRef.current) {
      skipPushRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void pushCloud(dbRef.current);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [db, ready, cloudOn, pushCloud]);

  useEffect(() => {
    const client = supabase;
    if (!ready || !client || !userId) return;
    const channel = client
      .channel(`league_state:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'league_state',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as { data?: unknown; updated_at?: string };
          if (!row?.data) return;
          const remoteUpdated = row.updated_at ? Date.parse(row.updated_at) : Date.now();
          if (remoteUpdated <= lastSyncedRef.current) return;
          lastSyncedRef.current = remoteUpdated;
          try {
            window.localStorage.setItem(updatedKey, String(remoteUpdated));
          } catch {
            // almacenamiento no disponible
          }
          skipPushRef.current = true;
          setDb(normalizeDb(row.data));
          setSyncStatus('synced');
          setSyncError('');
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [ready, updatedKey, userId]);

  const syncNow = useCallback(() => {
    void pushCloud(dbRef.current);
  }, [pushCloud]);


  const addPlayer = useCallback((input: PlayerInput) => {
    if (input.userId) {
      const existing = dbRef.current.players.find((p) => p.userId === input.userId);
      if (existing) return existing;
    }
    const player: Player = {
      id: uid('p'),
      name: input.name.trim() || 'Jugador',
      nickname: input.nickname?.trim() || undefined,
      emoji: input.emoji || '🎱',
      color: input.color || '#2ee6a6',
      photo: input.photo || undefined,
      createdAt: Date.now(),
      userId: input.userId,
    };
    setDb((prev) => ({ ...prev, players: [...prev.players, player] }));
    return player;
  }, []);

  const importProfile = useCallback((profile: ImportProfileInput) => {
    const existing = dbRef.current.players.find((p) => p.userId === profile.id);
    if (existing) return existing;
    const player: Player = {
      id: uid('p'),
      name: profile.display_name.trim() || 'Jugador',
      nickname: profile.nickname?.trim() || undefined,
      emoji: profile.emoji || '🎱',
      color: profile.color || '#2ee6a6',
      createdAt: Date.now(),
      userId: profile.id,
    };
    setDb((prev) => ({ ...prev, players: [...prev.players, player] }));
    return player;
  }, []);

  const addPair = useCallback((input: { name?: string; playerIds: string[] }): Pair | null => {
    const [a, b] = input.playerIds;
    if (!a || !b || a === b) return null;
    const pair: Pair = {
      id: uid('pr'),
      name: input.name?.trim() || undefined,
      playerIds: [a, b],
      createdAt: Date.now(),
    };
    setDb((prev) => ({ ...prev, pairs: [...prev.pairs, pair] }));
    return pair;
  }, []);

  const updatePair = useCallback((id: string, patch: { name?: string }) => {
    setDb((prev) => ({
      ...prev,
      pairs: prev.pairs.map((pair) =>
        pair.id === id
          ? { ...pair, name: patch.name !== undefined ? patch.name.trim() || undefined : pair.name }
          : pair,
      ),
    }));
  }, []);

  const deletePair = useCallback((id: string) => {
    setDb((prev) => ({ ...prev, pairs: prev.pairs.filter((pair) => pair.id !== id) }));
  }, []);

  const updatePlayer = useCallback((id: string, patch: Partial<PlayerInput>) => {
    setDb((prev) => ({
      ...prev,
      players: prev.players.map((player) =>
        player.id === id
          ? {
              ...player,
              ...patch,
              name: patch.name !== undefined ? patch.name.trim() || player.name : player.name,
              nickname:
                patch.nickname !== undefined ? patch.nickname.trim() || undefined : player.nickname,
            }
          : player,
      ),
    }));
  }, []);

  const deletePlayer = useCallback(
    (id: string): MutationResult => {
      const inMatch = db.matches.some(
        (m) => m.teamA.playerIds.includes(id) || m.teamB.playerIds.includes(id),
      );
      const inTournament = db.tournaments.some((t) =>
        t.entrants.some((e) => e.playerIds.includes(id)),
      );
      if (inMatch || inTournament) {
        return {
          ok: false,
          reason: 'Tiene partidas o torneos registrados. No se puede eliminar.',
        };
      }
      setDb((prev) => ({
        ...prev,
        players: prev.players.filter((p) => p.id !== id),
        pairs: prev.pairs.filter((pair) => !pair.playerIds.includes(id)),
      }));
      return { ok: true };
    },
    [db.matches, db.tournaments],
  );

  const addMatch = useCallback((input: Omit<Match, 'id'>) => {
    const match: Match = { ...input, id: uid('m') };
    setDb((prev) => ({ ...prev, matches: [...prev.matches, match] }));
    return match;
  }, []);

  const deleteMatch = useCallback(
    (id: string): MutationResult => {
      const match = db.matches.find((m) => m.id === id);
      if (!match) return { ok: false, reason: 'Partida no encontrada.' };
      if (match.tournamentId) {
        return {
          ok: false,
          reason: 'Es una partida de torneo. Elimina el torneo para quitarla.',
        };
      }
      setDb((prev) => ({ ...prev, matches: prev.matches.filter((m) => m.id !== id) }));
      return { ok: true };
    },
    [db.matches],
  );

  const addTournament = useCallback(
    (input: {
      name: string;
      mode: MatchMode;
      entrants: Entrant[];
      location?: string;
      includeThirdPlace?: boolean;
    }) => {
      const tournament = createTournament(input);
      setDb((prev) => ({ ...prev, tournaments: [...prev.tournaments, tournament] }));
      return tournament;
    },
    [],
  );

  const updateTournament = useCallback(
    (id: string, patch: { name?: string; location?: string; photo?: string }): MutationResult => {
      const exists = db.tournaments.some((t) => t.id === id);
      if (!exists) return { ok: false, reason: 'Torneo no encontrado.' };
      setDb((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === id
            ? {
                ...t,
                name: patch.name !== undefined ? patch.name.trim() || t.name : t.name,
                location:
                  patch.location !== undefined
                    ? patch.location.trim() || undefined
                    : t.location,
                photo: patch.photo !== undefined ? patch.photo || undefined : t.photo,
              }
            : t,
        ),
      }));
      return { ok: true };
    },
    [db.tournaments],
  );

  const recordTournamentResult = useCallback(
    (
      tournamentId: string,
      roundIndex: number,
      matchIndex: number,
      scoreA: number,
      scoreB: number,
    ): RecordResult => {
      const tournament = db.tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return { ok: false, reason: 'Torneo no encontrado.' };

      const bracketMatch = tournament.rounds[roundIndex]?.matches[matchIndex];
      if (!bracketMatch || !bracketMatch.aId || !bracketMatch.bId) {
        return { ok: false, reason: 'La partida todavía no está disponible.' };
      }
      if (bracketMatch.winnerId) {
        return { ok: false, reason: 'Esa partida ya tiene resultado.' };
      }
      const valid = validateScore(scoreA, scoreB);
      if (valid) return valid;

      const aEntrant = tournament.entrants.find((e) => e.id === bracketMatch.aId);
      const bEntrant = tournament.entrants.find((e) => e.id === bracketMatch.bId);
      if (!aEntrant || !bEntrant) {
        return { ok: false, reason: 'Participantes inválidos.' };
      }

      const match = buildTournamentMatch(tournament, aEntrant, bEntrant, scoreA, scoreB, uid('m'));
      const outcome = applyRoundResult(
        tournament,
        roundIndex,
        matchIndex,
        scoreA,
        scoreB,
        match.id,
      );

      setDb((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === tournament.id ? outcome.tournament : t,
        ),
        matches: [
          ...prev.matches.filter((m) => !outcome.removedMatchIds.includes(m.id)),
          match,
        ],
      }));

      return { ok: true, match };
    },
    [db.tournaments],
  );

  const editTournamentResult = useCallback(
    (
      tournamentId: string,
      roundIndex: number,
      matchIndex: number,
      scoreA: number,
      scoreB: number,
    ): RecordResult => {
      const tournament = db.tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return { ok: false, reason: 'Torneo no encontrado.' };
      const bracketMatch = tournament.rounds[roundIndex]?.matches[matchIndex];
      if (!bracketMatch || !bracketMatch.matchId) {
        return { ok: false, reason: 'Esa partida no tiene un resultado editable.' };
      }
      const valid = validateScore(scoreA, scoreB);
      if (valid) return valid;

      const existing = db.matches.find((m) => m.id === bracketMatch.matchId);
      if (!existing) return { ok: false, reason: 'No se encontró la partida en el historial.' };

      const updatedMatch: Match = {
        ...existing,
        scoreA,
        scoreB,
        winner: scoreA > scoreB ? 'A' : 'B',
      };
      const outcome = applyRoundResult(
        tournament,
        roundIndex,
        matchIndex,
        scoreA,
        scoreB,
        existing.id,
      );

      setDb((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === tournament.id ? outcome.tournament : t,
        ),
        matches: prev.matches
          .map((m) => (m.id === existing.id ? updatedMatch : m))
          .filter((m) => !outcome.removedMatchIds.includes(m.id)),
      }));

      return { ok: true, match: updatedMatch };
    },
    [db.tournaments, db.matches],
  );

  const reopenTournamentMatch = useCallback(
    (tournamentId: string, roundIndex: number, matchIndex: number): MutationResult => {
      const tournament = db.tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return { ok: false, reason: 'Torneo no encontrado.' };
      const bracketMatch = tournament.rounds[roundIndex]?.matches[matchIndex];
      if (!bracketMatch || !bracketMatch.matchId) {
        return { ok: false, reason: 'Esa partida no tiene un resultado para anular.' };
      }
      const outcome = clearRoundResult(tournament, roundIndex, matchIndex);
      setDb((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === tournament.id ? outcome.tournament : t,
        ),
        matches: prev.matches.filter((m) => !outcome.removedMatchIds.includes(m.id)),
      }));
      return { ok: true };
    },
    [db.tournaments],
  );

  const recordThirdPlaceResult = useCallback(
    (tournamentId: string, scoreA: number, scoreB: number): RecordResult => {
      const tournament = db.tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return { ok: false, reason: 'Torneo no encontrado.' };
      const third = tournament.thirdPlace;
      if (!third || !third.aId || !third.bId) {
        return { ok: false, reason: 'La definición del tercer puesto todavía no está disponible.' };
      }
      const valid = validateScore(scoreA, scoreB);
      if (valid) return valid;

      const aEntrant = tournament.entrants.find((e) => e.id === third.aId);
      const bEntrant = tournament.entrants.find((e) => e.id === third.bId);
      if (!aEntrant || !bEntrant) {
        return { ok: false, reason: 'Participantes inválidos.' };
      }

      const existing = third.matchId
        ? db.matches.find((m) => m.id === third.matchId)
        : undefined;
      const match = existing
        ? {
            ...existing,
            scoreA,
            scoreB,
            winner: (scoreA > scoreB ? 'A' : 'B') as Match['winner'],
          }
        : buildTournamentMatch(
            tournament,
            aEntrant,
            bEntrant,
            scoreA,
            scoreB,
            uid('m'),
          );

      const outcome = applyThirdPlaceResult(tournament, scoreA, scoreB, match.id);

      setDb((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === tournament.id ? outcome.tournament : t,
        ),
        matches: existing
          ? prev.matches.map((m) => (m.id === match.id ? match : m))
          : [...prev.matches, match],
      }));

      return { ok: true, match };
    },
    [db.tournaments, db.matches],
  );

  const reopenThirdPlace = useCallback(
    (tournamentId: string): MutationResult => {
      const tournament = db.tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return { ok: false, reason: 'Torneo no encontrado.' };
      if (!tournament.thirdPlace?.matchId) {
        return { ok: false, reason: 'No hay resultado de tercer puesto para anular.' };
      }
      const outcome = clearThirdPlaceResult(tournament);
      setDb((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === tournament.id ? outcome.tournament : t,
        ),
        matches: prev.matches.filter((m) => !outcome.removedMatchIds.includes(m.id)),
      }));
      return { ok: true };
    },
    [db.tournaments],
  );

  const deleteTournament = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      tournaments: prev.tournaments.filter((t) => t.id !== id),
      matches: prev.matches.filter((m) => m.tournamentId !== id),
    }));
  }, []);

  const importDb = useCallback((data: unknown): boolean => {
    if (!data || typeof data !== 'object') return false;
    const candidate = data as Partial<Db>;
    if (!Array.isArray(candidate.players) || !Array.isArray(candidate.matches)) return false;
    setDb(normalizeDb(candidate));
    return true;
  }, []);

  const loadDemo = useCallback(() => {
    setDb(buildDemoDb());
  }, []);

  const reset = useCallback(() => {
    setDb(emptyDb());
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      db,
      ready,
      syncStatus,
      syncError,
      syncNow,
      addPlayer,
      importProfile,
      updatePlayer,
      deletePlayer,
      addPair,
      updatePair,
      deletePair,
      addMatch,
      deleteMatch,
      addTournament,
      updateTournament,
      recordTournamentResult,
      editTournamentResult,
      reopenTournamentMatch,
      recordThirdPlaceResult,
      reopenThirdPlace,
      deleteTournament,
      importDb,
      loadDemo,
      reset,
      updateSettings,
    }),
    [
      db,
      ready,
      syncStatus,
      syncError,
      syncNow,
      addPlayer,
      importProfile,
      updatePlayer,
      deletePlayer,
      addPair,
      updatePair,
      deletePair,
      addMatch,
      deleteMatch,
      addTournament,
      updateTournament,
      recordTournamentResult,
      editTournamentResult,
      reopenTournamentMatch,
      recordThirdPlaceResult,
      reopenThirdPlace,
      deleteTournament,
      importDb,
      loadDemo,
      reset,
      updateSettings,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore debe usarse dentro de <StoreProvider>');
  return context;
}
