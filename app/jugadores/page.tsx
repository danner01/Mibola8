'use client';

import { useMemo, useState } from 'react';
import {
  EditIcon,
  FlameIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { PeopleSearch } from '@/components/PeopleSearch';
import { PlayerForm, type PlayerFormValues } from '@/components/PlayerForm';
import { useToast } from '@/components/Toast';
import { Avatar, EmptyState, PageSkeleton, SectionHead } from '@/components/ui';
import { computeStats } from '@/lib/stats';
import { useStore } from '@/lib/store';
import type { Player } from '@/lib/types';
import { formatDate, playerName } from '@/lib/utils';

export default function PlayersPage() {
  const { db, ready, addPlayer, importProfile, updatePlayer, deletePlayer, loadDemo } = useStore();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const [deleting, setDeleting] = useState<Player | null>(null);

  const stats = useMemo(
    () => computeStats(db.players.map((p) => p.id), db.matches),
    [db.players, db.matches],
  );
  const importedUserIds = db.players.filter((p) => p.userId).map((p) => p.userId as string);

  if (!ready) return <PageSkeleton />;

  const filtered = db.players.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || (p.nickname ?? '').toLowerCase().includes(q);
  });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (player: Player) => {
    setEditing(player);
    setFormOpen(true);
  };

  const handleSubmit = (values: PlayerFormValues) => {
    if (editing) {
      updatePlayer(editing.id, values);
      toast.push(`${values.name} actualizado.`);
    } else {
      addPlayer(values);
      toast.push(`${values.name} se sumó a la mesa.`);
    }
    setFormOpen(false);
    setEditing(null);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const result = deletePlayer(deleting.id);
    if (result.ok) {
      toast.push(`${deleting.name} eliminado.`, 'info');
    } else {
      toast.push(result.reason ?? 'No se pudo eliminar.', 'error');
    }
    setDeleting(null);
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <UsersIcon size={15} /> La banda
          </span>
          <h1 className="page-title">Jugadores</h1>
          <p className="page-sub">Altas, apodos y avatares. Cada jugador lleva su propia historia.</p>
        </div>
        <button type="button" className="btn btn--primary" onClick={openCreate}>
          <PlusIcon size={18} /> Nuevo jugador
        </button>
      </header>

      <details className="inline-panel">
        <summary>Buscar jugadores registrados en la app</summary>
        <p className="muted small">
          Encontrá a otros usuarios de MiBola8 y sumalos a tu plantel sin cargar los datos a mano.
        </p>
        <PeopleSearch onImport={importProfile} importedUserIds={importedUserIds} compact />
      </details>

      {db.players.length > 0 ? (
        <div className="filters">
          <div className="search">
            <SearchIcon size={18} />
            <input
              className="search__input"
              placeholder="Buscar jugador…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar jugador"
            />
          </div>
          <span className="filters__count">
            {db.players.length} {db.players.length === 1 ? 'jugador' : 'jugadores'}
          </span>
        </div>
      ) : null}

      {db.players.length === 0 ? (
        <EmptyState
          icon={<UsersIcon size={30} />}
          title="Todavía no hay jugadores"
          text="Sumá a tus amigos para empezar a registrar partidos y estadísticas."
          action={
            <div className="row row--center row--wrap">
              <button type="button" className="btn btn--primary" onClick={openCreate}>
                <PlusIcon size={18} /> Agregar jugador
              </button>
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => {
                  loadDemo();
                  toast.push('Demo cargada con jugadores y partidos.', 'info');
                }}
              >
                <SparklesIcon size={18} /> Cargar demo
              </button>
            </div>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<SearchIcon size={28} />}
          title="Sin resultados"
          text={`No encontramos jugadores con “${search}”.`}
        />
      ) : (
        <section>
          <SectionHead
            title="Plantel"
            subtitle="Toca el lápiz para editar o la papelera para borrar."
          />
          <div className="playergrid">
            {filtered.map((player, index) => {
              const s = stats[player.id];
              return (
                <article
                  key={player.id}
                  className="playercard card reveal"
                  style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                >
                  <div className="playercard__head">
                    <Avatar player={player} size="lg" />
                    <div className="playercard__id">
                      <h3 className="playercard__name">{playerName(player)}</h3>
                      {player.nickname ? (
                        <span className="playercard__nick">“{player.nickname}”</span>
                      ) : null}
                      <span className="playercard__since">Desde {formatDate(player.createdAt)}</span>
                      {player.userId ? (
                        <span className="chip chip--accent">En la app</span>
                      ) : null}
                    </div>
                    <div className="playercard__actions">
                      <button
                        type="button"
                        className="iconbtn iconbtn--sm"
                        onClick={() => openEdit(player)}
                        aria-label={`Editar ${player.name}`}
                      >
                        <EditIcon size={16} />
                      </button>
                      <button
                        type="button"
                        className="iconbtn iconbtn--sm iconbtn--danger"
                        onClick={() => setDeleting(player)}
                        aria-label={`Eliminar ${player.name}`}
                      >
                        <TrashIcon size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="playercard__rating">
                    <span className="playercard__elo">{s?.rating ?? 1200}</span>
                    <span className="playercard__elo-label">ELO</span>
                  </div>

                  <div className="playercard__stats">
                    <span className="statpill">
                      <strong>{s?.played ?? 0}</strong>PJ
                    </span>
                    <span className="statpill statpill--win">
                      <strong>{s?.wins ?? 0}</strong>V
                    </span>
                    <span className="statpill statpill--loss">
                      <strong>{s?.losses ?? 0}</strong>D
                    </span>
                    <span className="statpill">
                      <strong>{s?.winRate ?? 0}%</strong>Éxito
                    </span>
                  </div>

                  <div className="bar" aria-hidden="true">
                    <span className="bar__fill" style={{ width: `${s?.winRate ?? 0}%` }} />
                  </div>

                  <div className="playercard__split">
                    <span>
                      <strong>{s?.wins1v1 ?? 0}</strong> 1v1
                    </span>
                    <span>
                      <strong>{s?.wins2v2 ?? 0}</strong> 2v2
                    </span>
                    <span className="inline-icon">
                      <FlameIcon size={14} /> {s?.bestStreak ?? 0} racha
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <Modal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Editar jugador' : 'Nuevo jugador'}
      >
        <PlayerForm
          initial={editing ?? undefined}
          submitLabel={editing ? 'Guardar cambios' : 'Crear jugador'}
          onSubmit={handleSubmit}
          onCancel={() => {
            setFormOpen(false);
            setEditing(null);
          }}
        />
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Eliminar jugador"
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
          ¿Seguro que querés eliminar a <strong>{deleting ? playerName(deleting) : ''}</strong>?
        </p>
        <p className="muted-note">
          Solo se puede eliminar si no tiene partidas ni torneos registrados.
        </p>
      </Modal>
    </div>
  );
}
