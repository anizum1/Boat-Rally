// Assembles a map: terrain, props, landmarks, buoys, ramps, rocks and pickups.
import * as THREE from 'three';
import { Track } from 'game/track.js';
import { buildTerrain } from 'game/terrain.js';
import { propKit, LANDMARKS, propMat, gantryGeo, rampGeo, buoyGeo, chevronGeo, pickupGeo } from 'game/props.js';
import { rng, lerp, clamp, noise } from 'game/noise.js';
import { TEX } from 'game/textures.js';
import { U, patchProp, TRI_GLSL } from 'game/shared.js';
import { buildFeatures, bakeCanopy } from 'game/nature.js';
import { blob, Geo } from 'game/geo.js';

// Fewer, larger leaf cards for trees seen from afar.
function lightTree(g) {
  if (g.userData.light) return g.userData.light; const S = g.attributes.aS.array, N = S.length, out = { position: [], normal: [], uv: [], color: [], aS: [] }, P = g.attributes.position.array; let q = 0, cards = 0; for (let i = 0; i < N; i++) if (S[i] < 0.5) cards++; cards /= 6; const keep = clamp(50 / Math.max(1, cards), 0.24, 0.4), grow = Math.pow(1 / keep, 0.42);
  const copy = (i) => { for (const a in out) { const A = g.attributes[a], z = A.itemSize; for (let k = 0; k < z; k++) out[a].push(A.array[i * z + k]); } };
  for (let i = 0; i < N;) { if (S[i] >= 0.5) { if ((i / 3 | 0) % 2 === 0 || P[i * 3 + 1] < 5) for (let k = 0; k < 3; k++) copy(i + k); i += 3; continue; } q += keep; if (q >= 1) { q -= 1; const c = [0, 1, 2].map((a) => (P[i * 3 + a] + P[(i + 2) * 3 + a]) / 2), b = out.position.length; for (let k = 0; k < 6; k++) copy(i + k); for (let k = b; k < out.position.length; k++) out.position[k] = c[(k - b) % 3] + (out.position[k] - c[(k - b) % 3]) * grow; } i += 6; }
  const o = new THREE.BufferGeometry(); for (const a in out) o.setAttribute(a, new THREE.Float32BufferAttribute(out[a], g.attributes[a].itemSize)); return g.userData.light = o;
}

const OPEN = ['beach', 'arctic', 'ruins', 'bayou'];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const CRATES = ['#b23a2a', '#24617f', '#c78a2c', '#4f7446', '#8b9194', '#6a3b63', '#d6d2c6', '#1f8a8a'];

export class World {
  constructor(m) { this.map = m; this.group = new THREE.Group(); this.disposables = []; this.obstacles = []; this.ramps = []; this.pickups = []; this.lods = []; this.smalls = []; }

  async build(q, progress) {
    const m = this.map, tick = async (f, t) => { progress(f, t); await new Promise((r) => setTimeout(r)); };
    this.track = new Track(m); await tick(0.08, 'Charting the course');
    this.terrain = await buildTerrain(m, this.track, q, async (f) => tick(0.08 + f * 0.6, 'Raising the land')); this.group.add(this.terrain.group);
    await tick(0.55, 'Planting and building'); this.r = rng(m.id.charCodeAt(0) * 977 + m.id.length * 31); this.kit = propKit(); this.cells = new Map(); this.grid = new Map();
    this.trees = []; buildFeatures(this); U.uSnow.value = m.snowy || 0; this.placeSet(); if (['city', 'harbor'].includes(m.terrain.type)) this.quays();
    for (const [name, count, o] of m.props) { this.scatter(name, Math.round(count * (this.kit[name].small ? q.density * 0.9 : lerp(q.density, 1, this.kit[name].dense ? 0.15 : 0.45))), o); await tick(0.6 + 0.25 * Math.random(), 'Planting and building'); }
    this.canopy = bakeCanopy(this.trees, this.terrain); this.flush(); if (!m.marina) { this.markers(); this.placeObstacles(); this.placePickups(); }
    await tick(0.92, 'Filling the water'); return this;
  }

  /* ---- instancing: collected per 240 m cell so off-screen groups are culled ---- */
  put(key, geo, mat, x, y, z, ry, sx, sy, sz, color, small, rx = 0, rz = 0, tree = false) {
    const k = `${key}|${Math.floor(x / 200)}|${Math.floor(z / 200)}`; let c = this.cells.get(k); if (!c) this.cells.set(k, c = { geo, mat, small, tree, m: [], c: [], s: [] });
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)); c.m.push(_m.toArray()); _c.set(color); c.c.push(_c.r, _c.g, _c.b); c.s.push(this.terrain.sun(x, z));
  }
  flush() {
    for (const c of this.cells.values()) {
      const n = c.m.length, g = new THREE.BufferGeometry(); for (const a in c.geo.attributes) g.setAttribute(a, c.geo.attributes[a]); g.boundingSphere = c.geo.boundingSphere;
      g.setAttribute('aSun', new THREE.InstancedBufferAttribute(new Float32Array(c.s), 1)); const im = new THREE.InstancedMesh(g, c.mat, n);
      for (let i = 0; i < n; i++) im.instanceMatrix.array.set(c.m[i], i * 16); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c.c), 3); im.castShadow = im.receiveShadow = true; if (c.small) { im.layers.set(1); this.smalls.push(im); } im.computeBoundingSphere(); this.group.add(im); this.disposables.push(im);
      if (c.tree) { const L = lightTree(c.geo), h = new THREE.BufferGeometry(); for (const a in L.attributes) h.setAttribute(a, L.attributes[a]); h.boundingSphere = c.geo.boundingSphere; h.setAttribute('aSun', g.attributes.aSun); const lo = new THREE.InstancedMesh(h, c.mat, n); lo.instanceMatrix = im.instanceMatrix; lo.instanceColor = im.instanceColor; lo.boundingSphere = im.boundingSphere; lo.castShadow = lo.receiveShadow = true; this.group.add(lo); this.lods.push([im, lo, im.boundingSphere]); }
    }
    this.cells.clear();
  }
  // Near groups of trees use the full model; far groups and the mirror image use the light one.
  lod(cam, dist) { const far = 60 + dist * 1.9; for (const m of this.smalls) m.visible = m.boundingSphere.center.distanceTo(cam) - m.boundingSphere.radius * 0.8 < far; for (const [hi, lo, s] of this.lods) { const near = s.center.distanceTo(cam) - s.radius * 0.8 < dist; hi.layers.set(1); hi.visible = near; lo.layers.set(near ? 2 : 0); } }
  // Keeps large props from overlapping
  free(x, z, r) { const G = 16, a = Math.floor(x / G), b = Math.floor(z / G), w = Math.ceil((r + 30) / G); for (let i = -w; i <= w; i++) for (let j = -w; j <= w; j++) for (const p of this.grid.get((a + i) * 4096 + b + j) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < Math.max(r, p[2]) ** 2) return false; return true; }
  take(x, z, r) { const k = Math.floor(x / 16) * 4096 + Math.floor(z / 16); (this.grid.get(k) || this.grid.set(k, []).get(k)).push([x, z, r]); }

  scatter(name, count, o) {
    const K = this.kit[name], T = this.track, t = this.terrain, r = this.r, P = {}; if (K.tower) return this.towers(count); if (K.stack) return this.stacks(count);
    const tint = o.tint ? o.tint.map((c) => new THREE.Color(c)) : null, W = T.length; let made = 0;
    for (let tries = 0; made < count && tries < count * 7; tries++) {
      T.at(r() * W, 0, P); const side = r() < 0.5 ? 1 : -1; let d = K.fixed ? K.dmin + r() * 0.8 : K.dmin - Math.log(1 - r() * 0.985) * K.spread * 0.55; d = Math.min(d, 270); const lat = side * (T.hw + d), x = P.x + P.tz * lat, z = P.z - P.tx * lat, fd = t.dist(x, z); if (fd < K.dmin * 0.85 - 0.3) continue;
      const h = t.height(x, z); if (K.water ? h < K.wmin || h > (K.bed ? 9 : 2.2) : h < (K.shore ? -0.5 : 0.55)) continue; if (o.max && h > o.max) continue;
      const e = 3, nx = (t.height(x - e, z) - t.height(x + e, z)) / (2 * e), nz = (t.height(x, z - e) - t.height(x, z + e)) / (2 * e), ny = 1 / Math.hypot(nx, 1, nz); if (ny < K.slope) continue;
      const sc = lerp(K.sc[0], K.sc[1], Math.pow(r(), K.pow || 1)), gap = K.gap * Math.max(0.8, sc * (K.pow ? 0.6 : 0.8)); if (!K.small && !this.free(x, z, gap)) continue; if (!K.small) this.take(x, z, gap);
      if (!K.small && !K.dense && K.gap < 12 && noise(x * 0.012 + 50, z * 0.012) < -0.12 && r() < 0.75) continue; // leave clearings so growth looks natural
      const i = (r() * K.geo.length) | 0, y = K.atWater ? 0 : h - (K.sink || 0) * sc, face = Math.atan2(-P.tz * side, P.tx * side), ry = K.face ? face + (name === 'lamp' ? -Math.PI / 2 : (r() - 0.5) * 0.3) : r() * 6.283;
      if (K.bright) _c.set(['#e8482b', '#f2b632', '#2b9fb0', '#f4ead4'][(r() * 4) | 0]); else if (tint) _c.copy(tint[0]).lerp(tint[1], r()).multiplyScalar(0.85 + r() * 0.3); else _c.set('#ffffff').multiplyScalar(0.85 + r() * 0.15); const col = _c.clone(), sy = sc * (0.88 + r() * 0.24), tilt = K.gap < 12 && !K.face && !K.fixed ? 0.07 : 0;
      this.put(name + i, K.geo[i], K.mat, x, y, z, ry, sc, sy, sc, col, K.small, (r() - 0.5) * tilt, (r() - 0.5) * tilt, K.tree && !['cactus', 'deadtree'].includes(name)); if (K.tree) { const B = K.geo[i].boundingBox || (K.geo[i].computeBoundingBox(), K.geo[i].boundingBox); this.trees.push([x, z, Math.min(B.max.x, B.max.z) * sc * 0.9, B.max.y * sy]); } if (K.extra) this.put(name + 'x' + i, K.extra.geo[i], K.extra.mat, x, y, z, ry, sc, sy, sc, '#a9b58c', true); made++;
    }
  }
  towers(count) {
    const T = this.track, t = this.terrain, r = this.r, P = {}, K = this.kit.tower, C = ['#8f8a86', '#6f7780', '#a08c78', '#565c68', '#8a6f62', '#b0aaa0'];
    for (let i = 0, made = 0; made < count && i < count * 9; i++) {
      T.at(r() * T.length, 0, P); const side = r() < 0.5 ? 1 : -1, near = r() < 0.5, w = 13 + r() * 15, dp = 13 + r() * 13, d = 8.5 + dp / 2 + (near ? r() * 3 : Math.pow(r(), 0.8) * 250), lat = side * (T.hw + d), x = P.x + P.tz * lat, z = P.z - P.tx * lat; if (t.dist(x, z) < 7.5 + dp * 0.5 + (Math.abs(P.k) > 0.006 ? 5 : 0)) continue; const R = Math.max(w, dp) * 0.98; if (!this.free(x, z, R)) continue; this.take(x, z, R); made++;
      const h = (near ? 16 + Math.pow(r(), 2) * 70 : 26 + Math.pow(r(), 1.6) * 130), ry = Math.atan2(P.tx, P.tz) + Math.PI / 2, col = C[(r() * C.length) | 0]; this.put('tower', K.geo[0], K.mat, x, 1.6, z, ry, w, h, dp, col);
      if (h > 34) { const k = 0.62 + r() * 0.2; this.put('tower', K.geo[0], K.mat, x, h + 1.5, z, ry, w * k, h * (0.18 + r() * 0.4), dp * k, col); if (r() < 0.6) this.put('tower', K.geo[0], K.mat, x, h * 1.15, z, ry, 0.7, h * 0.75, 0.7, '#444'); } else { this.put('tower', K.geo[0], K.mat, x + (r() - 0.5) * 4, h + 1.5, z + (r() - 0.5) * 4, ry, 3.4, 3, 3.4, '#777'); }
    }
  }
  stacks(count) {
    const T = this.track, t = this.terrain, r = this.r, P = {}, K = this.kit.container; for (let i = 0, made = 0; made < count && i < count * 6; i++) { T.at(r() * T.length, 0, P); const side = r() < 0.5 ? 1 : -1, d = 15 + Math.pow(r(), 1.5) * 105, lat = side * (T.hw + d), x = P.x + P.tz * lat, z = P.z - P.tx * lat; if (t.dist(x, z) < 13 || t.height(x, z) < 1.5 || !this.free(x, z, 8.6)) continue; this.take(x, z, 8.6); const ry = Math.atan2(P.tx, P.tz), nx = 1 + ((r() * 3) | 0); for (let a = 0; a < nx; a++) { const lv = 1 + ((r() * 4.4) | 0); for (let k = 0; k < lv; k++) { const ox = (a - (nx - 1) / 2) * 2.7; this.put('container', K.geo[0], K.mat, x + Math.cos(ry) * ox, 2.5 + k * 2.62, z - Math.sin(ry) * ox, ry + (r() - 0.5) * 0.03, 1, 1, 1, CRATES[(r() * CRATES.length) | 0]); made++; } } }
  }
  // Masonry canal walls that hide the terrain grid along the water's edge
  quays() {
    const T = this.track, prof = [[1.2, -2.5], [1.2, 2.2], [0.9, 2.2], [0.9, 2.75], [2.0, 2.75], [2.0, 2.42], [10.5, 2.42]], pos = [], nor = [], col = [], as = [], idx = [];
    for (const side of [1, -1]) for (let j = 0; j < prof.length - 1; j++) { const [a0, y0] = prof[j], [a1, y1] = prof[j + 1], l = Math.hypot(a1 - a0, y1 - y0), na = -(y1 - y0) / l, ny = (a1 - a0) / l, base = pos.length / 3, st = 2; let c = 0; for (let i = 0; i <= T.n; i += st) { const k = T.i(i); for (const [a, y] of [[a0, y0], [a1, y1]]) { const lat = side * (T.hw + a); pos.push(T.x[k] + T.tz[k] * lat, y, T.z[k] - T.tx[k] * lat); nor.push(T.tz[k] * side * na, ny, -T.tx[k] * side * na); const s = j === 0 ? 0.32 + 0.16 * clamp(y) : j === 5 ? 0.36 : 0.52; col.push(s * 1.02, s, s * 0.95); as.push(0); } if (c) { const b = base + c * 2; side > 0 ? idx.push(b - 2, b - 1, b, b - 1, b + 1, b) : idx.push(b - 2, b, b - 1, b - 1, b, b + 1); } c++; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const mat = patchProp(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), { key: 'quay', uniforms: { tRock: { value: TEX.rock } }, extraPars: `uniform sampler2D tRock; vec3 gN; vec2 gR; ${TRI_GLSL}`, color: '{ vec3 wn=normalize(vWNg); gR=triRelief(tRock,vWP/4.,wn,.45,wn); gN=normalize(wn); float wall=1.-abs(vWNg.y); vec2 b=vec2(vWP.x+vWP.z,vWP.y)/vec2(2.4,.8); b.x+=.5*floor(b.y); vec2 f=abs(fract(b)-.5); float j=max(smoothstep(.47,.5,f.x),smoothstep(.45,.5,f.y))*wall; diffuseColor.rgb*=(.6+.7*gR.x)*(1.-.45*j)*(.75+.5*texture2D(uNoise,vWP.xz*.02).r); float al=smoothstep(1.1,.2,vWP.y+gR.x*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.055,.025),al*.8); }', rough: 'roughnessFactor=mix(.82,.2,smoothstep(.9,.1,vWP.y));', normal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', ao: 'reflectedLight.indirectDiffuse*=gR.y*mix(.55,1.,smoothstep(-.2,2.4,vWP.y));' });
    const me = new THREE.Mesh(g, mat); me.receiveShadow = true; me.frustumCulled = false; this.group.add(me); this.quayMesh = me;
  }
  place(geo, mat, s, lat = 0, y = 0) { const P = this.track.at(s, lat), me = new THREE.Mesh(geo, mat); me.position.set(P.x, y, P.z); me.rotation.y = P.heading; me.castShadow = me.receiveShadow = true; this.group.add(me); this.disposables.push(me); return P; }
  placeSet() { const m = this.map, T = this.track; this.setAt = []; m.set.forEach((n, i) => { const span = T.raceLen, s0 = T.start + span * ((i + 0.62) / (m.set.length + 0.25)); let best = s0, bk = 9; for (let q = -90; q <= 90; q += 10) { const k = Math.abs(T.at(s0 + q).k); if (k < bk) { bk = k; best = s0 + q; } } const [g, mt] = LANDMARKS[n](m.hw, this.r); const P = this.place(g, propMat[mt](), best); this.setAt.push(best); for (const side of [1, -1]) for (const d of [6, 14, 24]) this.take(P.x + P.tz * side * (m.hw + d), P.z - P.tx * side * (m.hw + d), 12); if (n === 'vent') this.vents = [1, -1].map((sd) => T.at(best, sd * (m.hw + 9))); }); }
  markers() {
    const m = this.map, T = this.track, solid = propMat.solid(); this.place(gantryGeo(m.hw), solid, T.start + 1); if (!T.closed) this.place(gantryGeo(m.hw), solid, T.finish);
    const open = OPEN.includes(m.terrain.type), red = buoyGeo('#ee3d12'), white = buoyGeo('#12a28f'), P = {}, step = open ? 17 : 46; let i = 0;
    for (let s = T.start - (T.closed ? 0 : 60); s < T.start + T.raceLen + (T.closed ? -10 : 90); s += step, i++) for (const side of [1, -1]) { T.at(s, side * (T.hw - 0.5), P); if (this.terrain.dist(P.x, P.z) > 3) continue; this.put(side > 0 ? 'br' : 'bw', side > 0 ? red : white, solid, P.x, 0, P.z, this.r() * 6, 1, 1, 1, '#ffffff'); }
    const ch = chevronGeo(); for (let s = T.start + 130, last = -999; s < T.finish - 60; s += 8) { let a = 0; for (let q = 0; q < 70; q += 8) a += T.at(s + q).k * 8; if (Math.abs(a) > 0.72 && s - last > 150) { last = s; const side = a > 0 ? -1 : 1; for (const q of [40, 56, 72]) { const S = T.at(s + q, side * (T.hw + 0.8)), back = T.at(s + q - 45, 0); const ry = Math.atan2(S.x - back.x, S.z - back.z); this.put('ch' + side, ch, solid, S.x, 0.2, S.z, ry, side, 1, 1, '#ffffff'); } } }
    this.flush();
  }
  placeObstacles() {
    const m = this.map, T = this.track, r = this.r, solid = propMat.solid(), rg = rampGeo(), used = this.setAt.map((s) => [s, 60]); const ok = (s, w) => used.every(([a, b]) => Math.abs(a - s) > b + w), kAt = (s) => { let k = 0; for (let q = -30; q <= 60; q += 10) k = Math.max(k, Math.abs(T.at(s + q).k)); return k; };
    for (let i = 0, c = 0; i < 300 && c < m.ramps; i++) { const s = T.start + T.raceLen * ((c + 0.35 + r() * 0.5) / m.ramps) ; if (s > T.finish - 140 || s < T.start + 180 || !ok(s, 50) || kAt(s) > 0.0062 + i * 0.00004) continue; const lat = (r() - 0.5) * T.hw * 0.7, P = this.place(rg, solid, s, lat); this.ramps.push({ x: P.x, z: P.z, tx: P.tx, tz: P.tz, s, lat }); used.push([s, 45]); c++; }
    const ice = m.id === 'arctic', geos = [1, 2, 3].map((q) => { const g = new Geo(); g.add(ice ? blob(1, 2, 0.6, 1.4, q, 1.1, 5) : blob(1, 3, 0.5, 1.6, q * 3, 0.95), '#ffffff', null, 0); return g.bake(1, 0.5).build(); }), mat = ice ? propMat.ice() : propMat.rock(), tint = (m.props.find((p) => p[0] === 'rock') || [0, 0, { tint: ['#6a6660', '#8a857c'] }])[2].tint || ['#777', '#999'];
    for (let i = 0, c = 0; i < 400 && c < m.rocks; i++) { const s = T.start + 230 + r() * (T.raceLen - 420); if (!ok(s, 24)) continue; const side = r() < 0.5 ? 1 : -1, lat = side * T.hw * (0.28 + r() * 0.6), R = 2 + r() * 2.2, P = T.at(s, lat); const gi = (r() * 3) | 0; this.put('ob' + gi, geos[gi], mat, P.x, -0.25, P.z, r() * 6, R * 1.1, R * 1.15, R * 1.1, ice ? '#ffffff' : tint[(r() * 2) | 0]); this.obstacles.push({ x: P.x, z: P.z, r: R, s, lat }); used.push([s, 24]); c++; }
    this.flush();
  }
  placePickups() {
    const T = this.track, r = this.r, clear = (P) => this.obstacles.every((o) => Math.hypot(o.x - P.x, o.z - P.z) > o.r + 4); for (let s = T.start + 150; s < T.finish - 60; s += 62) { const line = T.line(s); if ((s / 62 | 0) % 4 === 0) { for (const k of [-0.5, 0, 0.5]) { const P = T.at(s, clamp(line + k * T.hw, -T.hw * 0.8, T.hw * 0.8)); if (clear(P)) this.pickups.push({ kind: 'nitro', x: P.x, z: P.z, on: true, t: 0 }); } } else { const b = clamp(line + (r() - 0.5) * T.hw * 0.9, -T.hw * 0.75, T.hw * 0.75); for (let i = 0; i < 4; i++) { const P = T.at(s + i * 6, b); if (clear(P)) this.pickups.push({ kind: 'coin', x: P.x, z: P.z, on: true, t: 0 }); } } }
    for (const R of this.ramps) for (let i = 0; i < 3; i++) this.pickups.push({ kind: 'coin', x: R.x + R.tx * (13 + i * 5), z: R.z + R.tz * (13 + i * 5), y: 3.4 - Math.abs(i - 1) * 0.4, on: true, t: 0 });
    this.pmesh = {}; for (const k of ['nitro', 'coin']) { const n = this.pickups.filter((p) => p.kind === k).length, g = pickupGeo(k); g.setAttribute('aSun', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1)); const im = new THREE.InstancedMesh(g, propMat.solid(), Math.max(1, n)); im.frustumCulled = false; im.castShadow = true; im.count = n; this.group.add(im); this.pmesh[k] = im; this.disposables.push(im); }
  }
  updatePickups(dt, t, swell, cam) {
    if (!this.pmesh) return; const c = { nitro: 0, coin: 0 };
    for (const p of this.pickups) { if (!p.on && (p.t -= dt) <= 0) p.on = true; const far = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 90000, near = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 < 42; if (!p.on || far || near) continue; _m.compose(_p.set(p.x, (p.y ?? 1.2) + swell.height(p.x, p.z, t) + Math.sin(t * 2 + p.x) * 0.15, p.z), _q.setFromEuler(_e.set(p.kind === 'nitro' ? 0.35 : 0, t * 2 + p.x, 0)), _s.set(1, 1, 1)); this.pmesh[p.kind].setMatrixAt(c[p.kind]++, _m); }
    for (const k in c) { this.pmesh[k].count = c[k]; this.pmesh[k].instanceMatrix.needsUpdate = true; }
  }
  rampHeight(x, z) { for (const r of this.ramps) { const dx = x - r.x, dz = z - r.z, a = dx * r.tx + dz * r.tz; if (a < -7.2 || a > 7.2) continue; const b = dx * r.tz - dz * r.tx; if (Math.abs(b) < 4.9) return 0.05 + 2.45 * clamp((a + 7) / 14); } return -9; }
  dispose() { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.terrain.tex.dispose(); this.canopy?.dispose(); this.fallMat?.dispose(); this.terrain.mat.dispose(); this.group.removeFromParent(); }
}
