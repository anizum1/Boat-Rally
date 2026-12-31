// All surface textures are generated here at start-up: nothing is downloaded.
import * as THREE from 'three';
import { rng, noise, fbm, ridged, worley, clamp } from 'game/noise.js';

export const TEX = {};
let ANISO = 4;

function dataTex(size, fill, srgb = false) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const c = fill(x / size, y / size, x, y);
    d[i] = clamp(c[0]) * 255; d[i + 1] = clamp(c[1]) * 255; d[i + 2] = clamp(c[2]) * 255; d[i + 3] = clamp(c[3] ?? 1) * 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
// Height field -> RGBA (normal.xy, height, cavity occlusion)
function reliefTex(size, strength, hf) {
  const h = new Float32Array(size * size); let lo = 1e9, hi = -1e9;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = h[y * size + x] = hf(x / size, y / size); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  return dataTex(size, (u, v, x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), c = at(x, y);
    let occ = 0; for (const r of [2, 5, 10]) occ += Math.max(0, (at(x + r, y) + at(x - r, y) + at(x, y + r) + at(x, y - r)) / 4 - c);
    return [-dx * l * 0.5 + 0.5, -dy * l * 0.5 + 0.5, c, 1 - occ * 1.7];
  });
}
// Sum of directional waves with whole-number frequencies, so the tile repeats without a seam.
function waterMaps(size) {
  const r = rng(77), W = [];
  for (let i = 0; i < 46; i++) {
    const f = 2 + Math.pow(r(), 1.5) * 26, a = r() * Math.PI * 2, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f * 0.8);
    const k = Math.hypot(kx, ky) || 1; W.push([kx, ky, r() * 6.283, 1 / Math.pow(k, 1.25)]);
  }
  // separable sine tables keep this quick
  const h = new Float32Array(size * size), T = Math.PI * 2 / size;
  for (const [kx, ky, p, a] of W) {
    const sx = new Float32Array(size), cx = new Float32Array(size);
    for (let x = 0; x < size; x++) { sx[x] = Math.sin(kx * x * T + p); cx[x] = Math.cos(kx * x * T + p); }
    for (let y = 0; y < size; y++) { const s = Math.sin(ky * y * T), c = Math.cos(ky * y * T); for (let x = 0; x < size; x++) { const v = sx[x] * c + cx[x] * s; h[y * size + x] += a * (v - 0.35 * (1 - 2 * v * v)); } }
  }
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  const S = size / 512 * 5.5;
  const normal = dataTex(size, (u, v, x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * S, dy = (at(x, y + 1) - at(x, y - 1)) * S, l = 1 / Math.hypot(dx, dy, 1);
    return [-dx * l * 0.5 + 0.5, -dy * l * 0.5 + 0.5, l * 0.5 + 0.5, 1];
  });
  // R roughness (gusts + ripple slope), G foam pattern, B caustic web
  const rough = dataTex(size, (u, v, x, y) => {
    const gust = fbm(u * 4, v * 4, 4, 4) * 0.9 + 0.45, slope = Math.hypot(at(x + 2, y) - at(x - 2, y), at(x, y + 2) - at(x, y - 2));
    const wx = u + 0.02 * noise(u * 8, v * 8, 8), wy = v + 0.02 * noise(u * 8 + 3, v * 8 + 3, 8);
    const [a, b] = worley(wx * 14, wy * 14, 14, 3), [c, d] = worley(wx * 33, wy * 33, 33, 9);
    const foam = clamp(1 - (b - a) * 2.1) * 0.65 + clamp(1 - (d - c) * 2.0) * 0.45 + fbm(u * 10, v * 10, 3, 10) * 0.35;
    const [e, f] = worley(wx * 8, wy * 8, 8, 21);
    return [clamp(gust * 0.7 + slope * 0.35), foam, Math.pow(clamp(1 - (f - e) * 1.7), 4), 1];
  });
  return { normal, rough };
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  // bleed colour outwards so alpha-tested edges do not go dark
  const im = g.getImageData(0, 0, w, h), d = im.data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = r / n; d[i + 1] = gg / n; d[i + 2] = b / n; d[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), w, h, THREE.RGBAFormat);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = ANISO; t.needsUpdate = true;
  return t;
}
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
function leaf(g, x, y, a, len, wid, col, vein) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -wid, len, 0); g.quadraticCurveTo(len * 0.45, wid, 0, 0); g.fill();
  if (vein) { g.strokeStyle = vein; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke(); } g.restore();
}
function foliage() {
  // Leaf tints are near-neutral greens; each tree multiplies in its own colour.
  TEX.leaves = canvasTex(256, 256, (g, w) => { const r = rng(5); for (let i = 0; i < 330; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * w * 0.40; leaf(g, w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, r() * 6.28, 20 + r() * 16, 6 + r() * 3, hsl(80 + r() * 25, 10 + r() * 14, 58 + i / 330 * 30), 'rgba(255,255,240,.25)'); } });
  TEX.blossom = canvasTex(256, 256, (g, w) => { const r = rng(9); for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * w * 0.41, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d, s = 8 + r() * 6, q = r() * 6; for (let k = 0; k < 5; k++) leaf(g, x, y, q + k * 1.257, s, s * 0.6, hsl(340 + r() * 12, 30, 80 + i / 260 * 16)); g.fillStyle = '#d98aa0'; g.fillRect(x - 1, y - 1, 3, 3); } });
  TEX.pine = canvasTex(256, 256, (g, w, h) => {
    const r = rng(3); g.strokeStyle = '#8a7a63'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h * 0.95); g.stroke();
    for (let s = -1; s <= 1; s += 2) for (let y = 4; y < h * 0.93; y += 13) {
      const L = (1 - y / h) * w * 0.5 * (0.85 + r() * 0.25), ex = w / 2 + s * L, ey = y + L * 0.45; g.strokeStyle = '#7d765c'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(ex, ey); g.stroke();
      for (let k = 0; k <= 1; k += 0.045) { const px = w / 2 + (ex - w / 2) * k, py = y + (ey - y) * k; for (const q of [-1, 1]) { g.strokeStyle = hsl(105 + r() * 30, 9 + r() * 12, 55 + r() * 32); g.lineWidth = 2.2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + s * 9 + r() * 4, py + q * 10 + 5); g.stroke(); } }
    }
  });
  TEX.palm = canvasTex(256, 128, (g, w, h) => { const r = rng(4); for (let i = 0; i < 62; i++) for (const s of [-1, 1]) { const x = 6 + i * 4, t = x / w; leaf(g, x, h / 2, s * (1.05 - t * 0.6) + (r() - 0.5) * 0.1, h * 0.52 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) + 8, 4, hsl(85 + r() * 18, 14, 60 + r() * 25)); } g.fillStyle = '#d8d0a0'; g.fillRect(0, h / 2 - 2, w * 0.95, 4); });
  TEX.fern = canvasTex(256, 256, (g, w, h) => { const r = rng(6); for (let i = 0; i < 34; i++) { const a = Math.PI * (0.06 + 0.88 * r()); leaf(g, w / 2 + (r() - 0.5) * 30, 0, a, h * (0.55 + r() * 0.4), 9 + r() * 12, hsl(85 + r() * 30, 14, 52 + r() * 34), 'rgba(255,255,230,.3)'); } });
  TEX.grass = canvasTex(256, 128, (g, w, h) => { const r = rng(8); for (let i = 0; i < 90; i++) leaf(g, r() * w * 0.92 + w * 0.04, 0, Math.PI / 2 + (r() - 0.5) * 0.7, h * (0.45 + r() * 0.5), 3, hsl(65 + r() * 35, 14, 55 + r() * 32)); });
  TEX.moss = canvasTex(128, 256, (g, w, h) => { const r = rng(12); for (let i = 0; i < 90; i++) { const x = w * (0.08 + 0.84 * r()), L = h * (0.3 + 0.65 * r()) * Math.sin(Math.PI * (x / w)); g.strokeStyle = hsl(75 + r() * 20, 8, 55 + r() * 30); g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (r() - 0.5) * 20, h - L * 0.6, x + (r() - 0.5) * 16, h - L); g.stroke(); } });
}

export function initTextures(aniso) {
  ANISO = Math.min(8, aniso);
  TEX.noise = dataTex(256, (u, v) => [fbm(u * 4, v * 4, 6, 4) * 0.85 + 0.5, fbm(u * 6 + 40, v * 6 + 9, 6, 6) * 0.85 + 0.5, ridged(u * 5, v * 5, 5, 5), fbm(u * 24, v * 24, 3, 24) * 0.9 + 0.5]);
  TEX.rock = reliefTex(512, 7, (u, v) => { const [a, b] = worley(u * 7 + 0.25 * noise(u * 9, v * 9, 9), v * 7, 7, 5); return ridged(u * 5, v * 5, 6, 5) * 0.8 + Math.min(0.35, b - a) * 0.9 + fbm(u * 20, v * 20, 4, 20) * 0.22; });
  TEX.soil = reliefTex(512, 5, (u, v) => { const [a] = worley(u * 40, v * 40, 40, 2); return fbm(u * 8, v * 8, 6, 8) * 0.9 + Math.max(0, 0.42 - a) * 0.45; });
  const w = waterMaps(512); TEX.waterNormal = w.normal; TEX.waterRough = w.rough;
  foliage();
  TEX.soft = dataTex(64, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; const n = fbm(u * 6, v * 6, 4, 6) * 0.5; return [1, 1, 1, Math.pow(clamp(1 - d), 1.4) * clamp(1 + n)]; });
  TEX.soft.wrapS = TEX.soft.wrapT = THREE.ClampToEdgeWrapping;
}
