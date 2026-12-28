// Hamyar: workspace operations: list, create, edit, duplicate, delete, switch, default

import { state, save } from '../../store.js';
import {
  MAX_WORKSPACES,
  WORKSPACE_ICONS,
  WORKSPACE_ICON_KEYS,
  WORKSPACE_COLORS,
  createWorkspace as buildWorkspace,
  sanitizeWorkspace,
  newWorkspaceId,
} from '../../core/schema.js';
import * as data from '../bookmarks/data.js';
import { newId } from '../bookmarks/model.js';

export { WORKSPACE_ICONS, WORKSPACE_ICON_KEYS, WORKSPACE_COLORS, MAX_WORKSPACES };

function nextOrder() {
  return (
    state.workspaces.reduce(
      (max, w) => Math.max(max, Number.isFinite(w.order) ? w.order : 0),
      -1
    ) + 1
  );
}

export function listWorkspaces() {
  return [...state.workspaces].sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function getWorkspace(id) {
  return state.workspaces.find((w) => w.id === id) || null;
}

export function activeWorkspaceId() {
  const active = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
  return active ? active.id : state.workspaces[0].id;
}

export function workspaceCounts(workspaceId) {
  return {
    folders: data.allFolders(workspaceId).length,
    bookmarks: data.allBookmarks(workspaceId).length,
  };
}

export async function switchWorkspace(id) {
  if (typeof id !== 'string' || !getWorkspace(id)) return false;
  if (state.activeWorkspaceId === id) return true;
  state.activeWorkspaceId = id;
  save(true);
  return true;
}

/** Creates a fresh workspace with default settings. Returns null at the limit. */
export async function createNewWorkspace(input = {}) {
  if (state.workspaces.length >= MAX_WORKSPACES) return null;
  const source = input && typeof input === 'object' ? input : {};
  const name = typeof source.name === 'string' ? source.name.trim() : '';
  if (!name) return null;
  const workspace = buildWorkspace({
    name,
    icon: source.icon,
    color: source.color,
    order: nextOrder(),
  });
  if (!workspace) return null;
  state.workspaces.push(workspace);
  save(true);
  return workspace;
}

/** Renames or restyles a workspace. Settings are not changed here. */
export async function updateWorkspace(id, patch) {
  const current = getWorkspace(id);
  if (!current) return null;
  const changes = patch && typeof patch === 'object' ? patch : {};
  const merged = {
    ...current,
    ...changes,
    id: current.id,
    order: current.order,
    createdAt: current.createdAt,
    updatedAt: Date.now(),
  };
  const record = sanitizeWorkspace(merged, current.order);
  if (!record) return null;
  const index = state.workspaces.findIndex((w) => w.id === id);
  state.workspaces[index] = record;
  save(true);
  return record;
}

/** Copies a workspace: settings, tasks, note, shortcuts, folders and bookmarks. */
export async function duplicateWorkspace(id) {
  if (state.workspaces.length >= MAX_WORKSPACES) return null;
  const source = getWorkspace(id);
  if (!source) return null;
  const order = nextOrder();
  const now = Date.now();
  const copy = structuredClone(source);
  copy.id = newWorkspaceId();
  copy.name = `${source.name} (کپی)`.slice(0, 40);
  copy.order = order;
  copy.createdAt = now;
  copy.updatedAt = now;

  const record = sanitizeWorkspace(copy, order);
  if (!record) return null;

  const folderIdMap = new Map();
  const sourceFolders = data.allFolders(source.id);
  for (const folder of sourceFolders) folderIdMap.set(folder.id, newId('f'));
  const newFolders = sourceFolders.map((folder) => ({
    ...folder,
    id: folderIdMap.get(folder.id),
    workspaceId: record.id,
    parentId:
      folder.parentId && folderIdMap.has(folder.parentId) ? folderIdMap.get(folder.parentId) : null,
  }));
  const newBookmarks = data.allBookmarks(source.id).map((bookmark) => ({
    ...bookmark,
    id: newId('b'),
    workspaceId: record.id,
    folderId:
      bookmark.folderId && folderIdMap.has(bookmark.folderId)
        ? folderIdMap.get(bookmark.folderId)
        : null,
  }));

  state.workspaces.push(record);
  if (newFolders.length) await data.saveFolderRecords(newFolders);
  if (newBookmarks.length) await data.saveBookmarkRecords(newBookmarks);
  save(true);
  return record;
}

/** Deletes a workspace with its folders and bookmarks. The last workspace stays. */
export async function removeWorkspace(id) {
  const removed = getWorkspace(id);
  if (!removed) return { ok: false, reason: 'missing' };
  if (state.workspaces.length <= 1) return { ok: false, reason: 'last' };

  state.workspaces = state.workspaces.filter((w) => w.id !== id);
  const result = await data.deleteWorkspaceData(id);
  const fallback = listWorkspaces()[0].id;
  if (state.defaultWorkspaceId === id) state.defaultWorkspaceId = fallback;
  if (state.activeWorkspaceId === id) state.activeWorkspaceId = fallback;
  save(true);
  return { ok: true, name: removed.name, ...result };
}

export async function setDefaultWorkspace(id) {
  if (!getWorkspace(id)) return false;
  state.defaultWorkspaceId = id;
  save(true);
  return true;
}

export async function setUseDefaultOnStart(enabled) {
  state.useDefaultOnStart = !!enabled;
  save();
  return state.useDefaultOnStart;
}

/** Saves a new workspace order; ids must be a permutation of the current workspaces. */
export async function reorderWorkspaces(ids) {
  if (!Array.isArray(ids)) return false;
  const ordered = [];
  for (const id of ids) {
    const ws = getWorkspace(id);
    if (ws && !ordered.includes(ws)) ordered.push(ws);
  }
  for (const ws of state.workspaces) {
    if (!ordered.includes(ws)) ordered.push(ws);
  }
  if (ordered.length !== state.workspaces.length) return false;
  ordered.forEach((ws, index) => {
    ws.order = index;
  });
  state.workspaces = ordered;
  save(true);
  return true;
}
