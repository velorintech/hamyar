const SUPPORT = {
  github: 'https://github.com/velorintech/hamyar',
  donate: '',
  card: '',
  holder: '',
  channel: 'velorin_team',
  telegram: 'https://t.me/velorinsupport',
  author: 'Pooriya Abdollahi — VELORIN Technologies',
  firefox: 'https://github.com/velorintech/hamyar/raw/main/releases/hamyar-firefox.zip',
};

import { el } from './ui.js';

export function initSupport() {
  const box = document.getElementById('supportBox');
  const link = (text, href) => {
    const a = el('a', 'support-item');
    a.textContent = text;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  };
  if (SUPPORT.github) box.append(link('پروژه در گیت‌هاب', SUPPORT.github));
  if (SUPPORT.donate) box.append(link('حمایت مالی', SUPPORT.donate));
  if (SUPPORT.channel) box.append(link(`کانال سازنده: ${SUPPORT.channel}`, `https://t.me/${SUPPORT.channel.replace('@', '')}`));
  const about = el('div', 'support');
  if (SUPPORT.author) about.append(el('p', 'support-item', `نویسنده: ${SUPPORT.author}`));
  if (SUPPORT.telegram) about.append(link('پشتیبانی در تلگرام', SUPPORT.telegram));
  about.append(link('راهنمای نصب در کروم', 'guide-chrome.html'));
  if (SUPPORT.firefox) about.append(link('دریافت برای فایرفاکس', SUPPORT.firefox));
  document.querySelector('[data-pane="about"]')?.prepend(about);
  if (SUPPORT.card) {
    const b = el('button', 'support-item support-card');
    b.type = 'button';
    b.textContent = `${SUPPORT.card}  ${SUPPORT.holder}`;
    b.onclick = async () => { await navigator.clipboard.writeText(SUPPORT.card.replace(/\D/g, '')); b.textContent = 'شماره کارت کپی شد'; };
    box.append(b);
  }
  if (!box.childElementCount) box.textContent = 'لینک‌ها هنوز در js/support.js وارد نشده‌اند.';
}
