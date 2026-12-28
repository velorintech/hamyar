// Hamyar: floating window manager: drag, resize, minimize, maximize, z-order, keyboard, per-workspace geometry

import { genie } from '../fx.js';
import { activeWorkspace, save } from '../store.js';
import { getWidgetDef, widgetTitle } from '../engines/widgets/registry.js';
import { findWidget, updateWidgetSettings } from '../engines/widgets/layout.js';
import { notify } from '../ui.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { WINDOW_EVENT, WORKSPACES_EVENT } from '../events.js';
import { recordActivity } from '../engines/activity/log.js';

const WINDOW_SIZES = {
  clock: { w: 420, h: 220 },
  worldclock: { w: 320, h: 340 },
  calendar: { w: 380, h: 420 },
  weather: { w: 380, h: 300 },
  tasks: { w: 340, h: 400 },
  notes: { w: 420, h: 320 },
  pomodoro: { w: 320, h: 390 },
  timer: { w: 370, h: 380 },
  calculator: { w: 320, h: 460 },
  converter: { w: 360, h: 390 },
};

const MIN_W = 280;
const MIN_H = 190;
const BAR = 52;

const open = new Map(); // type -> { el, body, cleanup, geometry, maximized, prevFocus, type, settings }
let zCounter = 20;
let initialized = false;

function layer() {
  return document.getElementById('windowLayer');
}

function viewport() {
  return { w: window.innerWidth, h: window.innerHeight };
}

export function isAnyWindowOpen() {
  for (const entry of open.values()) if (!entry.geometry.minimized) return true;
  return false;
}

export function openWindowTypes() {
  return [...open.keys()];
}

function clampGeometry(raw) {
  const vp = viewport();
  const w = Math.max(MIN_W, Math.min(raw.w, vp.w - 16));
  const h = Math.max(MIN_H, Math.min(raw.h, vp.h - BAR - 16));
  const x = Math.max(8, Math.min(raw.x, vp.w - w - 8));
  const y = Math.max(BAR + 8, Math.min(raw.y, vp.h - h - 8));
  return { x, y, w, h, minimized: !!raw.minimized };
}

function defaultGeometry(type) {
  const size = WINDOW_SIZES[type] || { w: 360, h: 340 };
  const vp = viewport();
  const offset = (open.size % 5) * 26;
  return clampGeometry({
    x: Math.round((vp.w - size.w) / 2) - 40 + offset,
    y: Math.round((vp.h - size.h) / 2) - 20 + offset,
    w: size.w,
    h: size.h,
    minimized: false,
  });
}

function storedGeometry(type) {
  const ws = activeWorkspace();
  const saved = ws.layout.windows[type];
  if (!saved) return null;
  const g = clampGeometry(saved);
  g.minimized = false;
  return g;
}

function persistGeometry(type, geometry) {
  const ws = activeWorkspace();
  ws.layout.windows[type] = {
    x: Math.round(geometry.x),
    y: Math.round(geometry.y),
    w: Math.round(geometry.w),
    h: Math.round(geometry.h),
    minimized: !!geometry.minimized,
  };
  save();
}

function applyGeometry(entry) {
  const { el } = entry;
  const g = entry.geometry;
  el.style.left = g.x + 'px';
  el.style.top = g.y + 'px';
  el.style.width = g.w + 'px';
  el.style.height = g.h + 'px';
}

function focusEntry(entry) {
  if (entry.geometry.minimized) return;
  zCounter += 1;
  entry.el.style.zIndex = String(zCounter);
  entry.el.classList.add('is-active');
  for (const other of open.values()) {
    if (other !== entry) other.el.classList.remove('is-active');
  }
  entry.el.focus({ preventScroll: true });
}

function widgetSettingsFor(type) {
  const layout = activeWorkspace().layout;
  const instance = layout.widgets.find((w) => w.type === type);
  return instance ? instance.settings : {};
}

async function mountBody(entry) {
  const def = getWidgetDef(entry.type);
  if (!def) return;
  if (entry.cleanup) {
    try {
      entry.cleanup();
    } catch {
      /* a broken widget must not block closing its window */
    }
  }
  entry.body.replaceChildren();
  entry.body.classList.toggle('is-loading', true);
  try {
    const mod = await def.load();
    const instance = findWidget(activeWorkspace().layout, entry.instanceId);
    const settings = instance ? instance.settings : entry.ephemeralSettings;
    const ctx = {
      settings,
      isWindow: true,
      close: () => closeWindow(entry.type),
      setSettings: (patch) => {
        const ws = activeWorkspace();
        const target = findWidget(ws.layout, entry.instanceId);
        if (target) {
          updateWidgetSettings(ws.layout, entry.instanceId, patch);
          save();
          notify();
        } else {
          Object.assign(entry.ephemeralSettings, patch || {});
        }
        const value = target ? target.settings : entry.ephemeralSettings;
        const prev = entry.cleanup;
        entry.cleanup = null;
        if (prev) prev();
        mod.render(entry.body, { ...ctx, settings: value });
      },
    };
    const cleanup = mod.render(entry.body, ctx);
    entry.cleanup = typeof cleanup === 'function' ? cleanup : null;
  } catch (err) {
    console.error('NEXORA window render failed', err);
    entry.body.replaceChildren();
  } finally {
    entry.body.classList.remove('is-loading');
  }
}

function updateChrome(entry) {
  const { el, type } = entry;
  el.setAttribute('aria-label', widgetTitle(type));
  el.querySelector('.win-title').textContent = widgetTitle(type);
  el.querySelector('.win-ic').innerHTML = icon(getWidgetDef(type)?.icon || 'apps', 16);
  const buttons = el.querySelectorAll('.win-actions button');
  const labels = entry.maximized ? ['win.restore', 'win.minimize', 'win.close'] : ['win.maximize', 'win.minimize', 'win.close'];
  const attrs = ['max', 'min', 'close'];
  buttons.forEach((btn, index) => {
    const text = t(labels[index]);
    btn.title = text;
    btn.setAttribute('aria-label', text);
    btn.dataset.win = attrs[index];
  });
}

function buildWindow(type) {
  const el = document.createElement('section');
  el.className = 'win';
  el.tabIndex = -1;
  el.dataset.type = type;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');

  const head = document.createElement('header');
  head.className = 'win-head';

  const ic = document.createElement('span');
  ic.className = 'win-ic';
  ic.setAttribute('aria-hidden', 'true');

  const title = document.createElement('h3');
  title.className = 'win-title';

  const actions = document.createElement('div');
  actions.className = 'win-actions';
  for (const name of ['maximize', 'minimize', 'x']) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'win-btn';
    btn.innerHTML = icon(name, 15);
    actions.append(btn);
  }
  head.append(ic, title, actions);

  const body = document.createElement('div');
  body.className = 'win-body';

  const resize = document.createElement('div');
  resize.className = 'win-resize';
  resize.setAttribute('aria-hidden', 'true');

  el.append(head, body, resize);
  return { el, head, body, actions, resize };
}

/* ======================= drag & resize ======================= */

function bindDrag(entry) {
  const { el, head } = entry;

  head.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    if (event.target.closest('button') || event.target.closest('input, select, textarea')) return;
    if (entry.maximized || window.innerWidth < 720) return;
    const start = { x: event.clientX, y: event.clientY, gx: entry.geometry.x, gy: entry.geometry.y };
    head.setPointerCapture(event.pointerId);
    el.classList.add('is-dragging');

    const move = (ev) => {
      const vp = viewport();
      const gx = start.gx + (ev.clientX - start.x);
      const gy = start.gy + (ev.clientY - start.y);
      entry.geometry.x = Math.max(4, Math.min(gx, vp.w - entry.geometry.w - 4));
      entry.geometry.y = Math.max(BAR, Math.min(gy, vp.h - 40));
      applyGeometry(entry);
    };
    const end = (ev) => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', end);
      head.removeEventListener('pointercancel', end);
      try {
        head.releasePointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      el.classList.remove('is-dragging');
      const g = clampGeometry(entry.geometry);
      entry.geometry = g;
      applyGeometry(entry);
      persistGeometry(entry.type, g);
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  });
}

function bindResize(entry) {
  const { resize } = entry;
  resize.addEventListener('pointerdown', (event) => {
    if (event.button > 0 || entry.maximized || window.innerWidth < 720) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY, w: entry.geometry.w, h: entry.geometry.h };
    resize.setPointerCapture(event.pointerId);
    entry.el.classList.add('is-resizing');

    const move = (ev) => {
      const vp = viewport();
      entry.geometry.w = Math.max(MIN_W, Math.min(start.w + (ev.clientX - start.x), vp.w - entry.geometry.x - 8));
      entry.geometry.h = Math.max(MIN_H, Math.min(start.h + (ev.clientY - start.y), vp.h - entry.geometry.y - 8));
      applyGeometry(entry);
    };
    const end = (ev) => {
      resize.removeEventListener('pointermove', move);
      resize.removeEventListener('pointerup', end);
      resize.removeEventListener('pointercancel', end);
      try {
        resize.releasePointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      entry.el.classList.remove('is-resizing');
      persistGeometry(entry.type, entry.geometry);
    };
    resize.addEventListener('pointermove', move);
    resize.addEventListener('pointerup', end);
    resize.addEventListener('pointercancel', end);
  });
}

/* ======================= open / close ======================= */

function setMinimized(entry, minimized) {
  entry.geometry.minimized = minimized;
  entry.el.classList.toggle('is-minimized', minimized);
  entry.el.hidden = minimized;
  persistGeometry(entry.type, entry.geometry);
  document.dispatchEvent(
    new CustomEvent(WINDOW_EVENT, { detail: { type: entry.type, state: minimized ? 'minimized' : 'open' } })
  );
  if (minimized) {
    const next = [...open.values()]
      .filter((item) => !item.geometry.minimized)
      .sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex))[0];
    if (next) focusEntry(next);
  } else {
    focusEntry(entry);
  }
}

export function openWindow(type) {
  if (!getWidgetDef(type)) return null;
  for (const other of openWindowTypes()) if (other !== type) closeWindow(other, { restoreFocus: false });
  const existing = open.get(type);
  if (existing) {
    if (existing.geometry.minimized) setMinimized(existing, false);
    else focusEntry(existing);
    return existing;
  }

  const geometry = storedGeometry(type) || defaultGeometry(type);
  const { el, head, body, actions, resize } = buildWindow(type);
  const entry = {
    type,
    el,
    head,
    body,
    resize,
    cleanup: null,
    geometry,
    maximized: false,
    prevFocus: document.activeElement,
    instanceId: (activeWorkspace().layout.widgets.find((w) => w.type === type) || {}).id || null,
    ephemeralSettings: { ...widgetSettingsFor(type) },
  };
  open.set(type, entry);

  updateChrome(entry);
  applyGeometry(entry);
  layer().append(el);
  bindDrag(entry);
  bindResize(entry);

  // clicking inside brings the window to the front
  el.addEventListener('pointerdown', () => {
    zCounter += 1;
    el.style.zIndex = String(zCounter);
    for (const other of open.values()) {
      if (other !== entry) other.el.classList.remove('is-active');
    }
    el.classList.add('is-active');
  });

  actions.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.win;
    if (action === 'close') closeWindow(type);
    else if (action === 'min') setMinimized(entry, true);
    else if (action === 'max') {
      entry.maximized = !entry.maximized;
      el.classList.toggle('is-max', entry.maximized);
      updateChrome(entry);
    }
  });

  // keyboard: arrows (Alt) move, Shift+Alt+arrows resize, Escape closes
  el.addEventListener('keydown', (event) => {
    if (!event.altKey) return;
    const step = event.shiftKey ? 20 : 0;
    const map = {
      ArrowLeft: ['x', -1, 'w'],
      ArrowRight: ['x', 1, 'w'],
      ArrowUp: ['y', -1, 'h'],
      ArrowDown: ['y', 1, 'h'],
    };
    const conf = map[event.key];
    if (!conf) return;
    event.preventDefault();
    if (entry.maximized) return;
    const [prop, delta, sizeProp] = conf;
    if (event.shiftKey) {
      const vp = viewport();
      const next = entry.geometry[sizeProp] + delta * 20;
      const max = sizeProp === 'w' ? vp.w - entry.geometry.x - 8 : vp.h - entry.geometry.y - 8;
      entry.geometry[sizeProp] = Math.max(sizeProp === 'w' ? MIN_W : MIN_H, Math.min(next, max));
    } else {
      const vp = viewport();
      const next = entry.geometry[prop] + delta * 20;
      const max = prop === 'x' ? vp.w - entry.geometry.w - 4 : vp.h - 40;
      const min = prop === 'x' ? 4 : BAR;
      entry.geometry[prop] = Math.max(min, Math.min(next, max));
    }
    applyGeometry(entry);
    persistGeometry(type, entry.geometry);
    void step;
  });

  focusEntry(entry);
  updateDockState();
  mountBody(entry).then(() => {
    recordActivity('widget', type);
    document.dispatchEvent(new CustomEvent(WINDOW_EVENT, { detail: { type, state: 'open' } }));
  });
  return entry;
}

export function closeWindow(type, { restoreFocus = true } = {}) {
  const entry = open.get(type);
  if (!entry) return false;
  if (entry.cleanup) {
    try {
      entry.cleanup();
    } catch {
      /* ignore widget cleanup errors */
    }
  }
  genie(entry.el);
  entry.el.remove();
  open.delete(type);
  updateDockState();
  if (restoreFocus && entry.prevFocus instanceof HTMLElement && entry.prevFocus.isConnected) {
    entry.prevFocus.focus({ preventScroll: true });
  }
  document.dispatchEvent(new CustomEvent(WINDOW_EVENT, { detail: { type, state: 'closed' } }));
  return true;
}

export function closeAllWindows({ restoreFocus = false } = {}) {
  for (const type of [...open.keys()]) closeWindow(type, { restoreFocus });
}

export function minimizeWindow(type) {
  const entry = open.get(type);
  if (entry) setMinimized(entry, true);
}

function updateDockState() {
  document.querySelectorAll('#dockApps [data-app]').forEach((btn) => {
    const entry = open.get(btn.dataset.app);
    btn.classList.toggle('is-open', !!entry);
    btn.classList.toggle('is-min', !!entry && entry.geometry.minimized);
    btn.setAttribute('aria-pressed', String(!!entry));
  });
}

function topWindow() {
  return (
    [...open.values()]
      .filter((entry) => !entry.geometry.minimized)
      .sort((a, b) => Number(a.el.style.zIndex) - Number(b.el.style.zIndex))[0] || null
  );
}

function overlaysOpen() {
  const launcher = document.getElementById('launcher');
  return (
    !!document.querySelector('.panel.open, .activity.open') ||
    (!!launcher && !launcher.hidden)
  );
}

export function initWindowManager() {
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.win, .dock, dialog, .island, .modal')) closeAllWindows();
  });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeAllWindows({ restoreFocus: true }); });
  if (initialized) return;
  initialized = true;

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || overlaysOpen()) return;
    const top = topWindow();
    if (!top) return;
    const active = document.activeElement;
    if (active && active !== document.body && !top.el.contains(active)) return;
    event.preventDefault();
    closeWindow(top.type);
  });

  window.addEventListener('resize', () => {
    for (const entry of open.values()) {
      if (entry.maximized) continue;
      entry.geometry = clampGeometry(entry.geometry);
      applyGeometry(entry);
    }
  });

  document.addEventListener(WORKSPACES_EVENT, () => {
    closeAllWindows({ restoreFocus: false });
  });

  document.addEventListener('nexora:language', () => {
    const types = [...open.keys()];
    if (!types.length) return;
    closeAllWindows({ restoreFocus: false });
    for (const type of types) openWindow(type);
  });

  document.addEventListener('nexora:update', updateDockState);
}
