import type { Config } from 'tailwindcss'

// Palette "chantier" de nuit : ardoise, texte clair, jaune haute visibilité.
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        concrete: '#10161D', // fond
        surface: '#1A232D',  // cartes, champs
        raised: '#253240',   // panneaux mis en avant
        ink: '#F1F4F2',      // texte
        night: '#141B22',    // texte posé sur jaune ou sur clair
        mute: '#A5B1BD',
        line: '#34424F',
        hiviz: '#F5C400',
        plaster: '#86BAF0',
        ok: '#63D093',
        alert: '#FF8F85',
      },
      fontFamily: {
        sans: ['var(--font-archivo)', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config
