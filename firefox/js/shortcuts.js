// Hamyar: shortcut tiles under the search bar

import { activeWorkspace, hostOf } from './store.js';
import { $, el } from './ui.js';
import { icon } from './ui/icons.js';
import { t } from './i18n/index.js';
import { UPDATE_EVENT, LANGUAGE_EVENT, WORKSPACES_EVENT, OPEN_PANEL_EVENT } from './events.js';

const FAVICON = 'https://www.google.com/s2/favicons?domain=';

function hueFor(text) {
  let hue = 0;
  for (const ch of text) hue = (hue * 31 + ch.codePointAt(0)) % 360;
  return hue;
}

/** Site icon with the first letter of the name as a fallback. */
export function makeFav(item, small = false) {
  const label = String(item.name || item.title || '');
  const fav = el('span', small ? 'fav sm' : 'fav');
  fav.style.setProperty('--hue', String(hueFor(label)));
  fav.append(el('span', '', label.trim()[0] || '•'));

  const img = new Image();
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.src = FAVICON + encodeURIComponent(hostOf(item.url)) + '&sz=64';
  img.addEventListener('error', () => img.remove());

  fav.append(img);
  return fav;
}

export function renderShortcuts() {
  const workspace = activeWorkspace();
  const nav = $('shortcuts');
  if (!nav) return;
  nav.hidden = !workspace.settings.showShortcuts;
  nav.replaceChildren();
  if (!workspace.settings.showShortcuts) return;

  for (const item of workspace.shortcuts) {
    const link = el('a', 'shortcut');
    link.href = item.url;
    link.title = item.name;
    link.append(makeFav(item), el('span', 'name', item.name));
    nav.append(link);
  }

  const add = el('button', 'shortcut add');
  add.type = 'button';
  add.title = t('scTab.add');
  const plus = el('span', 'fav plus');
  plus.innerHTML = icon('plus', 16);
  add.append(plus, el('span', 'name', t('scTab.addShort')));
  add.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT, { detail: { tab: 'shortcuts', focus: 'scName' } }));
  });
  nav.append(add);
}

export function initShortcuts() {
  renderShortcuts();
  document.addEventListener(UPDATE_EVENT, renderShortcuts);
  document.addEventListener(WORKSPACES_EVENT, renderShortcuts);
  document.addEventListener(LANGUAGE_EVENT, renderShortcuts);
}
