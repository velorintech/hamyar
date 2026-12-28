// Hamyar: live app state (multiple workspaces) and debounced persistence.

import { SCHEMA_VERSION, DEFAULT_STATE, DEFAULT_SHORTCUTS, sanitize } from './core/schema.js';
import { readState, writeState } from './core/storage.js';

export { SCHEMA_VERSION, DEFAULT_STATE, DEFAULT_SHORTCUTS, sanitize };
export { normalizeUrl, isLikelyUrl, hostOf } from './core/url.js';

export const state = structuredClone(DEFAULT_STATE);

let saveTimer = null;

/** The workspace that the page shows right now. */
export function activeWorkspace() {
  return state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0];
}

export function workspaceById(id) {
  return state.workspaces.find((w) => w.id === id) || null;
}

export async function load() {
  const { raw, migrated } = await readState();
  const clean = sanitize(raw);
  if (clean.useDefaultOnStart) clean.activeWorkspaceId = clean.defaultWorkspaceId;
  Object.assign(state, clean);

  const oldVersion = raw && typeof raw === 'object' ? raw.schemaVersion : null;
  if (migrated || (raw !== undefined && oldVersion !== SCHEMA_VERSION)) save(true);
  return state;
}

function writeNow() {
  saveTimer = null;
  const data = JSON.parse(JSON.stringify(state));
  writeState(data).catch(() => {
    /* quota or blocked storage: keep working with the in-memory state */
  });
}

export function save(immediate = false) {
  if (saveTimer) clearTimeout(saveTimer);
  if (immediate) writeNow();
  else saveTimer = setTimeout(writeNow, 250);
}

export function replaceState(raw) {
  Object.assign(state, sanitize(raw));
  save(true);
}

export function resetState() {
  replaceState(structuredClone(DEFAULT_STATE));
}
