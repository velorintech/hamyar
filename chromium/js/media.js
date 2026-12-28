import { getLang } from './i18n/index.js';
import { el } from './ui.js';

function player(action) {
  const media = [...document.querySelectorAll('video,audio')].find((m) => m.currentSrc);
  const press = (sel) => document.querySelector(sel)?.click();
  if (action === 'toggle' && media) media.paused ? media.play() : media.pause();
  if (action === 'next') press('.ytp-next-button,ytmusic-player-bar .next-button,[data-testid=control-button-skip-forward],.playControls__next');
  if (action === 'prev') press('ytmusic-player-bar .previous-button,[data-testid=control-button-skip-back],.playControls__prev') ?? (media && (media.currentTime -= 10));
  const meta = navigator.mediaSession?.metadata;
  return { title: meta?.title, artist: meta?.artist };
}

export function initMedia(island, row) {
  const tabs = globalThis.browser?.tabs || globalThis.chrome?.tabs;
  const scripting = globalThis.browser?.scripting || globalThis.chrome?.scripting;
  const permissions = globalThis.browser?.permissions || globalThis.chrome?.permissions;
  if (!tabs) return;
  const say = (fa, en) => (getLang() === 'fa' ? fa : en);
  const title = el('span', 'media-title');
  let id = null;
  const run = async (action) => {
    if (!await permissions.request({ origins: ['<all_urls>'] })) return;
    const [{ result }] = await scripting.executeScript({ target: { tabId: id }, func: player, args: [action], world: 'MAIN' });
    if (result?.title) title.textContent = [result.title, result.artist].filter(Boolean).join(' · ');
  };
  const buttons = [['⏮', 'prev', say('قبلی', 'Previous')], ['⏯', 'toggle', say('پخش و توقف', 'Play or pause')], ['⏭', 'next', say('بعدی', 'Next')]].map(([icon, action, name]) => {
    const b = el('button');
    b.type = 'button';
    b.textContent = `${icon}\uFE0E`;
    b.setAttribute('aria-label', name);
    b.onclick = () => run(action).catch(() => { title.textContent = say('این صفحه قابل کنترل نیست', 'This page cannot be controlled'); });
    return b;
  });
  const box = row(title, ...buttons);
  box.classList.add('media');
  box.hidden = true;
  const poll = async () => {
    const [tab] = await tabs.query({ audible: true });
    if (tab) {
      if (id !== tab.id) title.textContent = tab.title;
      id = tab.id;
      box.hidden = false;
    }
    island.classList.toggle('music', !!tab);
  };
  poll();
  tabs.onUpdated?.addListener((_, change) => { if ('audible' in change || 'title' in change) poll(); });
  tabs.onRemoved?.addListener(poll);
}
