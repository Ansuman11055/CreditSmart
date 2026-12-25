/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.tsx', './{components,pages,src}/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Geist Variable', 'system-ui', 'sans-serif'] },
      // Colour is a risk scale: mint is safe, amber is unclear, coral is default. Everything else is neutral.
      colors: {
        night: { DEFAULT: '#090b0c', panel: '#121517', raised: '#1b2023' },
        text: { DEFAULT: '#f1f5f4', soft: '#a9b3b2', muted: '#828d8d' },
        mint: { DEFAULT: '#4fe0b0', deep: '#22b586' },
        amber: '#f5b453',
        coral: { DEFAULT: '#ff7262', deep: '#f0604f' },
      },
      transitionTimingFunction: { DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    },
  },
};
