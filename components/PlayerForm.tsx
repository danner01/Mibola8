'use client';

import { useRef, useState, type FormEvent } from 'react';
import { AVATAR_IMAGE_OPTIONS, fileToDataUrl } from '@/lib/images';
import type { Player } from '@/lib/types';
import { AVATAR_COLORS, AVATAR_EMOJIS } from '@/lib/types';
import { cx } from '@/lib/utils';
import { Avatar } from './ui';

export interface PlayerFormValues {
  name: string;
  nickname: string;
  emoji: string;
  color: string;
  photo?: string;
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
  const [photo, setPhoto] = useState(initial?.photo ?? '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setError('');
    try {
      setPhoto(await fileToDataUrl(file, AVATAR_IMAGE_OPTIONS));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Poné un nombre para el jugador.');
      return;
    }
    onSubmit({ name: trimmed, nickname: nickname.trim(), emoji, color, photo: photo || undefined });
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="form__preview">
        <Avatar
          emoji={emoji}
          color={color}
          photo={photo || undefined}
          name={name || 'Jugador'}
          size="lg"
        />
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
        <span className="field__label">
          Foto de perfil <span className="field__optional">(opcional)</span>
        </span>
        <div className="photo-upload">
          <Avatar
            emoji={emoji}
            color={color}
            photo={photo || undefined}
            name={name || 'Jugador'}
            size="md"
          />
          <div className="photo-upload__actions">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => fileRef.current?.click()}
              disabled={photoBusy}
            >
              {photoBusy ? 'Procesando…' : photo ? 'Cambiar foto' : 'Subir foto'}
            </button>
            {photo ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setPhoto('')}
              >
                Quitar
              </button>
            ) : null}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="photo-input"
            onChange={(e) => {
              void pickPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        <p className="form__hint">Se recorta y comprime automáticamente para ahorrar espacio.</p>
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
