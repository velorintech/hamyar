// Hamyar: month calendar (Jalali for fa, Gregorian for en), built with Intl only

import { el } from '../../../ui.js';
import { icon } from '../../../ui/icons.js';
import { getLang, locale, t } from '../../../i18n/index.js';

function calName() {
  return getLang() === 'fa' ? 'persian' : 'gregory';
}

function enParts(date, cal) {
  const fmt = new Intl.DateTimeFormat('en-US-u-ca-' + cal, { year: 'numeric', month: 'numeric', day: 'numeric' });
  const out = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') out[part.type] = Number(part.value);
  }
  return out;
}

function monthKey(date, cal) {
  const p = enParts(date, cal);
  return p.year + '-' + p.month;
}

function firstOfMonth(date, cal) {
  const cursor = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  let guard = 0;
  while (enParts(cursor, cal).day !== 1 && guard < 40) {
    cursor.setDate(cursor.getDate() - 1);
    guard += 1;
  }
  return cursor;
}

function daysInMonth(first, cal) {
  const key = monthKey(first, cal);
  const cursor = new Date(first);
  let count = 0;
  while (monthKey(cursor, cal) === key && count < 40) {
    count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export function render(host, ctx = {}) {
  void ctx;
  const cal = calName();
  const loc = locale();
  const weekStart = getLang() === 'fa' ? 6 : 0; // Saturday for fa, Sunday for en
  const today = new Date();
  let viewDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const root = el('div', 'w-calendar');
  const head = el('div', 'cal-head');
  const prev = el('button', 'cal-nav');
  prev.type = 'button';
  prev.title = t('calendar.prev');
  prev.setAttribute('aria-label', t('calendar.prev'));
  prev.innerHTML = icon('chevronDown', 15);
  prev.classList.add('cal-prev');
  const title = el('button', 'cal-title');
  title.type = 'button';
  title.title = t('calendar.today');
  title.setAttribute('aria-label', t('calendar.today'));
  const next = el('button', 'cal-nav');
  next.type = 'button';
  next.title = t('calendar.next');
  next.setAttribute('aria-label', t('calendar.next'));
  next.innerHTML = icon('chevronDown', 15);
  next.classList.add('cal-next');
  head.append(prev, title, next);

  const weekdays = el('div', 'cal-weekdays');
  const weekFmt = new Intl.DateTimeFormat(loc, { weekday: 'narrow' });
  const ref = new Date(2024, 0, 7 + weekStart); // 7 Jan 2024 is a Sunday
  for (let i = 0; i < 7; i += 1) {
    const day = new Date(ref);
    day.setDate(ref.getDate() + i);
    weekdays.append(el('span', 'cal-weekday', weekFmt.format(day)));
  }

  const grid = el('div', 'cal-grid');
  root.append(head, weekdays, grid);
  host.append(root);

  const dayNoFmt = new Intl.DateTimeFormat(loc, { calendar: cal, day: 'numeric' });
  const monthFmt = new Intl.DateTimeFormat(loc, { calendar: cal, month: 'long', year: 'numeric' });

  function renderMonth() {
    const first = firstOfMonth(viewDate, cal);
    const total = daysInMonth(first, cal);
    const lead = (first.getDay() - weekStart + 7) % 7;
    title.textContent = monthFmt.format(first);
    grid.replaceChildren();

    for (let i = 0; i < lead; i += 1) grid.append(el('span', 'cal-cell cal-blank'));

    const todayParts = enParts(today, cal);
    const todayKey = monthKey(today, cal);
    for (let i = 0; i < total; i += 1) {
      const date = new Date(first);
      date.setDate(first.getDate() + i);
      const parts = enParts(date, cal);
      const isToday = monthKey(date, cal) === todayKey && parts.day === todayParts.day;
      const cell = el('span', 'cal-cell' + (isToday ? ' is-today' : ''), dayNoFmt.format(date));
      grid.append(cell);
    }

    const rest = (7 - ((lead + total) % 7)) % 7;
    for (let i = 0; i < rest; i += 1) grid.append(el('span', 'cal-cell cal-blank'));
  }

  function shiftMonth(direction) {
    const first = firstOfMonth(viewDate, cal);
    const total = daysInMonth(first, cal);
    const cand = new Date(first);
    cand.setDate(first.getDate() + (direction > 0 ? total : -1));
    viewDate = firstOfMonth(cand, cal);
    renderMonth();
  }

  prev.addEventListener('click', () => shiftMonth(-1));
  next.addEventListener('click', () => shiftMonth(1));
  title.addEventListener('click', () => {
    viewDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    renderMonth();
  });

  renderMonth();

  return () => {
    host.replaceChildren();
  };
}
