'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { cloudEnabled } from '@/lib/supabase';
import {
  listRelations,
  respondFriendRequest,
  searchProfiles,
  sendFriendRequest,
  type Profile,
  type Relation,
} from '@/lib/social';
import { useAuth } from '@/lib/auth';
import { Avatar } from './ui';
import { CheckIcon, SearchIcon, UserCheckIcon, UserPlusIcon } from './Icons';
import { useToast } from './Toast';

interface PeopleSearchProps {
  onImport: (profile: Profile) => void;
  importedUserIds?: string[];
  showImport?: boolean;
  compact?: boolean;
  placeholder?: string;
}

export function PeopleSearch({
  onImport,
  importedUserIds = [],
  showImport = true,
  compact = false,
  placeholder = 'Buscar jugadores registrados…',
}: PeopleSearchProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [relations, setRelations] = useState<Relation[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const imported = useMemo(() => new Set(importedUserIds), [importedUserIds]);
  const relationByUser = useMemo(() => {
    const map = new Map<string, Relation>();
    for (const rel of relations) map.set(rel.otherId, rel);
    return map;
  }, [relations]);

  const refreshRelations = useCallback(async () => {
    if (!user) return;
    try {
      setRelations(await listRelations(user.id));
    } catch {
      /* silencioso: la búsqueda sigue disponible */
    }
  }, [user]);

  useEffect(() => {
    void refreshRelations();
  }, [refreshRelations]);

  useEffect(() => {
    if (!user || !cloudEnabled) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const found = await searchProfiles(term, user.id);
        if (active) setResults(found);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [term, user]);

  if (!cloudEnabled || !user) {
    return (
      <div className="peoplesearch">
        <p className="muted small">
          Iniciá sesión con una cuenta para buscar otros jugadores de la app.
        </p>
      </div>
    );
  }

  const handleImport = (profile: Profile) => {
    onImport(profile);
    toast.push(`${profile.display_name} agregado a tus jugadores.`, 'success');
  };

  const handleFriend = async (profile: Profile) => {
    const key = `friend:${profile.id}`;
    setBusy(key);
    try {
      const rel = relationByUser.get(profile.id);
      let result;
      if (rel && rel.direction === 'incoming' && rel.status === 'pending') {
        result = await respondFriendRequest(rel.id, true);
        if (result.ok) toast.push(`Ahora sos amigo de ${profile.display_name}.`, 'success');
      } else {
        result = await sendFriendRequest(user.id, profile.id);
        if (result.ok) {
          toast.push(
            result.status === 'friend'
              ? `Ahora sos amigo de ${profile.display_name}.`
              : `Solicitud enviada a ${profile.display_name}.`,
            'success',
          );
        }
      }
      if (!result.ok) toast.push(result.reason ?? 'No se pudo enviar la solicitud.', 'error');
      await refreshRelations();
    } finally {
      setBusy(null);
    }
  };

  const renderFriendAction = (profile: Profile) => {
    const rel = relationByUser.get(profile.id);
    const key = `friend:${profile.id}`;
    if (!rel || (rel.status === 'declined' && rel.direction === 'incoming')) {
      return (
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          disabled={busy === key}
          onClick={() => void handleFriend(profile)}
        >
          <UserPlusIcon size={15} /> Agregar
        </button>
      );
    }
    if (rel.direction === 'friend') {
      return (
        <span className="social-badge social-badge--friend">
          <UserCheckIcon size={14} /> Amigo
        </span>
      );
    }
    if (rel.direction === 'incoming') {
      return (
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={busy === key}
          onClick={() => void handleFriend(profile)}
        >
          <CheckIcon size={15} /> Aceptar
        </button>
      );
    }
    return (
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={busy === key || rel.status === 'pending'}
        onClick={() => void handleFriend(profile)}
      >
        <UserPlusIcon size={15} /> {rel.status === 'pending' ? 'Enviada' : 'Reenviar'}
      </button>
    );
  };

  return (
    <div className={compact ? 'peoplesearch peoplesearch--compact' : 'peoplesearch'}>
      <div className="search peoplesearch__search">
        <SearchIcon size={17} />
        <input
          className="search__input"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
          placeholder={placeholder}
          aria-label="Buscar jugadores registrados"
        />
        {loading && <span className="peoplesearch__spinner" aria-label="Buscando" />}
      </div>

      {results.length === 0 ? (
        <p className="muted small peoplesearch__empty">
          {loading ? 'Buscando…' : term ? 'No encontramos jugadores con ese nombre.' : 'Sin jugadores para mostrar.'}
        </p>
      ) : (
        <ul className="peoplesearch__list">
          {results.map((profile) => (
            <li key={profile.id} className="peoplesearch__row">
              <Avatar
                emoji={profile.emoji ?? '🎱'}
                color={profile.color ?? '#2ee6a6'}
                name={profile.display_name}
                size="sm"
              />
              <div className="peoplesearch__meta">
                <strong>{profile.display_name}</strong>
                {profile.nickname && <span className="muted small">@{profile.nickname}</span>}
              </div>
              <div className="peoplesearch__actions">
                {showImport &&
                  (imported.has(profile.id) ? (
                    <span className="social-badge">
                      <CheckIcon size={14} /> Agregado
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => handleImport(profile)}
                    >
                      Importar
                    </button>
                  ))}
                {renderFriendAction(profile)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
