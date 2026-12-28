// همیار: settings panel: bookmark manager (lists, folders, import/export)

import { activeWorkspace } from './store.js';
import { $, el, toast, fmtNum } from './ui.js';
import { icon } from './ui/icons.js';
import { t } from './i18n/index.js';
import { makeFav } from './shortcuts.js';
import { hostOf } from './core/url.js';
import * as data from './engines/bookmarks/data.js';
import { toggleBookmarkPin, searchBookmarks, compareBookmarks } from './engines/bookmarks/bookmarks.js';
import { toggleFolderPin } from './engines/bookmarks/folders.js';
import { flattenFolders, countByFolder } from './engines/bookmarks/tree.js';
import {
  bookmarksToJson,
  bookmarksToHtml,
  parseBookmarkImport,
  applyBookmarkImport,
} from './engines/bookmarks/transfer.js';
import {
  BOOKMARKS_EVENT,
  notifyBookmarks,
  openBookmarkDialog,
  openFolderDialog,
} from './bookmarks-ui.js';
import { LANGUAGE_EVENT } from './events.js';

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function rowButton(iconName, label, onClick, active = false) {
  const btn = el('button', 'row-btn' + (active ? ' active' : ''));
  btn.type = 'button';
  btn.title = label;
  btn.setAttribute('aria-label', label);
  if (active) btn.setAttribute('aria-pressed', 'true');
  btn.innerHTML = icon(iconName, 14);
  btn.addEventListener('click', onClick);
  return btn;
}

function renderStats() {
  const folders = data.allFolders();
  const bookmarks = data.allBookmarks();
  const hidden = bookmarks.filter((b) => b.hidden).length;
  const pinned = bookmarks.filter((b) => b.pinned).length;
  const parts = [t('bmTab.stats', { bm: fmtNum(bookmarks.length), folders: fmtNum(folders.length) })];
  if (pinned) parts.push(t('bmTab.pinned', { n: fmtNum(pinned) }));
  if (hidden) parts.push(t('bmTab.hidden', { n: fmtNum(hidden) }));
  $('bmStats').textContent = parts.join(' · ');
}

function renderFolderRows() {
  const box = $('panelFolders');
  box.replaceChildren();
  const folders = data.allFolders();
  const counts = countByFolder(data.allBookmarks());
  const flat = flattenFolders(folders);

  if (!flat.length) {
    box.append(el('p', 'empty-text', t('bmTab.noFolder')));
    return;
  }

  for (const { folder, depth } of flat) {
    const row = el('div', 'row');
    row.style.paddingInlineStart = `${10 + depth * 14}px`;

    const dot = el('span', 'folder-dot');
    dot.dataset.color = folder.color;

    const meta = el('div', 'row-meta');
    meta.append(el('span', 'row-name', `${folder.icon} ${folder.name}`));
    meta.append(el('span', 'row-sub', t('ws.bookmarks', { n: fmtNum(counts.get(folder.id) || 0) })));

    const pin = rowButton(
      'pin',
      folder.pinned ? t('bmTab.unpinFolder') : t('bmTab.pinFolder'),
      async () => {
        await toggleFolderPin(folder.id);
        notifyBookmarks();
      },
      folder.pinned
    );

    const edit = rowButton('edit', t('bmTab.editFolder', { name: folder.name }), () => openFolderDialog(folder));

    row.append(dot, meta, pin, edit);
    box.append(row);
  }
}

function renderBookmarkRows() {
  const box = $('panelBookmarks');
  box.replaceChildren();
  const query = $('bmPanelSearch').value.trim();
  const sort = activeWorkspace().settings.bookmarkSort || 'manual';
  const list = query
    ? searchBookmarks(query, { includeHidden: true, sort })
    : [...data.allBookmarks()].sort(compareBookmarks(sort));

  if (!list.length) {
    box.append(el('p', 'empty-text', query ? t('bmTab.nothing') : t('bmTab.noBookmark')));
    return;
  }

  for (const bookmark of list) {
    const row = el('div', 'row');

    const meta = el('div', 'row-meta');
    const titleRow = el('span', 'row-name');
    titleRow.append(document.createTextNode(bookmark.title));
    if (bookmark.pinned) titleRow.append(el('span', 'row-badge', t('bmTab.pin')));
    if (bookmark.hidden) titleRow.append(el('span', 'row-badge muted', t('bmTab.hiddenBadge')));

    const bits = [hostOf(bookmark.url)];
    if (bookmark.tags && bookmark.tags.length) bits.push('#' + bookmark.tags.join(' #'));
    const folder = bookmark.folderId ? data.getFolder(bookmark.folderId) : null;
    if (folder) bits.push(folder.name);
    meta.append(titleRow, el('span', 'row-sub', bits.join(' · ')));

    const pin = rowButton(
      'pin',
      bookmark.pinned
        ? t('bmTab.unpinBookmark', { title: bookmark.title })
        : t('bmTab.pinBookmark', { title: bookmark.title }),
      async () => {
        await toggleBookmarkPin(bookmark.id);
        notifyBookmarks();
      },
      bookmark.pinned
    );

    const edit = rowButton('edit', t('bmTab.editBookmark', { title: bookmark.title }), () =>
      openBookmarkDialog(bookmark)
    );

    row.append(makeFav(bookmark, true), meta, pin, edit);
    box.append(row);
  }
}

function renderAll() {
  if (!$('panelBookmarks')) return;
  renderStats();
  renderFolderRows();
  renderBookmarkRows();
}

async function onImportFile() {
  const input = $('bmImportFile');
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;

  try {
    const parsed = parseBookmarkImport(await file.text());
    const label = parsed.format === 'html' ? 'HTML' : 'JSON';
    const ok = window.confirm(
      t('bmTab.importConfirm', {
        format: label,
        folders: fmtNum(parsed.folders.length),
        bookmarks: fmtNum(parsed.bookmarks.length),
      })
    );
    if (!ok) return;
    const result = await applyBookmarkImport(parsed);
    notifyBookmarks();
    let message = t('bmTab.imported', {
      bm: fmtNum(result.bookmarksAdded),
      folders: fmtNum(result.foldersAdded),
    });
    if (result.bookmarksSkipped) {
      message += t('bmTab.skipped', { n: fmtNum(result.bookmarksSkipped) });
    }
    toast(message);
  } catch {
    toast(t('bmTab.importFailed'));
  }
}

export function initBookmarksPanel() {
  if (!$('panelBookmarks')) return;

  $('bmNewBtn').addEventListener('click', () => openBookmarkDialog(null));
  $('bmNewFolderBtn').addEventListener('click', () => openFolderDialog(null, null));

  $('bmExportJsonBtn').addEventListener('click', () => {
    download(
      'hamyar-bookmarks.json',
      bookmarksToJson(data.allFolders(), data.allBookmarks()),
      'application/json'
    );
    toast(t('bmTab.jsonReady'));
  });

  $('bmExportHtmlBtn').addEventListener('click', () => {
    download('hamyar-bookmarks.html', bookmarksToHtml(data.allFolders(), data.allBookmarks()), 'text/html');
    toast(t('bmTab.htmlReady'));
  });

  $('bmImportBtn').addEventListener('click', () => $('bmImportFile').click());
  $('bmImportFile').addEventListener('change', onImportFile);
  $('bmPanelSearch').addEventListener('input', renderBookmarkRows);

  document.addEventListener(BOOKMARKS_EVENT, renderAll);
  document.addEventListener('nexora:update', renderAll);
  document.addEventListener(LANGUAGE_EVENT, renderAll);
  renderAll();
}
