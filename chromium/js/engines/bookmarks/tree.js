// Hamyar: folder tree helpers (pure functions over plain arrays)

export function compareFolders(a, b) {
  const pinnedA = !!a.pinned;
  const pinnedB = !!b.pinned;
  if (pinnedA !== pinnedB) return pinnedA ? -1 : 1;
  if ((a.order || 0) !== (b.order || 0)) return (a.order || 0) - (b.order || 0);
  return String(a.name).localeCompare(String(b.name), 'fa');
}

export function folderExists(folders, id) {
  return !!id && folders.some((f) => f.id === id);
}

/** Direct child folders of parentId (null = top level), in display order. */
export function childrenOf(folders, parentId) {
  return folders
    .filter((f) => (f.parentId || null) === (parentId || null))
    .sort(compareFolders);
}

/** Ids of the folder and all its nested folders. */
export function descendantIds(folders, folderId) {
  const out = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parentId && out.has(f.parentId) && !out.has(f.id)) {
        out.add(f.id);
        grew = true;
      }
    }
  }
  return out;
}

/** True when targetId is the folder itself or one of its nested folders. */
export function isInside(folders, folderId, targetId) {
  if (!folderId || !targetId) return false;
  if (folderId === targetId) return true;
  return descendantIds(folders, folderId).has(targetId);
}

/** Chain from the top-level folder down to folderId; [] for root. */
export function folderPath(folders, folderId) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path = [];
  const seen = new Set();
  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : null;
  }
  return path;
}

/** Flattens the folder tree to [{ folder, depth }] in display order; orphans become roots. */
export function flattenFolders(folders) {
  const ids = new Set(folders.map((f) => f.id));
  const children = new Map();
  for (const f of folders) {
    const parent = f.parentId && ids.has(f.parentId) ? f.parentId : null;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(f);
  }
  for (const list of children.values()) list.sort(compareFolders);

  const out = [];
  const visited = new Set();
  const walk = (parentId, depth) => {
    for (const folder of children.get(parentId) || []) {
      if (visited.has(folder.id)) continue;
      visited.add(folder.id);
      out.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);

  // safety: folders caught in a broken cycle still show up at the end
  for (const folder of folders) {
    if (!visited.has(folder.id)) {
      visited.add(folder.id);
      out.push({ folder, depth: 0 });
    }
  }
  return out;
}

/** Direct bookmark count for every folder id ('root' when folderId is null). */
export function countByFolder(bookmarks) {
  const counts = new Map();
  for (const b of bookmarks) {
    const key = b.folderId || 'root';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}
