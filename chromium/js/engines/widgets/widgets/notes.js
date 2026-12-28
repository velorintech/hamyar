// Hamyar: quick note widget with debounced autosave

import { activeWorkspace, save } from '../../../store.js';
import { el } from '../../../ui.js';
import { t } from '../../../i18n/index.js';
import { UPDATE_EVENT } from '../../../events.js';

export function render(host, ctx = {}) {
  void ctx;
  const root = el('div', 'w-notes');
  const area = el('textarea', 'field note');
  area.rows = 4;
  area.maxLength = 2000;
  area.placeholder = t('notes.placeholder');
  area.setAttribute('aria-label', t('widget.notes'));
  area.value = activeWorkspace().note;
  const status = el('div', 'w-meta note-status');
  root.append(area, status);
  host.append(root);

  let saveTimer = null;
  let statusTimer = null;

  area.addEventListener('input', () => {
    activeWorkspace().note = area.value;
    save();
    status.textContent = t('notes.saving');
    clearTimeout(saveTimer);
    clearTimeout(statusTimer);
    saveTimer = setTimeout(() => {
      status.textContent = t('notes.saved');
      statusTimer = setTimeout(() => {
        if (status.textContent === t('notes.saved')) status.textContent = '';
      }, 1500);
    }, 450);
  });

  function onUpdate() {
    const note = activeWorkspace().note;
    if (document.activeElement !== area && area.value !== note) area.value = note;
  }
  document.addEventListener(UPDATE_EVENT, onUpdate);

  return () => {
    clearTimeout(saveTimer);
    clearTimeout(statusTimer);
    document.removeEventListener(UPDATE_EVENT, onUpdate);
    host.replaceChildren();
  };
}
