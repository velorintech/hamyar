import { mountTools } from './site-tools.js';
import { addBookmark } from './engines/bookmarks/bookmarks.js';
import { UPDATE_EVENT } from './events.js';
import { AI } from './ai-config.js';
import { openDevtools } from './devtools.js';
import { $, el } from './ui.js';

const api = () => globalThis.browser || globalThis.chrome;

function sheet(heading) {
  const dialog = el('dialog', 'tabs-app');
  const h = el('h2');
  h.textContent = heading;
  dialog.append(h);
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
const button = (text, onClick) => { const b = el('button', 'sheet-btn'); b.type = 'button'; b.textContent = text; b.onclick = onClick; return b; };

async function openSiteTools() {
  const dialog = sheet('ابزارهای سایت');
  if (!api()?.tabs) return dialog.append('این بخش داخل اکستنشن کار می‌کند.');
  const tabs = (await api().tabs.query({ currentWindow: true })).filter((tab) => /^https?:/.test(tab.url));
  const select = el('select', 'tabs-search');
  select.setAttribute('aria-label', 'تب');
  for (const tab of tabs) select.append(new Option(tab.title, tab.id));
  dialog.append(select);
  const sync = mountTools(dialog, async () => {
    if (!await api().permissions.request({ origins: ['<all_urls>'] })) throw new Error('denied');
    return tabs.find((tab) => tab.id === Number(select.value));
  });
  select.onchange = sync;
}

export async function openLater() {
  const dialog = sheet('دانلود بعداً');
  const items = (await api()?.storage?.local.get('hamyar.later'))?.['hamyar.later'] || [];
  if (!items.length) dialog.append('روی هر لینک راست‌کلیک کن و «بعداً دانلود کن» را بزن.');
  for (const item of items) {
    const row = el('div', 'later-row');
    const name = el('span');
    name.textContent = item.title;
    name.title = item.url;
    row.append(name, button('دانلود', () => api().downloads.download({ url: item.url })), button('×', async () => {
      const list = (await api().storage.local.get('hamyar.later'))['hamyar.later'];
      await api().storage.local.set({ 'hamyar.later': list.filter((x) => x.url !== item.url) });
      row.remove();
    }));
    dialog.append(row);
  }
}

export function openAi() {
  const dialog = sheet('باهوشعلی');
  dialog.classList.add('ai');
  if (!AI.key) {
    const hero = el('div', 'ai-hero');
    hero.append(el('i'), el('strong', '', 'باهوشعلی'), el('p', '', 'با حمایت‌های شما در آینده اضافه می‌شود'));
    dialog.querySelector('h2').remove();
    return dialog.append(hero);
  }
  const log = el('div', 'ai-log');
  const ask = el('input', 'tabs-search');
  ask.placeholder = 'از باهوشعلی بپرس';
  const history = [];
  const say = (text, who) => { const p = el('p', who); p.dir = 'auto'; p.textContent = text; log.append(p); p.scrollIntoView(); return p; };
  ask.onkeydown = async (e) => {
    const text = ask.value.trim();
    if (e.key !== 'Enter' || e.isComposing || !text || ask.readOnly) return;
    ask.value = '';
    ask.readOnly = true;
    say(text, 'me');
    history.push({ role: 'user', content: text });
    const reply = say('…', 'bot');
    try {
      await api()?.permissions?.request({ origins: [`${new URL(AI.url).origin}/*`] });
      const res = await fetch(`${AI.url}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${AI.key}` }, body: JSON.stringify({ model: AI.model, messages: history }) });
      if (!res.ok) throw new Error(res.status);
      reply.textContent = (await res.json()).choices[0].message.content;
      history.push({ role: 'assistant', content: reply.textContent });
    } catch {
      history.pop();
      reply.textContent = 'الان جواب نمی‌دهم. کمی بعد دوباره امتحان کن.';
    }
    ask.readOnly = false;
  };
  dialog.append(log, ask);
  ask.focus();
}

export function openHistory() {
  const dialog = sheet('تاریخچه‌ی جست‌وجو');
  const items = JSON.parse(localStorage.getItem('hamyar.history') || '[]');
  const list = el('div', 'history-list');
  if (!items.length) list.append('هنوز چیزی جست‌وجو نکرده‌ای.');
  for (const { q, at } of items) {
    const row = button('', () => {
      dialog.close();
      $('searchForm').querySelector('input').value = q;
      $('searchForm').requestSubmit();
    });
    row.className = 'sheet-btn history-row';
    const text = el('span');
    text.dir = 'auto';
    text.textContent = q;
    const time = el('small');
    time.textContent = new Date(at).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' });
    row.append(text, time);
    list.append(row);
  }
  dialog.append(button('پاک کردن تاریخچه', () => { localStorage.removeItem('hamyar.history'); list.replaceChildren('پاک شد.'); }), list);
}

export const DOCK_APPS = [['dock-later', '⤓', 'دانلود بعداً', openLater], ['dock-ai', '✦', 'باهوشعلی', openAi], ['dock-dev', '{ }', 'ابزار برنامه‌نویس', openDevtools], ['dock-history', '↺', 'تاریخچه', openHistory]];

export async function initApps() {
  const tools = button('ابزار سایت', openSiteTools);
  tools.className = 'site-btn';
  const form = $('searchForm');
  const wrap = el('div', 'search-row');
  form.before(wrap);
  wrap.append(form, tools);
  const inbox = (await api()?.storage?.local.get('hamyar.inbox'))?.['hamyar.inbox'] || [];
  if (!inbox.length) return;
  await api().storage.local.remove('hamyar.inbox');
  for (const item of inbox) await addBookmark(item);
  document.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}
