/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Outfit', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'Monaco', 'Courier New', 'monospace'],
      },
      colors: {
        canvas: {
          DEFAULT: '#0a0e17',
          subtle: '#0d1322',
        },
        surface: {
          DEFAULT: '#111827',
          elevated: '#172237',
          hover: '#1c2842',
        },
        brand: {
          DEFAULT: '#0284c7',
          hover: '#0369a1',
          light: '#38bdf8',
          subtle: 'rgba(2, 132, 199, 0.12)',
        },
      },
      borderColor: {
        subtle: 'rgba(255, 255, 255, 0.08)',
        strong: 'rgba(255, 255, 255, 0.15)',
      },
    },
  },
  plugins: [],
};
