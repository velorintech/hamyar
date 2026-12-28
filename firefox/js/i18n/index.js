// Hamyar: i18n runtime: one dictionary per language, instant switch, no page reload

import { fa } from './fa.js';
import { en } from './en.js';

const DICTS = { fa, en };
export const LANGS = [
  { id: 'fa', label: 'فارسی', dir: 'rtl', locale: 'fa-IR' },
  { id: 'en', label: 'English', dir: 'ltr', locale: 'en-US' },
];

let lang = 'fa';

export function getLang() {
  return lang;
}

export function hasLang(code) {
  return Object.prototype.hasOwnProperty.call(DICTS, code);
}

export function dictFor(code) {
  return DICTS[code] || DICTS.fa;
}

export function dirOf(code = lang) {
  return code === 'en' ? 'ltr' : 'rtl';
}

export function isRtl() {
  return dirOf(lang) === 'rtl';
}

export function locale() {
  return lang === 'en' ? 'en-US' : 'fa-IR';
}

export function t(key, vars) {
  const dict = DICTS[lang] || DICTS.fa;
  let text = dict[key];
  if (text === undefined) text = DICTS.fa[key];
  if (text === undefined) return key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll('{' + name + '}', String(value));
    }
  }
  return text;
}

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';

/** Locale-aware number formatting (Persian digits in fa, Latin digits in en). */
export function fmtNum(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (!hasDom && typeof Intl === 'object') {
    return new Intl.NumberFormat(locale()).format(n);
  }
  return new Intl.NumberFormat(locale()).format(n);
}

/** Plain two-digit number (for clocks/timers) in the active language's digits. */
export function fmtDigits(value) {
  return fmtNum(value);
}

/** Pads with zeros first, then localizes each digit (keeps leading zeros). */
export function fmtPad(value, size = 2) {
  return String(value)
    .padStart(size, '0')
    .replace(/\d/g, (digit) => fmtNum(Number(digit)));
}

export function applyDocumentLang() {
  if (!hasDom) return;
  const root = document.documentElement;
  root.lang = lang === 'en' ? 'en-US' : 'fa-IR';
  root.dir = dirOf(lang);
  if (document.body) document.body.dataset.lang = lang;
}

/** Fills every element that carries data-i18n* attributes. */
export function applyTranslations(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('[data-i18n]').forEach((node) => {
    const value = t(node.dataset.i18n);
    if (value !== node.dataset.i18n) node.textContent = value;
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((node) => {
    const value = t(node.dataset.i18nTitle);
    node.title = value;
    if (!node.getAttribute('aria-label') || node.dataset.i18nTitle) node.setAttribute('aria-label', value);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.i18nAria));
  });
}

/** Sets the active language and updates the document immediately. */
export function setLanguage(code, { notify = true } = {}) {
  const next = hasLang(code) ? code : 'fa';
  if (next === lang) {
    applyDocumentLang();
    return lang;
  }
  lang = next;
  applyDocumentLang();
  if (hasDom) applyTranslations();
  if (notify && hasDom) {
    document.dispatchEvent(new CustomEvent('nexora:language', { detail: { language: lang } }));
  }
  return lang;
}

export function initLanguage(code) {
  lang = hasLang(code) ? code : 'fa';
  applyDocumentLang();
  applyTranslations();
  return lang;
}
