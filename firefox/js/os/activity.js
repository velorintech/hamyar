// Hamyar: Activity Center drawer (local log with clear and retention cap)

import { state, save } from '../store.js';
import { $, el, toast, syncScrim } from '../ui.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { ACTIVITY_EVENT, UPDATE_EVENT, LANGUAGE_EVENT } from '../events.js';
import { clearActivity, activityTimeLabel } from '../engines/activity/activity.js';
import { WIDGET_TYPES } from '../core/schema.js';
import { widgetTitle } from '../engines/widgets/registry.js';

const ACTION_KEYS = {
  'new-note': 'action.newNote',
  'new-task': 'action.newTask',
  'new-workspace': 'action.newWorkspace',
  settings: 'action.settings',
  activity: 'action.activity',
  language: 'action.language',
  theme: 'action.theme',
};

const KIND_ICONS = {
  widget: 'apps',
  workspace: 'grid',
  search: 'search',
  bookmark: 'link',
  action: 'activity',
};

let initialized = false;

export function isActivityOpen() {
  const node = $('activityPanel');
  return !!node && node.classList.contains('open');
}

function renderActivity() {
  const list = $('activityList');
  if (!list) return;
  list.replaceChildren();
  const activity = state.global.activity;
  const empty = $('activityEmpty');

  if (!activity.enabled) {
    list.append(el('p', 'activity-empty', t('activity.off')));
    $('activityClear').hidden = true;
    return;
  }
  $('activityClear').hidden = !activity.log.length;

  if (!activity.log.length) {
    if (empty) {
      empty.hidden = false;
      empty.textContent = t('activity.empty');
    }
    return;
  }
  if (empty) empty.hidden = true;

  const now = Date.now();
  for (const entry of activity.log) {
    const row = el('div', 'activity-row');
    const ic = el('span', 'activity-ic');
    ic.innerHTML = icon(KIND_ICONS[entry.kind] || 'activity', 16);
    const text = el('span', 'activity-text');
    let label = entry.label;
    if (entry.kind === 'widget' && WIDGET_TYPES.includes(entry.label)) label = widgetTitle(entry.label);
    else if (entry.kind === 'action' && ACTION_KEYS[entry.label]) label = t(ACTION_KEYS[entry.label]);
    text.append(
      el('span', 'activity-label', label),
      el('span', 'activity-meta', `${t('activity.kind.' + entry.kind)} · ${activityTimeLabel(entry, now, t)}`)
    );
    row.append(ic, text);
    list.append(row);
  }
}

export function openActivity() {
  const node = $('activityPanel');
  if (!node) return;
  renderActivity();
  node.classList.add('open');
  node.setAttribute('aria-hidden', 'false');
  $('activityBtn').setAttribute('aria-expanded', 'true');
  syncScrim();
}

export function closeActivity() {
  const node = $('activityPanel');
  if (!node || !node.classList.contains('open')) return;
  node.classList.remove('open');
  node.setAttribute('aria-hidden', 'true');
  if ($('activityBtn')) $('activityBtn').setAttribute('aria-expanded', 'false');
  syncScrim();
}

export function initActivity() {
  if (initialized) return;
  initialized = true;
  if (!$('activityPanel')) return;

  $('activityBtn').addEventListener('click', () => {
    if (isActivityOpen()) closeActivity();
    else openActivity();
  });
  $('activityClose').addEventListener('click', closeActivity);
  $('activityClear').addEventListener('click', () => {
    if (!window.confirm(t('activity.clear') + '?')) return;
    clearActivity(state.global);
    save(true);
    renderActivity();
    toast(t('activity.cleared'));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isActivityOpen()) closeActivity();
  });
  document.addEventListener('nexora:open-activity', openActivity);
  document.addEventListener(ACTIVITY_EVENT, () => {
    if (isActivityOpen()) renderActivity();
  });
  document.addEventListener(UPDATE_EVENT, () => {
    if (isActivityOpen()) renderActivity();
  });
  document.addEventListener(LANGUAGE_EVENT, () => {
    if (isActivityOpen()) renderActivity();
  });
}
