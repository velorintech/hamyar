import { $ } from './ui.js';

export function addFavicon(box, url) {
  if (!/^https?:/.test(url)) return;
  const img = new Image();
  img.className = 'site-logo';
  img.alt = '';
  const runtime = globalThis.chrome?.runtime;
  img.src = !globalThis.browser && runtime?.id
    ? `${runtime.getURL('/_favicon/')}?pageUrl=${encodeURIComponent(url)}&size=64`
    : new URL('/favicon.ico', url).href;
  img.onerror = () => img.remove();
  box.append(img);
}

export function initAutoTitle() {
  const url = $('bmUrl'), title = $('bmTitle');
  let auto = '';
  url.addEventListener('input', async () => {
    if (title.value && title.value !== auto) return;
    let link;
    try { link = new URL(/^\w+:\/\//.test(url.value) ? url.value.trim() : `https://${url.value.trim()}`); } catch { return; }
    if (!link.hostname.includes('.')) return;
    const parts = link.hostname.replace(/^www\./, '').split('.');
    const site = parts.length > 2 ? parts[0] : parts.at(-2);
    const page = decodeURIComponent(link.pathname.split('/').filter(Boolean).at(-1) || '').replace(/[-_]+/g, ' ').replace(/\.\w+$/, '');
    title.value = auto = [page.slice(0, 40), site[0].toUpperCase() + site.slice(1)].filter(Boolean).join(' · ');
    try {
      const html = await (await fetch(link, { credentials: 'omit' })).text();
      const real = new DOMParser().parseFromString(html, 'text/html').title.trim();
      if (real && title.value === auto) title.value = auto = real.slice(0, 80);
    } catch { }
  });
}
