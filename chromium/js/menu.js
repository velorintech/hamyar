import { activeWorkspace, save } from './store.js';
import { UPDATE_EVENT, OPEN_PANEL_EVENT } from './events.js';
import { openBookmarkDialog } from './bookmarks-ui.js';
import { el } from './ui.js';

const panel = (tab) => document.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT, { detail: { tab } }));

function itemsFor(target) {
  const link = target.closest('a.shortcut, a.bm-card');
  if (link) {
    const items = [['باز کردن در تب تازه', () => window.open(link.href, '_blank', 'noopener')], ['کپی لینک', () => navigator.clipboard.writeText(link.href)]];
    if (link.matches('.bm-card')) return [...items, ['ویرایش یا حذف', () => link.parentElement.querySelector('.bm-edit').click()]];
    return [...items, ['ویرایش', () => panel('shortcuts')], ['حذف', () => {
      const list = activeWorkspace().shortcuts;
      const i = list.findIndex((s) => new URL(s.url, location.href).href === link.href);
      if (i >= 0) list.splice(i, 1);
      save();
      document.dispatchEvent(new CustomEvent(UPDATE_EVENT));
    }, 'danger']];
  }
  const widget = target.closest('.widget');
  if (widget) return [...widget.querySelectorAll('.widget-actions button')].map((b) => [b.title || b.ariaLabel, () => b.click()]);
  const dock = target.closest('.dock-app');
  if (dock) return [['باز کردن', () => dock.click()], ['تنظیم ویجت‌ها', () => panel('widgets')]];
  return [['بوکمارک تازه', () => openBookmarkDialog()], ['والپیپر و تم', () => document.querySelector('.island-pill').click()], ['تنظیمات', () => panel('general')]];
}

export function initMenu() {
  let menu;
  const close = () => { menu?.remove(); menu = null; };
  addEventListener('contextmenu', (e) => {
    if (e.shiftKey || e.target.closest('input, textarea, dialog, .panel, [contenteditable]')) return;
    e.preventDefault();
    close();
    menu = el('div', 'ctx');
    menu.setAttribute('role', 'menu');
    for (const [name, run, cls = ''] of itemsFor(e.target)) {
      const b = el('button', cls);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = name;
      b.onclick = () => { close(); run(); };
      menu.append(b);
    }
    document.body.append(menu);
    menu.style.left = `${Math.min(e.clientX, innerWidth - menu.offsetWidth - 8)}px`;
    menu.style.top = `${Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)}px`;
  });
  addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) close(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('scroll', close, true);
}
