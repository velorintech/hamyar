// Hamyar: workspace quick switcher (top bar), manager tab and workspace dialog

import { state } from './store.js';
import { $, el, toast, fmtNum, notify } from './ui.js';
import { icon, workspaceIcon, workspaceIconName } from './ui/icons.js';
import { t } from './i18n/index.js';
import {
  WORKSPACES_EVENT,
  UPDATE_EVENT,
  BOOKMARKS_EVENT,
  LANGUAGE_EVENT,
  OPEN_PANEL_EVENT,
} from './events.js';
import {
  listWorkspaces,
  getWorkspace,
  switchWorkspace,
  createNewWorkspace,
  updateWorkspace,
  duplicateWorkspace,
  removeWorkspace,
  setDefaultWorkspace,
  setUseDefaultOnStart,
  workspaceCounts,
  reorderWorkspaces,
  WORKSPACE_ICON_KEYS,
  WORKSPACE_COLORS,
  MAX_WORKSPACES,
} from './engines/workspaces/workspaces.js';
import { recordActivity } from './engines/activity/log.js';

export { WORKSPACES_EVENT };

export function notifyWorkspaces() {
  document.dispatchEvent(new CustomEvent(WORKSPACES_EVENT));
}

let editingWorkspaceId = null;
let pickedIcon = WORKSPACE_ICON_KEYS[0];
let pickedColor = WORKSPACE_COLORS[0];

function activeId() {
  return state.workspaces.some((w) => w.id === state.activeWorkspaceId)
    ? state.activeWorkspaceId
    : state.workspaces[0].id;
}

function showError(message) {
  const node = $('wsFormError');
  if (!node) return;
  node.textContent = message;
  node.hidden = !message;
}

function iconButton(className, iconName, label, onClick) {
  const btn = el('button', className);
  btn.type = 'button';
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = icon(iconName, 14);
  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return btn;
}

/* ======================= top bar quick switcher ======================= */

function renderSwitcher() {
  const workspaces = listWorkspaces();
  if (!workspaces.length) return;
  const currentId = activeId();
  const active = workspaces.find((w) => w.id === currentId) || workspaces[0];

  $('wsBtnIcon').innerHTML = workspaceIcon(active.icon, 17);
  $('wsBtnName').textContent = active.name;
  $('workspaceSwitch').title = t('bar.workspaces');

  const menu = $('workspaceMenu');
  menu.replaceChildren();

  for (const ws of workspaces) {
    const isActive = ws.id === currentId;
    const item = el('button', 'ws-menu-item' + (isActive ? ' active' : ''));
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('aria-checked', String(isActive));

    const avatar = el('span', 'ws-avatar sm');
    avatar.dataset.color = ws.color;
    avatar.innerHTML = workspaceIcon(ws.icon, 16);
    const text = el('span', 'ws-menu-text');
    text.append(el('span', 'ws-menu-name', ws.name));
    const counts = workspaceCounts(ws.id);
    const parts = [];
    if (ws.id === state.defaultWorkspaceId) parts.push(t('ws.default'));
    parts.push(t('ws.bookmarks', { n: fmtNum(counts.bookmarks) }));
    text.append(el('span', 'ws-menu-sub', parts.join(' · ')));
    item.append(avatar, text);
    if (isActive) {
      const check = el('span', 'ws-menu-check');
      check.innerHTML = icon('check', 14);
      item.append(check);
    }

    item.addEventListener('click', async (event) => {
      event.stopPropagation();
      await doSwitch(ws.id);
    });
    menu.append(item);
  }

  menu.append(el('div', 'ws-menu-sep'));

  const manage = el('button', 'ws-menu-action', t('ws.manage'));
  manage.type = 'button';
  manage.addEventListener('click', (event) => {
    event.stopPropagation();
    closeMenu();
    document.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT, { detail: { tab: 'workspaces' } }));
  });
  menu.append(manage);

  const add = el('button', 'ws-menu-action', '+ ' + t('ws.new'));
  add.type = 'button';
  add.addEventListener('click', (event) => {
    event.stopPropagation();
    closeMenu();
    openWorkspaceDialog(null);
  });
  menu.append(add);
}

function openMenu() {
  $('workspaceMenu').hidden = false;
  $('workspaceSwitch').setAttribute('aria-expanded', 'true');
}

function closeMenu() {
  const menu = $('workspaceMenu');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  $('workspaceSwitch').setAttribute('aria-expanded', 'false');
}

async function doSwitch(id) {
  closeMenu();
  const target = getWorkspace(id);
  if (!target || target.id === activeId()) return;
  const ok = await switchWorkspace(id);
  if (!ok) return;
  recordActivity('workspace', target.name);
  notifyWorkspaces();
  notify();
  toast(t('ws.switched', { name: target.name }));
}

/* ======================= manager tab ======================= */

function renderWorkspaceList() {
  const box = $('panelWorkspaces');
  if (!box) return;
  box.replaceChildren();
  const currentId = activeId();
  const workspaces = listWorkspaces();

  workspaces.forEach((ws, index) => {
    const isActive = ws.id === currentId;
    const row = el('div', 'row' + (isActive ? ' ws-current' : ''));

    const avatar = el('span', 'ws-avatar');
    avatar.dataset.color = ws.color;
    avatar.innerHTML = workspaceIcon(ws.icon, 18);

    const meta = el('div', 'row-meta');
    const nameRow = el('span', 'row-name');
    nameRow.append(document.createTextNode(ws.name));
    if (isActive) nameRow.append(el('span', 'row-badge', t('ws.active')));
    if (ws.id === state.defaultWorkspaceId) nameRow.append(el('span', 'row-badge muted', t('ws.default')));

    const counts = workspaceCounts(ws.id);
    meta.append(
      nameRow,
      el(
        'span',
        'row-sub',
        t('ws.counts', { bm: fmtNum(counts.bookmarks), folders: fmtNum(counts.folders) })
      )
    );

    row.append(avatar, meta);

    if (!isActive) {
      const go = el('button', 'btn soft sm', t('ws.go'));
      go.type = 'button';
      go.title = t('ws.goto', { name: ws.name });
      go.addEventListener('click', () => doSwitch(ws.id));
      row.append(go);
    }

    const up = iconButton('row-btn', 'arrowUp', t('ws.moveUp', { name: ws.name }), async () => {
      if (index === 0) return;
      const ids = workspaces.map((w) => w.id);
      [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      if (await reorderWorkspaces(ids)) {
        notifyWorkspaces();
        notify();
      }
    });
    up.disabled = index === 0;
    const down = iconButton('row-btn', 'arrowDown', t('ws.moveDown', { name: ws.name }), async () => {
      if (index === workspaces.length - 1) return;
      const ids = workspaces.map((w) => w.id);
      [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
      if (await reorderWorkspaces(ids)) {
        notifyWorkspaces();
        notify();
      }
    });
    down.disabled = index === workspaces.length - 1;
    const edit = iconButton('row-btn', 'edit', t('ws.edit', { name: ws.name }), () => openWorkspaceDialog(ws));
    row.append(up, down, edit);

    box.append(row);
  });

  const startToggle = $('useDefaultOnStart');
  if (startToggle) startToggle.checked = !!state.useDefaultOnStart;
  const newBtn = $('wsNewBtn');
  if (newBtn) newBtn.disabled = workspaces.length >= MAX_WORKSPACES;
}

/* ======================= dialog ======================= */

function renderWsPickers() {
  const iconsBox = $('wsIcons');
  iconsBox.replaceChildren();
  for (const key of WORKSPACE_ICON_KEYS) {
    const btn = el('button', 'icon-pick' + (key === pickedIcon ? ' active' : ''));
    btn.type = 'button';
    btn.title = key;
    btn.setAttribute('aria-label', t('ws.iconLabel', { name: key }));
    btn.setAttribute('aria-pressed', String(key === pickedIcon));
    btn.innerHTML = icon(key, 18);
    btn.addEventListener('click', () => {
      pickedIcon = key;
      renderWsPickers();
    });
    iconsBox.append(btn);
  }

  const colorsBox = $('wsColors');
  colorsBox.replaceChildren();
  for (const color of WORKSPACE_COLORS) {
    const label = t('color.' + color);
    const btn = el('button', 'color-pick' + (color === pickedColor ? ' active' : ''));
    btn.type = 'button';
    btn.dataset.color = color;
    btn.title = label;
    btn.setAttribute('aria-label', t('ws.colorLabel', { name: label }));
    btn.setAttribute('aria-pressed', String(color === pickedColor));
    btn.addEventListener('click', () => {
      pickedColor = color;
      renderWsPickers();
    });
    colorsBox.append(btn);
  }
}

export function openWorkspaceDialog(workspace = null) {
  const dialog = $('wsDialog');
  if (!dialog) return;
  editingWorkspaceId = workspace ? workspace.id : null;
  const isEdit = !!workspace;
  const total = state.workspaces.length;

  $('wsDialogTitle').textContent = isEdit ? t('ws.editTitle') : t('ws.newTitle');
  $('wsName').value = workspace ? workspace.name : '';
  $('wsDefault').checked = workspace ? state.defaultWorkspaceId === workspace.id : false;
  pickedIcon = workspace ? workspaceIconName(workspace.icon) : WORKSPACE_ICON_KEYS[0];
  pickedColor = workspace ? workspace.color : WORKSPACE_COLORS[0];
  renderWsPickers();

  const del = $('wsDeleteBtn');
  del.hidden = !isEdit;
  del.disabled = !isEdit || total <= 1;
  del.title = total <= 1 ? t('ws.lastDeleteTitle') : t('ws.deleteTitle');
  const dup = $('wsDuplicateBtn');
  dup.hidden = !isEdit;
  dup.disabled = total >= MAX_WORKSPACES;

  showError('');
  dialog.showModal();
  setTimeout(() => $('wsName').focus(), 30);
}

function bindWorkspaceDialog() {
  const dialog = $('wsDialog');
  if (!dialog) return;

  $('wsCancelBtn').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    editingWorkspaceId = null;
    showError('');
  });

  $('wsForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('wsName').value.trim();
    if (!name) {
      showError(t('ws.needName'));
      $('wsName').focus();
      return;
    }
    const wasEditing = !!editingWorkspaceId;
    const payload = { name, icon: pickedIcon, color: pickedColor };
    const record = wasEditing
      ? await updateWorkspace(editingWorkspaceId, payload)
      : await createNewWorkspace(payload);
    if (!record) {
      showError(wasEditing ? t('ws.saveFailed') : t('ws.limit', { n: fmtNum(MAX_WORKSPACES) }));
      return;
    }

    if ($('wsDefault').checked) {
      await setDefaultWorkspace(record.id);
    } else if (state.defaultWorkspaceId === record.id) {
      const other = listWorkspaces().find((w) => w.id !== record.id);
      if (other) await setDefaultWorkspace(other.id);
    }

    if (!wasEditing) await switchWorkspace(record.id);
    dialog.close();
    notifyWorkspaces();
    notify();
    toast(wasEditing ? t('ws.edited') : t('ws.created', { name: record.name }));
  });

  $('wsDuplicateBtn').addEventListener('click', async () => {
    if (!editingWorkspaceId) return;
    const copy = await duplicateWorkspace(editingWorkspaceId);
    if (!copy) {
      showError(t('ws.limit', { n: fmtNum(MAX_WORKSPACES) }));
      return;
    }
    dialog.close();
    notifyWorkspaces();
    notify();
    toast(t('ws.duplicated', { name: copy.name }));
  });

  $('wsDeleteBtn').addEventListener('click', async () => {
    if (!editingWorkspaceId) return;
    const ws = getWorkspace(editingWorkspaceId);
    if (!ws) {
      dialog.close();
      return;
    }
    if (!window.confirm(t('ws.confirmDelete', { name: ws.name }))) return;
    const result = await removeWorkspace(editingWorkspaceId);
    if (!result.ok) {
      showError(t('ws.lastDelete'));
      return;
    }
    dialog.close();
    notifyWorkspaces();
    notify();
    toast(t('ws.deleted'));
  });
}

/* ======================= init ======================= */

function renderAll() {
  renderSwitcher();
  renderWorkspaceList();
}

export function initWorkspaces() {
  if (!$('workspaceSwitch')) return;

  $('workspaceSwitch').addEventListener('click', (event) => {
    event.stopPropagation();
    if ($('workspaceMenu').hidden) openMenu();
    else closeMenu();
  });

  document.addEventListener('click', (event) => {
    const wrap = $('wsSwitchWrap');
    if (wrap && !wrap.contains(event.target)) closeMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
    if (event.altKey && !event.ctrlKey && !event.metaKey && /^[1-9]$/.test(event.key)) {
      const target = listWorkspaces()[Number(event.key) - 1];
      if (target) {
        event.preventDefault();
        doSwitch(target.id);
      }
    }
  });

  $('useDefaultOnStart').addEventListener('change', async (event) => {
    await setUseDefaultOnStart(event.target.checked);
  });

  $('wsNewBtn').addEventListener('click', () => openWorkspaceDialog(null));
  bindWorkspaceDialog();

  document.addEventListener('nexora:switch-workspace', (event) => {
    const id = event.detail && event.detail.id;
    if (id) doSwitch(id);
  });
  document.addEventListener('nexora:new-workspace', () => openWorkspaceDialog(null));

  document.addEventListener(WORKSPACES_EVENT, renderAll);
  document.addEventListener(BOOKMARKS_EVENT, renderAll);
  document.addEventListener(UPDATE_EVENT, renderAll);
  document.addEventListener(LANGUAGE_EVENT, renderAll);

  renderAll();
}
