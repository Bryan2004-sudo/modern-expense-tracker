import type { Config } from 'tailwindcss';
const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      boxShadow: {
        card: '0 14px 36px -22px rgba(15, 23, 42, 0.28)',
      },
      colors: {
        brand: {
          50: '#eefbf4',
          100: '#d7f5e4',
          200: '#b2eacb',
          300: '#80d8ab',
          400: '#4abe87',
          500: '#279f6b',
          600: '#197f56',
          700: '#166646',
          800: '#155139',
          900: '#124331',
        },
      },
    },
  },
  plugins: [],
};
export default config;
