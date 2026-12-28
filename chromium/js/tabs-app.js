import { getLang, fmtNum } from './i18n/index.js';
import { el } from './ui.js';

const KEY = 'hamyar.session';
const say = (fa, en) => (getLang() === 'fa' ? fa : en);
const api = () => globalThis.browser?.tabs || globalThis.chrome?.tabs;
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const saved = () => JSON.parse(localStorage.getItem(KEY) || '[]');

export function openTabs() {
  document.querySelector('.tabs-app')?.remove();
  const dialog = el('dialog', 'tabs-app');
  const search = el('input', 'tabs-search');
  search.placeholder = say('بین تب‌های باز بگرد', 'Search open tabs');
  search.setAttribute('aria-label', search.placeholder);
  const actions = el('div', 'tabs-actions');
  const status = el('p', 'tabs-status');
  status.setAttribute('role', 'status');
  const grid = el('div', 'tabs-grid');
  dialog.append(search, actions, status, grid);
  let tabs = [];

  const button = (text, onClick, cls = '') => {
    const b = el('button', cls);
    b.type = 'button';
    b.textContent = text;
    b.onclick = onClick;
    return b;
  };
  const others = () => tabs.filter((tab) => !tab.active && !tab.pinned && !tab.audible);

  async function load(message) {
    if (!api()) { status.textContent = say('این بخش فقط داخل اکستنشن کار می‌کند.', 'This works inside the extension only.'); return; }
    tabs = await api().query({ currentWindow: true });
    draw();
    status.textContent = message || say(`${fmtNum(tabs.length)} تب باز`, `${tabs.length} tabs open`);
  }

  function draw() {
    const q = search.value.trim().toLowerCase();
    const shown = tabs.filter((tab) => `${tab.title} ${tab.url}`.toLowerCase().includes(q));
    grid.replaceChildren(...shown.map((tab, i) => {
      const site = host(tab.url);
      const card = el('div', `tab-card${tab.discarded ? ' asleep' : ''}`);
      card.style.setProperty('--i', Math.min(i, 14));
      card.style.setProperty('--h', [...site].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));
      const go = button('', () => api().update(tab.id, { active: true }), 'tab-go');
      const badge = el('b');
      badge.textContent = (site || tab.title || '?')[0].toUpperCase();
      const title = el('span');
      title.textContent = tab.title || site;
      const sub = el('small');
      sub.textContent = site;
      go.append(badge, title, sub);
      const close = button('×', async () => { await api().remove(tab.id); load(); }, 'tab-close');
      close.setAttribute('aria-label', say('بستن تب', 'Close tab'));
      card.append(go, close);
      return card;
    }));
  }

  async function freeMemory() {
    const idle = others().filter((tab) => !tab.discarded);
    const done = await Promise.allSettled(idle.map((tab) => api().discard(tab.id)));
    const n = done.filter((r) => r.status === 'fulfilled').length;
    load(say(`${fmtNum(n)} تب خواباندم و حافظه‌شان آزاد شد`, `Put ${n} tabs to sleep`));
  }
  async function closeDuplicates() {
    const seen = new Set(tabs.filter((tab) => !others().includes(tab)).map((tab) => tab.url));
    const extra = others().filter((tab) => seen.has(tab.url) || !seen.add(tab.url)).map((tab) => tab.id);
    await api().remove(extra);
    load(say(`${fmtNum(extra.length)} تب تکراری بسته شد`, `Closed ${extra.length} duplicates`));
  }
  async function park() {
    const web = others().filter((tab) => /^https?:/.test(tab.url));
    if (!web.length) return load(say('تبی برای کنار گذاشتن نیست', 'Nothing to park'));
    localStorage.setItem(KEY, JSON.stringify([...saved(), ...web.map((tab) => tab.url)]));
    await api().remove(web.map((tab) => tab.id));
    load(say(`${fmtNum(web.length)} تب کنار گذاشته شد`, `Parked ${web.length} tabs`));
  }
  async function restore() {
    const urls = saved();
    for (const url of urls) await api().create({ url, active: false });
    localStorage.removeItem(KEY);
    load(say(`${fmtNum(urls.length)} تب برگشت`, `Restored ${urls.length} tabs`));
  }

  actions.append(
    button(say('آزاد کردن رم', 'Free memory'), freeMemory, 'primary'),
    button(say('بستن تکراری‌ها', 'Close duplicates'), closeDuplicates),
    button(say('کنار گذاشتن همه', 'Park all'), park),
    button(say('برگرداندن', 'Restore'), restore),
  );
  const live = button('', () => {
    if (localStorage.getItem('hamyar.liveWorkspaces')) localStorage.removeItem('hamyar.liveWorkspaces');
    else localStorage.setItem('hamyar.liveWorkspaces', '1');
    mark();
  });
  const mark = () => { live.textContent = `${say('فضای کاری زنده', 'Live workspaces')}: ${localStorage.getItem('hamyar.liveWorkspaces') ? say('روشن', 'on') : say('خاموش', 'off')}`; };
  mark();
  actions.append(live);
  search.oninput = draw;
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  load();
}
