// Hamyar: tiny DOM helpers shared by the modules

import { fmtNum, locale, t } from './i18n/index.js';

export const $ = (id) => document.getElementById(id);

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

/** Tells every module that the state changed and the page should refresh. */
export function notify() {
  document.dispatchEvent(new CustomEvent('nexora:update'));
}

let toastTimer = null;

export function toast(message) {
  const node = $('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2400);
}

export { fmtNum, locale, t };

/** Backwards-compatible alias: numbers in the active language. */
export function faNum(value) {
  return fmtNum(value);
}

export function isEditable(target) {
  return (
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
  );
}

/** Keeps the dim layer in sync with whichever drawer is open. */
export function syncScrim() {
  const panel = $('panel');
  const activity = $('activityPanel');
  const on =
    (panel && panel.classList.contains('open')) ||
    (activity && activity.classList.contains('open')) ||
    document.body.classList.contains('widgets-open');
  const scrim = $('scrim');
  if (scrim) scrim.classList.toggle('open', !!on);
}
