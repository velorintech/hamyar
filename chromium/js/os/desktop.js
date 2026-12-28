// Hamyar: desktop widget layer: renders workspace widgets in grid or free layout

import { state, activeWorkspace, save } from '../store.js';
import { $, el, notify, toast } from '../ui.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { UPDATE_EVENT, WORKSPACES_EVENT, LANGUAGE_EVENT } from '../events.js';
import { getWidgetDef, widgetTitle } from '../engines/widgets/registry.js';
import {
  findWidget,
  moveWidget,
  removeWidget,
  resizeWidget,
  toggleCollapsed,
  updateWidgetSettings,
} from '../engines/widgets/layout.js';

let cleanups = [];
let dragId = null;

function destroyWidgets() {
  for (const fn of cleanups) {
    try {
      fn();
    } catch {
      /* ignore widget cleanup errors */
    }
  }
  cleanups = [];
}

function mountWidget(type, body, ctx) {
  const def = getWidgetDef(type);
  if (!def) return;
  def
    .load()
    .then((mod) => {
      if (!body.isConnected) return;
      const cleanup = mod.render(body, ctx);
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    })
    .catch((err) => {
      console.error('NEXORA widget failed', type, err);
    });
}

function widgetCard(widget, layout) {
  const def = getWidgetDef(widget.type);
  const card = el('article', 'widget' + (widget.collapsed ? ' is-collapsed' : ''));
  card.dataset.widgetId = widget.id;
  card.dataset.type = widget.type;
  card.style.setProperty('--w', String(Math.min(widget.w, layout.columns)));
  card.style.setProperty('--h', String(widget.h));
  if (layout.mode === 'free') {
    card.style.left = widget.x + 'px';
    card.style.top = widget.y + 'px';
    card.style.width = Math.max(220, widget.w * 220) + 'px';
    card.style.height = widget.collapsed ? 'auto' : Math.max(160, widget.h * 116 + 40) + 'px';
  }

  const head = el('header', 'widget-head');
  const grip = el('span', 'widget-grip');
  grip.title = t('widget.drag');
  grip.innerHTML = icon('drag', 15);
  const ic = el('span', 'widget-ic');
  ic.innerHTML = icon(def.icon, 16);
  const title = el('h3', 'widget-title', widgetTitle(widget.type));
  const actions = el('div', 'widget-actions');

  function actionBtn(name, iconName, label, handler) {
    const btn = el('button', 'w-act');
    btn.type = 'button';
    btn.dataset.act = name;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.innerHTML = icon(iconName, 14);
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      handler();
    });
    actions.append(btn);
    return btn;
  }

  const sizeBtn = actionBtn(
    'size',
    'grid',
    widget.w < layout.columns ? t('widget.wider') : t('widget.narrower'),
    () => {
      const ws = activeWorkspace();
      const next = widget.w >= layout.columns ? 1 : widget.w + 1;
      resizeWidget(ws.layout, widget.id, { w: next });
      save();
      notify();
    }
  );
  if (layout.mode === 'free') sizeBtn.hidden = true;

  const heightBtn = actionBtn(
    'height',
    'arrowUp',
    widget.h >= 3 ? t('widget.shorter') : t('widget.taller'),
    () => {
      const ws = activeWorkspace();
      const next = widget.h >= 3 ? 1 : widget.h + 1;
      resizeWidget(ws.layout, widget.id, { h: next });
      save();
      notify();
    }
  );
  if (layout.mode === 'free') heightBtn.hidden = true;

  const collapseBtn = actionBtn(
    'collapse',
    'chevronDown',
    widget.collapsed ? t('widget.expand') : t('widget.collapse'),
    () => {
      const ws = activeWorkspace();
      toggleCollapsed(ws.layout, widget.id);
      save();
      notify();
    }
  );
  if (widget.collapsed) collapseBtn.classList.add('is-flipped');

  actionBtn('open', 'external', t('widget.openWindow'), () => {
    document.dispatchEvent(new CustomEvent('nexora:open-window', { detail: { type: widget.type } }));
  });
  actionBtn('remove', 'x', t('widget.remove'), () => {
    const ws = activeWorkspace();
    removeWidget(ws.layout, widget.id);
    save();
    notify();
    toast(t('widget.hidden'));
  });

  head.append(grip, ic, title, actions);
  const body = el('div', 'widget-body');
  card.append(head, body);

  if (layout.mode !== 'free') {
    card.draggable = false;
    grip.addEventListener('pointerdown', () => {
      card.draggable = true;
    });
    head.addEventListener('pointerup', () => {
      card.draggable = false;
    });
    card.addEventListener('dragstart', (event) => {
      dragId = widget.id;
      card.classList.add('is-dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        try {
          event.dataTransfer.setData('text/plain', widget.id);
        } catch {
          /* ignore synthetic events */
        }
      }
    });
    card.addEventListener('dragend', () => {
      dragId = null;
      card.draggable = false;
      card.classList.remove('is-dragging');
      clearDropClasses();
    });
    card.addEventListener('dragover', (event) => {
      if (!dragId || dragId === widget.id) return;
      event.preventDefault();
      card.classList.add('is-drop');
    });
    card.addEventListener('dragleave', () => card.classList.remove('is-drop'));
    card.addEventListener('drop', (event) => {
      event.preventDefault();
      card.classList.remove('is-drop');
      if (!dragId || dragId === widget.id) return;
      const ws = activeWorkspace();
      const fromIndex = ws.layout.widgets.findIndex((w) => w.id === dragId);
      const toIndex = ws.layout.widgets.findIndex((w) => w.id === widget.id);
      if (fromIndex < 0 || toIndex < 0) return;
      moveWidget(ws.layout, dragId, toIndex);
      dragId = null;
      save(true);
      notify();
    });
  } else {
    bindFreeMove(card, head, widget);
    const resize = el('div', 'widget-resize');
    resize.setAttribute('aria-hidden', 'true');
    card.append(resize);
    bindFreeResize(card, resize, widget);
  }

  const ctx = {
    settings: widget.settings,
    isWindow: false,
    setSettings: (patch) => {
      const ws = activeWorkspace();
      updateWidgetSettings(ws.layout, widget.id, patch);
      save();
      notify();
    },
  };
  if (!widget.collapsed) mountWidget(widget.type, body, ctx);

  return card;
}

function clearDropClasses() {
  document.querySelectorAll('#widgetGrid .is-drop').forEach((node) => node.classList.remove('is-drop'));
}

function gridBounds(grid) {
  return { width: grid.clientWidth, height: Math.max(360, grid.clientHeight) };
}

function bindFreeMove(card, head, widget) {
  head.addEventListener('pointerdown', (event) => {
    if (event.button > 0 || event.target.closest('button')) return;
    if (window.innerWidth < 720) return;
    event.preventDefault();
    const grid = $('widgetGrid');
    const bounds = gridBounds(grid);
    const start = { x: event.clientX, y: event.clientY, wx: widget.x, wy: widget.y };
    head.setPointerCapture(event.pointerId);
    card.classList.add('is-moving');
    const move = (ev) => {
      const maxX = Math.max(0, bounds.width - card.offsetWidth);
      const maxY = Math.max(0, bounds.height - card.offsetHeight);
      widget.x = Math.max(0, Math.min(start.wx + (ev.clientX - start.x), maxX));
      widget.y = Math.max(0, Math.min(start.wy + (ev.clientY - start.y), maxY));
      card.style.left = widget.x + 'px';
      card.style.top = widget.y + 'px';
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
      card.classList.remove('is-moving');
      const ws = activeWorkspace();
      resizeWidget(ws.layout, widget.id, { x: widget.x, y: widget.y });
      save();
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  });
}

function bindFreeResize(card, handle, widget) {
  handle.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = { x: event.clientX, y: event.clientY, w: widget.w, h: widget.h };
    handle.setPointerCapture(event.pointerId);
    card.classList.add('is-resizing');
    const move = (ev) => {
      const ws = activeWorkspace();
      const w = Math.max(1, Math.min(ws.layout.columns, Math.round(start.w + (ev.clientX - start.x) / 220)));
      const h = Math.max(1, Math.min(4, Math.round(start.h + (ev.clientY - start.y) / 116)));
      widget.w = w;
      widget.h = h;
      card.style.width = Math.max(220, w * 220) + 'px';
      card.style.height = Math.max(160, h * 116 + 40) + 'px';
    };
    const end = (ev) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      card.classList.remove('is-resizing');
      const ws = activeWorkspace();
      resizeWidget(ws.layout, widget.id, { w: widget.w, h: widget.h });
      save();
      notify();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
}

export function renderDesktop() {
  const area = $('widgetArea');
  const grid = $('widgetGrid');
  if (!area || !grid) return;

  destroyWidgets();
  grid.replaceChildren();

  const workspace = activeWorkspace();
  const layout = workspace.layout;
  area.hidden = !workspace.settings.showWidgets;
  if (area.hidden) return;

  grid.classList.toggle('is-free', layout.mode === 'free');
  grid.style.setProperty('--cols', String(layout.columns));
  grid.style.setProperty('--gap', layout.gap + 'px');

  const empty = $('widgetEmpty');
  empty.hidden = layout.widgets.length > 0;

  if (layout.mode === 'free' && layout.widgets.length) {
    const maxY = layout.widgets.reduce((max, w) => Math.max(max, w.y + w.h * 116 + 60), 0);
    grid.style.minHeight = Math.max(380, maxY) + 'px';
  } else {
    grid.style.minHeight = '';
  }

  for (const widget of layout.widgets) {
    if (!getWidgetDef(widget.type)) continue;
    grid.append(widgetCard(widget, layout));
  }
}

export function openWidgetLibrary() {
  document.dispatchEvent(new CustomEvent('nexora:open-launcher', { detail: { mode: 'widgets' } }));
}

export function initDesktop() {
  const grid = $('widgetGrid');
  if (!grid) return;
  $('widgetAddBtn').addEventListener('click', openWidgetLibrary);
  $('widgetEmptyAdd').addEventListener('click', openWidgetLibrary);

  document.addEventListener(UPDATE_EVENT, renderDesktop);
  document.addEventListener(WORKSPACES_EVENT, renderDesktop);
  document.addEventListener(LANGUAGE_EVENT, renderDesktop);
  document.addEventListener('nexora:open-window', (event) => {
    const type = event.detail && event.detail.type;
    if (type) openWindowFromDesktop(type);
  });

  renderDesktop();
  void state;
}

async function openWindowFromDesktop(type) {
  const mod = await import('./window-manager.js');
  mod.openWindow(type);
}
