const api = () => globalThis.browser || globalThis.chrome;
const inject = (tab, func) => api().scripting.executeScript({ target: { tabId: tab.id }, func });
async function queue(key, tab) {
  const list = (await api().storage.local.get(key))[key] || [];
  await api().storage.local.set({ [key]: [{ url: tab.url, title: tab.title }, ...list] });
}

const TOOLS = [
  ['🌐', 'ترجمه به فارسی', (tab) => api().tabs.create({ url: `https://translate.google.com/translate?sl=auto&tl=fa&u=${encodeURIComponent(tab.url)}` })],
  ['⇤', 'راست‌چین', (tab) => inject(tab, () => { document.documentElement.dir = 'rtl'; })],
  ['⇥', 'چپ‌چین', (tab) => inject(tab, () => { document.documentElement.dir = 'ltr'; })],
  ['🌙', 'حالت شب', (tab) => inject(tab, () => { const s = document.documentElement.style; s.filter = s.filter ? '' : 'invert(.92) hue-rotate(180deg)'; })],
  ['✂️', 'آزاد کردن کپی', (tab) => inject(tab, () => { for (const type of ['copy', 'contextmenu', 'selectstart']) addEventListener(type, (e) => e.stopPropagation(), true); document.head.insertAdjacentHTML('beforeend', '<style>*{user-select:text!important}</style>'); })],
  ['⏩', 'سرعت ویدیو', (tab) => inject(tab, () => { document.querySelectorAll('video').forEach((v) => { v.playbackRate = v.playbackRate >= 2 ? 1 : v.playbackRate + 0.25; }); })],
  ['📖', 'حالت مطالعه', (tab) => inject(tab, () => { const main = document.querySelector('article, main, [role=main]') || document.body; document.body.replaceChildren(main); document.body.style.cssText = 'max-width:720px;margin:40px auto;padding:0 20px;font-size:19px;line-height:2;background:#f8f4ec;color:#222'; })],
  ['🧹', 'حذف مزاحم‌ها', (tab) => inject(tab, () => { for (const node of document.querySelectorAll('body *')) if (['fixed', 'sticky'].includes(getComputedStyle(node).position)) node.remove(); document.documentElement.style.overflow = document.body.style.overflow = 'auto'; })],
  ['🔊', 'بلندخوانی', (tab) => inject(tab, () => { if (speechSynthesis.speaking) return speechSynthesis.cancel(); const text = getSelection().toString() || document.querySelector('article, main')?.innerText || document.body.innerText; speechSynthesis.speak(new SpeechSynthesisUtterance(text.slice(0, 4000))); })],
  ['📸', 'عکس صفحه', async (tab) => { if (!tab.active) throw new Error('popup only'); await api().downloads.download({ url: await api().tabs.captureVisibleTab({ format: 'png' }), filename: 'hamyar-screenshot.png' }); }],
  ['🔗', 'لینک تمیز', (tab) => { const link = new URL(tab.url); for (const key of [...link.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh|si$)/.test(key)) link.searchParams.delete(key); return navigator.clipboard.writeText(link.href); }],
  ['★', 'بوکمارک', (tab) => queue('hamyar.inbox', tab)],
  ['⤓', 'برای بعد', (tab) => queue('hamyar.later', tab)],
];

export function mountTools(box, getTab) {
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const grid = document.createElement('div');
  grid.className = 'tool-grid';
  for (const [icon, name, run] of TOOLS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<b>${icon}</b><span>${name}</span>`;
    b.onclick = async () => {
      try {
        const tab = await getTab();
        await run(tab);
        status.textContent = `${name}: انجام شد`;
      } catch { status.textContent = 'روی این صفحه اجازه‌ی اجرا ندارم'; }
    };
    grid.append(b);
  }
  box.append(grid, status);
}
