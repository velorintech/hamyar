// Hamyar: bookmark import/export (JSON and Netscape HTML) plus helpers for full backups

import * as data from './data.js';
import { MAX, newId, sanitizeBookmark, sanitizeFolder, parseTags } from './model.js';
import { parseNetscapeHtml, buildNetscapeHtml } from './html.js';

export const BOOKMARK_JSON_KIND = 'bookmarks';

export function bookmarksToJson(folders, bookmarks) {
  return JSON.stringify(
    {
      app: 'nexora',
      kind: BOOKMARK_JSON_KIND,
      version: 1,
      exportedAt: new Date().toISOString(),
      folders,
      bookmarks,
    },
    null,
    2
  );
}

export function bookmarksToHtml(folders, bookmarks) {
  return buildNetscapeHtml(folders, bookmarks);
}

function parseJsonBookmarks(obj) {
  let rawFolders = [];
  let rawBookmarks = [];
  if (Array.isArray(obj)) {
    rawBookmarks = obj;
  } else if (obj && typeof obj === 'object') {
    if (Array.isArray(obj.folders)) rawFolders = obj.folders;
    if (Array.isArray(obj.bookmarks)) rawBookmarks = obj.bookmarks;
    else if (Array.isArray(obj.items)) rawBookmarks = obj.items;
  }
  if (!rawFolders.length && !rawBookmarks.length) throw new Error('empty');

  const folders = [];
  rawFolders.slice(0, MAX.importItems).forEach((raw, index) => {
    const candidate = raw && typeof raw === 'object' ? raw : {};
    const tempId =
      typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : 'jf' + index;
    const record = sanitizeFolder(
      { ...candidate, id: tempId, order: Number.isFinite(candidate.order) ? candidate.order : index },
      index
    );
    if (record) folders.push(record);
  });
  const knownIds = new Set(folders.map((f) => f.id));
  for (const folder of folders) {
    if (folder.parentId && !knownIds.has(folder.parentId)) folder.parentId = null;
    if (folder.parentId === folder.id) folder.parentId = null;
  }

  const bookmarks = [];
  rawBookmarks.slice(0, MAX.importItems).forEach((raw, index) => {
    const candidate = raw && typeof raw === 'object' ? raw : {};
    const record = sanitizeBookmark(
      {
        ...candidate,
        folderId: knownIds.has(candidate.folderId) ? candidate.folderId : null,
        order: Number.isFinite(candidate.order) ? candidate.order : index,
      },
      index
    );
    if (record) bookmarks.push(record);
  });

  if (!folders.length && !bookmarks.length) throw new Error('empty');
  return { folders, bookmarks };
}

/**
 * Reads JSON or HTML bookmark text without changing stored data.
 * Returns { format, folders, bookmarks } with validated records and temporary folder ids.
 * Throws when the text is not a supported bookmark file.
 */
export function parseBookmarkImport(text) {
  const source = String(text || '').trim();
  if (!source) throw new Error('empty');

  if (source.startsWith('{') || source.startsWith('[')) {
    let obj;
    try {
      obj = JSON.parse(source);
    } catch {
      throw new Error('invalid-json');
    }
    const parsed = parseJsonBookmarks(obj);
    return { format: 'json', folders: parsed.folders, bookmarks: parsed.bookmarks };
  }

  if (/<a\b|<dl\b|<dt\b/i.test(source)) {
    const raw = parseNetscapeHtml(source);
    const folders = [];
    raw.folders.slice(0, MAX.importItems).forEach((folder, index) => {
      const record = sanitizeFolder(
        { ...folder, order: index, createdAt: folder.addDate || undefined },
        index
      );
      if (record) folders.push(record);
    });
    const folderIds = new Set(folders.map((f) => f.id));
    const bookmarks = [];
    raw.bookmarks.slice(0, MAX.importItems).forEach((bookmark, index) => {
      const record = sanitizeBookmark(
        {
          title: bookmark.title,
          url: bookmark.url,
          tags: parseTags(bookmark.tags),
          folderId: bookmark.folderId && folderIds.has(bookmark.folderId) ? bookmark.folderId : null,
          order: index,
          createdAt: bookmark.addDate || undefined,
        },
        index
      );
      if (record) bookmarks.push(record);
    });
    if (!folders.length && !bookmarks.length) throw new Error('empty');
    return { format: 'html', folders, bookmarks };
  }

  throw new Error('unknown-format');
}

/**
 * Adds parsed folders and bookmarks to the current data set.
 * Folder ids are always regenerated (nesting is preserved), duplicate URLs are skipped.
 */
export async function applyBookmarkImport(parsed, { allowDuplicates = false } = {}) {
  const source = parsed && typeof parsed === 'object' ? parsed : {};
  const incomingFolders = Array.isArray(source.folders)
    ? source.folders.slice(0, MAX.importItems)
    : [];
  const incomingBookmarks = Array.isArray(source.bookmarks)
    ? source.bookmarks.slice(0, MAX.importItems)
    : [];
  const activeWs = data.currentWorkspaceId();
  // Records from a full backup keep their workspace when it still exists; others go to the active one.
  const workspaceFor = (record) => data.validWorkspaceId(record && record.workspaceId) || activeWs;

  const byOldId = new Map();
  for (const raw of incomingFolders) {
    const record = sanitizeFolder(raw);
    if (!record || byOldId.has(record.id)) continue;
    byOldId.set(record.id, record);
  }
  const map = new Map();
  for (const id of byOldId.keys()) map.set(id, newId('f'));

  const parentOf = (folder) => {
    const p = folder.parentId;
    return p && byOldId.has(p) && p !== folder.id ? p : null;
  };
  const resolveParent = (oldId) => {
    const seen = new Set([oldId]);
    let current = parentOf(byOldId.get(oldId));
    const resolved = current;
    while (current) {
      if (seen.has(current)) return null; // a cycle in the imported file: treat as top level
      seen.add(current);
      current = parentOf(byOldId.get(current));
    }
    return resolved;
  };

  const ctx = { done: new Set(), visiting: new Set(), foldersAdded: 0 };
  const createFolder = async (oldId) => {
    if (ctx.done.has(oldId) || ctx.visiting.has(oldId)) return;
    const folder = byOldId.get(oldId);
    if (!folder) return;
    ctx.visiting.add(oldId);
    const workspaceId = workspaceFor(folder);
    const parentOld = resolveParent(oldId);
    if (parentOld) await createFolder(parentOld);
    const parentNewId = parentOld ? map.get(parentOld) : null;
    const parentRecord = parentNewId ? data.getFolder(parentNewId) : null;
    const parentNew =
      parentRecord && parentRecord.workspaceId === workspaceId ? parentRecord.id : null;
    const record = sanitizeFolder(
      { ...folder, id: map.get(oldId), workspaceId, parentId: parentNew },
      ctx.foldersAdded
    );
    if (record) {
      await data.saveFolderRecords([record]);
      ctx.foldersAdded++;
    }
    ctx.visiting.delete(oldId);
    ctx.done.add(oldId);
  };
  for (const id of byOldId.keys()) await createFolder(id);

  const knownKeys = new Set(
    allowDuplicates ? [] : data.allBookmarks('*').map((b) => `${b.workspaceId}|${b.url}`)
  );
  let bookmarksAdded = 0;
  let bookmarksSkipped = 0;
  for (const raw of incomingBookmarks) {
    const candidate = sanitizeBookmark(raw, bookmarksAdded);
    if (!candidate) {
      bookmarksSkipped++;
      continue;
    }
    const workspaceId = workspaceFor(candidate);
    const dedupeKey = `${workspaceId}|${candidate.url}`;
    if (!allowDuplicates && knownKeys.has(dedupeKey)) {
      bookmarksSkipped++;
      continue;
    }
    const mappedFolder =
      candidate.folderId && map.has(candidate.folderId) ? map.get(candidate.folderId) : null;
    const folderRecord = mappedFolder ? data.getFolder(mappedFolder) : null;
    const folderId =
      folderRecord && folderRecord.workspaceId === workspaceId ? folderRecord.id : null;
    const record = sanitizeBookmark({
      ...candidate,
      id: newId('b'),
      workspaceId,
      folderId,
      updatedAt: Date.now(),
    });
    if (!record) {
      bookmarksSkipped++;
      continue;
    }
    await data.saveBookmarkRecords([record]);
    if (!allowDuplicates) knownKeys.add(dedupeKey);
    bookmarksAdded++;
  }

  return { foldersAdded: ctx.foldersAdded, bookmarksAdded, bookmarksSkipped };
}
