/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        yt: {
          // The player overlay remains dark regardless of YouTube's page theme.
          base: '#0f0f0f',
          raised: '#212121',
          menu: '#282828',
          inverted: '#0f0f0f',

          text: '#fff',
          textSecondary: 'rgba(255,255,255,0.7)',
          textDisabled: 'rgba(255,255,255,0.3)',

          red: '#f03',

          panel: '#282828',

          border: 'rgba(255,255,255,0.1)',
          borderLight: 'rgba(255,255,255,0.2)',

          hover: 'rgba(255,255,255,0.1)',
          hoverIntense: 'rgba(255,255,255,0.2)',
          touchResponse: '#fff',

          sliderTrack: 'rgba(255,255,255,0.2)',
          sliderThumb: '#fff',

          shadow: 'rgba(0,0,0,0.6)',
          background: 'rgba(0,0,0,0.6)',

          overlayBackground: 'rgba(0,0,0,0.3)',
          overlayButtonSecondary: 'rgba(255,255,255,0.1)',
        }
      },
      fontFamily: {
        sans: ['Roboto', 'Arial', 'sans-serif'],
      },
      fontSize: {
        'xs': '11px',
        'sm': '13px',
      },
    },
  },
  corePlugins: {
    preflight: false, // Essential for Shadow DOM injection to avoid breaking page styles
  },
  plugins: [],
}