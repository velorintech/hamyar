// Hamyar: widget/tool registry: one definition builds both a desktop widget and a floating window

import { t } from '../../i18n/index.js';

export const WIDGET_DEFS = [
  { type: 'calendar', icon: 'calendar', load: () => import('./widgets/calendar.js') },
  { type: 'weather', icon: 'cloud', load: () => import('./widgets/weather.js') },
  { type: 'tasks', icon: 'check', load: () => import('./widgets/tasks.js') },
  { type: 'notes', icon: 'note', load: () => import('./widgets/notes.js') },
];

const BY_TYPE = new Map(WIDGET_DEFS.map((def) => [def.type, def]));

export function getWidgetDef(type) {
  return BY_TYPE.get(type) || null;
}

export function widgetTitle(type) {
  return t('widget.' + type);
}

export function widgetList() {
  return WIDGET_DEFS.map((def) => ({
    type: def.type,
    icon: def.icon,
    title: widgetTitle(def.type),
    load: def.load,
  }));
}
