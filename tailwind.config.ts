import type { Config } from 'tailwindcss'

const config: Config = {
  // El modo oscuro solo lo usa el panel del consultorio (clase "dark" en su contenedor)
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#fdf2f8',
          100: '#fce7f3',
          500: '#ec4899',
          600: '#db2777',
          700: '#be185d',
        },
        // Morado de la marca (#6A4C93)
        brand: {
          50: '#F6F2FB',
          100: '#ECE4F6',
          200: '#D8C9EC',
          300: '#BBA1DC',
          400: '#9B7BC8',
          500: '#7E5CAD',
          600: '#6A4C93',
          700: '#583C7E',
          800: '#46306A',
          900: '#2F2047',
        },
        // Verde azulado de la marca (#2A9D8F)
        sea: {
          50: '#EEF8F6',
          100: '#D3EEEA',
          200: '#A7DDD5',
          300: '#6FC5B9',
          400: '#3DB5A6',
          500: '#2A9D8F',
          600: '#218075',
          700: '#1C665E',
          800: '#18524C',
          900: '#123D39',
        },
        // Rosa de la marca (#F48FB1)
        blush: {
          50: '#FDF2F6',
          100: '#FCE4EE',
          300: '#F7B3CD',
          400: '#F48FB1',
          500: '#E86A97',
          600: '#CF4E7E',
        },
      },
    },
  },
  plugins: [],
}
export default config
