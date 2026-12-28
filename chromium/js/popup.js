import { mountTools } from './site-tools.js';
const api = globalThis.browser || globalThis.chrome;
mountTools(document.body, async () => (await api.tabs.query({ active: true, currentWindow: true }))[0]);
