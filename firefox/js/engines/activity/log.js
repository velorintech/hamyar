// Hamyar: records local activity for the Activity Center

import { state, save } from '../../store.js';
import { addActivity } from './activity.js';
import { ACTIVITY_EVENT } from '../../events.js';

export function recordActivity(kind, label) {
  const entry = addActivity(state.global, kind, label);
  if (!entry) return null;
  save(true);
  document.dispatchEvent(new CustomEvent(ACTIVITY_EVENT, { detail: entry }));
  return entry;
}
