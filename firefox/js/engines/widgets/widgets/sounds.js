import { el } from '../../../ui.js';
import { getLang } from '../../../i18n/index.js';

const SOUNDS = [['باران', 'Rain', 'highpass', 900, 0], ['دریا', 'Ocean', 'lowpass', 500, 0.12], ['تمرکز', 'Focus', 'lowpass', 250, 0]];

export function render(host) {
  const root = el('div', 'sounds');
  let ctx = null;
  const stop = () => { ctx?.close(); ctx = null; };
  const buttons = SOUNDS.map(([fa, en, type, freq, swell]) => {
    const btn = el('button');
    btn.type = 'button';
    btn.textContent = getLang() === 'fa' ? fa : en;
    btn.setAttribute('aria-pressed', 'false');
    btn.onclick = () => {
      const wasOn = btn.getAttribute('aria-pressed') === 'true';
      stop();
      buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      if (wasOn) return;
      btn.setAttribute('aria-pressed', 'true');
      ctx = new AudioContext();
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = new AudioBufferSourceNode(ctx, { buffer, loop: true });
      const filter = new BiquadFilterNode(ctx, { type, frequency: freq });
      const gain = new GainNode(ctx, { gain: 0.15 });
      src.connect(filter).connect(gain).connect(ctx.destination);
      if (swell) {
        const lfo = new OscillatorNode(ctx, { frequency: swell });
        lfo.connect(new GainNode(ctx, { gain: 0.1 })).connect(gain.gain);
        lfo.start();
      }
      src.start();
    };
    return btn;
  });
  root.append(...buttons);
  host.append(root);
  return () => { stop(); host.replaceChildren(); };
}
