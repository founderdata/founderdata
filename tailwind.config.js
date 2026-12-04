/** @type {import('tailwindcss').Config} */

// Theme-aware colors: each one reads an RGB triple from a CSS variable that styles.css sets for light (:root) and
// dark (.dark), so one class such as `bg-white` or `text-stone-500` works in both themes. docs/DESIGN.md lists them.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const ramp = (palette, shades) => Object.fromEntries(shades.map((s) => [s, v(`${palette}-${s}`)]));

export default {
  // The second glob is FounderData Pro's dashboard (docs/PRO.md). It matches nothing in a core checkout.
  content: ['./src/dashboard/**/*.{ts,tsx,html}', './pro/dashboard/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', '"Inter Fallback"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        // One accent word in an onboarding headline (docs/DESIGN.md, Type). Nowhere else.
        serif: ['"Instrument Serif"', '"Iowan Old Style"', 'Georgia', 'serif'],
      },
      // The type scale on top of Tailwind's sizes: display for a page title, stat for a headline number.
      fontSize: {
        // Lighter and tighter than body text, as on founderdata.app: titles and headline numbers carry the calm.
        // A page title: large and light, in the landing's voice. A two-part title sets its second half in .title-mute.
        display: ['34px', { lineHeight: '40px', letterSpacing: '-0.04em', fontWeight: '480' }],
        title: ['17px', { lineHeight: '24px', letterSpacing: '-0.02em', fontWeight: '520' }],
        stat: ['30px', { lineHeight: '36px', letterSpacing: '-0.04em', fontWeight: '500' }],
        micro: ['11px', { lineHeight: '16px', letterSpacing: '-0.005em', fontWeight: '500' }],
        // A heading inside a page (a Settings group, a notice before sign-in) and the one large number of a card (Home's
        // revenue, Live's online count). docs/DESIGN.md, Type.
        h2: ['22px', { lineHeight: '28px', letterSpacing: '-0.03em', fontWeight: '500' }],
        hero: ['48px', { lineHeight: '52px', letterSpacing: '-0.045em', fontWeight: '480' }],
        // The Brief's headline sentence: 28 px on a phone up to 36 px, weight 450, as the site's section titles.
        brief: ['clamp(1.75rem, 1.2rem + 1.2vw, 2.25rem)', { lineHeight: '1.12', letterSpacing: '-0.04em', fontWeight: '450' }],
        // The Get started headline: the landing page's calm large type, 40 px on a phone up to 60 px.
        headline: ['clamp(2.5rem, 1.6rem + 3.2vw, 3.75rem)', { lineHeight: '1.02', letterSpacing: '-0.045em', fontWeight: '460' }],
      },
      borderColor: { DEFAULT: v('border-default') },
      // A panel, a well, a menu and a field or icon tile (docs/DESIGN.md, Space, radius, elevation). Controls are pills.
      borderRadius: { card: '28px', inset: '14px', menu: '16px', field: '12px' },
      // The site's weights: medium 500, semibold 540 (never a heavy bold).
      fontWeight: { semibold: '540', bold: '600' },
      // Text in a series colour takes its darker text shade, so `text-revenue` and `text-visitors` stay AA in both
      // themes while bg-, fill- and stroke- keep the bright series tone.
      textColor: { revenue: v('revenue-text'), visitors: v('visitors-text'), agent: v('agent-text') },
      colors: {
        white: v('white'),
        paper: v('paper'),
        raised: v('raised'),
        surface: v('surface'),
        titleMute: v('title-mute'),
        ink: v('ink'),
        onFill: v('on-fill'),
        visitors: v('visitors'),
        revenue: v('revenue'),
        revenueSoft: v('revenue-soft'),
        revenueText: v('revenue-text'),
        visitorsSoft: v('visitors-soft'),
        visitorsText: v('visitors-text'),
        // Agent-authored content and agent actions (docs/DESIGN.md, Color). `text-agent` reads agent-text, AA on agentSoft.
        agent: v('agent'),
        agentSoft: v('agent-soft'),
        agentText: v('agent-text'),
        brand: { DEFAULT: v('brand'), text: v('brand-text'), navy: v('brand-navy'), soft: v('brand-soft') },
        // The primary pill: ink on the light page, mint in dark (styles.css --btn-*), as on founderdata.app.
        btn: { DEFAULT: v('btn-bg'), hover: v('btn-bg-hover'), fg: v('btn-fg') },
        focus: v('focus'),
        stone: ramp('stone', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        amber: ramp('amber', [50, 100, 200, 500, 600, 700, 800, 900]),
        red: ramp('red', [50, 200, 500, 600, 700, 800]),
        emerald: ramp('emerald', [50, 200, 500, 600, 700]),
        violet: ramp('violet', [50, 100, 200, 500, 600, 700]),
        sky: ramp('sky', [50, 200, 700]),
      },
      boxShadow: { card: 'var(--shadow-card)', raised: 'var(--shadow-raised)', pop: 'var(--shadow-pop)', overlay: 'var(--shadow-overlay)', float: 'var(--shadow-float)', btn: 'var(--shadow-btn)' },
      transitionDuration: { DEFAULT: '160ms', fast: '120ms', base: '180ms', slow: '240ms', slower: '320ms' },
      transitionTimingFunction: { DEFAULT: 'var(--ease-out)', out: 'var(--ease-out)', 'in-out': 'var(--ease-in-out)', spring: 'var(--ease-spring)' },
      animation: {
        rise: 'fd-rise var(--dur-slow) var(--ease-out) both',
        fade: 'fd-fade var(--dur-base) var(--ease-out) both',
        'pop-in': 'fd-pop-in var(--dur-base) var(--ease-out) both',
        'dialog-in': 'fd-dialog-in var(--dur-slower) var(--ease-spring) both',
        spin: 'fd-spin 0.7s linear infinite',
        shake: 'fd-shake var(--dur-slower) var(--ease-out)',
      },
    },
  },
  plugins: [],
};
