'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { cx } from '@/lib/utils';
import {
  BracketIcon,
  CameraIcon,
  ChartIcon,
  DownloadIcon,
  HistoryIcon,
  HomeIcon,
  PlusIcon,
  SlidersIcon,
  TrophyIcon,
  UserPlusIcon,
  UsersIcon,
} from './Icons';

interface NavItem {
  href: string;
  label: string;
  short: string;
  Icon: (props: { size?: number }) => ReactNode;
}

const SIDEBAR_NAV: NavItem[] = [
  { href: '/', label: 'Inicio', short: 'Inicio', Icon: HomeIcon },
  { href: '/partida', label: 'Nueva partida', short: 'Partida', Icon: PlusIcon },
  { href: '/ranking', label: 'Ranking', short: 'Ranking', Icon: TrophyIcon },
  { href: '/estadisticas', label: 'Estadísticas', short: 'Stats', Icon: ChartIcon },
  { href: '/torneos', label: 'Torneos', short: 'Torneos', Icon: BracketIcon },
  { href: '/jugadores', label: 'Jugadores', short: 'Jugadores', Icon: UsersIcon },
  { href: '/amigos', label: 'Amigos', short: 'Amigos', Icon: UserPlusIcon },
  { href: '/historial', label: 'Historial', short: 'Historial', Icon: HistoryIcon },
  { href: '/ar', label: 'Cámara AR', short: 'AR', Icon: CameraIcon },
  { href: '/ajustes', label: 'Ajustes', short: 'Ajustes', Icon: SlidersIcon },
];

const MOBILE_NAV: NavItem[] = [
  { href: '/', label: 'Inicio', short: 'Inicio', Icon: HomeIcon },
  { href: '/ranking', label: 'Ranking', short: 'Ranking', Icon: TrophyIcon },
  { href: '/partida', label: 'Nueva partida', short: 'Partida', Icon: PlusIcon },
  { href: '/torneos', label: 'Torneos', short: 'Torneos', Icon: BracketIcon },
  { href: '/amigos', label: 'Amigos', short: 'Amigos', Icon: UserPlusIcon },
  { href: '/ar', label: 'Cámara AR', short: 'AR', Icon: CameraIcon },
];

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="MiBola8, ir al inicio">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand__logo" src="/assets/icon.svg" alt="" width={46} height={46} />
          <span className="brand__text">
            <span className="brand__name">MiBola8</span>
            <span className="brand__tag">tu liga de billar</span>
          </span>
        </Link>

        <nav className="nav" aria-label="Navegación principal">
          {SIDEBAR_NAV.map((item) => {
            const Icon = item.Icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx('nav__link', active && 'is-active')}
                aria-current={active ? 'page' : undefined}
              >
                <span className="nav__icon">
                  <Icon size={20} />
                </span>
                <span className="nav__label">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          {installPrompt ? (
            <button type="button" className="btn btn--soft btn--block" onClick={install}>
              <DownloadIcon size={18} />
              Instalar app
            </button>
          ) : null}
          <p className="sidebar__note">
            <span className="dot dot--live" /> Datos guardados en este dispositivo
          </p>
          <p className="sidebar__version">MiBola8 · v0.1</p>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link href="/" className="brand brand--compact" aria-label="MiBola8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="brand__logo" src="/assets/icon.svg" alt="" width={36} height={36} />
            <span className="brand__name">MiBola8</span>
          </Link>
          <div className="topbar__actions">
            <Link href="/jugadores" className="iconbtn" aria-label="Jugadores">
              <UsersIcon size={20} />
            </Link>
            <Link href="/estadisticas" className="iconbtn" aria-label="Estadísticas">
              <ChartIcon size={20} />
            </Link>
            <Link href="/amigos" className="iconbtn" aria-label="Amigos">
              <UserPlusIcon size={20} />
            </Link>
            <Link href="/historial" className="iconbtn" aria-label="Historial">
              <HistoryIcon size={20} />
            </Link>
            <Link href="/ajustes" className="iconbtn" aria-label="Ajustes">
              <SlidersIcon size={20} />
            </Link>
            {installPrompt ? (
              <button type="button" className="iconbtn" aria-label="Instalar app" onClick={install}>
                <DownloadIcon size={20} />
              </button>
            ) : null}
          </div>
        </header>

        <main id="main" className="page">
          <div key={pathname} className="page-anim">
            {children}
          </div>
        </main>
      </div>

      <nav className="bottomnav" aria-label="Navegación rápida">
        {MOBILE_NAV.map((item) => {
          const Icon = item.Icon;
          const active = isActive(pathname, item.href);
          const fab = item.href === '/partida';
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cx(
                'bottomnav__item',
                active && 'is-active',
                fab && 'bottomnav__item--fab',
              )}
              aria-current={active ? 'page' : undefined}
            >
              <span className="bottomnav__icon">
                <Icon size={fab ? 26 : 21} />
              </span>
              <span className="bottomnav__label">{item.short}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
