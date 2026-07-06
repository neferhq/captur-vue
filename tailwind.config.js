/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,ts}'],
  theme: {
    extend: {
      colors: {
        navy: '#0B1F3A',
        emerald: { DEFAULT: '#0D9488', bright: '#10B981' },
        ocean: { DEFAULT: '#0284C7', light: '#38BDF8' },
        mist: '#F2F8F7'
      },
      fontFamily: {
        display: ['"Instrument Serif"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
}
