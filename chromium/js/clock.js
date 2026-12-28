// Hamyar: clock, localized date and greeting (hero + top bar)

import { activeWorkspace } from './store.js';
import { $ } from './ui.js';
import { locale, t } from './i18n/index.js';
import { UPDATE_EVENT, WORKSPACES_EVENT, LANGUAGE_EVENT } from './events.js';

let timer = null;

function greetingFor(hour) {
  if (hour >= 5 && hour < 12) return t('greet.morning');
  if (hour >= 12 && hour < 17) return t('greet.afternoon');
  if (hour >= 17 && hour < 20) return t('greet.evening');
  return t('greet.night');
}

function tick() {
  const settings = activeWorkspace().settings;
  const loc = locale();
  const now = new Date();
  const time = new Intl.DateTimeFormat(loc, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: settings.clock24 ? 'h23' : 'h12',
  }).format(now);
  const seconds = settings.showSeconds
    ? new Intl.DateTimeFormat(loc, { second: '2-digit' }).format(now)
    : '';
  const jalali = new Intl.DateTimeFormat(
    loc === 'fa-IR' ? 'fa-IR' : 'en-US',
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
  ).format(now);
  const gregorian = new Intl.DateTimeFormat(loc === 'fa-IR' ? 'fa-IR-u-ca-gregory' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  $('clock').textContent = time;
  $('seconds').textContent = seconds;
  const showSecondary = settings.showGregorian && loc === 'fa-IR';
  $('dateJalali').textContent = jalali;
  $('dateGregorian').textContent = gregorian;
  $('dateGregorian').hidden = !showSecondary;
  $('dateSep').hidden = !showSecondary;
  $('greeting').textContent = greetingFor(now.getHours());

  const barClock = $('barClock');
  if (barClock) barClock.textContent = time;
  const barDate = $('barDate');
  if (barDate) {
    barDate.textContent = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }).format(now);
  }
}

function start() {
  if (timer) return;
  tick();
  timer = setInterval(tick, 1000);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

function onVisibility() {
  if (document.hidden) stop();
  else start();
}

export function initClock() {
  start();
  document.addEventListener('visibilitychange', onVisibility);
  for (const name of [UPDATE_EVENT, WORKSPACES_EVENT, LANGUAGE_EVENT]) {
    document.addEventListener(name, tick);
  }
}
