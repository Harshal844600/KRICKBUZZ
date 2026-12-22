import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        cyber: {
          DEFAULT: '#FDE047',
          bright: '#FEF08A',
          deep: '#EAB308',
        },
        onyx: {
          DEFAULT: '#0A0A0A',
          charcoal: '#171717',
          gray: '#262626',
          muted: '#A3A3A3',
        },
        status: {
          success: '#22C55E',
          error: '#EF4444',
          warning: '#F59E0B',
          info: '#60A5FA',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        glass: '32px',
        asymmetric: '48px 16px 48px 16px',
      },
      boxShadow: {
        glass: '0 24px 64px -16px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255,255,255,0.18)',
        cyber: '0 16px 48px -8px rgba(253, 224, 71, 0.35)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseLive: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(1.18)' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'pulse-live': 'pulseLive 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
