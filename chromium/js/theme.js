// Hamyar: resolves theme, accent, motion and wallpaper into CSS tokens

import { state, activeWorkspace } from './store.js';
import { ACCENTS } from './core/options.js';
import { $ } from './ui.js';
import { UPDATE_EVENT, WORKSPACES_EVENT, LANGUAGE_EVENT } from './events.js';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function contrastColor(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#ffffff';
  const num = parseInt(m[1], 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.62 ? '#0b1020' : '#ffffff';
}

export function resolveTheme(choice) {
  if (choice === 'system') return darkQuery.matches ? 'night' : 'paper';
  return choice;
}

export function applyTheme() {
  const settings = activeWorkspace().settings;
  const global = state.global;
  const body = document.body;

  body.dataset.theme = resolveTheme(settings.theme);
  body.dataset.themeChoice = settings.theme;

  let accentId = settings.accent;
  if (accentId === 'custom' && !global.customAccent) accentId = 'blue';
  body.dataset.accent = accentId;

  const accentColor =
    accentId === 'custom'
      ? global.customAccent
      : (ACCENTS.find((item) => item.id === accentId) || ACCENTS[0]).color;
  body.style.setProperty('--accent', accentColor);
  body.style.setProperty('--on-accent', contrastColor(accentColor));

  const reduce =
    global.reducedMotion === 'on' || (global.reducedMotion === 'system' && reduceQuery.matches);
  body.classList.toggle('reduce-motion', reduce);
  body.dataset.motion = reduce ? 'reduced' : 'full';

  const image = $('bgImage');
  if (image) {
    image.style.backgroundImage =
      settings.theme === 'custom' && settings.bgImage ? `url("${settings.bgImage}")` : 'none';
  }
}

export function initTheme() {
  applyTheme();
  const onChange = () => applyTheme();
  document.addEventListener(UPDATE_EVENT, onChange);
  document.addEventListener(WORKSPACES_EVENT, onChange);
  document.addEventListener(LANGUAGE_EVENT, onChange);
  darkQuery.addEventListener('change', onChange);
  reduceQuery.addEventListener('change', onChange);
}
