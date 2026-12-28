// Hamyar: dock: quick tool launchers and workspace switcher

import { state } from '../store.js';
import { $, el } from '../ui.js';
import { icon, workspaceIcon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { UPDATE_EVENT, WORKSPACES_EVENT, BOOKMARKS_EVENT, LANGUAGE_EVENT } from '../events.js';
import { widgetList } from '../engines/widgets/registry.js';
import { openWindow, closeWindow, openWindowTypes } from './window-manager.js';
import { DOCK_APPS } from '../apps.js';
import { openTabs } from '../tabs-app.js';
import { listWorkspaces, workspaceCounts } from '../engines/workspaces/workspaces.js';

function renderApps() {
  const box = $('dockApps');
  if (!box) return;
  box.replaceChildren();
  const tabsButton = document.createElement('button');
  tabsButton.type = 'button';
  tabsButton.className = 'dock-app dock-tabs';
  tabsButton.title = tabsButton.ariaLabel = 'Tabs';
  tabsButton.onclick = openTabs;
  box.append(tabsButton);
  for (const [cls, glyph, label, open] of DOCK_APPS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `dock-app ${cls}`;
    b.textContent = glyph;
    b.title = b.ariaLabel = label;
    b.onclick = open;
    box.append(b);
  }
  for (const item of widgetList()) {
    const btn = el('button', 'dock-app');
    btn.type = 'button';
    btn.dataset.app = item.type;
    btn.title = item.title;
    btn.setAttribute('aria-label', item.title);
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = icon(item.icon, 20);
    btn.addEventListener('click', () => (openWindowTypes().includes(item.type) ? closeWindow(item.type) : openWindow(item.type)));
    box.append(btn);
  }
}

function activeId() {
  return state.workspaces.some((w) => w.id === state.activeWorkspaceId)
    ? state.activeWorkspaceId
    : state.workspaces[0].id;
}

function renderWorkspaces() {
  const box = $('dockWs');
  if (!box) return;
  box.replaceChildren();
  const current = activeId();
  const workspaces = listWorkspaces();
  if (workspaces.length <= 1) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  for (const ws of workspaces) {
    const chip = el('button', 'dock-ws-chip' + (ws.id === current ? ' active' : ''));
    chip.type = 'button';
    chip.dataset.wsId = ws.id;
    chip.dataset.color = ws.color;
    chip.title = `${ws.name} · ${t('ws.bookmarks', { n: workspaceCounts(ws.id).bookmarks })}`;
    chip.setAttribute('aria-label', t('ws.goto', { name: ws.name }));
    chip.setAttribute('aria-pressed', String(ws.id === current));
    chip.innerHTML = workspaceIcon(ws.icon, 17);
    chip.append(el('span', 'dock-ws-name', ws.name));
    chip.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('nexora:switch-workspace', { detail: { id: ws.id } }));
    });
    box.append(chip);
  }
}

export function renderDock() {
  renderWorkspaces();
}

export function initDock() {
  renderApps();
  renderWorkspaces();
  document.addEventListener(UPDATE_EVENT, renderWorkspaces);
  document.addEventListener(WORKSPACES_EVENT, renderWorkspaces);
  document.addEventListener(BOOKMARKS_EVENT, renderWorkspaces);
  document.addEventListener(LANGUAGE_EVENT, () => {
    renderApps();
    renderWorkspaces();
  });
}
