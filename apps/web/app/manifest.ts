import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'KRIKBUZZ LIVE',
    short_name: 'Krikbuzz',
    description: 'Every Ball. Every Moment. Every Fan. Real-time AI-powered cricket platform.',
    start_url: '/live',
    display: 'standalone',
    background_color: '#0A0A0A',
    theme_color: '#FDE047',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
