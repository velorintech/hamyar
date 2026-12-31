import { addFavicon } from './link-meta.js';
import { genie } from './fx.js';
import { el } from './ui.js';

const FONTS = { VzPlex: 'پلکس (رسمی)', VzFa: 'وزیرمتن', VzReadex: 'ریدکس', VzNaskh: 'نسخ' };

export function initExtras() {
  const apply = (id) => document.documentElement.style.setProperty('--fa', id);
  apply(localStorage.getItem('hamyar.font') || 'VzPlex');
  const select = el('select', 'font-select');
  select.setAttribute('aria-label', 'فونت فارسی');
  for (const [id, name] of Object.entries(FONTS)) select.append(new Option(name, id));
  select.value = localStorage.getItem('hamyar.font') || 'VzPlex';
  select.onchange = () => { localStorage.setItem('hamyar.font', select.value); apply(select.value); };
  const title = el('h3');
  title.textContent = 'فونت فارسی';
  document.querySelectorAll('#panel .tab-pane')[1]?.prepend(title, select);

  new MutationObserver((records) => {
    for (const node of records.flatMap((r) => [...r.addedNodes])) {
      if (!node.matches?.('dialog.tabs-app') || node.querySelector('.dots')) continue;
      const close = node.close.bind(node);
      node.close = () => { genie(node); close(); };
      node.addEventListener('cancel', (e) => { e.preventDefault(); node.close(); });
      const dots = el('div', 'dots');
      for (const [cls, name, run] of [['red', 'بستن', () => node.close()], ['yellow', 'کوچک کردن', () => node.close()], ['green', 'بزرگ کردن', () => node.classList.toggle('max')]]) {
        const b = el('button', cls);
        b.type = 'button';
        b.setAttribute('aria-label', name);
        b.onclick = run;
        dots.append(b);
      }
      node.prepend(dots);
    }
  }).observe(document.body, { childList: true });
}

export function initCollapse() {
  const grid = document.getElementById('bmGrid');
  const more = el('button', 'bm-more');
  more.type = 'button';
  grid.after(more);
  let open = false;
  const fit = () => {
    const rows = [...new Set([...grid.children].map((c) => c.offsetTop))];
    const long = rows.length > 2;
    more.hidden = !long;
    more.textContent = open ? 'نمایش کمتر' : 'نمایش بیشتر';
    grid.classList.toggle('clipped', long && !open);
    const second = long && [...grid.children].find((c) => c.offsetTop === rows[1]);
    grid.style.maxHeight = long && !open ? `${second.offsetTop - grid.offsetTop + second.offsetHeight}px` : '';
  };
  more.onclick = () => { open = !open; fit(); };
  new MutationObserver(fit).observe(grid, { childList: true });
  new ResizeObserver(fit).observe(grid.parentElement);
  fit();
}

export function initFirstScreen() {
  const area = document.getElementById('widgetArea');
  const push = () => {
    area.style.marginTop = '0px';
    area.style.marginTop = `${Math.max(48, innerHeight - (area.getBoundingClientRect().top + scrollY) + 24)}px`;
  };
  new ResizeObserver(push).observe(document.getElementById('bookmarks'));
  addEventListener('resize', push);
  push();
}

export function initLogos() {
  const nav = document.getElementById('shortcuts');
  const fill = () => nav.querySelectorAll('a.shortcut').forEach((a) => {
    if (a.dataset.logo) return;
    a.dataset.logo = '1';
    addFavicon(a.firstElementChild, a.href);
  });
  new MutationObserver(fill).observe(nav, { childList: true });
  fill();
}
