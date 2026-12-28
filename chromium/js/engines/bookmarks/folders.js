// Hamyar: folder operations (multi-level, cycle-safe, per workspace)

import * as data from './data.js';
import { sanitizeFolder } from './model.js';
import { isInside, descendantIds } from './tree.js';

function nextOrderIn(workspaceId, parentId, excludeId = null) {
  let max = -1;
  for (const folder of data.allFolders('*')) {
    if (folder.id === excludeId) continue;
    if ((folder.workspaceId || null) !== workspaceId) continue;
    if ((folder.parentId || null) !== (parentId || null)) continue;
    if (Number.isFinite(folder.order) && folder.order > max) max = folder.order;
  }
  return max + 1;
}

export async function addFolder(input) {
  const source = input && typeof input === 'object' ? input : {};
  const workspaceId = data.validWorkspaceId(source.workspaceId) || data.currentWorkspaceId();
  const parent = source.parentId ? data.getFolder(source.parentId) : null;
  const parentId = parent && (parent.workspaceId || null) === workspaceId ? parent.id : null;
  const now = Date.now();
  const record = sanitizeFolder({
    ...source,
    id: source.id || undefined,
    workspaceId,
    parentId,
    createdAt: now,
    updatedAt: now,
    order: Number.isFinite(source.order) ? source.order : nextOrderIn(workspaceId, parentId),
  });
  if (!record) return null;
  await data.saveFolderRecords([record]);
  return record;
}

/** Moves a folder, its nested folders and all their bookmarks to another workspace. */
async function relocateToWorkspace(folderId, targetWorkspaceId) {
  const all = data.allFolders('*');
  const subtree = descendantIds(all, folderId);
  const now = Date.now();
  let order = nextOrderIn(targetWorkspaceId, null);
  const movedFolders = [];
  for (const folder of all) {
    if (!subtree.has(folder.id)) continue;
    const patch = { ...folder, workspaceId: targetWorkspaceId, updatedAt: now };
    if (folder.id === folderId) {
      patch.parentId = null;
      patch.order = order++;
    }
    movedFolders.push(patch);
  }
  await data.saveFolderRecords(movedFolders);

  const movedBookmarks = data
    .allBookmarks('*')
    .filter((b) => b.folderId && subtree.has(b.folderId))
    .map((b) => ({ ...b, workspaceId: targetWorkspaceId, updatedAt: now }));
  if (movedBookmarks.length) await data.saveBookmarkRecords(movedBookmarks);

  return { foldersMoved: movedFolders.length, bookmarksMoved: movedBookmarks.length };
}

/** Moves one folder subtree to another workspace as a top-level folder. */
export async function moveFolderToWorkspace(folderId, targetWorkspaceId) {
  const folder = data.getFolder(folderId);
  const targetWs = data.validWorkspaceId(targetWorkspaceId);
  if (!folder || !targetWs) return null;
  const currentWs = folder.workspaceId || data.currentWorkspaceId();
  if (currentWs === targetWs) return { foldersMoved: 0, bookmarksMoved: 0 };
  return relocateToWorkspace(folderId, targetWs);
}

export async function updateFolder(id, patch) {
  const current = data.getFolder(id);
  if (!current) return null;
  const changes = patch && typeof patch === 'object' ? patch : {};
  const currentWs = current.workspaceId || data.currentWorkspaceId();
  const targetWs = Object.prototype.hasOwnProperty.call(changes, 'workspaceId')
    ? data.validWorkspaceId(changes.workspaceId) || currentWs
    : currentWs;

  if (targetWs !== currentWs) {
    await relocateToWorkspace(id, targetWs);
    const remaining = { ...changes };
    delete remaining.workspaceId;
    return updateFolder(id, remaining);
  }

  const merged = {
    ...current,
    ...changes,
    id: current.id,
    workspaceId: currentWs,
    createdAt: current.createdAt,
    updatedAt: Date.now(),
  };
  if (Object.prototype.hasOwnProperty.call(changes, 'parentId')) {
    const parentRaw = changes.parentId || null;
    if (parentRaw) {
      const parent = data.getFolder(parentRaw);
      if (!parent || (parent.workspaceId || null) !== currentWs) return null;
      if (isInside(data.allFolders(currentWs), id, parentRaw)) {
        return null; // missing parent, self-parenting or a cycle
      }
    }
    merged.parentId = parentRaw;
  }
  const record = sanitizeFolder(merged, current.order);
  if (!record) return null;
  await data.saveFolderRecords([record]);
  return record;
}

export async function moveFolder(id, newParentId) {
  const current = data.getFolder(id);
  if (!current) return false;
  const ws = current.workspaceId || data.currentWorkspaceId();
  const parentRaw = newParentId || null;
  if (parentRaw) {
    if (parentRaw === id) return false;
    const parent = data.getFolder(parentRaw);
    if (!parent || (parent.workspaceId || null) !== ws) return false;
    if (isInside(data.allFolders(ws), id, parentRaw)) return false; // cannot move into its own subtree
  }
  await data.saveFolderRecords([
    { ...current, parentId: parentRaw, order: nextOrderIn(ws, parentRaw), updatedAt: Date.now() },
  ]);
  return true;
}

export async function toggleFolderPin(id) {
  const current = data.getFolder(id);
  if (!current) return null;
  return updateFolder(id, { pinned: !current.pinned });
}

export async function reorderFolders(idsInOrder) {
  const now = Date.now();
  const updated = [];
  let order = 0;
  for (const id of idsInOrder) {
    const current = data.getFolder(id);
    if (!current) continue;
    if (current.order !== order) updated.push({ ...current, order, updatedAt: now });
    order++;
  }
  if (updated.length) await data.saveFolderRecords(updated);
  return updated.length;
}

/**
 * Removes a folder and its nested folders.
 * Bookmarks inside them move to the removed folder's parent, so nothing is lost.
 */
export async function removeFolder(id) {
  const target = data.getFolder(id);
  if (!target) return null;
  const ws = target.workspaceId || data.currentWorkspaceId();
  const all = data.allFolders(ws);
  const parent = target.parentId ? data.getFolder(target.parentId) : null;
  const parentId = parent && (parent.workspaceId || null) === ws ? parent.id : null;
  const removeIds = descendantIds(all, id);
  const now = Date.now();
  const moved = [];
  let order = nextOrderIn(ws, parentId);
  for (const bookmark of data.allBookmarks('*')) {
    if (bookmark.folderId && removeIds.has(bookmark.folderId)) {
      moved.push({ ...bookmark, workspaceId: ws, folderId: parentId, order: order++, updatedAt: now });
    }
  }
  if (moved.length) await data.saveBookmarkRecords(moved);
  await data.deleteFolderRecords([...removeIds]);
  return { foldersRemoved: removeIds.size, bookmarksMoved: moved.length };
}
