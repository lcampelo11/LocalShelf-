export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: {
      navy: { deep: 'var(--navy-deep)' }, surface: 'var(--surface)', 'surface-high': 'var(--surface-high)',
      silver: 'var(--silver)', 'silver-bright': 'var(--silver-bright)', 'silver-muted': 'var(--silver-muted)', 'on-silver': '#0A1327',
      crimson: '#B91C1C', ok: '#10B981', warn: '#B91C1C', crit: '#EF4444', ink: 'var(--ink)'
    },
    fontFamily: { display: ['"Wix Madefor Display"','sans-serif'], body: ['"Instrument Sans"','sans-serif'], mono: ['"Source Code Pro"','monospace'] }
  } }, plugins: []
}
