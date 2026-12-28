// Hamyar: dashboard bookmarks board, dialogs and drag & drop

import { addFavicon } from './link-meta.js';
import { activeWorkspace, normalizeUrl, hostOf } from './store.js';
import { $, el, toast, fmtNum } from './ui.js';
import { icon } from './ui/icons.js';
import { t } from './i18n/index.js';
import { makeFav } from './shortcuts.js';
import { BOOKMARKS_EVENT, WORKSPACES_EVENT, LANGUAGE_EVENT } from './events.js';
import * as data from './engines/bookmarks/data.js';
import {
  addBookmark,
  updateBookmark,
  removeBookmark,
  moveBookmark,
  reorderBookmarks,
  bookmarksInFolder,
  searchBookmarks,
  findDuplicateByUrl,
  compareBookmarks,
} from './engines/bookmarks/bookmarks.js';
import { addFolder, updateFolder, removeFolder, moveFolder } from './engines/bookmarks/folders.js';
import {
  childrenOf,
  folderPath,
  flattenFolders,
  countByFolder,
  descendantIds,
} from './engines/bookmarks/tree.js';
import { listWorkspaces } from './engines/workspaces/workspaces.js';
import { FOLDER_ICONS, FOLDER_COLORS, parseTags } from './engines/bookmarks/model.js';
import { recordActivity } from './engines/activity/log.js';

export { BOOKMARKS_EVENT };

export function notifyBookmarks() {
  document.dispatchEvent(new CustomEvent(BOOKMARKS_EVENT));
}

let currentFolderId = null;
let searchQuery = '';
let searchTimer = null;
let editingBookmarkId = null;
let editingFolderId = null;
let pickedIcon = FOLDER_ICONS[0];
let pickedColor = FOLDER_COLORS[0];
let dragPayload = null;

/* ======================= board ======================= */

function showFormError(id, message) {
  const node = $(id);
  if (!node) return;
  node.textContent = message;
  node.hidden = !message;
}

function renderFoldersRow(allFolders, counts) {
  const row = $('bmFolders');
  row.replaceChildren();

  const root = el('button', 'folder-chip root' + (!searchQuery && currentFolderId === null ? ' active' : ''));
  root.type = 'button';
  root.dataset.root = '1';
  root.title = t('board.allTitle');
  root.append(el('span', 'fc-name', t('board.all')));
  if (counts.get('root')) root.append(el('span', 'fc-count', fmtNum(counts.get('root'))));
  row.append(root);

  const list = [...childrenOf(allFolders, null), ...(currentFolderId ? childrenOf(allFolders, currentFolderId) : [])];
  const seen = new Set();
  for (const folder of list) {
    if (seen.has(folder.id)) continue;
    seen.add(folder.id);
    const chip = el('button', 'folder-chip');
    chip.type = 'button';
    chip.draggable = true;
    chip.dataset.folderId = folder.id;
    chip.dataset.color = folder.color;
    chip.title = folder.name;
    chip.append(el('span', 'fc-ico', folder.icon), el('span', 'fc-name', folder.name));
    if (counts.get(folder.id)) chip.append(el('span', 'fc-count', fmtNum(counts.get(folder.id))));
    if (!searchQuery && folder.id === currentFolderId) chip.classList.add('active');
    row.append(chip);
  }
}

function renderCrumbs(allFolders, query) {
  const box = $('bmCrumbs');
  box.replaceChildren();
  if (query) {
    box.append(el('span', 'crumb-result', t('board.searchResults', { q: query })));
    return;
  }
  if (!currentFolderId) return;
  const path = folderPath(allFolders, currentFolderId);
  if (!path.length) return;

  const all = el('button', 'crumb', t('board.all'));
  all.type = 'button';
  all.dataset.crumbRoot = '1';
  box.append(all);

  path.forEach((folder, index) => {
    box.append(el('span', 'crumb-sep', '‹'));
    const last = index === path.length - 1;
    const btn = el('button', last ? 'crumb current' : 'crumb', `${folder.icon} ${folder.name}`);
    btn.type = 'button';
    btn.dataset.crumbFolder = folder.id;
    box.append(btn);
  });

  const edit = el('button', 'crumb-edit');
  edit.type = 'button';
  edit.title = t('board.editFolder');
  edit.setAttribute('aria-label', t('board.editFolderAria'));
  edit.innerHTML = icon('edit', 13);
  edit.addEventListener('click', () => openFolderDialog(data.getFolder(currentFolderId)));
  box.append(edit);
}

function bookmarkCell(bookmark, folderLabel) {
  const cell = el('div', 'bm-cell');
  cell.draggable = true;
  cell.dataset.id = bookmark.id;

  const link = el('a', 'bm-card');
  link.href = bookmark.url;
  link.draggable = false;
  link.title = bookmark.title;
  const fav = makeFav(bookmark, false);
  addFavicon(fav, bookmark.url);
  link.append(fav);

  const info = el('div', 'bm-info');
  info.append(el('span', 'bm-title', bookmark.title));

  const meta = el('div', 'bm-meta');
  if (bookmark.pinned) {
    const pin = el('span', 'bm-pin');
    pin.title = t('board.pinned');
    pin.innerHTML = icon('pin', 12);
    meta.append(pin);
  }
  meta.append(el('span', 'bm-host', hostOf(bookmark.url)));
  if (folderLabel) meta.append(el('span', 'bm-folder', folderLabel));
  info.append(meta);

  if (bookmark.tags && bookmark.tags.length) {
    const tagsRow = el('div', 'bm-meta');
    for (const tag of bookmark.tags.slice(0, 2)) tagsRow.append(el('span', 'bm-tag', '#' + tag));
    info.append(tagsRow);
  }

  link.append(info);
  link.addEventListener('click', () => {
    recordActivity('bookmark', bookmark.title);
  });

  const edit = el('button', 'bm-edit');
  edit.type = 'button';
  edit.title = t('board.editBookmark');
  edit.setAttribute('aria-label', t('board.editBookmarkAria', { title: bookmark.title }));
  edit.innerHTML = icon('edit', 13);
  edit.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openBookmarkDialog(bookmark);
  });

  cell.append(link, edit);
  return cell;
}

export function renderBoard() {
  const board = $('bookmarks');
  if (!board || !data.isBookmarkDataLoaded()) return;
  const visible = !!activeWorkspace().settings.showBookmarks;
  board.hidden = !visible;
  if (!visible) return;

  if (currentFolderId && !data.getFolder(currentFolderId)) currentFolderId = null;

  const allFolders = data.allFolders();
  const allBookmarks = data.allBookmarks();
  const counts = countByFolder(allBookmarks);
  const sort = activeWorkspace().settings.bookmarkSort || 'manual';
  const query = searchQuery.trim();

  $('bmCount').textContent = allBookmarks.length
    ? t('board.count', { bm: fmtNum(allBookmarks.length), folders: fmtNum(allFolders.length) })
    : '';

  renderFoldersRow(allFolders, counts);
  renderCrumbs(allFolders, query);

  const grid = $('bmGrid');
  grid.replaceChildren();
  const empty = $('bmEmpty');

  if (query) {
    const results = searchBookmarks(query, { sort });
    for (const bookmark of results) {
      const path = bookmark.folderId ? folderPath(allFolders, bookmark.folderId) : [];
      grid.append(bookmarkCell(bookmark, path.map((f) => f.name).join(' / ')));
    }
    empty.hidden = results.length > 0;
    if (!results.length) empty.textContent = t('board.notFound', { q: query });
    return;
  }

  const list = currentFolderId ? bookmarksInFolder(currentFolderId, { sort }) : allBookmarks.filter((b) => !b.hidden);
  for (const bookmark of list) grid.append(bookmarkCell(bookmark, ''));
  if (list.length) {
    empty.hidden = true;
    return;
  }
  empty.hidden = false;
  if (!allBookmarks.length && !allFolders.length) {
    empty.textContent = t('board.emptyAll');
  } else if (currentFolderId) {
    empty.textContent = t('board.emptyFolder');
  } else {
    empty.textContent = t('board.emptySection');
  }
}

/* ======================= drag & drop ======================= */

function clearDragClasses() {
  const board = $('bookmarks');
  if (!board) return;
  board.querySelectorAll('.drag-over, .dragging').forEach((node) => {
    node.classList.remove('drag-over', 'dragging');
  });
}

function bindingFor(target) {
  if (!target || typeof target.closest !== 'function') return null;
  const chip = target.closest('.folder-chip');
  if (chip) return { kind: 'chip', node: chip };
  const cell = target.closest('.bm-cell');
  if (cell) return { kind: 'cell', node: cell };
  return null;
}

async function dropBookmarkOnBookmark(draggedId, targetId) {
  const dragged = data.getBookmark(draggedId);
  const target = data.getBookmark(targetId);
  if (!dragged || !target) return;

  const folderIds = new Set(data.allFolders().map((f) => f.id));
  const folderOf = (bookmark) =>
    bookmark.folderId && folderIds.has(bookmark.folderId) ? bookmark.folderId : null;
  const targetFolder = folderOf(target);

  if (folderOf(dragged) !== targetFolder) await moveBookmark(draggedId, targetFolder);

  const ordered = data
    .allBookmarks()
    .filter((b) => folderOf(b) === targetFolder)
    .sort(compareBookmarks('manual'))
    .map((b) => b.id)
    .filter((id) => id !== draggedId);
  const index = ordered.indexOf(targetId);
  ordered.splice(index < 0 ? ordered.length : index, 0, draggedId);
  await reorderBookmarks(ordered);
  notifyBookmarks();
  toast(t('board.orderSaved'));
}

async function handleDrop(payload, target) {
  const binding = bindingFor(target);
  if (!binding) return;

  if (binding.kind === 'chip') {
    const chip = binding.node;
    if (payload.type === 'bookmark') {
      const folderId = chip.dataset.root ? null : chip.dataset.folderId;
      const moved = await moveBookmark(payload.id, folderId);
      if (moved) {
        notifyBookmarks();
        toast(folderId ? t('board.movedToFolder') : t('board.movedToAll'));
      }
      return;
    }
    if (payload.type === 'folder') {
      if (chip.dataset.root) {
        const folder = data.getFolder(payload.id);
        if (folder && folder.parentId) {
          const ok = await moveFolder(payload.id, null);
          if (ok) {
            notifyBookmarks();
            toast(t('board.folderTop'));
          }
        }
        return;
      }
      const targetFolderId = chip.dataset.folderId;
      if (!targetFolderId || targetFolderId === payload.id) return;
      const ok = await moveFolder(payload.id, targetFolderId);
      if (ok) {
        notifyBookmarks();
        toast(t('board.folderMoved'));
      } else {
        toast(t('board.folderNoLoop'));
      }
    }
    return;
  }

  if (binding.kind === 'cell' && payload.type === 'bookmark') {
    const targetId = binding.node.dataset.id;
    if (targetId && targetId !== payload.id) await dropBookmarkOnBookmark(payload.id, targetId);
  }
}

function bindBoardInteractions(board) {
  board.addEventListener('click', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const chip = target.closest('.folder-chip');
    if (chip) {
      currentFolderId = chip.dataset.root ? null : chip.dataset.folderId;
      searchQuery = '';
      const search = $('bmSearch');
      if (search && search.value) search.value = '';
      renderBoard();
      return;
    }

    const crumb = target.closest('.crumb');
    if (crumb) {
      if (crumb.classList.contains('current')) return;
      currentFolderId = crumb.dataset.crumbRoot ? null : crumb.dataset.crumbFolder;
      renderBoard();
    }
  });

  board.addEventListener('dragstart', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const cell = target.closest('.bm-cell');
    const chip = target.closest('.folder-chip');
    if (cell) {
      dragPayload = { type: 'bookmark', id: cell.dataset.id };
      cell.classList.add('dragging');
    } else if (chip && chip.dataset.folderId) {
      dragPayload = { type: 'folder', id: chip.dataset.folderId };
      chip.classList.add('dragging');
    } else {
      return;
    }
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      try {
        event.dataTransfer.setData('text/plain', dragPayload.id);
      } catch {
        /* some browsers restrict setData in synthetic events */
      }
    }
  });

  board.addEventListener('dragend', () => {
    dragPayload = null;
    clearDragClasses();
  });

  board.addEventListener('dragover', (event) => {
    if (!dragPayload) return;
    const binding = bindingFor(event.target);
    if (!binding) return;
    let ok = false;
    if (binding.kind === 'chip') {
      ok = dragPayload.type === 'bookmark' || !!binding.node.dataset.folderId;
    } else if (binding.kind === 'cell') {
      ok = dragPayload.type === 'bookmark' && binding.node.dataset.id !== dragPayload.id;
    }
    if (!ok) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    clearDragClasses();
    binding.node.classList.add('drag-over');
  });

  board.addEventListener('dragleave', (event) => {
    if (event.target && event.target.classList && event.relatedTarget === null) {
      event.target.classList.remove('drag-over');
    }
  });

  board.addEventListener('drop', async (event) => {
    if (!dragPayload) return;
    event.preventDefault();
    const payload = dragPayload;
    dragPayload = null;
    clearDragClasses();
    await handleDrop(payload, event.target);
  });
}

/* ======================= dialogs ======================= */

function fillWorkspaceSelect(select, selectedId) {
  select.replaceChildren();
  for (const ws of listWorkspaces()) {
    const option = el('option', '', ws.name);
    option.value = ws.id;
    select.append(option);
  }
  select.value = data.validWorkspaceId(selectedId) || data.currentWorkspaceId();
}

function fillFolderSelect(
  select,
  { selected = null, exclude = null, rootLabel = t('bmDlg.noFolder'), workspaceId = null } = {}
) {
  select.replaceChildren();
  const rootOption = el('option', '', rootLabel);
  rootOption.value = '';
  select.append(rootOption);

  const allFolders = data.allFolders(workspaceId || undefined);
  const excluded = exclude ? descendantIds(allFolders, exclude) : new Set();
  for (const { folder, depth } of flattenFolders(allFolders)) {
    if (excluded.has(folder.id)) continue;
    const option = el('option', '', `${'- '.repeat(depth)}${folder.icon} ${folder.name}`);
    option.value = folder.id;
    select.append(option);
  }
  select.value = selected && [...select.options].some((o) => o.value === selected) ? selected : '';
}

function renderFolderPickers() {
  const iconsBox = $('folderIcons');
  iconsBox.replaceChildren();
  for (const folderIcon of FOLDER_ICONS) {
    const btn = el('button', 'icon-pick' + (folderIcon === pickedIcon ? ' active' : ''), folderIcon);
    btn.type = 'button';
    btn.title = folderIcon;
    btn.setAttribute('aria-label', t('fd.iconLabel', { name: folderIcon }));
    btn.setAttribute('aria-pressed', String(folderIcon === pickedIcon));
    btn.addEventListener('click', () => {
      pickedIcon = folderIcon;
      renderFolderPickers();
    });
    iconsBox.append(btn);
  }

  const colorsBox = $('folderColors');
  colorsBox.replaceChildren();
  for (const color of FOLDER_COLORS) {
    const label = t('color.' + color);
    const btn = el('button', 'color-pick' + (color === pickedColor ? ' active' : ''));
    btn.type = 'button';
    btn.dataset.color = color;
    btn.title = label;
    btn.setAttribute('aria-label', t('fd.colorLabel', { name: label }));
    btn.setAttribute('aria-pressed', String(color === pickedColor));
    btn.addEventListener('click', () => {
      pickedColor = color;
      renderFolderPickers();
    });
    colorsBox.append(btn);
  }
}

export function openBookmarkDialog(bookmark = null, presetFolderId = null) {
  const dialog = $('bmDialog');
  if (!dialog) return;
  editingBookmarkId = bookmark ? bookmark.id : null;
  $('bmDialogTitle').textContent = bookmark ? t('bmDlg.edit') : t('bmDlg.new');
  $('bmTitle').value = bookmark ? bookmark.title : '';
  $('bmUrl').value = bookmark ? bookmark.url : '';
  $('bmTags').value = bookmark ? (bookmark.tags || []).join('، ') : '';
  $('bmDesc').value = bookmark ? bookmark.description || '' : '';
  $('bmPinned').checked = !!(bookmark && bookmark.pinned);
  $('bmHidden').checked = !!(bookmark && bookmark.hidden);
  const targetWorkspaceId = bookmark
    ? bookmark.workspaceId || data.currentWorkspaceId()
    : data.currentWorkspaceId();
  fillWorkspaceSelect($('bmWorkspaceSelect'), targetWorkspaceId);
  const folderId = bookmark ? bookmark.folderId || '' : presetFolderId || currentFolderId || '';
  fillFolderSelect($('bmFolderSelect'), { selected: folderId, workspaceId: targetWorkspaceId });
  $('bmDeleteBtn').hidden = !bookmark;
  showFormError('bmFormError', '');
  dialog.showModal();
  setTimeout(() => (bookmark ? $('bmTitle') : $('bmUrl')).focus(), 30);
}

export function openFolderDialog(folder = null, parentId = null) {
  const dialog = $('folderDialog');
  if (!dialog) return;
  editingFolderId = folder ? folder.id : null;
  $('folderDialogTitle').textContent = folder ? t('fd.edit') : t('fd.new');
  $('folderName').value = folder ? folder.name : '';
  $('folderPinned').checked = !!(folder && folder.pinned);
  pickedIcon = folder ? folder.icon : FOLDER_ICONS[0];
  pickedColor = folder ? folder.color : FOLDER_COLORS[0];
  renderFolderPickers();
  const targetWorkspaceId = folder
    ? folder.workspaceId || data.currentWorkspaceId()
    : data.currentWorkspaceId();
  fillWorkspaceSelect($('folderWorkspaceSelect'), targetWorkspaceId);
  fillFolderSelect($('folderParentSelect'), {
    selected: folder ? folder.parentId || '' : parentId || '',
    exclude: folder ? folder.id : null,
    rootLabel: t('bmDlg.rootFolder'),
    workspaceId: targetWorkspaceId,
  });
  $('folderDeleteBtn').hidden = !folder;
  showFormError('folderFormError', '');
  dialog.showModal();
  setTimeout(() => $('folderName').focus(), 30);
}

function bindBookmarkDialog() {
  const dialog = $('bmDialog');
  if (!dialog) return;

  $('bmCancelBtn').addEventListener('click', () => dialog.close());

  $('bmWorkspaceSelect').addEventListener('change', () => {
    fillFolderSelect($('bmFolderSelect'), { workspaceId: $('bmWorkspaceSelect').value });
  });

  $('bmDeleteBtn').addEventListener('click', async () => {
    if (!editingBookmarkId) return;
    if (!window.confirm(t('bmDlg.confirmDelete'))) return;
    await removeBookmark(editingBookmarkId);
    dialog.close();
    notifyBookmarks();
    toast(t('bmDlg.deleted'));
  });

  dialog.addEventListener('close', () => {
    editingBookmarkId = null;
    showFormError('bmFormError', '');
  });

  $('bmForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const url = normalizeUrl($('bmUrl').value);
    if (!url) {
      showFormError('bmFormError', t('bmDlg.badUrl'));
      $('bmUrl').focus();
      return;
    }
    const wasEditing = !!editingBookmarkId;
    const targetWorkspaceId = $('bmWorkspaceSelect').value || data.currentWorkspaceId();
    const duplicate = findDuplicateByUrl(url, editingBookmarkId, targetWorkspaceId);
    if (duplicate && !window.confirm(t('bmDlg.dup', { title: duplicate.title }))) {
      return;
    }
    const payload = {
      title: $('bmTitle').value.trim() || hostOf(url) || url,
      url,
      workspaceId: targetWorkspaceId,
      folderId: $('bmFolderSelect').value || null,
      tags: parseTags($('bmTags').value),
      description: $('bmDesc').value.trim(),
      pinned: $('bmPinned').checked,
      hidden: $('bmHidden').checked,
    };
    const saved = wasEditing
      ? await updateBookmark(editingBookmarkId, payload)
      : await addBookmark(payload);
    if (!saved) {
      showFormError('bmFormError', t('bmDlg.saveFailed'));
      return;
    }
    dialog.close();
    notifyBookmarks();
    toast(wasEditing ? t('bmDlg.updated') : t('bmDlg.added'));
  });
}

function bindFolderDialog() {
  const dialog = $('folderDialog');
  if (!dialog) return;

  $('folderCancelBtn').addEventListener('click', () => dialog.close());

  $('folderWorkspaceSelect').addEventListener('change', () => {
    fillFolderSelect($('folderParentSelect'), {
      rootLabel: t('bmDlg.rootFolder'),
      workspaceId: $('folderWorkspaceSelect').value,
    });
  });

  $('folderDeleteBtn').addEventListener('click', async () => {
    if (!editingFolderId) return;
    const folder = data.getFolder(editingFolderId);
    if (!folder) {
      dialog.close();
      return;
    }
    if (!window.confirm(t('fd.confirmDelete', { name: folder.name }))) return;
    const result = await removeFolder(editingFolderId);
    if (currentFolderId && !data.getFolder(currentFolderId)) currentFolderId = null;
    dialog.close();
    notifyBookmarks();
    if (result) {
      toast(
        result.bookmarksMoved
          ? t('fd.moved', { n: fmtNum(result.bookmarksMoved) })
          : t('fd.deleted')
      );
    }
  });

  dialog.addEventListener('close', () => {
    editingFolderId = null;
    showFormError('folderFormError', '');
  });

  $('folderForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('folderName').value.trim();
    if (!name) {
      showFormError('folderFormError', t('fd.needName'));
      $('folderName').focus();
      return;
    }
    const wasEditing = !!editingFolderId;
    const parentId = $('folderParentSelect').value || null;
    const payload = {
      name,
      workspaceId: $('folderWorkspaceSelect').value || data.currentWorkspaceId(),
      parentId,
      icon: pickedIcon,
      color: pickedColor,
      pinned: $('folderPinned').checked,
    };
    const saved = wasEditing
      ? await updateFolder(editingFolderId, payload)
      : await addFolder(payload);
    if (!saved) {
      showFormError('folderFormError', t('fd.saveFailed'));
      return;
    }
    dialog.close();
    notifyBookmarks();
    toast(wasEditing ? t('fd.updated') : t('fd.created'));
  });
}

/* ======================= init ======================= */

export function initBookmarks() {
  const board = $('bookmarks');
  if (!board) return;

  $('bmAddBtn').addEventListener('click', () => openBookmarkDialog(null));
  $('bmFolderAddBtn').addEventListener('click', () => openFolderDialog(null, currentFolderId));

  $('bmSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchQuery = $('bmSearch').value.trim();
      renderBoard();
    }, 140);
  });

  bindBoardInteractions(board);
  bindBookmarkDialog();
  bindFolderDialog();

  document.addEventListener(BOOKMARKS_EVENT, renderBoard);
  document.addEventListener('nexora:update', renderBoard);
  document.addEventListener(LANGUAGE_EVENT, renderBoard);
  document.addEventListener(WORKSPACES_EVENT, () => {
    currentFolderId = null;
    searchQuery = '';
    const search = $('bmSearch');
    if (search) search.value = '';
    renderBoard();
  });
  renderBoard();
}
