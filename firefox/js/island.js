import { activeWorkspace, save } from './store.js';
import { getLang, fmtDigits, fmtPad } from './i18n/index.js';
import { UPDATE_EVENT } from './events.js';
import { render as renderSounds } from './engines/widgets/widgets/sounds.js';
import { PALETTES } from './wallpaper.js';
import { STYLES, wallStyle, setWallStyle } from './os-wall.js';
import { initMedia } from './media.js';
import { $, el } from './ui.js';

const KEY = 'hamyar.focusEnd';

export function initIsland() {
  const say = (fa, en) => (getLang() === 'fa' ? fa : en);
  const island = el('div', 'island');
  const pill = el('button', 'island-pill');
  const label = el('span');
  const bars = el('i', 'bars');
  bars.append(el('b'), el('b'), el('b'), el('b'));
  pill.append(label, bars);
  const body = el('div', 'island-body');
  const row = (...items) => { const r = el('div', 'island-row'); r.append(...items); body.append(r); return r; };
  const button = (text, onClick) => { const b = el('button'); b.type = 'button'; b.textContent = text; b.onclick = onClick; return b; };

  const setFocus = (minutes) => {
    if (minutes) {
      localStorage.setItem(KEY, Date.now() + minutes * 60000);
      localStorage.setItem(KEY + 'Len', minutes * 60);
    }
    else localStorage.removeItem(KEY);
    open(false);
    tick();
  };
  row(...[25, 50].map((m) => button(say(`تمرکز ${fmtDigits(m)} دقیقه`, `Focus ${m} min`), () => setFocus(m))), button(say('پایان', 'Stop'), () => setFocus(0)));

  initMedia(island, row);
  renderSounds(row());

  const themes = Object.entries(PALETTES).map(([id, [top, low, far]]) => {
    const b = button('', (e) => {
      const apply = () => {
        activeWorkspace().settings.theme = id;
        save();
        document.dispatchEvent(new CustomEvent(UPDATE_EVENT));
      };
      if (!document.startViewTransition || document.body.classList.contains('reduce-motion')) return apply();
      document.documentElement.style.setProperty('--cx', `${e.clientX}px`);
      document.documentElement.style.setProperty('--cy', `${e.clientY}px`);
      document.startViewTransition(apply);
    });
    b.className = 'swatch';
    b.title = id;
    b.setAttribute('aria-label', id);
    b.style.background = `linear-gradient(160deg,${top},${low} 55%,${far})`;
    return b;
  });
  row(...themes);

  const names = [say('روبان', 'Ribbons'), say('ابریشم', 'Silk'), say('گلبرگ', 'Petals'), say('شفق', 'Aurora'), say('نئون', 'Neon'), say('حباب', 'Bubbles'), say('کوهستان', 'Dunes')];
  const walls = STYLES.map((id, i) => button(names[i], () => { setWallStyle(id); mark(); }));
  const mark = () => walls.forEach((b, i) => b.setAttribute('aria-pressed', String(STYLES[i] === wallStyle())));
  row(...walls);
  mark();

  const note = el('input', 'island-note');
  note.placeholder = say('یه کار تازه بنویس و Enter بزن', 'Type a task, press Enter');
  note.setAttribute('aria-label', note.placeholder);
  note.maxLength = 200;
  note.onkeydown = (e) => {
    const text = note.value.trim();
    if (e.key !== 'Enter' || e.isComposing || !text) return;
    activeWorkspace().tasks.unshift({ id: Date.now().toString(36), text, done: false });
    save();
    document.dispatchEvent(new CustomEvent(UPDATE_EVENT));
    note.value = '';
    announce(say('به کارها اضافه شد', 'Added to tasks'));
  };
  row(note);
  row(...[['dock-tabs', say('تب‌ها', 'Tabs')], ['dock-history', say('تاریخچه', 'History')], ['dock-dev', say('ابزار', 'Dev')], ['dock-ai', 'باهوشعلی']].map(([cls, name]) => button(name, () => { open(false); document.querySelector(`.${cls}`)?.click(); })));
  const info = el('small', 'island-info');
  body.append(info);
  navigator.getBattery?.().then((battery) => {
    const show = () => { info.textContent = `${say('باتری', 'Battery')} ${fmtDigits(Math.round(battery.level * 100))}٪${battery.charging ? ' ⚡' : ''}`; };
    battery.addEventListener('levelchange', show);
    battery.addEventListener('chargingchange', show);
    show();
  });
  const progress = el('i', 'island-progress');
  island.append(progress);

  let holdUntil = 0;
  function announce(text) {
    holdUntil = Date.now() + 2500;
    open(false);
    label.textContent = text;
    island.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: 700, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  }

  function open(value) {
    island.classList.toggle('open', value);
    pill.setAttribute('aria-expanded', String(value));
    body.inert = !value;
  }

  function tick() {
    const left = Math.ceil((Number(localStorage.getItem(KEY)) - Date.now()) / 1000);
    const busy = left > 0;
    document.body.classList.toggle('zen', busy);
    progress.style.scale = busy ? `${left / Number(localStorage.getItem(KEY + 'Len') || left)} 1` : '0 1';
    const end = Number(localStorage.getItem(KEY));
    if (end && !busy) {
      localStorage.removeItem(KEY);
      announce(say('تمرکز تموم شد، دمت گرم', 'Focus complete'));
    }
    if (Date.now() < holdUntil) return;
    if (!busy) { label.textContent = $('greeting').textContent || say('مرکز کنترل', 'Control centre'); return; }
    
    label.textContent = `${fmtDigits(Math.floor(left / 60))}:${fmtPad(left % 60)}`;
  }

  pill.type = 'button';
  pill.onclick = () => open(!island.classList.contains('open'));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  addEventListener('pointerdown', (e) => { if (!island.contains(e.target)) open(false); });
  island.addEventListener('click', () => island.classList.toggle('playing', !!body.querySelector('.sounds [aria-pressed=true]')));

  island.append(pill, body);
  document.body.append(island);
  open(false);
  tick();
  setInterval(() => { if (!document.hidden) tick(); }, 1000);
}
