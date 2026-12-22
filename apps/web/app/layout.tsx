import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';
import { Navbar } from '@/components/layout/navbar';
import { MatchdayTicker } from '@/components/layout/matchday-ticker';
import { Footer } from '@/components/layout/footer';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KRIKBUZZ LIVE — Every Ball. Every Moment. Every Fan.',
  description:
    'Next-generation AI-powered real-time cricket match centre with live WebSocket scoring, over predictions, fan chat, and grounded Ask the Match intelligence.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Krikbuzz Live',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#FDE047',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="stadium-floodlight min-h-screen bg-[#0A0A0A] font-sans text-white antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#FDE047] focus:px-5 focus:py-2.5 focus:text-xs focus:font-black focus:uppercase focus:tracking-wider focus:text-[#0A0A0A]"
        >
          Skip to main content
        </a>
        <Providers>
          <MatchdayTicker />
          <Navbar />
          <main id="main-content" className="min-h-screen">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
