// Hamyar: bookmark and folder records: defaults, validation and limits

import { normalizeUrl, hostOf } from '../../core/url.js';

export const FOLDER_ICONS = ['📁', '💼', '📚', '🛠️', '🎮', '🎵', '🛒', '✈️', '💡', '⭐'];
export const FOLDER_COLORS = ['blue', 'violet', 'pink', 'green', 'orange', 'cyan'];
export const DEFAULT_FOLDER_ICON = '📁';
export const DEFAULT_FOLDER_COLOR = 'blue';

export const MAX = {
  folderName: 60,
  title: 120,
  url: 2000,
  description: 300,
  tags: 12,
  tagLength: 24,
  importItems: 50000,
};

export function newId(prefix = 'id') {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}_${cryptoApi.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Accepts an array or a comma-separated string (Persian or Latin comma). */
export function parseTags(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[،,]/);
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().replace(/^#/, '').trim().slice(0, MAX.tagLength);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= MAX.tags) break;
  }
  return out;
}

function timeOr(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function idOr(value, prefix) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : newId(prefix);
}

export function sanitizeFolder(raw, fallbackOrder = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX.folderName) : '';
  if (!name) return null;
  const now = Date.now();
  const createdAt = timeOr(raw.createdAt, now);
  return {
    id: idOr(raw.id, 'f'),
    workspaceId:
      typeof raw.workspaceId === 'string' && raw.workspaceId.trim()
        ? raw.workspaceId.trim().slice(0, 80)
        : null,
    parentId:
      typeof raw.parentId === 'string' && raw.parentId.trim() ? raw.parentId.trim().slice(0, 80) : null,
    name,
    icon: FOLDER_ICONS.includes(raw.icon) ? raw.icon : DEFAULT_FOLDER_ICON,
    color: FOLDER_COLORS.includes(raw.color) ? raw.color : DEFAULT_FOLDER_COLOR,
    pinned: !!raw.pinned,
    order: Number.isFinite(raw.order) ? raw.order : fallbackOrder,
    createdAt,
    updatedAt: timeOr(raw.updatedAt, createdAt),
  };
}

export function sanitizeBookmark(raw, fallbackOrder = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const url = normalizeUrl(raw.url);
  if (!url || url.length > MAX.url) return null;
  const rawTitle = typeof raw.title === 'string' ? raw.title.trim().slice(0, MAX.title) : '';
  const now = Date.now();
  const createdAt = timeOr(raw.createdAt, now);
  return {
    id: idOr(raw.id, 'b'),
    workspaceId:
      typeof raw.workspaceId === 'string' && raw.workspaceId.trim()
        ? raw.workspaceId.trim().slice(0, 80)
        : null,
    folderId:
      typeof raw.folderId === 'string' && raw.folderId.trim() ? raw.folderId.trim().slice(0, 80) : null,
    title: rawTitle || hostOf(url) || url,
    url,
    description:
      typeof raw.description === 'string' ? raw.description.trim().slice(0, MAX.description) : '',
    tags: parseTags(raw.tags),
    pinned: !!raw.pinned,
    hidden: !!raw.hidden,
    order: Number.isFinite(raw.order) ? raw.order : fallbackOrder,
    lastVisitedAt:
      typeof raw.lastVisitedAt === 'number' && Number.isFinite(raw.lastVisitedAt)
        ? raw.lastVisitedAt
        : null,
    createdAt,
    updatedAt: timeOr(raw.updatedAt, createdAt),
  };
}
