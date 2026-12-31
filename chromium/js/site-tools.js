const api = () => globalThis.browser || globalThis.chrome;

function inPage(key, css, flip) {
  const state = (window.__hamyar ??= {});
  if (!flip) return !!state[key];
  const on = (state[key] = !state[key]);
  document.getElementById(`hy-${key}`)?.remove();
  if (on && css) document.head.insertAdjacentHTML('beforeend', `<style id="hy-${key}">${css}</style>`);
  if (key === 'copy') {
    state.stop ??= (e) => e.stopPropagation();
    for (const type of ['copy', 'contextmenu', 'selectstart']) window[on ? 'addEventListener' : 'removeEventListener'](type, state.stop, true);
  }
  if (key === 'clean' && on) for (const node of document.querySelectorAll('body *')) if (['fixed', 'sticky'].includes(getComputedStyle(node).position)) node.dataset.hyFixed = '';
  if (key === 'speed') document.querySelectorAll('video').forEach((v) => { v.playbackRate = on ? 1.5 : 1; });
  if (key === 'speak') {
    speechSynthesis.cancel();
    if (on) {
      const speech = new SpeechSynthesisUtterance((getSelection().toString() || document.querySelector('article, main')?.innerText || document.body.innerText).slice(0, 4000));
      speech.onend = () => { state.speak = false; };
      speechSynthesis.speak(speech);
    }
  }
  return on;
}

const SWITCHES = [
  ['rtl', 'راست‌چین کردن', 'html,body{direction:rtl!important}'],
  ['dark', 'حالت شب', 'html{filter:invert(.92) hue-rotate(180deg)}img,video{filter:invert(1) hue-rotate(180deg)}'],
  ['copy', 'آزاد کردن کپی', '*{user-select:text!important}'],
  ['clean', 'پنهان کردن مزاحم‌ها', '[data-hy-fixed]{display:none!important}html,body{overflow:auto!important}'],
  ['speed', 'ویدیو با سرعت ۱٫۵', ''],
  ['speak', 'بلندخوانی صفحه', ''],
];

async function queue(key, tab) {
  const list = (await api().storage.local.get(key))[key] || [];
  await api().storage.local.set({ [key]: [{ url: tab.url, title: tab.title }, ...list.filter((item) => item.url !== tab.url)] });
}

const ACTIONS = [
  ['ترجمه', (tab) => api().tabs.create({ url: `https://translate.google.com/translate?sl=auto&tl=fa&u=${encodeURIComponent(tab.url)}` })],
  ['بوکمارک', (tab) => queue('hamyar.inbox', tab)],
  ['برای بعد', (tab) => queue('hamyar.later', tab)],
  ['عکس صفحه', async (tab) => { if (!tab.active) throw new Error('inactive'); await api().downloads.download({ url: await api().tabs.captureVisibleTab({ format: 'png' }), filename: 'hamyar-screenshot.png' }); }],
];

export function mountTools(box, getTab) {
  const make = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const status = make('p', 'tool-status');
  status.setAttribute('role', 'status');
  const fail = () => { status.textContent = 'روی این صفحه اجازه‌ی اجرا ندارم'; };
  const inject = async (tab, key, css, flip) => (await api().scripting.executeScript({ target: { tabId: tab.id }, func: inPage, args: [key, css, flip] }))[0].result;

  const list = make('div', 'tool-list');
  const rows = SWITCHES.map(([key, name, css]) => {
    const row = make('button', 'tool-row', name);
    row.type = 'button';
    row.setAttribute('role', 'switch');
    row.setAttribute('aria-checked', 'false');
    row.append(make('i', 'knob'));
    row.onclick = async () => {
      try { row.setAttribute('aria-checked', String(await inject(await getTab(), key, css, true))); status.textContent = ''; } catch { fail(); }
    };
    list.append(row);
    return [key, row];
  });
  const actions = make('div', 'tool-actions');
  for (const [name, run] of ACTIONS) {
    const b = make('button', '', name);
    b.type = 'button';
    b.onclick = async () => {
      try { await run(await getTab()); status.textContent = `${name}: انجام شد`; } catch { fail(); }
    };
    actions.append(b);
  }
  box.append(list, actions, status);

  const sync = async () => {
    for (const [key, row] of rows) {
      try { row.setAttribute('aria-checked', String(await inject(await getTab(), key, '', false))); } catch { return; }
    }
  };
  return sync;
}
