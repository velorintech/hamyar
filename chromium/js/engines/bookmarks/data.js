// Hamyar: in-memory cache of folders and bookmarks (all workspaces), persisted in IndexedDB.
// Queries default to the active workspace; pass another workspace id or '*' for all workspaces.

import {
  dbGetAll,
  dbPut,
  dbPutMany,
  dbDelete,
  dbDeleteMany,
  dbClear,
} from '../../core/db.js';
import { state } from '../../store.js';
import { DEFAULT_WORKSPACE_ID } from '../../core/schema.js';

const folders = new Map();
const bookmarks = new Map();
let loaded = false;

export function currentWorkspaceId() {
  if (Array.isArray(state.workspaces) && state.workspaces.length) {
    const active = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    return active ? active.id : state.workspaces[0].id;
  }
  return DEFAULT_WORKSPACE_ID;
}

export function validWorkspaceId(id) {
  if (typeof id !== 'string' || !id) return null;
  if (Array.isArray(state.workspaces) && state.workspaces.some((w) => w.id === id)) return id;
  return null;
}

function rowWorkspaceId(row) {
  return row && typeof row.workspaceId === 'string' && row.workspaceId
    ? row.workspaceId
    : DEFAULT_WORKSPACE_ID;
}

function scopeOf(workspaceId) {
  if (workspaceId === '*') return '*';
  return workspaceId || currentWorkspaceId();
}

export async function loadBookmarkData() {
  const [folderRows, bookmarkRows] = await Promise.all([
    dbGetAll('folders'),
    dbGetAll('bookmarks'),
  ]);
  folders.clear();
  bookmarks.clear();
  const patchedFolders = [];
  const patchedBookmarks = [];

  for (const row of folderRows) {
    const workspaceId = rowWorkspaceId(row);
    if (row.workspaceId !== workspaceId) patchedFolders.push({ ...row, workspaceId });
    folders.set(row.id, { ...row, workspaceId });
  }
  for (const row of bookmarkRows) {
    const workspaceId = rowWorkspaceId(row);
    if (row.workspaceId !== workspaceId) patchedBookmarks.push({ ...row, workspaceId });
    bookmarks.set(row.id, { ...row, workspaceId });
  }

  // records saved before workspaces existed belong to the default workspace from now on
  if (patchedFolders.length) await dbPutMany('folders', patchedFolders);
  if (patchedBookmarks.length) await dbPutMany('bookmarks', patchedBookmarks);

  loaded = true;
  return {
    folders: folders.size,
    bookmarks: bookmarks.size,
    migrated: patchedFolders.length + patchedBookmarks.length,
  };
}

export function isBookmarkDataLoaded() {
  return loaded;
}

/** Folders of the active workspace (or a given workspace id / '*'). */
export function allFolders(workspaceId) {
  const scope = scopeOf(workspaceId);
  const list = [...folders.values()];
  if (scope === '*') return list;
  return list.filter((f) => (f.workspaceId || DEFAULT_WORKSPACE_ID) === scope);
}

/** Bookmarks of the active workspace (or a given workspace id / '*'). */
export function allBookmarks(workspaceId) {
  const scope = scopeOf(workspaceId);
  const list = [...bookmarks.values()];
  if (scope === '*') return list;
  return list.filter((b) => (b.workspaceId || DEFAULT_WORKSPACE_ID) === scope);
}

export function getFolder(id) {
  return folders.get(id) || null;
}

export function getBookmark(id) {
  return bookmarks.get(id) || null;
}

export async function saveFolderRecord(folder) {
  await dbPut('folders', folder);
  folders.set(folder.id, folder);
}

export async function saveFolderRecords(list) {
  if (!list.length) return;
  await dbPutMany('folders', list);
  for (const folder of list) folders.set(folder.id, folder);
}

export async function saveBookmarkRecords(list) {
  if (!list.length) return;
  await dbPutMany('bookmarks', list);
  for (const bookmark of list) bookmarks.set(bookmark.id, bookmark);
}

export async function deleteFolderRecord(id) {
  await dbDelete('folders', id);
  folders.delete(id);
}

export async function deleteFolderRecords(ids) {
  if (!ids.length) return;
  await dbDeleteMany('folders', ids);
  for (const id of ids) folders.delete(id);
}

export async function deleteBookmarkRecord(id) {
  await dbDelete('bookmarks', id);
  bookmarks.delete(id);
}

/** Removes all folders and bookmarks of one workspace. */
export async function deleteWorkspaceData(workspaceId) {
  const folderIds = [...folders.values()]
    .filter((f) => (f.workspaceId || DEFAULT_WORKSPACE_ID) === workspaceId)
    .map((f) => f.id);
  const bookmarkIds = [...bookmarks.values()]
    .filter((b) => (b.workspaceId || DEFAULT_WORKSPACE_ID) === workspaceId)
    .map((b) => b.id);
  if (folderIds.length) await dbDeleteMany('folders', folderIds);
  if (bookmarkIds.length) await dbDeleteMany('bookmarks', bookmarkIds);
  for (const id of folderIds) folders.delete(id);
  for (const id of bookmarkIds) bookmarks.delete(id);
  return { foldersRemoved: folderIds.length, bookmarksRemoved: bookmarkIds.length };
}

export async function clearBookmarkData() {
  await Promise.all([dbClear('folders'), dbClear('bookmarks')]);
  folders.clear();
  bookmarks.clear();
  loaded = true; // an empty data set is a valid loaded state
}
