// Hamyar: Netscape bookmark HTML (the browser export format) parser and builder.
// Works in the browser and in Node (no DOM dependency).

const TAG_RE = /<(\/?)([a-zA-Z0-9]+)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/g;

function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, code) => {
    const c = code.toLowerCase();
    if (c === 'amp') return '&';
    if (c === 'lt') return '<';
    if (c === 'gt') return '>';
    if (c === 'quot') return '"';
    if (c === 'apos') return "'";
    if (c === 'nbsp') return ' ';
    const n = c.startsWith('#x') ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    try {
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    } catch {
      return '';
    }
  });
}

export function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlAttr(value) {
  return escapeHtmlText(value).replace(/"/g, '&quot;');
}

function attrValue(attrs, name) {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = re.exec(attrs || '');
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
}

// ADD_DATE in browser exports is Unix time in seconds.
function attrNumber(attrs, name) {
  const n = Number(attrValue(attrs, name));
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 1e12 ? n * 1000 : n;
}

function cleanText(text) {
  return decodeEntities(String(text || '').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses a Netscape Bookmark file into plain records.
 * Folders keep the nesting with temporary ids ('hf1', 'hf2', ...); bookmark.folderId points to them.
 */
export function parseNetscapeHtml(html) {
  const text = String(html || '');
  const folders = [];
  const bookmarks = [];
  const stack = [null];
  let pendingFolder = null;
  let pendingDate = null;
  let mode = null;
  let buffer = '';
  let pendingHref = '';
  let pendingTags = [];
  let pendingAddDate = null;
  let counter = 0;

  TAG_RE.lastIndex = 0;
  let match;
  while ((match = TAG_RE.exec(text))) {
    const [, closing, rawName, rawAttrs, textChunk] = match;
    if (textChunk !== undefined) {
      if (mode) buffer += textChunk;
      continue;
    }
    const name = rawName.toLowerCase();
    const attrs = rawAttrs || '';

    if (name === 'h3') {
      if (closing) {
        const title = cleanText(buffer);
        if (title) pendingFolder = { name: title, addDate: pendingDate };
        buffer = '';
        mode = null;
      } else {
        buffer = '';
        mode = 'h3';
        pendingDate = attrNumber(attrs, 'add_date');
      }
    } else if (name === 'a') {
      if (closing) {
        const href = pendingHref;
        const title = cleanText(buffer);
        if (href) {
          bookmarks.push({
            folderId: stack[stack.length - 1],
            title: title || href,
            url: href,
            tags: pendingTags,
            addDate: pendingAddDate,
          });
        }
        buffer = '';
        mode = null;
        pendingHref = '';
        pendingTags = [];
        pendingAddDate = null;
      } else {
        buffer = '';
        mode = 'a';
        pendingHref = cleanText(attrValue(attrs, 'href'));
        const tagsRaw = cleanText(attrValue(attrs, 'tags'));
        pendingTags = tagsRaw
          ? tagsRaw
              .split(',')
              .map((tag) => tag.trim())
              .filter(Boolean)
          : [];
        pendingAddDate = attrNumber(attrs, 'add_date');
      }
    } else if (name === 'dl') {
      if (!closing) {
        if (pendingFolder) {
          const id = 'hf' + ++counter;
          folders.push({
            id,
            parentId: stack[stack.length - 1],
            name: pendingFolder.name,
            addDate: pendingFolder.addDate,
          });
          stack.push(id);
          pendingFolder = null;
        } else {
          // root list or a stray list: keep the current parent and match the closing tag
          stack.push(stack[stack.length - 1]);
        }
      } else if (stack.length > 1) {
        stack.pop();
      }
    }
  }
  return { folders, bookmarks };
}

function addMs(addDate) {
  return Number.isFinite(addDate) && addDate > 0 ? Math.floor(addDate / 1000) : 0;
}

/** Builds a Netscape bookmark file from folders and bookmarks. */
export function buildNetscapeHtml(folders, bookmarks) {
  const folderIds = new Set(folders.map((f) => f.id));
  const children = new Map();
  for (const f of folders) {
    const parent = f.parentId && folderIds.has(f.parentId) ? f.parentId : null;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(f);
  }
  for (const list of children.values()) {
    list.sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (a.order || 0) - (b.order || 0) ||
        String(a.name).localeCompare(String(b.name), 'fa')
    );
  }
  const inFolder = new Map();
  for (const b of bookmarks) {
    const parent = b.folderId && folderIds.has(b.folderId) ? b.folderId : null;
    if (!inFolder.has(parent)) inFolder.set(parent, []);
    inFolder.get(parent).push(b);
  }
  for (const list of inFolder.values()) {
    list.sort((a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt || 0) - (b.createdAt || 0));
  }

  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. It will be read and overwritten. -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
  ];
  const pad = (depth) => '    '.repeat(depth);
  const writeBookmark = (b, depth) => {
    const tags = b.tags && b.tags.length ? ` TAGS="${escapeHtmlAttr(b.tags.join(','))}"` : '';
    lines.push(
      `${pad(depth)}<DT><A HREF="${escapeHtmlAttr(b.url)}" ADD_DATE="${addMs(b.createdAt)}"${tags}>${escapeHtmlText(b.title)}</A>`
    );
  };
  const visited = new Set();
  const writeFolder = (folder, depth) => {
    if (visited.has(folder.id)) return;
    visited.add(folder.id);
    lines.push(
      `${pad(depth)}<DT><H3 ADD_DATE="${addMs(folder.createdAt)}">${escapeHtmlText(folder.name)}</H3>`
    );
    lines.push(`${pad(depth)}<DD><DL><p>`);
    for (const b of inFolder.get(folder.id) || []) writeBookmark(b, depth + 1);
    for (const child of children.get(folder.id) || []) writeFolder(child, depth + 1);
    lines.push(`${pad(depth)}</DL><p>`);
  };
  for (const b of inFolder.get(null) || []) writeBookmark(b, 1);
  for (const f of children.get(null) || []) writeFolder(f, 1);
  lines.push('</DL><p>');
  return lines.join('\n') + '\n';
}
