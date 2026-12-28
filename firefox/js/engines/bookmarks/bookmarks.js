// Hamyar: bookmark operations (per workspace)

import * as data from './data.js';
import { sanitizeBookmark, parseTags } from './model.js';
import { hostOf } from '../../core/url.js';

export const BOOKMARK_SORTS = ['manual', 'title', 'newest'];

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function nextOrderIn(workspaceId, folderId, excludeId = null) {
  let max = -1;
  for (const bookmark of data.allBookmarks('*')) {
    if (bookmark.id === excludeId) continue;
    if ((bookmark.workspaceId || null) !== workspaceId) continue;
    if ((bookmark.folderId || null) !== (folderId || null)) continue;
    if (Number.isFinite(bookmark.order) && bookmark.order > max) max = bookmark.order;
  }
  return max + 1;
}

export function findDuplicateByUrl(url, excludeId = null, workspaceId = null) {
  const target = String(url || '');
  const scope = workspaceId || data.currentWorkspaceId();
  return (
    data.allBookmarks(scope).find((b) => b.url === target && b.id !== excludeId) || null
  );
}

export async function addBookmark(input) {
  const source = input && typeof input === 'object' ? input : {};
  const workspaceId = data.validWorkspaceId(source.workspaceId) || data.currentWorkspaceId();
  const folder = source.folderId ? data.getFolder(source.folderId) : null;
  const folderId = folder && (folder.workspaceId || null) === workspaceId ? folder.id : null;
  const now = Date.now();
  const record = sanitizeBookmark({
    ...source,
    id: source.id || undefined,
    workspaceId,
    folderId,
    createdAt: now,
    updatedAt: now,
    order: Number.isFinite(source.order) ? source.order : nextOrderIn(workspaceId, folderId),
  });
  if (!record) return null;
  await data.saveBookmarkRecords([record]);
  return record;
}

/**
 * Updates a bookmark. Sending another workspaceId moves the bookmark to that workspace:
 * its folder is mapped (or cleared) and its manual order is placed at the end.
 */
export async function updateBookmark(id, patch) {
  const current = data.getBookmark(id);
  if (!current) return null;
  const changes = patch && typeof patch === 'object' ? patch : {};
  const currentWs = current.workspaceId || data.currentWorkspaceId();
  const targetWs = hasOwn(changes, 'workspaceId')
    ? data.validWorkspaceId(changes.workspaceId) || currentWs
    : currentWs;
  const wsChanged = targetWs !== currentWs;
  const folderRaw = hasOwn(changes, 'folderId') ? changes.folderId : wsChanged ? null : current.folderId;
  const folder = folderRaw ? data.getFolder(folderRaw) : null;
  const folderId = folder && (folder.workspaceId || null) === targetWs ? folder.id : null;

  const merged = {
    ...current,
    ...changes,
    id: current.id,
    workspaceId: targetWs,
    folderId,
    createdAt: current.createdAt,
    updatedAt: Date.now(),
  };
  if (wsChanged && !Number.isFinite(changes.order)) {
    merged.order = nextOrderIn(targetWs, folderId, id);
  }
  if (hasOwn(changes, 'tags')) merged.tags = parseTags(changes.tags);
  const record = sanitizeBookmark(merged, current.order);
  if (!record) return null;
  await data.saveBookmarkRecords([record]);
  return record;
}

export async function removeBookmark(id) {
  if (!data.getBookmark(id)) return false;
  await data.deleteBookmarkRecord(id);
  return true;
}

export async function toggleBookmarkPin(id) {
  const current = data.getBookmark(id);
  if (!current) return null;
  return updateBookmark(id, { pinned: !current.pinned });
}

export async function moveBookmark(id, folderId) {
  const current = data.getBookmark(id);
  if (!current) return null;
  const ws = current.workspaceId || data.currentWorkspaceId();
  const folder = folderId ? data.getFolder(folderId) : null;
  const target = folder && (folder.workspaceId || null) === ws ? folder.id : null;
  return updateBookmark(id, { folderId: target, order: nextOrderIn(ws, target, id) });
}

/** Saves manual order for the given ids (0..n-1) and keeps every other field. */
export async function reorderBookmarks(idsInOrder) {
  const now = Date.now();
  const updated = [];
  let order = 0;
  for (const id of idsInOrder) {
    const current = data.getBookmark(id);
    if (!current) continue;
    if (current.order !== order) updated.push({ ...current, order, updatedAt: now });
    order++;
  }
  if (updated.length) await data.saveBookmarkRecords(updated);
  return updated.length;
}

/** Comparator: pinned always first, then the chosen sort mode. */
export function compareBookmarks(mode = 'manual') {
  return (a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    if (mode === 'title') return String(a.title).localeCompare(String(b.title), 'fa');
    if (mode === 'newest') {
      return (b.createdAt || 0) - (a.createdAt || 0) || (a.order || 0) - (b.order || 0);
    }
    return (a.order || 0) - (b.order || 0) || (a.createdAt || 0) - (b.createdAt || 0);
  };
}

/** Bookmarks directly in a folder of the active workspace (null = root and orphans). */
export function bookmarksInFolder(folderId, { includeHidden = false, sort = 'manual' } = {}) {
  const allFolders = data.allFolders();
  const folderIds = new Set(allFolders.map((f) => f.id));
  const target = folderId || null;
  const list = data.allBookmarks().filter((b) => {
    if (!includeHidden && b.hidden) return false;
    const inFolder = b.folderId && folderIds.has(b.folderId) ? b.folderId : null;
    return inFolder === target;
  });
  return list.sort(compareBookmarks(sort));
}

/** Every bookmark of the active workspace matching all words of the query. */
export function searchBookmarks(query, { includeHidden = false, sort = 'manual' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/);
  const list = data.allBookmarks().filter((b) => {
    if (!includeHidden && b.hidden) return false;
    const haystack = [b.title, b.url, hostOf(b.url), b.description, ...(b.tags || [])]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  return list.sort(compareBookmarks(sort));
}

export function searchFolders(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  return data.allFolders().filter((f) => f.name.toLowerCase().includes(q));
}
