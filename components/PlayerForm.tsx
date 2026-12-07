'use client';

import { useState, type FormEvent } from 'react';
import type { Player } from '@/lib/types';
import { AVATAR_COLORS, AVATAR_EMOJIS } from '@/lib/types';
import { cx } from '@/lib/utils';
import { Avatar } from './ui';

export interface PlayerFormValues {
  name: string;
  nickname: string;
  emoji: string;
  color: string;
}

export function PlayerForm({
  initial,
  submitLabel = 'Guardar jugador',
  onSubmit,
  onCancel,
}: {
  initial?: Player;
  submitLabel?: string;
  onSubmit: (values: PlayerFormValues) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? AVATAR_EMOJIS[0]);
  const [color, setColor] = useState(initial?.color ?? AVATAR_COLORS[0]);
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Poné un nombre para el jugador.');
      return;
    }
    onSubmit({ name: trimmed, nickname: nickname.trim(), emoji, color });
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="form__preview">
        <Avatar emoji={emoji} color={color} name={name || 'Jugador'} size="lg" />
        <div>
          <div className="form__preview-name">{name.trim() || 'Nuevo jugador'}</div>
          <div className="form__preview-nick">
            {nickname.trim() ? `“${nickname.trim()}”` : 'Sin apodo'}
          </div>
        </div>
      </div>

      <div className="field">
        <label className="field__label" htmlFor="pf-name">
          Nombre
        </label>
        <input
          id="pf-name"
          className="input"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="Ej. Dani"
          maxLength={24}
          autoFocus
        />
      </div>

      <div className="field">
        <label className="field__label" htmlFor="pf-nick">
          Apodo <span className="field__optional">(opcional)</span>
        </label>
        <input
          id="pf-nick"
          className="input"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="Ej. El Tiburón"
          maxLength={24}
        />
      </div>

      <div className="field">
        <span className="field__label">Emoji</span>
        <div className="emojis">
          {AVATAR_EMOJIS.map((option) => (
            <button
              key={option}
              type="button"
              className={cx('emoji', emoji === option && 'is-active')}
              onClick={() => setEmoji(option)}
              aria-pressed={emoji === option}
              aria-label={`Emoji ${option}`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field__label">Color</span>
        <div className="swatches">
          {AVATAR_COLORS.map((option) => (
            <button
              key={option}
              type="button"
              className={cx('swatch', color === option && 'is-active')}
              style={{ background: option }}
              onClick={() => setColor(option)}
              aria-pressed={color === option}
              aria-label={`Color ${option}`}
            />
          ))}
        </div>
      </div>

      {error ? <p className="form__error">{error}</p> : null}

      <div className="form__actions">
        {onCancel ? (
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Cancelar
          </button>
        ) : null}
        <button type="submit" className="btn btn--primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
