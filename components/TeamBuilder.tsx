'use client';

import type { Player } from '@/lib/types';
import { cx, playerName } from '@/lib/utils';
import { CheckIcon } from './Icons';
import { Avatar } from './ui';

export function TeamBuilder({
  label,
  players,
  selectedIds,
  excludeIds,
  max,
  onChange,
}: {
  label: string;
  players: Player[];
  selectedIds: string[];
  excludeIds: string[];
  max: number;
  onChange: (ids: string[]) => void;
}) {
  const toggle = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
      return;
    }
    if (excludeIds.includes(id) || selectedIds.length >= max) return;
    onChange([...selectedIds, id]);
  };

  return (
    <div className="teambuilder">
      <div className="teambuilder__head">
        <span className="teambuilder__label">{label}</span>
        <span className="teambuilder__count">
          {selectedIds.length}/{max}
        </span>
      </div>

      {players.length === 0 ? (
        <p className="muted-note">Crea jugadores para poder armar equipos.</p>
      ) : (
        <div className="picker picker--compact">
          {players.map((player) => {
            const selected = selectedIds.includes(player.id);
            const blocked = !selected && excludeIds.includes(player.id);
            const full = !selected && selectedIds.length >= max;
            return (
              <button
                key={player.id}
                type="button"
                className={cx(
                  'pick',
                  selected && 'is-selected',
                  (blocked || full) && 'is-disabled',
                )}
                onClick={() => toggle(player.id)}
                aria-pressed={selected}
                disabled={blocked || full}
                title={blocked ? 'Ya está en el otro equipo' : playerName(player)}
              >
                <Avatar player={player} size="sm" />
                <span className="pick__name">{playerName(player)}</span>
                {selected ? (
                  <span className="pick__check">
                    <CheckIcon size={13} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
