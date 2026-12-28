import { activeWorkspace } from './store.js';
import { UPDATE_EVENT, WORKSPACES_EVENT } from './events.js';

export const LIVE = 'hamyar.liveWorkspaces';

export function initWorkspaceTabs() {
  let current = activeWorkspace().id;
  const swap = async () => {
    const next = activeWorkspace().id;
    if (next === current) return;
    const from = current;
    current = next;
    const tabs = globalThis.browser?.tabs || globalThis.chrome?.tabs;
    if (!tabs || document.hidden || !localStorage.getItem(LIVE)) return;
    const leaving = (await tabs.query({ currentWindow: true })).filter((t) => !t.active && !t.pinned && !t.audible && /^https?:/.test(t.url));
    localStorage.setItem(`hamyar.ws.${from}`, JSON.stringify(leaving.map((t) => t.url)));
    if (leaving.length) await tabs.remove(leaving.map((t) => t.id));
    for (const url of JSON.parse(localStorage.getItem(`hamyar.ws.${next}`) || '[]')) await tabs.create({ url, active: false });
    localStorage.removeItem(`hamyar.ws.${next}`);
  };
  document.addEventListener(UPDATE_EVENT, swap);
  document.addEventListener(WORKSPACES_EVENT, swap);
}
