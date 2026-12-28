// Hamyar: Quick Access Center (OS-style launcher): apps, commands, widget library and web search

import { state, activeWorkspace, save } from '../store.js';
import { $, el, notify, toast } from '../ui.js';
import { icon } from '../ui/icons.js';
import { t, setLanguage, getLang } from '../i18n/index.js';
import { THEMES } from '../core/options.js';
import { widgetList } from '../engines/widgets/registry.js';
import { addWidget, removeWidget } from '../engines/widgets/layout.js';
import { openWindow } from './window-manager.js';
import { recordActivity } from '../engines/activity/log.js';
import { runSearch } from '../search.js';

const launcherState = { mode: 'apps', query: '', active: 0, items: [] };
let prevFocus = null;
let initialized = false;

function isOpen() {
  const node = $('launcher');
  return !!node && !node.hidden;
}

function quickActions() {
  return [
    {
      id: 'new-note',
      icon: 'note',
      title: t('action.newNote'),
      run: () => openWindow('notes'),
    },
    {
      id: 'new-task',
      icon: 'check',
      title: t('action.newTask'),
      run: () => openWindow('tasks'),
    },
    {
      id: 'new-workspace',
      icon: 'plus',
      title: t('action.newWorkspace'),
      run: () => document.dispatchEvent(new CustomEvent('nexora:new-workspace')),
    },
    {
      id: 'settings',
      icon: 'settings',
      title: t('action.settings'),
      run: () => document.dispatchEvent(new CustomEvent('nexora:open-panel', { detail: { tab: 'general' } })),
    },
    {
      id: 'activity',
      icon: 'activity',
      title: t('action.activity'),
      run: () => document.dispatchEvent(new CustomEvent('nexora:open-activity')),
    },
    {
      id: 'language',
      icon: 'globe',
      title: t('action.language'),
      run: () => {
        const next = getLang() === 'fa' ? 'en' : 'fa';
        state.global.language = next;
        save(true);
        setLanguage(next);
        notify();
      },
    },
    {
      id: 'theme',
      icon: 'palette',
      title: t('action.theme'),
      run: () => {
        const settings = activeWorkspace().settings;
        const index = THEMES.findIndex((theme) => theme.id === settings.theme);
        const next = THEMES[(index + 1) % THEMES.length];
        settings.theme = next.id;
        save(true);
        notify();
        toast(t('theme.' + next.id));
      },
    },
  ];
}

function installedTypes() {
  return new Set(activeWorkspace().layout.widgets.map((widget) => widget.type));
}

function buildItems() {
  const query = launcherState.query.trim().toLowerCase();
  const matches = (text) => !query || text.toLowerCase().includes(query);
  const items = [];

  if (launcherState.mode === 'widgets') {
    const installed = installedTypes();
    for (const item of widgetList()) {
      if (!matches(item.title)) continue;
      items.push({
        kind: 'widget',
        id: 'widget-' + item.type,
        type: item.type,
        icon: item.icon,
        title: item.title,
        badge: installed.has(item.type) ? t('widget.installed') : t('widget.install'),
        checked: installed.has(item.type),
        run: () => {
          const ws = activeWorkspace();
          const current = ws.layout.widgets.find((widget) => widget.type === item.type);
          if (current) {
            removeWidget(ws.layout, current.id);
            toast(t('widget.hidden'));
          } else if (addWidget(ws.layout, item.type, { workspaceId: ws.id })) {
            toast(t('widget.shown'));
          }
          save(true);
          notify();
          render();
        },
      });
    }
    return items;
  }

  for (const item of widgetList()) {
    if (!matches(item.title)) continue;
    items.push({
      kind: 'app',
      id: 'app-' + item.type,
      icon: item.icon,
      title: item.title,
      run: () => openWindow(item.type),
    });
  }

  for (const action of quickActions()) {
    if (!matches(action.title)) continue;
    items.push({ kind: 'action', id: 'action-' + action.id, icon: action.icon, title: action.title, run: action.run });
  }

  if (query) {
    items.push({
      kind: 'web',
      id: 'web-search',
      icon: 'search',
      title: t('launcher.web', { q: launcherState.query.trim() }),
      run: () => runSearch(launcherState.query),
    });
  }
  return items;
}

function setActive(index) {
  const results = $('launcherResults');
  const nodes = results.querySelectorAll('.launcher-item');
  if (!nodes.length) return;
  launcherState.active = (index + nodes.length) % nodes.length;
  nodes.forEach((node, i) => {
    const on = i === launcherState.active;
    node.classList.toggle('active', on);
    node.setAttribute('aria-selected', String(on));
    if (on) node.scrollIntoView({ block: 'nearest' });
  });
  $('launcherInput').setAttribute('aria-activedescendant', nodes[launcherState.active].id);
}

function activate(index) {
  const item = launcherState.items[index];
  if (!item) return;
  const keepOpen = item.kind === 'widget';
  if (!keepOpen) closeLauncher();
  if (item.kind === 'action') recordActivity('action', item.id);
  item.run();
}

function renderTabs() {
  const tabs = $('launcherTabs');
  if (!tabs) return;
  tabs.replaceChildren();
  for (const mode of ['apps', 'widgets']) {
    const btn = el('button', 'seg-btn' + (launcherState.mode === mode ? ' active' : ''), t('launcher.' + mode));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(launcherState.mode === mode));
    btn.addEventListener('click', () => {
      launcherState.mode = mode;
      launcherState.active = 0;
      render();
      $('launcherInput').focus();
    });
    tabs.append(btn);
  }
}

function render() {
  const results = $('launcherResults');
  if (!results) return;
  renderTabs();
  results.replaceChildren();

  launcherState.items = buildItems();
  if (!launcherState.items.length) {
    results.append(el('p', 'launcher-empty', t('launcher.noResult')));
    $('launcherInput').removeAttribute('aria-activedescendant');
    return;
  }

  let lastKind = null;
  launcherState.items.forEach((item, index) => {
    if (item.kind !== lastKind) {
      lastKind = item.kind;
      const labelKey =
        item.kind === 'app'
          ? 'launcher.apps'
          : item.kind === 'action'
            ? 'launcher.actions'
            : item.kind === 'widget'
              ? 'launcher.widgets'
              : 'launcher.webSection';
      results.append(el('div', 'launcher-section', t(labelKey)));
    }
    const row = el('button', 'launcher-item');
    row.type = 'button';
    row.id = 'launcher-item-' + index;
    row.dataset.index = String(index);
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', 'false');

    const ic = el('span', 'li-ic');
    ic.innerHTML = icon(item.icon, 18);
    const title = el('span', 'li-title', item.title);
    const badge = item.badge ? el('span', 'li-badge' + (item.checked ? ' on' : ''), item.badge) : null;
    row.append(ic, title);
    if (badge) row.append(badge);
    row.addEventListener('mousemove', () => {
      if (launcherState.active !== index) setActive(index);
    });
    row.addEventListener('click', () => activate(index));
    results.append(row);
  });
  setActive(launcherState.active);
}

export function openLauncher(mode = 'apps') {
  const node = $('launcher');
  if (!node) return;
  if (!isOpen()) prevFocus = document.activeElement;
  launcherState.mode = mode === 'widgets' ? 'widgets' : 'apps';
  launcherState.query = '';
  launcherState.active = 0;
  $('launcherInput').value = '';
  node.hidden = false;
  node.setAttribute('aria-hidden', 'false');
  render();
  setTimeout(() => $('launcherInput').focus({ preventScroll: true }), 20);
}

export function closeLauncher() {
  const node = $('launcher');
  if (!node || node.hidden) return;
  if (node.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  node.hidden = true;
  node.setAttribute('aria-hidden', 'true');
  if (prevFocus instanceof HTMLElement && prevFocus.isConnected) prevFocus.focus({ preventScroll: true });
}

export function initLauncher() {
  if (initialized) return;
  initialized = true;
  const node = $('launcher');
  const input = $('launcherInput');
  if (!node || !input) return;

  $('launcherBtn').addEventListener('click', () => openLauncher('apps'));
  $('dockLauncher').addEventListener('click', () => openLauncher('apps'));
  node.addEventListener('pointerdown', (event) => {
    if (event.target === node) closeLauncher();
  });

  input.addEventListener('input', () => {
    launcherState.query = input.value;
    launcherState.active = 0;
    render();
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(launcherState.active + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(launcherState.active - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      activate(launcherState.active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeLauncher();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.shiftKey && event.code === 'Space') {
      event.preventDefault();
      if (isOpen()) closeLauncher();
      else openLauncher('apps');
      return;
    }
    if (event.key === 'Escape' && isOpen()) closeLauncher();
  });

  document.addEventListener('nexora:open-launcher', (event) => {
    openLauncher((event.detail && event.detail.mode) || 'apps');
  });
}
