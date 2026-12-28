// Hamyar: center search bar, engines, recent searches

import { activeWorkspace, save, normalizeUrl, isLikelyUrl } from './store.js';
import { ENGINES } from './core/options.js';
import { $, el } from './ui.js';
import { icon } from './ui/icons.js';
import { t } from './i18n/index.js';
import { LANGUAGE_EVENT } from './events.js';

export { ENGINES };

let form;
let input;
let box;
let items = [];
let active = -1;

function engineFor() {
  return ENGINES.find((e) => e.id === activeWorkspace().settings.engine) || ENGINES[0];
}

function targetFor(text) {
  if (isLikelyUrl(text)) return normalizeUrl(text);
  return engineFor().url + encodeURIComponent(text);
}

/** Opens a URL in the current or a new tab, depending on the workspace setting. */
function go(url) {
  if (activeWorkspace().settings.openInNewTab) window.open(url, '_blank', 'noopener');
  else window.location.href = url;
}

function remember(text) {
  const workspace = activeWorkspace();
  if (!workspace.settings.recentSearches) return;
  workspace.recents = [text, ...workspace.recents.filter((r) => r !== text)].slice(0, 6);
  const past = JSON.parse(localStorage.getItem('hamyar.history') || '[]');
  localStorage.setItem('hamyar.history', JSON.stringify([{ q: text, at: Date.now() }, ...past].slice(0, 300)));
  save();
}

/** Runs a search or opens a URL from anywhere (used by the launcher too). */
export function runSearch(term) {
  const text = String(term || '').trim();
  if (!text) return false;
  if (!isLikelyUrl(text)) remember(text);
  const url = targetFor(text);
  if (url) go(url);
  return true;
}

function closeSuggest() {
  if (!box) return;
  box.hidden = true;
  items = [];
  active = -1;
  input.setAttribute('aria-expanded', 'false');
}

function renderSuggest() {
  const workspace = activeWorkspace();
  const query = input.value.trim();
  const list = workspace.settings.recentSearches
    ? workspace.recents.filter((r) => !query || r.toLowerCase().includes(query.toLowerCase()))
    : [];

  box.replaceChildren();
  items = list;
  active = -1;

  if (!list.length) {
    closeSuggest();
    return;
  }

  box.append(el('div', 'suggest-head', t('hero.recents')));

  for (const text of list) {
    const item = el('button', 'suggest-item');
    item.type = 'button';
    item.setAttribute('role', 'option');
    item.innerHTML = icon('clock', 14);
    item.append(el('span', 'label', text));
    item.addEventListener('mousedown', (e) => {
      e.preventDefault();
      closeSuggest();
      runSearch(text);
    });
    box.append(item);
  }

  box.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}

function syncPlaceholder() {
  input.setAttribute('placeholder', t('hero.searchPlaceholder', { engine: t(engineFor().nameKey) }));
}

function highlight() {
  const nodes = box.querySelectorAll('.suggest-item');
  nodes.forEach((node, i) => node.classList.toggle('active', i === active));
  if (active >= 0 && nodes[active]) nodes[active].scrollIntoView({ block: 'nearest' });
}

export function initSearch() {
  form = $('searchForm');
  input = $('q');
  box = $('suggest');
  syncPlaceholder();

  const barSearch = $('barSearch');
  if (barSearch) {
    barSearch.addEventListener('click', () => {
      input.focus();
      input.select();
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (active >= 0 && items[active]) {
      const picked = items[active];
      closeSuggest();
      runSearch(picked);
      return;
    }
    closeSuggest();
    runSearch(input.value);
  });

  input.addEventListener('input', () => {
    if (document.activeElement === input) renderSuggest();
  });

  input.addEventListener('focus', renderSuggest);
  input.addEventListener('blur', () => setTimeout(closeSuggest, 120));

  input.addEventListener('keydown', (e) => {
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      active = (active + 1) % items.length;
      highlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active - 1 + items.length) % items.length;
      highlight();
    } else if (e.key === 'Escape' && !box.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeSuggest();
    }
  });

  document.addEventListener('keydown', (e) => {
    const target = e.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      input.focus();
      input.select();
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });

  document.addEventListener('nexora:update', () => {
    syncPlaceholder();
    if (!box.hidden) renderSuggest();
  });
  document.addEventListener(LANGUAGE_EVENT, () => {
    syncPlaceholder();
    if (!box.hidden) renderSuggest();
  });
}
