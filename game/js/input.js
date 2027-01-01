// Keyboard, gamepad and touch, merged into one set of controls.
import { clamp, damp } from 'game/noise.js';
export class Input {
  constructor() {
    this.k = {}; this.t = {}; this.steer = 0; this.gas = 0; this.brake = 0; this.drift = false; this.nitro = false; this.look = false; this.gasSince = 9; this.touch = false; this.press = () => {}; this.padPrev = [];
    addEventListener('keydown', (e) => { if (e.target.matches?.('input,select')) return; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && !e.target.closest?.('#ui')) e.preventDefault(); if (!e.repeat && !this.k[e.code]) this.press(e.code); this.k[e.code] = true; }); addEventListener('keyup', (e) => { this.k[e.code] = false; }); addEventListener('blur', () => { this.k = {}; this.t = {}; });
  }
  buildTouch(el) { el.innerHTML = '<button id="tL" aria-label="Steer left">Left</button><button id="tR" aria-label="Steer right">Right</button><button id="tN">Nitro</button><button id="tD">Drift</button><button id="tB">Brake</button><button id="tP" aria-label="Pause">II</button>'; for (const b of el.children) { const k = b.id; const set = (v) => (e) => { e.preventDefault(); this.t[k] = v; b.classList.toggle('dn', v); if (v && k === 'tP') this.press('Escape'); }; b.addEventListener('pointerdown', set(true)); for (const q of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(q, set(false)); } }
  update(dt) {
    const k = this.k, t = this.t, on = (...a) => a.some((c) => k[c]); let s = (on('ArrowRight', 'KeyD') || t.tR ? 1 : 0) - (on('ArrowLeft', 'KeyA') || t.tL ? 1 : 0), g = on('ArrowUp', 'KeyW') ? 1 : 0, b = on('ArrowDown', 'KeyX') || t.tB ? 1 : 0, d = on('Space') || !!t.tD, n = on('ShiftLeft', 'ShiftRight', 'KeyN') || !!t.tN, l = on('KeyB'); if (this.touch && !b) g = 1; let an = false;
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find((q) => q && q.connected) : null; if (p) { const x = p.axes[0] || 0; if (Math.abs(x) > 0.12) { s = clamp(x * 1.15, -1, 1); an = true; } const B = (i) => p.buttons[i]?.value || 0; g = Math.max(g, B(7)); b = Math.max(b, B(6)); d = d || B(5) > 0.5 || B(2) > 0.5; n = n || B(0) > 0.5; l = l || B(4) > 0.5; [[3, 'KeyC'], [1, 'KeyR'], [9, 'Escape']].forEach(([i, c]) => { const v = B(i) > 0.5; if (v && !this.padPrev[i]) this.press(c); this.padPrev[i] = v; }); }
    this.steer = an ? s : damp(this.steer, s, s === 0 ? 11 : 7.5, dt); this.gasSince = g ? this.gasSince + dt : 0; this.gas = g; this.brake = b; this.drift = d; this.nitro = n; this.look = l;
  }
}
