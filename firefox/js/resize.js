const EDGE = 14;
const key = (card) => `hamyar.size.${card.dataset.widgetId}`;

function edges(card, e) {
  const r = card.getBoundingClientRect();
  return { x: e.clientX > r.right - EDGE ? 1 : e.clientX < r.left + EDGE ? -1 : 0, y: e.clientY > r.bottom - EDGE ? 1 : 0, r };
}

export function initResize() {
  let drag = null;
  addEventListener('pointerdown', (e) => {
    const card = e.target.closest?.('.widget, .win');
    if (!card || e.button || e.target.closest('button, input, textarea, a, select')) return;
    const { x, y, r } = edges(card, e);
    if (!x && !y) return;
    e.preventDefault();
    e.stopPropagation();
    drag = { card, x, y, w: r.width, h: r.height, px: e.clientX, py: e.clientY, k: card.classList.contains('win') ? 2 : 1 };
  }, true);
  addEventListener('pointermove', (e) => {
    if (drag) {
      const { card, x, y, w, h, px, py, k } = drag;
      if (x) card.style.width = `${Math.max(240, w + (e.clientX - px) * x * k)}px`;
      if (y) card.style.height = `${Math.max(160, h + (e.clientY - py) * k)}px`;
      return;
    }
    const card = e.target.closest?.('.widget, .win');
    if (!card) return;
    const { x, y } = edges(card, e);
    card.style.cursor = x && y ? (x > 0 ? 'nwse-resize' : 'nesw-resize') : x ? 'ew-resize' : y ? 'ns-resize' : '';
  });
  addEventListener('pointerup', () => {
    if (drag?.card.dataset.widgetId) localStorage.setItem(key(drag.card), JSON.stringify([drag.card.style.width, drag.card.style.height]));
    drag = null;
  });
  const restore = () => document.querySelectorAll('.widget:not([data-sized])').forEach((card) => {
    card.dataset.sized = '';
    const size = JSON.parse(localStorage.getItem(key(card)) || 'null');
    if (size) [card.style.width, card.style.height] = size;
  });
  new MutationObserver(restore).observe(document.getElementById('widgetArea'), { childList: true, subtree: true });
  restore();
}
