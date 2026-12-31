// Seeded randomness and tileable gradient noise used by every procedural system.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

const P = new Uint8Array(512), G = [];
{
  const r = rng(1337), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 16; i++) G.push([Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
}
const mod = (a, n) => ((a % n) + n) % n;
// Gradient noise, about -1..1. `per` > 0 makes it tile every `per` units.
export function noise(x, y, per = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  let x0 = xi, x1 = xi + 1, y0 = yi, y1 = yi + 1;
  if (per) { x0 = mod(x0, per); x1 = mod(x1, per); y0 = mod(y0, per); y1 = mod(y1, per); }
  const g = (a, b, dx, dy) => { const q = G[P[(P[a & 255] + b) & 255] & 15]; return q[0] * dx + q[1] * dy; };
  const a = g(x0, y0, xf, yf), b = g(x1, y0, xf - 1, yf), c = g(x0, y1, xf, yf - 1), d = g(x1, y1, xf - 1, yf - 1);
  return 1.5 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}
export function fbm(x, y, oct = 5, per = 0, gain = 0.5) {
  let s = 0, a = 0.5;
  for (let i = 0; i < oct; i++) { s += a * noise(x + i * 17.0, y + i * 31.0, per); x *= 2; y *= 2; per *= 2; a *= gain; }
  return s;
}
export function ridged(x, y, oct = 5, per = 0) {
  let s = 0, a = 0.5, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise(x + i * 13.0, y + i * 7.0, per)); n *= n * w; w = clamp(n * 1.6);
    s += n * a; x *= 2; y *= 2; per *= 2; a *= 0.5;
  }
  return s;
}
// Tileable cellular noise: returns [nearest, second nearest]
export function worley(x, y, per, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = mod(xi + i, per), cy = mod(yi + j, per), h = P[(P[(cx + seed) & 255] + cy) & 255], h2 = P[(h + 71) & 255];
    const dx = xi + i + h / 255 - x, dy = yi + j + h2 / 255 - y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return [a, b];
}
