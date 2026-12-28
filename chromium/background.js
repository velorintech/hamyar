const api = globalThis.browser || globalThis.chrome;
const MENUS = { later: ['بعداً دانلود کن (همیار)', ['link', 'image', 'video', 'audio']], inbox: ['افزودن به بوکمارک همیار', ['link', 'page']] };

api.runtime.onInstalled.addListener(() => {
  for (const [id, [title, contexts]] of Object.entries(MENUS)) api.contextMenus.create({ id, title, contexts });
});

api.contextMenus.onClicked.addListener(async (info, tab) => {
  const key = `hamyar.${info.menuItemId}`;
  const url = info.linkUrl || info.srcUrl || info.pageUrl;
  if (!/^https?:/.test(url)) return;
  const list = (await api.storage.local.get(key))[key] || [];
  const title = info.selectionText || (url === info.pageUrl ? tab.title : decodeURIComponent(url.split(/[?#]/)[0].split('/').filter(Boolean).pop()));
  await api.storage.local.set({ [key]: [{ url, title }, ...list.filter((item) => item.url !== url)] });
});
