// Small geometry kit: build merged, vertex-coloured shapes with ambient occlusion baked into the colours.
import * as THREE from 'three';
import { smooth, clamp, rng, fbm, noise } from 'game/noise.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Matrix3();
export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; }
  // s channel: 0 = leaf card, 1 = solid. For solid meshes it carries emissive strength instead.
  add(g, color, m = null, s = 1, colorFn = null) {
    const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, N = q.attributes.normal, UV = q.attributes.uv; _c.set(color); if (m) _n.getNormalMatrix(m);
    const flip = m && m.determinant() < 0, order = flip ? [0, 2, 1] : [0, 1, 2];
    for (let t = 0; t < P.count; t += 3) for (const o of order) { const i = t + o; _v.fromBufferAttribute(P, i); if (m) _v.applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z); const y = _v.clone(); _v.fromBufferAttribute(N, i); if (m) _v.applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z); UV ? this.uv.push(UV.getX(i), UV.getY(i)) : this.uv.push(0, 0); const k = colorFn ? colorFn(y, _v) : 1; if (k.isColor) this.c.push(k.r, k.g, k.b); else this.c.push(_c.r * k, _c.g * k, _c.b * k); this.s.push(s); }
    return this;
  }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)); }
  box(w, h, d, x, y, z, col, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), col, this.at(x, y, z, o.rx, o.ry, o.rz), o.e ?? 0); }
  cyl(rt, rb, h, x, y, z, col, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 10, 1, !!o.open), col, this.at(x, y, z, o.rx, o.ry, o.rz), o.e ?? 0); }
  sph(r, x, y, z, col, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg ?? 12, o.seg2 ?? 8), col, this.at(x, y, z, o.rx, o.ry, o.rz, o.sx ?? 1, o.sy ?? 1, o.sz ?? 1), o.e ?? 0); }
  // Tube along points [[x,y,z,r],...]
  tube(pts, col, seg = 7, s = 1, shade = null) {
    const ring = [], v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); let ref = new THREE.Vector3(1, 0, 0.3);
    for (let i = 0; i < pts.length; i++) { const t = v[Math.min(i + 1, v.length - 1)].clone().sub(v[Math.max(0, i - 1)]).normalize(), a = ref.clone().cross(t).normalize(), b = t.clone().cross(a); const r = []; for (let j = 0; j <= seg; j++) { const q = j / seg * 6.28318, n = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); r.push([v[i].clone().addScaledVector(n, pts[i][3]), n]); } ring.push(r); }
    const g = new THREE.BufferGeometry(), P = [], N = [], T = []; for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < seg; j++) for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]]) { const [q, n] = ring[a][b]; P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); T.push(0.012, 0.012); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return this.add(g, col, null, s, shade);
  }
  // Leaf card: quad with explicit corner points and one shared normal per corner
  card(a, b, c, d, na, nb, nc, nd, shade) { // a,b bottom (v=0), c,d top (v=1) as a-b / d-c
    for (const [p, n, u, v] of [[a, na, 0, 0], [b, nb, 1, 0], [c, nc, 1, 1], [a, na, 0, 0], [c, nc, 1, 1], [d, nd, 0, 1]]) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(shade, shade, shade); this.s.push(0); } return this;
  }
  build() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.uv, 2)); g.setAttribute('color', new F(this.c, 3)); g.setAttribute('aS', new F(this.s, 1)); g.computeBoundingSphere(); return g; }
  // Ambient occlusion: darker near the ground, under overhangs and in nooks close to other faces
  bake(h, lo = 0.5) { for (let i = 0; i < this.p.length / 3; i++) { const y = this.p[i * 3 + 1], k = (lo + (1 - lo) * smooth(-0.1 * h, 0.28 * h, y)) * (0.72 + 0.28 * (this.n[i * 3 + 1] * 0.5 + 0.5)); this.c[i * 3] *= k; this.c[i * 3 + 1] *= k; this.c[i * 3 + 2] *= k; } return this; }
}
export function blob(r, det, amp, freq, seed, sy = 1, crisp = 0) { // displaced icosphere for rocks and ice
  const g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); let k = 1 + amp * (noise(v.x * freq + seed, v.y * freq + v.z * freq * 0.8) + 0.5 * noise(v.z * freq * 2.1 + seed * 2, v.x * freq * 2 + v.y * 1.7)); if (crisp) k = 1 + (Math.round((k - 1) * crisp) / crisp) * 1.15; v.multiplyScalar(r * k); v.y *= sy; P.setXYZ(i, v.x, v.y, v.z); }
  if (!crisp) { // smooth normals across the split icosphere vertices
    g.computeVertexNormals(); const N = g.attributes.normal, map = new Map(), key = (i) => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`; for (let i = 0; i < P.count; i++) { const k = key(i), e = map.get(k) || new THREE.Vector3(); e.add(_v.fromBufferAttribute(N, i)); map.set(k, e); } for (let i = 0; i < P.count; i++) { const e = map.get(key(i)).clone().normalize().lerp(_v.fromBufferAttribute(N, i), 0.35).normalize(); N.setXYZ(i, e.x, e.y, e.z); }
  } else g.computeVertexNormals();
  return g;
}
export { smooth, clamp, rng, fbm };
