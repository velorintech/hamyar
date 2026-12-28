// Hamyar: versioned persistence for the app state
// Uses the browser adapter only; never touches chrome.* directly.

import { storageRead, storageWrite, storageDelete } from './adapter.js';

export const STORAGE_KEY = 'nexora:state:v1';
export const LEGACY_KEYS = ['velorine:state:v1'];

/** Reads the current state or, when missing, an older key for migration. */
export async function readState() {
  const current = await storageRead(STORAGE_KEY);
  if (current !== undefined) return { raw: current, migrated: false };
  for (const key of LEGACY_KEYS) {
    const old = await storageRead(key);
    if (old !== undefined) return { raw: old, migrated: true };
  }
  return { raw: undefined, migrated: false };
}

export async function writeState(state) {
  await storageWrite(STORAGE_KEY, state);
}

export async function clearState() {
  await storageDelete(STORAGE_KEY);
  for (const key of LEGACY_KEYS) await storageDelete(key);
}
