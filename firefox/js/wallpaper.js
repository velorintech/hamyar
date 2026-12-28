import { idleLoop } from './idle-loop.js';

export const PALETTES = {
  night: ['#081226', '#35507a', '#24385c', '#070d1b'], galaxy: ['#0b0a24', '#4b3a72', '#2c2450', '#0a0818'],
  sunset: ['#2b2350', '#f0946a', '#a4506a', '#24142f'], ocean: ['#06283d', '#4f9da6', '#1c6b80', '#03202e'],
  forest: ['#10241f', '#8fae8b', '#3f6b52', '#0b1a14'], violet: ['#1c1440', '#b58bc4', '#6a4a8c', '#160f2c'],
  charcoal: ['#101114', '#565a63', '#393c43', '#0c0d0f'], paper: ['#8fc3ee', '#fdf0df', '#b9cfe0', '#e9eef2'],
  mint: ['#9fd8d0', '#f2faec', '#a9d3bd', '#e4f2e7'], cloud: ['#a9b9ee', '#fbeaf0', '#c3c6e6', '#eceefa'],
};

export function initWallpaper() {
  const canvas = document.createElement('canvas');
  canvas.id = 'scene';
  document.getElementById('bg').prepend(canvas);
  const c = canvas.getContext('2d');
  let x = 0, targetX = 0;
  const stars = Array.from({ length: 110 }, () => [Math.random(), Math.random() * 0.55, Math.random()]);
  addEventListener('pointermove', (e) => { targetX = e.clientX / innerWidth - 0.5; });

  function draw(t) {
    if (document.getElementById('liquid')?.hidden === false) return;
    const still = document.body.classList.contains('reduce-motion');
    const w = innerWidth, h = innerHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const theme = document.body.dataset.theme;
    const [top, low, far, near] = PALETTES[theme] || PALETTES.night;
    const light = theme === 'paper' || theme === 'mint' || theme === 'cloud';
    x += ((still ? 0 : targetX) - x) * 0.06;

    const sky = c.createLinearGradient(0, 0, 0, h * 0.8);
    sky.addColorStop(0, top); sky.addColorStop(1, low);
    c.fillStyle = sky; c.fillRect(0, 0, w, h);

    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const day = ((hour + 18) % 12) / 12;
    c.fillStyle = hour >= 6 && hour < 18 ? '#fff3d0' : '#e8eeff';
    c.shadowColor = c.fillStyle; c.shadowBlur = 60;
    c.beginPath(); c.arc(w * (0.08 + day * 0.22) - x * 20, h * (0.46 - Math.sin(day * Math.PI) * 0.34), 30, 0, 7); c.fill();
    c.shadowBlur = 0;
    if (!light) for (const [sx, sy, p] of stars) {
      c.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 0.6 + p * 9));
      c.fillRect(sx * w - x * 10, sy * h, p * 2, p * 2);
    }
    c.globalAlpha = 1;

    const sea = theme === 'ocean';
    for (let i = 0; i < 4; i++) {
      const base = h * (0.6 + i * 0.11), amp = h * (sea ? 0.018 : 0.075 - i * 0.008);
      const drift = t * (sea ? 0.5 + i * 0.2 : 0.012 * (i + 1)) + x * (0.3 + i * 0.25);
      c.beginPath(); c.moveTo(0, h);
      for (let px = 0; px <= w + 12; px += 12) {
        const u = px / w * (5 + i) + drift + i * 2.3;
        c.lineTo(px, base + amp * (Math.sin(u) + 0.5 * Math.sin(u * 2.7 + i) + (sea ? 0 : 0.2 * Math.sin(u * 7.1))));
      }
      c.lineTo(w, h);
      c.fillStyle = far; c.fill();
      c.globalAlpha = i / 3; c.fillStyle = near; c.fill(); c.globalAlpha = 1;
    }
  }
  idleLoop(draw);
}
