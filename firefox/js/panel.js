// همیار: compact settings drawer (general, look, workspaces, widgets, bookmarks, search, shortcuts, about)

import {
  state,
  activeWorkspace,
  save,
  replaceState,
  resetState,
  DEFAULT_SHORTCUTS,
  normalizeUrl,
  hostOf,
  SCHEMA_VERSION,
} from './store.js';
import { THEMES, ACCENTS, ENGINES } from './core/options.js';
import { APP_VERSION } from './core/version.js';
import { makeFav } from './shortcuts.js';
import { $, el, toast, notify, syncScrim, fmtNum } from './ui.js';
import { icon } from './ui/icons.js';
import { t, setLanguage } from './i18n/index.js';
import { setCity } from './engines/widgets/widgets/weather.js';
import { widgetList } from './engines/widgets/registry.js';
import { addWidget, removeWidget, setMode, setColumns, setGap } from './engines/widgets/layout.js';
import { allFolders, allBookmarks, clearBookmarkData } from './engines/bookmarks/data.js';
import { parseBookmarkImport, applyBookmarkImport } from './engines/bookmarks/transfer.js';
import { notifyBookmarks } from './bookmarks-ui.js';
import { LANGUAGE_EVENT, UPDATE_EVENT, OPEN_PANEL_EVENT, WORKSPACES_EVENT } from './events.js';

let lastTab = 'general';

export function isPanelOpen() {
  return $('panel').classList.contains('open');
}

export function openPanel(tab = 'general') {
  const panel = $('panel');
  panel.classList.add('open');
  panel.setAttribute('aria-hidden', 'false');
  $('settingsToggle').setAttribute('aria-expanded', 'true');
  syncScrim();
  setTab(tab || lastTab);
  syncControls();
}

export function closePanel() {
  const panel = $('panel');
  if (!panel.classList.contains('open')) return;
  if (panel.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  panel.classList.remove('open');
  panel.setAttribute('aria-hidden', 'true');
  $('settingsToggle').setAttribute('aria-expanded', 'false');
  syncScrim();
}

function setTab(name) {
  lastTab = name;
  document.querySelectorAll('.tab').forEach((tab) => {
    const on = tab.dataset.tab === name;
    tab.classList.toggle('active', on);
    tab.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('.tab-pane').forEach((pane) => {
    const on = pane.dataset.pane === name;
    pane.classList.toggle('active', on);
    pane.hidden = !on;
  });
}

/* ---------- dynamic lists inside the drawer ---------- */

function renderSwatches() {
  const settings = activeWorkspace().settings;
  const box = $('themeSwatches');
  box.replaceChildren();
  const list = [...THEMES];
  if (settings.bgImage) list.push({ id: 'custom', labelKey: 'theme.custom', dark: true, preview: 'linear-gradient(135deg,#1b2440,#3c2a5e)' });
  for (const theme of list) {
    const active = settings.theme === theme.id;
    const label = t(theme.labelKey);
    const btn = el('button', 'swatch' + (theme.dark ? '' : ' light') + (active ? ' active' : ''));
    btn.type = 'button';
    btn.title = label;
    btn.style.setProperty('--sw', theme.preview);
    btn.setAttribute('aria-label', t('look.themeLabel', { name: label }));
    btn.setAttribute('aria-pressed', String(active));
    btn.append(el('span', '', label));
    btn.addEventListener('click', () => {
      activeWorkspace().settings.theme = theme.id;
      save();
      notify();
    });
    box.append(btn);
  }
  $('bgClearBtn').hidden = !settings.bgImage;
}

function renderAccents() {
  const settings = activeWorkspace().settings;
  const box = $('accentDots');
  box.replaceChildren();
  for (const accent of ACCENTS) {
    const active = settings.accent === accent.id;
    const label = t(accent.labelKey);
    const btn = el('button', 'accent-dot' + (active ? ' active' : '') + (accent.id === 'custom' ? ' accent-custom' : ''));
    btn.type = 'button';
    btn.title = label;
    if (accent.color) btn.style.background = accent.color;
    btn.setAttribute('aria-label', t('look.accentLabel', { name: label }));
    btn.setAttribute('aria-pressed', String(active));
    btn.addEventListener('click', () => {
      activeWorkspace().settings.accent = accent.id;
      save(true);
      notify();
    });
    box.append(btn);
  }
  const picker = $('customAccent');
  picker.value = state.global.customAccent || '#0a84ff';
}

function renderShortcutList() {
  const shortcuts = activeWorkspace().shortcuts;
  const list = $('shortcutList');
  list.replaceChildren();

  if (!shortcuts.length) {
    list.append(el('p', 'empty-text', t('scTab.empty')));
    return;
  }

  shortcuts.forEach((item, index) => {
    const row = el('div', 'row');
    const meta = el('div', 'row-meta');
    meta.append(el('span', 'row-name', item.name), el('span', 'row-host', hostOf(item.url)));

    const del = el('button', 'row-del');
    del.type = 'button';
    del.title = t('common.delete');
    del.setAttribute('aria-label', t('scTab.delete', { name: item.name }));
    del.innerHTML = icon('x', 14);
    del.addEventListener('click', () => {
      activeWorkspace().shortcuts.splice(index, 1);
      save();
      notify();
    });

    row.append(makeFav(item, true), meta, del);
    list.append(row);
  });
}

function renderWidgetLibrary() {
  const box = $('panelWidgetLibrary');
  if (!box) return;
  box.replaceChildren();
  const layout = activeWorkspace().layout;
  const installed = new Set(layout.widgets.map((w) => w.type));
  for (const item of widgetList()) {
    const row = el('div', 'row widget-lib-row');
    const ic = el('span', 'row-ic');
    ic.innerHTML = icon(item.icon, 17);
    const meta = el('div', 'row-meta');
    meta.append(el('span', 'row-name', item.title));
    const toggle = el('button', 'btn ' + (installed.has(item.type) ? 'ghost' : 'soft') + ' sm');
    toggle.type = 'button';
    toggle.textContent = installed.has(item.type) ? t('widget.installed') : t('widget.install');
    toggle.setAttribute('aria-pressed', String(installed.has(item.type)));
    toggle.addEventListener('click', () => {
      const ws = activeWorkspace();
      const current = ws.layout.widgets.find((w) => w.type === item.type);
      if (current) removeWidget(ws.layout, current.id);
      else addWidget(ws.layout, item.type, { workspaceId: ws.id });
      save(true);
      notify();
    });
    row.append(ic, meta, toggle);
    box.append(row);
  }
}

function fillEngineSelect() {
  const select = $('engineSelect');
  const value = activeWorkspace().settings.engine;
  select.replaceChildren();
  for (const engine of ENGINES) {
    const option = el('option', '', t(engine.nameKey));
    option.value = engine.id;
    select.append(option);
  }
  select.value = value;
}

function applyOptionLabels() {
  const langSel = $('languageSelect');
  [...langSel.options].forEach((option) => {
    option.textContent = t('lang.' + option.value);
  });
  const motionSel = $('motionSelect');
  const motionKeys = { system: 'general.motionSystem', on: 'general.motionOn', off: 'general.motionOff' };
  [...motionSel.options].forEach((option) => {
    option.textContent = t(motionKeys[option.value] || option.value);
  });
}

/** Copies state into every control in the drawer. */
function syncControls() {
  const workspace = activeWorkspace();
  const layout = workspace.layout;

  document.querySelectorAll('[data-setting]').forEach((input) => {
    const value = workspace.settings[input.dataset.setting];
    if (input.type === 'checkbox') input.checked = !!value;
    else input.value = value;
  });

  applyOptionLabels();
  fillEngineSelect();
  $('languageSelect').value = state.global.language;
  $('motionSelect').value = state.global.reducedMotion;
  $('activityToggle').checked = !!state.global.activity.enabled;
  $('useDefaultOnStart').checked = !!state.useDefaultOnStart;

  $('layoutMode').value = layout.mode;
  $('layoutColumns').value = String(layout.columns);
  $('layoutGap').value = String(layout.gap);
  $('layoutColumnsVal').textContent = fmtNum(layout.columns);
  $('layoutGapVal').textContent = fmtNum(layout.gap);

  const city = $('cityInput');
  if (document.activeElement !== city) city.value = workspace.weather.city;

  $('aboutVersion').textContent = t('about.version', { v: APP_VERSION });

  renderSwatches();
  renderAccents();
  renderShortcutList();
  renderWidgetLibrary();
}

/* ---------- background image ---------- */

async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1920;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0c0e1c';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  if (bitmap.close) bitmap.close();

  return canvas.toDataURL('image/jpeg', 0.82);
}

async function onBgFile() {
  const input = $('bgFile');
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    toast(t('look.bgNotImage'));
    return;
  }
  try {
    const dataUrl = await shrinkImage(file);
    if (dataUrl.length > 3_000_000) {
      toast(t('look.bgTooBig'));
      return;
    }
    const settings = activeWorkspace().settings;
    settings.bgImage = dataUrl;
    settings.theme = 'custom';
    save(true);
    notify();
    toast(t('look.bgChanged'));
  } catch {
    toast(t('look.bgFailed'));
  }
}

/* ---------- export / import ---------- */

function exportSettings() {
  const payload = JSON.stringify(
    {
      app: 'nexora',
      version: SCHEMA_VERSION,
      kind: 'full',
      exportedAt: new Date().toISOString(),
      state,
      folders: allFolders('*'),
      bookmarks: allBookmarks('*'),
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'hamyar-backup.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast(t('about.exported'));
}

async function importSettings() {
  const input = $('importFile');
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const hasState = data && typeof data === 'object' && data.state && typeof data.state === 'object';
    const raw = hasState ? data.state : data;
    if (!raw || typeof raw !== 'object') throw new Error('bad');
    replaceState(raw);

    const folders = Array.isArray(data.folders) ? data.folders : [];
    const bookmarks = Array.isArray(data.bookmarks) ? data.bookmarks : [];
    if (folders.length || bookmarks.length) {
      const parsed = parseBookmarkImport(JSON.stringify({ folders, bookmarks }));
      const result = await applyBookmarkImport(parsed);
      notifyBookmarks();
      toast(
        t('about.importedFull', {
          bm: fmtNum(result.bookmarksAdded),
          folders: fmtNum(result.foldersAdded),
        })
      );
    } else {
      toast(t('about.imported'));
    }
    setLanguage(state.global.language);
    syncControls();
    notify();
  } catch {
    toast(t('about.badBackup'));
  }
}

/* ---------- shortcut form helpers ---------- */

function showScError(message) {
  const node = $('scError');
  node.textContent = message;
  node.hidden = false;
}

function clearScError() {
  const node = $('scError');
  node.hidden = true;
  node.textContent = '';
}

/* ---------- init ---------- */

export function initPanel() {
  $('settingsToggle').addEventListener('click', () => {
    if (isPanelOpen()) closePanel();
    else openPanel(lastTab);
  });
  if ($('dockSettings')) {
    $('dockSettings').addEventListener('click', () => {
      if (isPanelOpen()) closePanel();
      else openPanel(lastTab);
    });
  }
  $('panelClose').addEventListener('click', closePanel);

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => setTab(tab.dataset.tab));
  });

  document.querySelectorAll('[data-setting]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.setting;
      activeWorkspace().settings[key] = input.type === 'checkbox' ? input.checked : input.value;
      save();
      notify();
    });
  });

  // general tab
  $('languageSelect').addEventListener('change', (event) => {
    state.global.language = event.target.value === 'en' ? 'en' : 'fa';
    save(true);
    setLanguage(state.global.language);
    notify();
  });
  $('motionSelect').addEventListener('change', (event) => {
    const value = event.target.value;
    state.global.reducedMotion = ['system', 'on', 'off'].includes(value) ? value : 'system';
    save(true);
    notify();
  });
  $('activityToggle').addEventListener('change', (event) => {
    state.global.activity.enabled = !!event.target.checked;
    save(true);
    notify();
  });

  // look tab
  $('bgUploadBtn').addEventListener('click', () => $('bgFile').click());
  $('bgFile').addEventListener('change', onBgFile);
  $('bgClearBtn').addEventListener('click', () => {
    const settings = activeWorkspace().settings;
    settings.bgImage = '';
    if (settings.theme === 'custom') settings.theme = 'paper';
    save(true);
    notify();
    toast(t('look.bgRemoved'));
  });
  $('customAccent').addEventListener('input', (event) => {
    state.global.customAccent = event.target.value;
    activeWorkspace().settings.accent = 'custom';
    save();
    notify();
  });

  // widgets tab
  $('layoutMode').addEventListener('change', (event) => {
    setMode(activeWorkspace().layout, event.target.value);
    save(true);
    notify();
  });
  $('layoutColumns').addEventListener('input', (event) => {
    setColumns(activeWorkspace().layout, event.target.value);
    $('layoutColumnsVal').textContent = fmtNum(activeWorkspace().layout.columns);
    save();
    notify();
  });
  $('layoutGap').addEventListener('input', (event) => {
    setGap(activeWorkspace().layout, event.target.value);
    $('layoutGapVal').textContent = fmtNum(activeWorkspace().layout.gap);
    save();
    notify();
  });
  $('cityForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const city = $('cityInput').value.trim();
    if (!city) return;
    setCity(city);
    $('cityInput').blur();
  });

  // shortcuts tab
  $('shortcutForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('scName').value.trim();
    const url = normalizeUrl($('scUrl').value);
    if (!name) {
      showScError(t('scTab.needName'));
      $('scName').focus();
      return;
    }
    if (!url) {
      showScError(t('scTab.badUrl'));
      $('scUrl').focus();
      return;
    }
    clearScError();
    activeWorkspace().shortcuts.push({ name: name.slice(0, 16), url });
    save();
    notify();
    $('scName').value = '';
    $('scUrl').value = '';
    $('scName').focus();
  });
  ['scName', 'scUrl'].forEach((id) => $(id).addEventListener('input', clearScError));
  $('resetShortcutsBtn').addEventListener('click', () => {
    activeWorkspace().shortcuts = DEFAULT_SHORTCUTS.map((item) => ({ ...item }));
    save();
    notify();
    toast(t('scTab.resetDone'));
  });

  // about tab
  $('exportBtn').addEventListener('click', exportSettings);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', importSettings);
  $('resetAllBtn').addEventListener('click', async () => {
    if (!window.confirm(t('about.confirmReset'))) return;
    resetState();
    await clearBookmarkData();
    notifyBookmarks();
    setLanguage(state.global.language);
    notify();
    toast(t('about.resetDone'));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isPanelOpen()) closePanel();
  });

  document.addEventListener(OPEN_PANEL_EVENT, (event) => {
    const detail = event.detail || {};
    openPanel(detail.tab || lastTab);
    if (detail.focus) {
      setTimeout(() => {
        const node = $(detail.focus);
        if (node) node.focus();
      }, 380);
    }
  });

  document.addEventListener(UPDATE_EVENT, () => {
    if (isPanelOpen()) syncControls();
  });
  document.addEventListener(WORKSPACES_EVENT, () => {
    if (isPanelOpen()) syncControls();
  });
  document.addEventListener(LANGUAGE_EVENT, () => {
    if (isPanelOpen()) syncControls();
  });

  syncControls();
}
