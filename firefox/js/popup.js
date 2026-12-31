import { mountTools } from './site-tools.js';

const api = globalThis.browser || globalThis.chrome;
const tab = api.tabs.query({ active: true, currentWindow: true }).then((list) => list[0]);
mountTools(document.querySelector('main'), () => tab)();
tab.then((t) => { document.getElementById('site').textContent = t.url ? new URL(t.url).hostname : ''; });
