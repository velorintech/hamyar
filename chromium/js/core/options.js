// Hamyar: selectable option catalogs (single source of truth for settings)

export const THEMES = [
  { id: 'system', labelKey: 'theme.system', dark: false, adaptive: true, preview: 'linear-gradient(135deg,#0a0f22 0%,#2b4bd0 48%,#eef2fb 52%,#f3eef8 100%)' },
  { id: 'night', labelKey: 'theme.night', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,#2e62ff,transparent 60%),linear-gradient(165deg,#04050b,#0a0f22 50%,#08101f)' },
  { id: 'paper', labelKey: 'theme.paper', dark: false, preview: 'radial-gradient(120% 90% at 80% 0%,#a9c6ff,transparent 60%),radial-gradient(90% 80% at 0% 100%,#ffd0b0,transparent 60%),linear-gradient(160deg,#eef2fb,#f3eef8 50%,#edf6f2)' },
  { id: 'galaxy', labelKey: 'theme.galaxy', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,#c855f7,transparent 60%),linear-gradient(160deg,#06030f,#170a3a 48%,#07183c)' },
  { id: 'sunset', labelKey: 'theme.sunset', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,#ff6a88,transparent 60%),radial-gradient(90% 80% at 0% 100%,#ff9f0a,transparent 60%),linear-gradient(160deg,#160812,#34101f 48%,#4d1f0d)' },
  { id: 'ocean', labelKey: 'theme.ocean', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,#64d2ff,transparent 60%),linear-gradient(160deg,#02101a,#072d43 50%,#08284a)' },
  { id: 'forest', labelKey: 'theme.forest', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,#30d158,transparent 60%),linear-gradient(160deg,#03130e,#093021 50%,#0a3436)' },
  { id: 'violet', labelKey: 'theme.violet', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,#bf5af2,transparent 60%),linear-gradient(160deg,#10061f,#2c125a 48%,#4a174a)' },
  { id: 'charcoal', labelKey: 'theme.charcoal', dark: true, preview: 'radial-gradient(120% 90% at 80% 0%,rgba(255,159,10,.5),transparent 60%),linear-gradient(160deg,#07070a,#121216 52%,#1c1814)' },
  { id: 'mint', labelKey: 'theme.mint', dark: false, preview: 'radial-gradient(120% 90% at 80% 0%,#8ff0d6,transparent 60%),radial-gradient(90% 80% at 0% 100%,#a8dcff,transparent 60%),linear-gradient(160deg,#ecfaf4,#e4f3f8 50%,#f0fbf5)' },
  { id: 'cloud', labelKey: 'theme.cloud', dark: false, preview: 'radial-gradient(120% 90% at 80% 0%,#b4d0ff,transparent 60%),radial-gradient(90% 80% at 0% 100%,#ffc4e1,transparent 60%),linear-gradient(160deg,#f1f5fc,#eaeefb 50%,#f9edf4)' },
];

export const ACCENTS = [
  { id: 'blue', labelKey: 'accent.blue', color: '#0a84ff' },
  { id: 'violet', labelKey: 'accent.violet', color: '#bf5af2' },
  { id: 'pink', labelKey: 'accent.pink', color: '#ff375f' },
  { id: 'green', labelKey: 'accent.green', color: '#30d158' },
  { id: 'orange', labelKey: 'accent.orange', color: '#ff9f0a' },
  { id: 'cyan', labelKey: 'accent.cyan', color: '#64d2ff' },
  { id: 'custom', labelKey: 'accent.custom', color: '' },
];

export const ENGINES = [
  { id: 'google', nameKey: 'engine.google', url: 'https://www.google.com/search?q=' },
  { id: 'bing', nameKey: 'engine.bing', url: 'https://www.bing.com/search?q=' },
  { id: 'duck', nameKey: 'engine.duck', url: 'https://duckduckgo.com/?q=' },
  { id: 'youtube', nameKey: 'engine.youtube', url: 'https://www.youtube.com/results?search_query=' },
];

export const BOOKMARK_SORTS = ['manual', 'title', 'newest'];

export const THEME_IDS = THEMES.map((t) => t.id);
export const ACCENT_IDS = ACCENTS.map((a) => a.id);
export const ENGINE_IDS = ENGINES.map((e) => e.id);
