// Hamyar: weather widget backed by the free Open-Meteo API (no key, cached 30 minutes)

import { activeWorkspace, save } from '../../../store.js';
import { el } from '../../../ui.js';
import { iconEl } from '../../../ui/icons.js';
import { fmtNum, t, getLang } from '../../../i18n/index.js';

const WEATHER_TTL = 30 * 60 * 1000;
const subscribers = new Set();
let weatherSeq = 0;

const CODE_KEYS = [
  [0, 'weather.clearSky'],
  [1, 'weather.mostlyClear'],
  [2, 'weather.partlyCloudy'],
  [3, 'weather.overcast'],
  [45, 'weather.fog'],
  [51, 'weather.drizzle'],
  [61, 'weather.rain'],
  [65, 'weather.heavyRain'],
  [71, 'weather.snow'],
  [80, 'weather.showers'],
  [82, 'weather.storm'],
  [95, 'weather.storm'],
];

function describe(code) {
  let best = CODE_KEYS[0];
  for (const entry of CODE_KEYS) if (code >= entry[0]) best = entry;
  return t(best[1]);
}

function deg(value) {
  return Number.isFinite(value) ? fmtNum(Math.round(value)) + '°' : '-';
}

function weatherIcon(code) {
  if (code === 0 || code === 1) return 'sun';
  if (code >= 71 && code <= 77) return 'cloud';
  return 'cloud';
}

async function fetchJson(url, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  const abort = () => controller.abort();
  if (signal) signal.addEventListener('abort', abort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('http ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', abort);
  }
}

function freshCache(weather) {
  const cached = weather.cache;
  return (
    cached &&
    cached.at &&
    cached.city === weather.city &&
    cached.lat === weather.lat &&
    Date.now() - cached.at < WEATHER_TTL
  );
}

/** Fetches weather for the active workspace when the cache is old and tells every weather view to redraw. */
export async function loadWeather(force = false) {
  const workspace = activeWorkspace();
  const w = workspace.weather;

  if (!force && freshCache(w)) {
    notifyAll();
    return;
  }

  const seq = ++weatherSeq;
  notifyAll('loading');

  try {
    let lat = w.lat;
    let lon = w.lon;
    let label = w.label;

    if (lat === null || lon === null) {
      const langCode = getLang();
      const geo = await fetchJson(
        'https://geocoding-api.open-meteo.com/v1/search?count=1&language=' +
          langCode +
          '&format=json&name=' +
          encodeURIComponent(w.city)
      );
      if (seq !== weatherSeq) return;
      const place = geo && Array.isArray(geo.results) ? geo.results[0] : null;
      if (!place) throw new Error('city-not-found');
      lat = place.latitude;
      lon = place.longitude;
      label = place.name || w.city;
      w.lat = lat;
      w.lon = lon;
      w.label = label;
    }

    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=' +
      lat +
      '&longitude=' +
      lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1';
    const data = await fetchJson(url);
    if (seq !== weatherSeq) return;

    const cur = data.current;
    const daily = data.daily;
    if (!cur) throw new Error('bad-data');

    w.lat = lat;
    w.lon = lon;
    w.label = label;
    w.cache = {
      at: Date.now(),
      city: w.city,
      lat,
      lon,
      label,
      temp: cur.temperature_2m,
      feels: cur.apparent_temperature,
      hum: cur.relative_humidity_2m,
      wind: cur.wind_speed_10m,
      code: cur.weather_code,
      max: daily.temperature_2m_max[0],
      min: daily.temperature_2m_min[0],
    };
    save(true);
    notifyAll();
  } catch (err) {
    if (seq !== weatherSeq) return;
    if (err && err.message === 'city-not-found') notifyAll('not-found');
    else notifyAll(w.cache ? 'stale' : 'failed');
  }
}

/** Changes the weather city for the active workspace (used by settings and the widget). */
export function setCity(name) {
  const city = String(name || '').trim().slice(0, 40);
  if (!city) return;
  const weather = activeWorkspace().weather;
  weather.city = city;
  weather.lat = null;
  weather.lon = null;
  weather.label = '';
  weather.cache = null;
  save(true);
  loadWeather(true);
}

function notifyAll(reason) {
  for (const fn of subscribers) fn(reason);
}

function showMessage(body, text, withRetry = false) {
  body.replaceChildren(el('p', 'w-msg', text));
  if (withRetry) {
    const retry = el('button', 'w-link', t('common.retry'));
    retry.type = 'button';
    retry.addEventListener('click', () => loadWeather(true));
    body.append(retry);
  }
}

function renderBody(body, status) {
  const workspace = activeWorkspace();
  const weather = workspace.weather;
  const cached = weather.cache;

  if (status === 'loading' && !cached) {
    showMessage(body, t('weather.loading'));
    return;
  }
  if (status === 'not-found') {
    showMessage(body, t('weather.notFound'));
    return;
  }
  if (!cached || typeof cached.temp !== 'number') {
    showMessage(body, t('weather.failed'), true);
    return;
  }

  body.replaceChildren();
  const main = el('div', 'weather-main');

  const iconBox = el('div', 'weather-icon');
  iconBox.append(iconEl(weatherIcon(cached.code || 0), 34));
  main.append(iconBox);

  const tempBox = el('div', 'weather-tempbox');
  tempBox.append(el('div', 'weather-temp', deg(cached.temp)));
  tempBox.append(el('div', 'weather-city', cached.label || cached.city || weather.city));

  const descBox = el('div', 'weather-desc');
  descBox.append(el('div', 'weather-state', describe(cached.code || 0)));
  descBox.append(
    el('div', 'weather-range', `${t('weather.hi')} ${deg(cached.max)} · ${t('weather.lo')} ${deg(cached.min)}`)
  );
  main.append(tempBox, descBox);
  body.append(main);

  body.append(
    el(
      'div',
      'weather-meta',
      `${t('weather.feels')} ${deg(cached.feels)} · ${t('weather.humidity')} ${fmtNum(cached.hum)}% · ${t('weather.wind')} ${fmtNum(cached.wind)}`
    )
  );
}

export function render(host, ctx = {}) {
  void ctx;
  const root = el('div', 'w-weather');

  const head = el('div', 'weather-head');
  const body = el('div', 'weather-body');
  const edit = el('button', 'w-mini-btn');
  edit.type = 'button';
  edit.title = t('weather.editCity');
  edit.setAttribute('aria-label', t('weather.editCity'));
  edit.append(iconEl('edit', 14));

  const form = el('form', 'weather-cityform');
  form.hidden = true;
  const input = el('input', 'field sm');
  input.type = 'text';
  input.maxLength = 40;
  input.placeholder = t('weather.city');
  input.setAttribute('aria-label', t('weather.cityLabel'));
  const apply = el('button', 'btn soft sm', t('weather.confirm'));
  apply.type = 'submit';
  form.append(input, apply);
  head.append(form, edit);
  root.append(head, body);
  host.append(root);

  edit.addEventListener('click', () => {
    form.hidden = !form.hidden;
    if (!form.hidden) {
      input.value = activeWorkspace().weather.city;
      input.focus();
      input.select();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const city = input.value.trim();
    if (!city) return;
    form.hidden = true;
    setCity(city);
  });

  let lastStatus = null;
  const update = (reason) => {
    lastStatus = reason || lastStatus;
    renderBody(body, lastStatus);
  };
  subscribers.add(update);

  const workspace = activeWorkspace();
  const hasFresh = freshCache(workspace.weather);
  renderBody(body, null);
  if (!hasFresh && !workspace.weather.cache) renderBody(body, 'loading');
  if (!hasFresh) loadWeather();

  return () => {
    subscribers.delete(update);
    host.replaceChildren();
  };
}

