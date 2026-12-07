import type { Metadata, Viewport } from 'next';
import { Shell } from '@/components/Shell';
import { RegisterSW } from '@/components/RegisterSW';
import { ToastProvider } from '@/components/Toast';
import { StoreProvider } from '@/lib/store';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'MiBola8 · Tu liga de billar',
    template: '%s · MiBola8',
  },
  description:
    'Registra partidos 1v1 y 2v2, lleva estadísticas, organiza torneos y usa la cámara con asistente AR de tiros.',
  applicationName: 'MiBola8',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'MiBola8',
  },
  icons: {
    icon: [
      { url: '/assets/icon.svg', type: 'image/svg+xml' },
      { url: '/assets/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/assets/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/assets/icon-192.png', sizes: '180x180', type: 'image/png' }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#06110d',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <StoreProvider>
          <ToastProvider>
            <Shell>{children}</Shell>
            <RegisterSW />
          </ToastProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
