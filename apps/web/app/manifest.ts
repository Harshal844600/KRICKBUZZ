import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'KRIKBUZZ LIVE',
    short_name: 'Krikbuzz',
    description: 'Every Ball. Every Moment. Every Fan. Real-time AI-powered cricket platform.',
    start_url: '/live',
    scope: '/',
    display: 'standalone',
    background_color: '#0A0A0A',
    theme_color: '#FDE047',
    orientation: 'portrait-primary',
    categories: ['sports', 'entertainment'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Live Arena',
        short_name: 'Live',
        description: 'Open ball-by-ball live match centre',
        url: '/live',
      },
      {
        name: 'Live Chat',
        short_name: 'Chat',
        description: 'Join AI-moderated fan arena chat',
        url: '/chat',
      },
      {
        name: 'Super Over Arcade',
        short_name: 'Play',
        description: 'Play 6-ball cricket timing game',
        url: '/play',
      },
      {
        name: 'Ask the Match AI',
        short_name: 'Ask AI',
        description: 'Ask grounded live match questions',
        url: '/ask',
      },
    ],
  };
}
