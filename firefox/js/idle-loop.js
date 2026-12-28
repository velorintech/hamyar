export function idleLoop(frame) {
  let until = 0, running = false, last = 0, time = 0;
  function step(now) {
    running = now < until;
    if (!running) return;
    requestAnimationFrame(step);
    if (now - last < 33) return;
    last = now;
    if (!document.body.classList.contains('reduce-motion')) time += 0.033;
    frame(time);
  }
  function wake() {
    until = performance.now() + 2000;
    if (!running) { running = true; requestAnimationFrame(step); }
  }
  for (const type of ['pointermove', 'click', 'keyup', 'resize']) addEventListener(type, wake);
  new MutationObserver(wake).observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  wake();
}
