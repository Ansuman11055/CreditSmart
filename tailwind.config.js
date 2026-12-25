/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.tsx', './{components,pages,src}/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Archivo Variable', 'system-ui', 'sans-serif'],
      },
      // Ledger paper, ink, and red ink. Red only ever means default or a push towards it.
      colors: {
        paper: { DEFAULT: '#edf0e8', raised: '#f8f9f4', deep: '#dfe4d9' },
        ink: { DEFAULT: '#16241d', soft: '#45544b', muted: '#5b6a61' },
        debt: { DEFAULT: '#c4301c', pale: '#e3a598' },
        safe: '#0b7d60',
      },
      transitionTimingFunction: { DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    },
  },
};
