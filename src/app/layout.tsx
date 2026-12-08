import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import localFont from 'next/font/local';
import { RegisterSW } from '@/components/pwa/RegisterSW';
import './globals.css';

const inter = localFont({
  src: '../../public/fonts/Inter-variable.ttf',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
});

const display = localFont({
  src: '../../public/fonts/CormorantGaramond-variable.ttf',
  weight: '500 700',
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  // Private/auth routes inherit this. The public site layout opts in per page.
  robots: { index: false, follow: false },
  title: {
    default: 'Krekelberg Nautic — Jachtwerf in Roermond',
    template: '%s · Krekelberg Nautic',
  },
  description:
    'Jachtwerf, stalling en jachtmakelaar in Roermond. Kranen, afspuiten, winterstalling en verkoop van uw boot.',
  applicationName: 'Krekelberg Nautic',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/icons/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Krekelberg',
    statusBarStyle: 'black-translucent',
  },
};

export const viewport: Viewport = {
  themeColor: '#0f1b2a',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = (await headers()).get('x-locale');
  const lang = locale === 'en' || locale === 'de' || locale === 'fr' ? locale : 'nl';

  return (
    <html lang={lang} className={`${inter.variable} ${display.variable}`}>
      <body className="min-h-screen bg-sand-50 font-sans text-navy-900 antialiased">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
