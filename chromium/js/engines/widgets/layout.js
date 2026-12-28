// Hamyar: widget layout operations on one workspace (pure functions, easy to test)

import {
  WIDGET_TYPES,
  DEFAULT_WIDGET_SIZES,
  newWidgetId,
} from '../../core/schema.js';

export const MAX_WIDGETS_PER_WORKSPACE = 24;

export function layoutOf(workspace) {
  return workspace.layout;
}

export function findWidget(layout, id) {
  return layout.widgets.find((w) => w.id === id) || null;
}

export function addWidget(layout, type, patch = {}) {
  if (!WIDGET_TYPES.includes(type)) return null;
  if (layout.widgets.length >= MAX_WIDGETS_PER_WORKSPACE) return null;
  const size = DEFAULT_WIDGET_SIZES[type];
  const instance = {
    id: patch.id || newWidgetId(),
    workspaceId: patch.workspaceId || '',
    type,
    x: Number.isFinite(patch.x) ? patch.x : 0,
    y: Number.isFinite(patch.y) ? patch.y : 0,
    w: Number.isFinite(patch.w) ? patch.w : size.w,
    h: Number.isFinite(patch.h) ? patch.h : size.h,
    settings: patch.settings || {},
    pinned: false,
    collapsed: false,
  };
  layout.widgets.push(instance);
  return instance;
}

export function removeWidget(layout, id) {
  const before = layout.widgets.length;
  layout.widgets = layout.widgets.filter((w) => w.id !== id);
  return layout.widgets.length !== before;
}

export function moveWidget(layout, id, toIndex) {
  const from = layout.widgets.findIndex((w) => w.id === id);
  if (from < 0) return false;
  const [item] = layout.widgets.splice(from, 1);
  const index = Math.max(0, Math.min(layout.widgets.length, toIndex));
  layout.widgets.splice(index, 0, item);
  return true;
}

export function resizeWidget(layout, id, patch = {}) {
  const widget = findWidget(layout, id);
  if (!widget) return null;
  if (patch.w !== undefined) {
    widget.w = Math.max(1, Math.min(Math.max(1, layout.columns || 4), Math.round(patch.w)));
  }
  if (patch.h !== undefined) widget.h = Math.max(1, Math.min(4, Math.round(patch.h)));
  if (patch.x !== undefined) widget.x = Math.max(0, Math.round(patch.x));
  if (patch.y !== undefined) widget.y = Math.max(0, Math.round(patch.y));
  return widget;
}

export function toggleCollapsed(layout, id) {
  const widget = findWidget(layout, id);
  if (!widget) return null;
  widget.collapsed = !widget.collapsed;
  return widget;
}

export function updateWidgetSettings(layout, id, patch) {
  const widget = findWidget(layout, id);
  if (!widget) return null;
  widget.settings = { ...widget.settings, ...(patch || {}) };
  return widget;
}

export function setMode(layout, mode) {
  layout.mode = mode === 'free' ? 'free' : 'grid';
  return layout.mode;
}

export function setColumns(layout, columns) {
  const n = Math.round(Number(columns));
  layout.columns = Number.isFinite(n) ? Math.max(1, Math.min(6, n)) : 3;
  for (const widget of layout.widgets) {
    widget.w = Math.min(widget.w, layout.columns);
  }
  return layout.columns;
}

export function setGap(layout, gap) {
  layout.gap = Math.max(4, Math.min(48, Math.round(Number(gap) || 16)));
  return layout.gap;
}

/** Keeps every widget inside the free canvas bounds. */
export function clampFreePosition(layout, id, x, y, bounds = {}) {
  const widget = findWidget(layout, id);
  if (!widget) return null;
  const maxX = Math.max(0, (bounds.width || 1200) - widget.w * 220);
  const maxY = Math.max(0, (bounds.height || 720) - widget.h * 96);
  widget.x = Math.min(maxX, Math.max(0, Math.round(x)));
  widget.y = Math.min(maxY, Math.max(0, Math.round(y)));
  return widget;
}
