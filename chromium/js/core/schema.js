// Hamyar: data model shape and validation (schema v4: OS shell, global preferences, widget layout)
// Everything that comes from storage, import files or user input passes through sanitize().

import { normalizeUrl } from './url.js';
import { THEME_IDS, ACCENT_IDS, ENGINE_IDS, BOOKMARK_SORTS } from './options.js';

export const SCHEMA_VERSION = 4;
export const DEFAULT_WORKSPACE_ID = 'ws_default';

// Legacy emoji values stay valid so old data and old tests keep working; the UI renders line icons for both.
export const WORKSPACE_ICONS = ['🏠', '💼', '📚', '💻', '🔬', '🎮', '🚀', '🎨', '📈', '🌙'];
export const WORKSPACE_ICON_KEYS = ['home', 'briefcase', 'book', 'code', 'flask', 'gamepad', 'rocket', 'palette', 'chart', 'moon'];
export const WORKSPACE_COLORS = ['blue', 'violet', 'pink', 'green', 'orange', 'cyan'];
export const MAX_WORKSPACES = 20;

export const WIDGET_TYPES = [
  'clock',
  'worldclock',
  'calendar',
  'weather',
  'tasks',
  'notes',
  'pomodoro',
  'timer',
  'calculator',
  'converter',
];

export const DEFAULT_WIDGET_SIZES = {
  clock: { w: 2, h: 1 },
  worldclock: { w: 1, h: 2 },
  calendar: { w: 1, h: 2 },
  weather: { w: 2, h: 2 },
  tasks: { w: 1, h: 2 },
  notes: { w: 2, h: 1 },
  pomodoro: { w: 1, h: 2 },
  timer: { w: 1, h: 2 },
  calculator: { w: 1, h: 3 },
  converter: { w: 1, h: 2 },
};

export const DEFAULT_SHORTCUTS = [
  { name: 'گوگل', url: 'https://www.google.com/' },
  { name: 'جیمیل', url: 'https://mail.google.com/' },
  { name: 'یوتیوب', url: 'https://www.youtube.com/' },
  { name: 'نقشه', url: 'https://maps.google.com/' },
  { name: 'درایو', url: 'https://drive.google.com/' },
  { name: 'ترجمه', url: 'https://translate.google.com/' },
  { name: 'گیت‌هاب', url: 'https://github.com/' },
  { name: 'دیجی‌کالا', url: 'https://www.digikala.com/' },
];

export const DEFAULT_WIDGETS = { weather: true, tasks: true, notes: true, focus: true };

export const DEFAULT_SETTINGS = {
  theme: 'paper',
  accent: 'blue',
  bgImage: '',
  showSeconds: true,
  clock24: true,
  showGregorian: false,
  showShortcuts: true,
  showWidgets: true,
  showBookmarks: true,
  bookmarkSort: 'manual',
  engine: 'google',
  openInNewTab: false,
  recentSearches: true,
};

export const DEFAULT_GLOBAL = {
  language: 'fa',
  reducedMotion: 'system',
  customAccent: '',
  activity: { enabled: true, maxEntries: 100, log: [] },
};

export const LAYOUT_MODES = ['grid', 'free'];
export const ACTIVITY_KINDS = ['widget', 'workspace', 'search', 'bookmark', 'action'];

const MAX = {
  workspaces: MAX_WORKSPACES,
  workspaceName: 40,
  shortcuts: 30,
  shortcutName: 16,
  tasks: 80,
  taskText: 80,
  recents: 8,
  recentChars: 120,
  note: 2000,
  bgImage: 4_000_000,
  city: 40,
  label: 60,
  widgets: 24,
  widgetSettings: 24,
  widgetString: 200,
  windows: 16,
  activityEntries: 200,
  activityLabel: 120,
};

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function pickBool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function pickNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function clampInt(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function pickIcon(value) {
  if (typeof value !== 'string') return WORKSPACE_ICONS[0];
  if (WORKSPACE_ICONS.includes(value) || WORKSPACE_ICON_KEYS.includes(value)) return value;
  return WORKSPACE_ICONS[0];
}

export function newWorkspaceId() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return 'ws_' + cryptoApi.randomUUID();
  }
  return 'ws_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

export function newWidgetId() {
  return 'w_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

/* ======================= settings ======================= */

function sanitizeSettings(raw) {
  const d = DEFAULT_SETTINGS;
  const s = isObject(raw) ? raw : {};
  const out = { ...d };

  const theme = typeof s.theme === 'string' ? s.theme : '';
  if (THEME_IDS.includes(theme) || theme === 'custom') out.theme = theme;
  if (typeof s.accent === 'string' && ACCENT_IDS.includes(s.accent)) out.accent = s.accent;
  if (
    typeof s.bgImage === 'string' &&
    s.bgImage.startsWith('data:image/') &&
    s.bgImage.length < MAX.bgImage
  ) {
    out.bgImage = s.bgImage;
  }
  if (out.theme === 'custom' && !out.bgImage) out.theme = d.theme;

  out.showSeconds = pickBool(s.showSeconds, d.showSeconds);
  out.clock24 = pickBool(s.clock24, d.clock24);
  out.showGregorian = pickBool(s.showGregorian, d.showGregorian);
  out.showShortcuts = pickBool(s.showShortcuts, d.showShortcuts);
  out.showWidgets = pickBool(s.showWidgets, d.showWidgets);
  out.showBookmarks = pickBool(s.showBookmarks, d.showBookmarks);
  out.bookmarkSort = BOOKMARK_SORTS.includes(s.bookmarkSort) ? s.bookmarkSort : d.bookmarkSort;
  out.openInNewTab = pickBool(s.openInNewTab, d.openInNewTab);
  out.recentSearches = pickBool(s.recentSearches, d.recentSearches);
  out.engine = ENGINE_IDS.includes(s.engine) ? s.engine : d.engine;

  return out;
}

function sanitizeShortcuts(raw) {
  if (!Array.isArray(raw)) return DEFAULT_SHORTCUTS.map((item) => ({ ...item }));
  return raw
    .filter((it) => isObject(it) && typeof it.name === 'string' && normalizeUrl(it.url))
    .slice(0, MAX.shortcuts)
    .map((it) => ({
      name: it.name.trim().slice(0, MAX.shortcutName) || 'میانبر',
      url: normalizeUrl(it.url),
    }));
}

function sanitizeRecents(raw) {
  return Array.isArray(raw)
    ? raw
        .filter((r) => typeof r === 'string' && r.trim())
        .map((r) => r.trim().slice(0, MAX.recentChars))
        .slice(0, MAX.recents)
    : [];
}

/* ======================= legacy widget booleans ======================= */

function sanitizeWidgets(raw) {
  const d = DEFAULT_WIDGETS;
  const w = isObject(raw) ? raw : {};
  return {
    weather: pickBool(w.weather, d.weather),
    tasks: pickBool(w.tasks, d.tasks),
    notes: pickBool(w.notes, d.notes),
    focus: pickBool(w.focus, d.focus),
  };
}

const LEGACY_WIDGET_TYPES = [
  ['weather', 'weather'],
  ['tasks', 'tasks'],
  ['notes', 'notes'],
  ['focus', 'pomodoro'],
];

function widgetsFromLegacy(legacy, workspaceId) {
  const list = [];
  for (const [key, type] of LEGACY_WIDGET_TYPES) {
    if (!legacy[key]) continue;
    const size = DEFAULT_WIDGET_SIZES[type];
    list.push({
      id: 'w_' + type,
      workspaceId,
      type,
      x: 0,
      y: 0,
      w: size.w,
      h: size.h,
      settings: {},
      pinned: false,
      collapsed: false,
    });
  }
  return list;
}

/* ======================= widget layout ======================= */

function sanitizeWidgetSettings(raw) {
  const out = {};
  if (!isObject(raw)) return out;
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (count >= MAX.widgetSettings) break;
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(key)) continue;
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      out[key] = value;
      count += 1;
    } else if (typeof value === 'string') {
      out[key] = value.slice(0, MAX.widgetString);
      count += 1;
    }
  }
  return out;
}

function sanitizeWidgetInstance(raw, workspaceId, index, seen) {
  if (!isObject(raw) || !WIDGET_TYPES.includes(raw.type)) return null;
  const type = raw.type;
  const size = DEFAULT_WIDGET_SIZES[type];
  let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 60) : 'w_' + type + '_' + index;
  while (seen.has(id)) id = id + '_' + index;
  seen.add(id);
  return {
    id,
    workspaceId,
    type,
    x: clampInt(raw.x, 0, 6000, 0),
    y: clampInt(raw.y, 0, 6000, 0),
    w: clampInt(raw.w, 1, 4, size.w),
    h: clampInt(raw.h, 1, 4, size.h),
    settings: sanitizeWidgetSettings(raw.settings),
    pinned: pickBool(raw.pinned, false),
    collapsed: pickBool(raw.collapsed, false),
  };
}

function sanitizeWindowGeometry(raw) {
  const out = {};
  if (!isObject(raw)) return out;
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (count >= MAX.windows) break;
    if (!WIDGET_TYPES.includes(key) || !isObject(value)) continue;
    out[key] = {
      x: clampInt(value.x, 0, 6000, 0),
      y: clampInt(value.y, 0, 6000, 0),
      w: clampInt(value.w, 240, 2400, 360),
      h: clampInt(value.h, 160, 2000, 320),
      minimized: pickBool(value.minimized, false),
    };
    count += 1;
  }
  return out;
}

function sanitizeLayout(raw, workspaceId, legacyWidgets) {
  const l = isObject(raw) ? raw : {};
  const mode = LAYOUT_MODES.includes(l.mode) ? l.mode : 'grid';
  const columns = clampInt(l.columns, 1, 6, 3);
  const gap = clampInt(l.gap, 4, 48, 16);

  let widgets;
  if (Array.isArray(l.widgets)) {
    const seen = new Set();
    widgets = l.widgets
      .slice(0, MAX.widgets)
      .map((w, i) => sanitizeWidgetInstance(w, workspaceId, i, seen))
      .filter(Boolean);
  } else {
    widgets = widgetsFromLegacy(legacyWidgets, workspaceId);
  }

  return { mode, columns, gap, widgets, windows: sanitizeWindowGeometry(l.windows) };
}

/** Legacy boolean mirror so old backups and tests stay compatible; the widget engine reads layout.widgets. */
function widgetsFromLayout(layout, fallback) {
  const types = new Set(layout.widgets.map((w) => w.type));
  return {
    weather: types.has('weather'),
    tasks: types.has('tasks'),
    notes: types.has('notes'),
    focus: types.has('pomodoro'),
  };
}

/* ======================= weather, tasks, note ======================= */

function sanitizeWeather(raw) {
  const weather = isObject(raw) ? raw : {};
  return {
    city:
      typeof weather.city === 'string' && weather.city.trim()
        ? weather.city.trim().slice(0, MAX.city)
        : 'تهران',
    lat: pickNumber(weather.lat),
    lon: pickNumber(weather.lon),
    label: typeof weather.label === 'string' ? weather.label.slice(0, MAX.label) : '',
    cache: isObject(weather.cache) ? weather.cache : null,
  };
}

function sanitizeTasks(raw) {
  return Array.isArray(raw)
    ? raw
        .filter((t) => isObject(t) && typeof t.text === 'string' && t.text.trim())
        .slice(0, MAX.tasks)
        .map((t, i) => ({
          id: typeof t.id === 'string' ? t.id : 'task' + i + Date.now(),
          text: t.text.trim().slice(0, MAX.taskText),
          done: !!t.done,
        }))
    : [];
}

/* ======================= workspace ======================= */

/**
 * Validates one workspace.
 * Older schema v2 records kept settings at the top level; they are read through `raw` directly.
 */
export function sanitizeWorkspace(raw, index = 0) {
  if (!isObject(raw)) return null;
  const s = isObject(raw.settings) ? raw.settings : raw;
  const now = Date.now();
  const createdAt = typeof raw.createdAt === 'number' && raw.createdAt > 0 ? raw.createdAt : now;
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'شخصی';
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : newWorkspaceId();
  const legacyWidgets = sanitizeWidgets(raw.widgets);
  const layout = sanitizeLayout(raw.layout, id, legacyWidgets);

  return {
    id,
    name: name.slice(0, MAX.workspaceName),
    icon: pickIcon(raw.icon),
    color: WORKSPACE_COLORS.includes(raw.color) ? raw.color : WORKSPACE_COLORS[0],
    order: Number.isFinite(raw.order) ? raw.order : index,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'number' && raw.updatedAt > 0 ? raw.updatedAt : createdAt,
    settings: sanitizeSettings(s),
    recents: sanitizeRecents(raw.recents),
    shortcuts: sanitizeShortcuts(raw.shortcuts),
    widgets: widgetsFromLayout(layout, legacyWidgets),
    layout,
    weather: sanitizeWeather(raw.weather),
    tasks: sanitizeTasks(raw.tasks),
    note: typeof raw.note === 'string' ? raw.note.slice(0, MAX.note) : '',
  };
}

/** A fresh workspace with default settings; pass name/icon/color/order. */
export function createWorkspace(input = {}) {
  const source = isObject(input) ? input : {};
  const template = {
    id: typeof source.id === 'string' && source.id.trim() ? source.id : newWorkspaceId(),
    name: source.name,
    icon: source.icon,
    color: source.color,
    order: Number.isFinite(source.order) ? source.order : 0,
  };
  return sanitizeWorkspace(template, template.order);
}

/* ======================= global preferences & activity ======================= */

export function sanitizeActivity(raw) {
  const a = isObject(raw) ? raw : {};
  const maxEntries = clampInt(a.maxEntries, 20, MAX.activityEntries, DEFAULT_GLOBAL.activity.maxEntries);
  const log = Array.isArray(a.log)
    ? a.log
        .filter(
          (entry) =>
            isObject(entry) &&
            ACTIVITY_KINDS.includes(entry.kind) &&
            typeof entry.label === 'string' &&
            entry.label.trim()
        )
        .slice(0, maxEntries)
        .map((entry) => ({
          kind: entry.kind,
          label: entry.label.trim().slice(0, MAX.activityLabel) || entry.kind,
          at: pickNumber(entry.at) || 0,
        }))
    : [];
  return { enabled: pickBool(a.enabled, DEFAULT_GLOBAL.activity.enabled), maxEntries, log };
}

export function sanitizeGlobal(raw) {
  const g = isObject(raw) ? raw : {};
  const language = g.language === 'en' ? 'en' : 'fa';
  const reducedMotion = ['system', 'on', 'off'].includes(g.reducedMotion) ? g.reducedMotion : 'system';
  const customAccent =
    typeof g.customAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(g.customAccent)
      ? g.customAccent.toLowerCase()
      : '';
  return { language, reducedMotion, customAccent, activity: sanitizeActivity(g.activity) };
}

export const DEFAULT_STATE = {
  schemaVersion: SCHEMA_VERSION,
  global: sanitizeGlobal({}),
  activeWorkspaceId: DEFAULT_WORKSPACE_ID,
  defaultWorkspaceId: DEFAULT_WORKSPACE_ID,
  useDefaultOnStart: false,
  workspaces: [
    createWorkspace({ id: DEFAULT_WORKSPACE_ID, name: 'شخصی', icon: '🏠', color: 'blue', order: 0 }),
  ],
};

export function sanitize(raw) {
  const d = DEFAULT_STATE;
  if (!isObject(raw)) return structuredClone(d);

  let workspaces = Array.isArray(raw.workspaces)
    ? raw.workspaces
        .slice(0, MAX.workspaces)
        .map((w, i) => sanitizeWorkspace(w, i))
        .filter(Boolean)
    : [];

  if (!workspaces.length) {
    // Migration from schema v2 (single flat workspace) or a broken list: wrap the flat fields.
    workspaces = [
      sanitizeWorkspace(
        { ...raw, id: DEFAULT_WORKSPACE_ID, name: 'شخصی', icon: '🏠', color: 'blue', order: 0 },
        0
      ),
    ];
  }

  const seen = new Set();
  for (const ws of workspaces) {
    while (seen.has(ws.id)) ws.id = newWorkspaceId();
    seen.add(ws.id);
  }

  const ids = new Set(workspaces.map((w) => w.id));
  const activeWorkspaceId =
    typeof raw.activeWorkspaceId === 'string' && ids.has(raw.activeWorkspaceId)
      ? raw.activeWorkspaceId
      : workspaces[0].id;
  const defaultWorkspaceId =
    typeof raw.defaultWorkspaceId === 'string' && ids.has(raw.defaultWorkspaceId)
      ? raw.defaultWorkspaceId
      : workspaces[0].id;

  return {
    schemaVersion: SCHEMA_VERSION,
    global: sanitizeGlobal(raw.global),
    activeWorkspaceId,
    defaultWorkspaceId,
    useDefaultOnStart: pickBool(raw.useDefaultOnStart, d.useDefaultOnStart),
    workspaces,
  };
}
