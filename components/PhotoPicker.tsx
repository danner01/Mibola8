'use client';

import { useRef, useState } from 'react';
import { MATCH_IMAGE_OPTIONS, fileToDataUrl, type CompressImageOptions } from '@/lib/images';
import { CameraIcon, XIcon } from './Icons';

export function PhotoPicker({
  value,
  onChange,
  label = 'Subir foto',
  hint = 'JPG o PNG. Se comprime automáticamente.',
  options = MATCH_IMAGE_OPTIONS,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  hint?: string;
  options?: CompressImageOptions;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await fileToDataUrl(file, options));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="photopicker">
      {value ? (
        <div className="photopicker__preview">
          <img src={value} alt="" />
          <button
            type="button"
            className="photopicker__remove"
            onClick={() => onChange('')}
            aria-label="Quitar foto"
          >
            <XIcon size={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="photopicker__empty"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
        >
          <CameraIcon size={22} />
          <span>{busy ? 'Procesando…' : label}</span>
          <small>{hint}</small>
        </button>
      )}

      {value ? (
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
        >
          {busy ? 'Procesando…' : 'Cambiar foto'}
        </button>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="photo-input"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {error ? <p className="form__error">{error}</p> : null}
    </div>
  );
}
