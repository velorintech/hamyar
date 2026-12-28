const CARDS = '.bm-card, .widget, .tab-go';
export function initFx() {
  let last;
  addEventListener('pointermove', (e) => {
    const card = e.target.closest?.(CARDS);
    if (last && last !== card) last.style.transform = '';
    last = card;
    if (!card || document.body.classList.contains('reduce-motion')) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
    if (card.matches('.bm-card')) card.style.transform = `perspective(600px) rotateX(${(0.5 - y) * 9}deg) rotateY(${(x - 0.5) * 9}deg)`;
  });
}

let origin = null;
globalThis.addEventListener?.('pointerdown', (e) => { origin = e.target.closest?.('.dock-app, .site-btn') || origin; }, true);

export function genie(node) {
  const target = origin?.isConnected ? origin : document.querySelector('.dock');
  if (!target || !node.animate || document.body.classList.contains('reduce-motion')) return;
  const r = node.getBoundingClientRect(), t = target.getBoundingClientRect();
  const [x = '0px', y = x] = getComputedStyle(node).translate.replace('none', '0px').split(' ');
  const ghost = node.cloneNode(true);
  if (ghost.matches('dialog')) Object.assign(ghost.style, { position: 'fixed', margin: '0', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, display: 'flex' });
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '999';
  document.body.append(ghost);
  ghost.animate([
    { translate: `${x} ${y}`, scale: '1', opacity: 1 },
    { translate: `calc(${x} + ${t.x + t.width / 2 - r.x - r.width / 2}px) calc(${y} + ${t.y + t.height / 2 - r.y - r.height / 2}px)`, scale: '.04 .02', opacity: 0.3 },
  ], { duration: 460, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).onfinish = () => ghost.remove();
}
