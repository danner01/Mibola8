'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HeartIcon, SearchIcon, TrashIcon, UserCheckIcon, UserPlusIcon } from '@/components/Icons';
import { PeopleSearch } from '@/components/PeopleSearch';
import { PlayerForm, type PlayerFormValues } from '@/components/PlayerForm';
import { useToast } from '@/components/Toast';
import { Avatar, PageSkeleton, SectionHead } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  ensureProfile,
  listPartnerIds,
  listRelations,
  removeFriendship,
  respondFriendRequest,
  setPartner,
  updateProfile,
  type Profile,
  type Relation,
} from '@/lib/social';
import { cloudEnabled, supabase } from '@/lib/supabase';
import { useStore } from '@/lib/store';
import { AVATAR_COLORS, AVATAR_EMOJIS } from '@/lib/types';

export default function FriendsPage() {
  const { ready, db, importProfile, updatePlayer, addPair, deletePair } = useStore();
  const { user } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [relations, setRelations] = useState<Relation[]>([]);
  const [partnerIds, setPartnerIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [pairName, setPairName] = useState('');
  const [pairA, setPairA] = useState('');
  const [pairB, setPairB] = useState('');

  const refresh = useCallback(async () => {
    if (!user) {
      setRelations([]);
      setPartnerIds(new Set());
      return;
    }
    try {
      const [rows, partners] = await Promise.all([
        listRelations(user.id),
        listPartnerIds(user.id),
      ]);
      setRelations(rows);
      setPartnerIds(partners);
    } catch {
      /* la UI sigue mostrando lo que ya tenía */
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void ensureProfile(user)
      .then((value) => {
        if (active) setProfile(value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    void refresh();
    return () => {
      active = false;
    };
  }, [user, refresh]);

  useEffect(() => {
    const client = supabase;
    if (!user || !client) return;
    const channel = client
      .channel(`friendships:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
        void refresh();
      })
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [user, refresh]);

  const friends = useMemo(
    () => relations.filter((rel) => rel.direction === 'friend'),
    [relations],
  );
  const incoming = useMemo(
    () => relations.filter((rel) => rel.direction === 'incoming' && rel.status === 'pending'),
    [relations],
  );
  const outgoing = useMemo(
    () => relations.filter((rel) => rel.direction === 'outgoing' && rel.status === 'pending'),
    [relations],
  );

  const importedUserIds = useMemo(
    () => db.players.filter((p) => p.userId).map((p) => p.userId as string),
    [db.players],
  );
  const importedSet = useMemo(() => new Set(importedUserIds), [importedUserIds]);
  const playerById = useMemo(
    () => new Map(db.players.map((player) => [player.id, player])),
    [db.players],
  );

  if (!ready) return <PageSkeleton />;

  const handleProfileSave = async (values: PlayerFormValues) => {
    if (!user) return;
    const ownPlayer = db.players.find((player) => player.userId === user.id);
    if (ownPlayer) {
      updatePlayer(ownPlayer.id, {
        name: values.name,
        nickname: values.nickname,
        emoji: values.emoji,
        color: values.color,
        photo: values.photo,
      });
    }
    setBusy('profile');
    const result = await updateProfile(user.id, {
      display_name: values.name,
      nickname: values.nickname,
      emoji: values.emoji,
      color: values.color,
    });
    setBusy(null);
    if (result.ok) {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              display_name: values.name,
              nickname: values.nickname || null,
              emoji: values.emoji,
              color: values.color,
            }
          : prev,
      );
      toast.push('Perfil actualizado.', 'success');
    } else {
      toast.push(result.reason ?? 'No se pudo guardar el perfil.', 'error');
    }
  };

  const handleRespond = async (rel: Relation, accept: boolean) => {
    setBusy(`resp:${rel.id}`);
    const result = await respondFriendRequest(rel.id, accept);
    setBusy(null);
    if (result.ok) {
      toast.push(accept ? 'Solicitud aceptada.' : 'Solicitud rechazada.', 'success');
      await refresh();
    } else {
      toast.push(result.reason ?? 'No se pudo responder.', 'error');
    }
  };

  const handleRemove = async (rel: Relation) => {
    setBusy(`remove:${rel.id}`);
    const result = await removeFriendship(rel.id);
    setBusy(null);
    if (result.ok) {
      toast.push('Amistad eliminada.', 'info');
      await refresh();
    } else {
      toast.push(result.reason ?? 'No se pudo eliminar.', 'error');
    }
  };

  const handlePartner = async (rel: Relation) => {
    if (!user) return;
    const next = !partnerIds.has(rel.otherId);
    setBusy(`partner:${rel.otherId}`);
    const result = await setPartner(user.id, rel.otherId, next);
    setBusy(null);
    if (result.ok) {
      setPartnerIds((prev) => {
        const copy = new Set(prev);
        if (next) copy.add(rel.otherId);
        else copy.delete(rel.otherId);
        return copy;
      });
      toast.push(next ? 'Marcado como pareja frecuente.' : 'Pareja quitada.', 'info');
    } else {
      toast.push(result.reason ?? 'No se pudo actualizar la pareja.', 'error');
    }
  };

  const handleImport = (target: Profile) => {
    importProfile(target);
    toast.push(`${target.display_name} agregado a tus jugadores.`, 'success');
  };

  const createPair = () => {
    if (!pairA || !pairB || pairA === pairB) {
      toast.push('Elegí dos jugadores distintos.', 'error');
      return;
    }
    const pair = addPair({ name: pairName, playerIds: [pairA, pairB] });
    if (!pair) {
      toast.push('No se pudo crear la pareja.', 'error');
      return;
    }
    setPairName('');
    setPairA('');
    setPairB('');
    toast.push('Pareja guardada.', 'success');
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <UserPlusIcon size={15} /> La comunidad
          </span>
          <h1 className="page-title">Amigos</h1>
          <p className="page-sub">
            Encontrá jugadores registrados, sumalos a tu plantel y armá parejas para jugar más
            seguido.
          </p>
        </div>
      </header>

      {!cloudEnabled || !user ? (
        <section className="card card--pad">
          <SectionHead title="Necesitás una cuenta" />
          <p className="muted-note">
            Iniciá sesión con una cuenta de la nube para buscar otros jugadores de MiBola8,
            agregarlos como amigos y compartir parejas. Sin cuenta, la app sigue funcionando de
            forma 100% local.
          </p>
        </section>
      ) : (
        <>
          <div className="social-grid">
            <section className="card card--pad">
              <SectionHead
                title="Tu perfil público"
                subtitle="Así te ven los demás jugadores en la búsqueda."
              />
              {loading ? (
                <p className="muted small">Cargando perfil…</p>
              ) : profile ? (
                <PlayerForm
                  key={profile.id}
                  initial={{
                    id: profile.id,
                    name: profile.display_name,
                    nickname: profile.nickname ?? '',
                    emoji: profile.emoji ?? AVATAR_EMOJIS[0],
                    color: profile.color ?? AVATAR_COLORS[0],
                    photo: db.players.find((player) => player.userId === user?.id)?.photo,
                    createdAt: 0,
                  }}
                  submitLabel={busy === 'profile' ? 'Guardando…' : 'Guardar perfil'}
                  onSubmit={(values) => void handleProfileSave(values)}
                />
              ) : (
                <p className="muted small">No se pudo cargar tu perfil.</p>
              )}
            </section>

            <section className="card card--pad">
              <SectionHead
                title="Buscar jugadores"
                subtitle="Buscá por nombre o apodo e importalos a tus jugadores."
              />
              <PeopleSearch
                onImport={importProfile}
                importedUserIds={importedUserIds}
                placeholder="Nombre o apodo…"
              />
            </section>
          </div>

          {incoming.length > 0 ? (
            <section className="card card--pad">
              <SectionHead
                title="Solicitudes recibidas"
                subtitle="Aceptá para sumar amigos a tu mesa."
              />
              <ul className="social-list">
                {incoming.map((rel) => (
                  <li key={rel.id} className="social-row">
                    <Avatar
                      emoji={rel.profile?.emoji ?? '🎱'}
                      color={rel.profile?.color ?? '#2ee6a6'}
                      name={rel.profile?.display_name ?? 'Jugador'}
                      size="sm"
                    />
                    <div className="social-row__meta">
                      <strong>{rel.profile?.display_name ?? 'Jugador'}</strong>
                      {rel.profile?.nickname && (
                        <span className="muted small">@{rel.profile.nickname}</span>
                      )}
                    </div>
                    <div className="social-row__actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={busy === `resp:${rel.id}`}
                        onClick={() => void handleRespond(rel, true)}
                      >
                        <UserCheckIcon size={15} /> Aceptar
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy === `resp:${rel.id}`}
                        onClick={() => void handleRespond(rel, false)}
                      >
                        Rechazar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="card card--pad">
            <SectionHead
              title="Tus amigos"
              subtitle="Importalos a tus jugadores, marcalos como pareja o quitá la amistad."
            />
            {friends.length === 0 ? (
              <p className="muted small">
                Todavía no tenés amigos. Buscá jugadores arriba y enviá una solicitud.
              </p>
            ) : (
              <div className="friendgrid">
                {friends.map((rel) => {
                  const target = rel.profile;
                  const imported = importedSet.has(rel.otherId);
                  const isPartner = partnerIds.has(rel.otherId);
                  return (
                    <article key={rel.id} className="friendcard">
                      <div className="friendcard__head">
                        <Avatar
                          emoji={target?.emoji ?? '🎱'}
                          color={target?.color ?? '#2ee6a6'}
                          name={target?.display_name ?? 'Jugador'}
                          size="md"
                        />
                        <div className="friendcard__id">
                          <strong>{target?.display_name ?? 'Jugador'}</strong>
                          {target?.nickname ? (
                            <span className="muted small">@{target.nickname}</span>
                          ) : null}
                        </div>
                        {isPartner ? (
                          <span className="social-badge social-badge--partner">
                            <HeartIcon size={13} /> Pareja
                          </span>
                        ) : null}
                      </div>
                      <div className="friendcard__actions">
                        {imported ? (
                          <span className="social-badge">
                            <UserCheckIcon size={14} /> En jugadores
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--soft btn--sm"
                            onClick={() => target && handleImport(target)}
                          >
                            <UserPlusIcon size={15} /> Importar
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={busy === `partner:${rel.otherId}`}
                          onClick={() => void handlePartner(rel)}
                        >
                          <HeartIcon size={15} /> {isPartner ? 'Quitar pareja' : 'Pareja'}
                        </button>
                        <button
                          type="button"
                          className="iconbtn iconbtn--sm iconbtn--danger"
                          aria-label={`Quitar amistad con ${target?.display_name ?? 'jugador'}`}
                          disabled={busy === `remove:${rel.id}`}
                          onClick={() => void handleRemove(rel)}
                        >
                          <TrashIcon size={16} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {outgoing.length > 0 ? (
              <div className="social-outgoing">
                <span className="muted small">Solicitudes enviadas:</span>
                {outgoing.map((rel) => (
                  <span key={rel.id} className="chip chip--muted">
                    {rel.profile?.display_name ?? 'Jugador'}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <section className="card card--pad">
            <SectionHead
              title="Parejas guardadas"
              subtitle="Seleccioná dos jugadores para tenerlos a mano al cargar un 2 vs 2."
            />
            {db.pairs.length === 0 ? (
              <p className="muted small">Todavía no guardaste parejas.</p>
            ) : (
              <ul className="social-list">
                {db.pairs.map((pair) => {
                  const first = playerById.get(pair.playerIds[0]);
                  const second = playerById.get(pair.playerIds[1]);
                  if (!first || !second) return null;
                  return (
                    <li key={pair.id} className="social-row">
                      <span className="pair-avatars">
                        <Avatar player={first} size="sm" />
                        <Avatar player={second} size="sm" />
                      </span>
                      <div className="social-row__meta">
                        <strong>{pair.name || `${first.name} + ${second.name}`}</strong>
                        <span className="muted small">
                          {first.name}
                          {first.nickname ? ` “${first.nickname}”` : ''} + {second.name}
                          {second.nickname ? ` “${second.nickname}”` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="iconbtn iconbtn--sm iconbtn--danger"
                        aria-label="Eliminar pareja"
                        onClick={() => deletePair(pair.id)}
                      >
                        <TrashIcon size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {db.players.length >= 2 ? (
              <div className="pairform">
                <div className="field">
                  <label className="field__label" htmlFor="pair-name">
                    Nombre (opcional)
                  </label>
                  <input
                    id="pair-name"
                    className="input"
                    value={pairName}
                    onChange={(event) => setPairName(event.target.value)}
                    placeholder="Ej. Los Tiburones"
                    maxLength={30}
                  />
                </div>
                <div className="pairform__players">
                  <div className="field">
                    <label className="field__label" htmlFor="pair-a">
                      Jugador 1
                    </label>
                    <select
                      id="pair-a"
                      className="input"
                      value={pairA}
                      onChange={(event) => setPairA(event.target.value)}
                    >
                      <option value="">Elegir…</option>
                      {db.players.map((player) => (
                        <option key={player.id} value={player.id}>
                          {player.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor="pair-b">
                      Jugador 2
                    </label>
                    <select
                      id="pair-b"
                      className="input"
                      value={pairB}
                      onChange={(event) => setPairB(event.target.value)}
                    >
                      <option value="">Elegir…</option>
                      {db.players.map((player) => (
                        <option key={player.id} value={player.id}>
                          {player.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="row row--end">
                  <button type="button" className="btn btn--primary" onClick={createPair}>
                    <HeartIcon size={17} /> Guardar pareja
                  </button>
                </div>
              </div>
            ) : (
              <p className="muted-note">
                <SearchIcon size={14} /> Necesitás al menos dos jugadores para armar una pareja.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
