import type { Config } from 'tailwindcss';
// Tailwind v3 loads this TS config via jiti, so importing the shared token
// module works at build time. This is what wires the design tokens into every
// utility class (bg-navy, text-gold, rounded-md, etc.).
import { color, font, radius, motion, shape } from './src/config/tokens';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      gap: { line: '2px' }, // the ink between two cells of one frame
      colors: {
        navy: color.navy,
        steel: color.steel,
        ink: color.ink,
        teal: color.teal,
        gold: color.gold,
        'gold-light': color.goldLight,
        crimson: color.crimson,
        white: color.white,
        'off-white': color.offWhite,
        slate: color.slate,
        'code-blue': color.codeBlue,
        'code-dark': color.codeDark,
        // paper or bar, by the ground it stands on (config/cssVars)
        th: Object.fromEntries(
          ['page','panel','header','ink','muted','hair','line','action','actionText','onAction','good','war','info','chipGoodBg','chipGoodText','chipInfoBg','chipInfoText','chipWarBg','chipWarText','chipNeutralBg','chipNeutralText'].flatMap((k) => { const kebab = k.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(), v = `var(--th-${kebab})`; return [[k, v], [kebab, v]]; }),
        ),
        // semantic severity
        info: color.info,
        warning: color.warning,
        high: color.high,
        critical: color.critical,
        ally: color.ally,
        enemy: color.enemy,
      },
      fontFamily: { sans: [font.sans], mono: [font.sans], title: [font.title] },
      borderRadius: { th: 'var(--th-radius)', 'th-chip': 'var(--th-chip-radius)', card: 'var(--th-card-radius)', full: radius.full },
      boxShadow: {
        'th-panel': 'var(--th-shadow-panel)',
        'th-card': 'var(--th-shadow-card)',
        'th-btn': 'var(--th-shadow-btn)',
      },
      transitionDuration: { th: 'var(--th-dur)' },
      borderWidth: { th: shape.outline },
      fontSize: {
        'th-micro': shape.text.micro,
        'th-label': shape.text.label,
        'th-row': shape.text.row,
        'th-title': shape.text.title,
        'th-screen': shape.text.screen,
        'th-display': shape.text.display,
      },
      transitionTimingFunction: {
        'expo-out': `cubic-bezier(${motion.ease.out.join(',')})`,
      },
    },
  },
  plugins: [],
};

export default config;
