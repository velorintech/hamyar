// Hamyar: tasks widget: per-workspace task list

import { activeWorkspace, save } from '../../../store.js';
import { el } from '../../../ui.js';
import { iconEl } from '../../../ui/icons.js';
import { fmtNum, t } from '../../../i18n/index.js';

export function render(host, ctx = {}) {
  void ctx;
  const root = el('div', 'w-tasks');
  const meta = el('div', 'w-meta');
  const list = el('ul', 'task-list');
  const form = el('form', 'add-row');
  form.autocomplete = 'off';
  const input = el('input', 'field sm');
  input.type = 'text';
  input.maxLength = 80;
  input.placeholder = t('tasks.new');
  input.setAttribute('aria-label', t('tasks.new'));
  const addBtn = el('button', 'add-btn');
  addBtn.type = 'submit';
  addBtn.title = t('tasks.add');
  addBtn.setAttribute('aria-label', t('tasks.add'));
  addBtn.append(iconEl('plus', 15));
  form.append(input, addBtn);
  root.append(meta, list, form);
  host.append(root);

  function renderList() {
    const workspace = activeWorkspace();
    const tasks = workspace.tasks;
    list.replaceChildren();
    const total = tasks.length;
    const done = tasks.filter((task) => task.done).length;
    meta.textContent = total ? t('tasks.meta', { done: fmtNum(done), total: fmtNum(total) }) : '';

    if (!total) {
      list.append(el('li', 'task-empty', t('tasks.empty')));
      return;
    }

    for (const task of tasks) {
      const row = el('li', 'task' + (task.done ? ' done' : ''));
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = task.done;
      check.setAttribute('aria-label', t('tasks.doneLabel', { text: task.text }));
      check.addEventListener('change', () => {
        task.done = check.checked;
        save();
        renderList();
      });

      const del = el('button', 'del');
      del.type = 'button';
      del.title = t('common.delete');
      del.setAttribute('aria-label', t('tasks.delLabel', { text: task.text }));
      del.append(iconEl('x', 13));
      del.addEventListener('click', () => {
        activeWorkspace().tasks = activeWorkspace().tasks.filter((item) => item.id !== task.id);
        save();
        renderList();
      });

      row.append(check, el('span', 'txt', task.text), del);
      list.append(row);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const clean = input.value.trim().slice(0, 80);
    if (!clean) return;
    activeWorkspace().tasks.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: clean,
      done: false,
    });
    save();
    input.value = '';
    renderList();
    input.focus();
  });

  renderList();

  return () => {
    host.replaceChildren();
  };
}
