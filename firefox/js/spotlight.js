import { OPEN_PANEL_EVENT } from './events.js';
import { openBookmarkDialog } from './bookmarks-ui.js';
import { el } from './ui.js';

const api = () => globalThis.browser || globalThis.chrome;
const press = (selector) => () => document.querySelector(selector)?.click();

const actions = () => [
  ['مرکز تب‌ها', 'tabs', press('.dock-tabs')],
  ['ابزار سایت', 'site tools translate', press('.site-btn')],
  ['ابزار برنامه‌نویس', 'dev json base64 jwt', press('.dock-dev')],
  ['دانلود بعداً', 'download later', press('.dock-later')],
  ['تاریخچه‌ی جست‌وجو', 'history', press('.dock-history')],
  ['باهوشعلی', 'ai', press('.dock-ai')],
  ['بوکمارک تازه', 'new bookmark', () => openBookmarkDialog()],
  ['تم و والپیپر', 'theme wallpaper focus', press('.island-pill')],
  ['تنظیمات', 'settings', () => document.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT, { detail: { tab: 'general' } }))],
].map(([name, words, run]) => ({ name, words, kind: 'دستور', run }));

async function open() {
  if (document.querySelector('dialog[open]')) return;
  const dialog = el('dialog', 'spot');
  const input = el('input');
  input.placeholder = 'دنبال چی می‌گردی؟';
  input.setAttribute('aria-label', input.placeholder);
  const list = el('div', 'spot-list');
  list.setAttribute('role', 'listbox');
  dialog.append(input, list);
  dialog.onclose = () => dialog.remove();
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  document.body.append(dialog);
  dialog.showModal();

  const links = [...document.querySelectorAll('a.shortcut, a.bm-card')].map((a) => ({ name: a.title || a.innerText.split('\n').filter((t) => t.trim().length > 1)[0] || a.hostname, words: a.href, kind: a.hostname, run: () => { location.href = a.href; } }));
  let items = [...actions(), ...links];
  let shown = [], active = 0;

  const select = (i) => {
    active = (i + shown.length) % shown.length;
    [...list.children].forEach((row, n) => row.setAttribute('aria-selected', String(n === active)));
    list.children[active]?.scrollIntoView({ block: 'nearest' });
  };
  const go = (item) => { dialog.close(); item.run(); };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    shown = items.filter((item) => `${item.name} ${item.words}`.toLowerCase().includes(q)).slice(0, 9);
    if (q) shown.push({ name: input.value.trim(), kind: 'جست‌وجو در وب', run: () => { const form = document.getElementById('searchForm'); form.querySelector('input').value = input.value.trim(); form.requestSubmit(); } });
    list.replaceChildren(...shown.map((item) => {
      const row = el('button');
      row.type = 'button';
      row.setAttribute('role', 'option');
      const name = el('span', '', item.name);
      name.dir = 'auto';
      row.append(name, el('small', '', item.kind));
      row.onclick = () => go(item);
      return row;
    }));
    select(0);
  };
  input.oninput = draw;
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); select(active + (e.key === 'ArrowDown' ? 1 : -1)); }
    if (e.key === 'Enter' && !e.isComposing && shown[active]) go(shown[active]);
  };
  draw();

  const tabs = await api()?.tabs?.query({ currentWindow: true });
  if (!tabs) return;
  items = [...items, ...tabs.filter((t) => !t.active).map((t) => ({ name: t.title, words: t.url, kind: 'تب باز', run: () => api().tabs.update(t.id, { active: true }) }))];
  draw();
}

export function initSpotlight() {
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
      e.preventDefault();
      e.stopImmediatePropagation();
      open();
    }
  }, true);
}
