/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Felah Market brand: deep navy ramp. brand-600 = primary buttons/links, brand-700 = hero/header navy.
        brand: { 50: '#eef3fb', 100: '#d9e4f6', 200: '#b3c9ec', 300: '#8aaade', 400: '#5c85c9', 500: '#3664b1', 600: '#19376d', 700: '#0B2447', 800: '#081a33', 900: '#051224' },
        // Page background: cool off-white that keeps the navy theme airy (token name kept for compatibility).
        cream: { DEFAULT: '#f7f9fc', 100: '#eef2f8', 200: '#dde5f0' },
        // Gold accent retained: prices, CTAs and highlights against the navy.
        accent: { DEFAULT: '#d9961a', dark: '#9a6608', light: '#fbefd2' },
        ink: { DEFAULT: '#16213a', soft: '#4a5872' },
      },
      fontFamily: { sans: ['Inter', '"Noto Sans Ethiopic"', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(11,36,71,.07), 0 4px 14px rgba(11,36,71,.07)' },
    },
  },
  plugins: [],
};
