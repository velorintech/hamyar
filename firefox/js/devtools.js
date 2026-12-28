import { el } from './ui.js';

const bytes = (s) => new TextEncoder().encode(s);
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

const TOOLS = {
  'JSON مرتب': (s) => JSON.stringify(JSON.parse(s), null, 2),
  'JSON فشرده': (s) => JSON.stringify(JSON.parse(s)),
  'JWT': (s) => s.split('.').slice(0, 2).map((p) => JSON.stringify(JSON.parse(unb64(p)), null, 2)).join('\n'),
  'Base64 ←': (s) => btoa(String.fromCharCode(...bytes(s))),
  'Base64 →': unb64,
  'URL ←': encodeURIComponent,
  'URL →': decodeURIComponent,
  'تاریخ': (s) => {
    const n = Number(s);
    const d = !s.trim() ? new Date() : Number.isNaN(n) ? new Date(s) : new Date(n < 1e12 ? n * 1000 : n);
    return `unix: ${Math.floor(d / 1000)}\nISO: ${d.toISOString()}\n${d.toLocaleString('fa-IR')}`;
  },
  'UUID': () => crypto.randomUUID(),
  'SHA-256': async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s)))].map((b) => b.toString(16).padStart(2, '0')).join(''),
};

export function openDevtools() {
  const dialog = el('dialog', 'tabs-app');
  const field = (label, readOnly) => {
    const a = el('textarea', 'dev-field');
    a.dir = 'ltr';
    a.spellcheck = false;
    a.readOnly = readOnly;
    a.placeholder = label;
    a.setAttribute('aria-label', label);
    return a;
  };
  const input = field('ورودی', false);
  const output = field('خروجی (کلیک = کپی)', true);
  output.onclick = () => output.value && navigator.clipboard.writeText(output.value);
  const bar = el('div', 'tabs-actions');
  for (const [name, run] of Object.entries(TOOLS)) {
    const b = el('button', 'sheet-btn');
    b.type = 'button';
    b.textContent = name;
    b.onclick = async () => {
      try { output.value = await run(input.value); } catch (error) { output.value = `خطا: ${error.message}`; }
    };
    bar.append(b);
  }
  dialog.append(input, bar, output);
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
