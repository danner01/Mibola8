'use client';

import Link from 'next/link';
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import type { Player } from '@/lib/types';
import { clamp, cx } from '@/lib/utils';
import { MinusIcon, PlusIcon } from './Icons';

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export function Avatar({
  player,
  emoji,
  color,
  name,
  photo,
  size = 'md',
  className,
}: {
  player?: Player;
  emoji?: string;
  color?: string;
  name?: string;
  photo?: string;
  size?: AvatarSize;
  className?: string;
}) {
  const finalEmoji = emoji ?? player?.emoji ?? '🎱';
  const finalColor = color ?? player?.color ?? '#2ee6a6';
  const finalPhoto = photo ?? player?.photo;
  const label = name ?? player?.name ?? 'Jugador';
  return (
    <span
      className={cx('avatar', `avatar--${size}`, className)}
      role="img"
      aria-label={label}
      style={
        {
          background: `radial-gradient(circle at 32% 26%, ${finalColor}, ${finalColor} 58%, rgba(0,0,0,0.38))`,
          borderColor: `${finalColor}55`,
          boxShadow: `0 0 0 1px ${finalColor}33, 0 10px 24px -12px ${finalColor}aa`,
        } as CSSProperties
      }
    >
      {finalPhoto ? (
        <img className="avatar__photo" src={finalPhoto} alt="" loading="lazy" />
      ) : (
        <span className="avatar__emoji">{finalEmoji}</span>
      )}
    </span>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  className?: string;
}) {
  return (
    <div className={cx('segmented', className)} role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={cx('segmented__btn', value === option.value && 'is-active')}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  ariaLabel = 'Puntaje',
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  ariaLabel?: string;
}) {
  const set = (v: number) => onChange(clamp(Math.round(v), min, max));
  return (
    <div className="stepper">
      <button
        type="button"
        className="stepper__btn"
        aria-label={`Restar ${ariaLabel}`}
        onClick={() => set(value - 1)}
      >
        <MinusIcon size={18} />
      </button>
      <input
        className="stepper__value"
        type="number"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={value}
        min={min}
        max={max}
        onChange={(e) => set(Number(e.target.value) || 0)}
      />
      <button
        type="button"
        className="stepper__btn"
        aria-label={`Sumar ${ariaLabel}`}
        onClick={() => set(value + 1)}
      >
        <PlusIcon size={18} />
      </button>
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  accent,
  delay = 0,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  hint?: string;
  accent?: string;
  delay?: number;
}) {
  return (
    <div
      className="card stat reveal"
      style={{ animationDelay: `${delay}ms`, ['--accent' as string]: accent } as CSSProperties}
    >
      {icon ? <div className="stat__icon">{icon}</div> : null}
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
      {hint ? <div className="stat__hint">{hint}</div> : null}
    </div>
  );
}

export function SectionHead({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('section-head', className)}>
      <div>
        <h2 className="section-head__title">{title}</h2>
        {subtitle ? <p className="section-head__sub">{subtitle}</p> : null}
      </div>
      {action ? <div className="section-head__action">{action}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty card">
      <div className="empty__art">{icon ?? '🎱'}</div>
      <h3 className="empty__title">{title}</h3>
      {text ? <p className="empty__text">{text}</p> : null}
      {action ? <div className="empty__actions">{action}</div> : null}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page-skeleton" aria-hidden="true">
      <div className="skel skel--title" />
      <div className="skel skel--hero" />
      <div className="skel-grid">
        <div className="skel skel--card" />
        <div className="skel skel--card" />
        <div className="skel skel--card" />
        <div className="skel skel--card" />
      </div>
    </div>
  );
}

const CONFETTI_COLORS = ['#2ee6a6', '#f5c451', '#5aa9ff', '#ff7ab6', '#b98bff', '#ff8a5c'];

export function Confetti({ count = 90 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 2.4,
        duration: 2.6 + Math.random() * 2.2,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotate: Math.random() * 360,
        size: 6 + Math.random() * 7,
        drift: (Math.random() - 0.5) * 120,
      })),
    [count],
  );

  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((piece, i) => (
        <span
          key={i}
          className="confetti__piece"
          style={
            {
              left: `${piece.left}%`,
              width: piece.size,
              height: piece.size * 0.45,
              background: piece.color,
              animationDelay: `${piece.delay}s`,
              animationDuration: `${piece.duration}s`,
              '--drift': `${piece.drift}px`,
              '--rot': `${piece.rotate}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function FormLinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="btn btn--primary">
      {children}
    </Link>
  );
}
