// Hamyar: local activity log engine (bounded, private, never leaves the browser)

import { ACTIVITY_KINDS } from '../../core/schema.js';

export function addActivity(global, kind, label, at = Date.now()) {
  if (!global || !global.activity || !global.activity.enabled) return null;
  if (!ACTIVITY_KINDS.includes(kind)) return null;
  const clean = String(label || '').trim().slice(0, 120);
  if (!clean) return null;
  const entry = { kind, label: clean, at };
  const activity = global.activity;
  activity.log = [entry, ...activity.log].slice(0, activity.maxEntries);
  return entry;
}

export function clearActivity(global) {
  if (!global || !global.activity) return;
  global.activity.log = [];
}

export function activityTimeLabel(entry, now, t) {
  const diff = Math.max(0, now - (entry.at || 0));
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t('activity.now');
  if (minutes < 60) return t('activity.minutesAgo', { n: minutes });
  return t('activity.hoursAgo', { n: Math.floor(minutes / 60) });
}
