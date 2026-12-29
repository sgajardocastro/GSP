/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./public/index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(240 5.9% 90%)',
        background: 'hsl(0 0% 100%)',
        foreground: 'hsl(240 10% 3.9%)',
        primary: {
          DEFAULT: 'hsl(240 5.9% 10%)',
          foreground: 'hsl(0 0% 98%)',
        },
        card: 'hsl(0 0% 100%)',
        muted: {
          DEFAULT: 'hsl(240 4.8% 95.9%)',
          foreground: 'hsl(240 3.8% 46.1%)',
        },
        destructive: {
          DEFAULT: 'hsl(0 84.2% 60.2%)',
          foreground: 'hsl(0 0% 98%)',
        },
        gsp: {
          navy: '#161E70',
          navySoft: '#EEF1FA',
          navyText: '#020963',
          orange: '#E8681A',
          orangeSoft: '#FFEDE6',
          surface: '#F4F6FA',
          ink: '#0B1C30',
          muted: '#464651',
          border: '#CBD5E1',
          success: '#006E2D',
          successSoft: '#DCFCE7',
          warning: '#904D00',
          warningSoft: '#FEF3C7',
          info: '#0053DB',
          infoSoft: '#DBEAFE'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
