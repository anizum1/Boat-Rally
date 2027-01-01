// Boats: procedural models with visible upgrades and liveries, and arcade handling shared by player and rivals.
import * as THREE from 'three';
import { Geo } from 'game/geo.js';
import { patchProp } from 'game/shared.js';
import { TEX } from 'game/textures.js';
import { statsOf, LIGHTS, DECALS, FINISHES } from 'game/parts.js';
import { clamp, lerp, damp, smooth } from 'game/noise.js';

// surface codes stored per vertex: 0 livery, 1 dark trim, 2 metal, 3 light, 4 cloth, 5 deck
const PAINT = 0, TRIM = 1, METAL = 2, LIGHT = 3, CLOTH = 4, DECK = 5;

// Lofted hull: stations from stern (t=0) to bow (t=1), hard chines like a real planing boat
function hull(g, o) {
  const N = 22, rows = []; for (let i = 0; i <= N; i++) {
    const t = i / N, bow = Math.pow(clamp((t - o.full) / (1 - o.full)), o.sharp), b = o.beam / 2 * (1 - bow) * lerp(o.tail ?? 0.9, 1, smooth(0, 0.35, t)), z = -o.len / 2 + o.len * t + o.rake * bow * 0.4, k = -o.deep + o.rise * Math.pow(bow, 1.4) * o.deep * 1.9, sheer = o.high * (1 + 0.42 * Math.pow(t, 2.2) * o.sheer);
    const ch = lerp(k + o.deep * 0.42, sheer * 0.55, bow * 0.8); rows.push([[0, k, z], [b * 0.84, ch, z], [b * 1.04, lerp(ch, sheer, 0.62), z], [b, sheer, z], [b * 0.86, sheer + 0.05, z], [0, sheer + 0.05 + o.crown * Math.sin(Math.PI * clamp(t * 0.9 + 0.05)), z]]);
  }
  const codes = [PAINT, PAINT, PAINT, TRIM, PAINT], x0 = o.x || 0, y0 = o.y || 0;
  for (const s of [1, -1]) for (let p = 0; p < 5; p++) { const pos = [], idx = []; for (let i = 0; i <= N; i++) for (const q of [p, p + 1]) { const v = rows[i][q]; pos.push(x0 + v[0] * s, y0 + v[1], v[2]); } for (let i = 0; i < N; i++) { const a = i * 2; s > 0 ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx.map((_, i) => idx[i - i % 3 + [0, 2, 1][i % 3]])); ge.computeVertexNormals(); g.add(ge, p === 3 ? '#2a2d30' : '#ffffff', null, codes[p]); }
  const r = rows[0], sh = new THREE.Shape(); sh.moveTo(0, r[0][1]); for (const q of [1, 2, 3, 4]) sh.lineTo(r[q][0], r[q][1]); sh.lineTo(0, r[5][1]); for (const q of [4, 3, 2, 1]) sh.lineTo(-r[q][0], r[q][1]); g.add(new THREE.ShapeGeometry(sh), '#ffffff', g.at(x0, y0, r[0][2], 0, Math.PI, 0), PAINT);
}
function driver(g, z, y, col) {
  g.sph(0.27, 0, y + 0.42, z, col, { sy: 1.25, sz: 0.8, e: CLOTH, seg: 12 }); g.sph(0.2, 0, y + 0.95, z + 0.02, '#ffffff', { e: PAINT, seg: 16, seg2: 12, sy: 1.05 }); g.sph(0.165, 0, y + 0.95, z + 0.085, '#0c0f12', { e: METAL, seg: 12, sy: 0.62 });
  for (const s of [-1, 1]) g.tube([[s * 0.25, y + 0.62, z, 0.075], [s * 0.34, y + 0.4, z + 0.24, 0.065], [s * 0.17, y + 0.46, z + 0.5, 0.055]], col, 7, CLOTH); g.add(new THREE.TorusGeometry(0.17, 0.025, 6, 16), '#15181a', g.at(0, y + 0.47, z + 0.54, -0.5), TRIM);
}
// Rounded-box cowling (superellipsoid)
function cowl(g, x, y, z, sx, sy, sz, col, code, k = 0.42) { const s = new THREE.SphereGeometry(1, 22, 16), P = s.attributes.position; for (let i = 0; i < P.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), k), yy = f(P.getY(i)), t = 1 - 0.16 * (yy * 0.5 + 0.5); P.setXYZ(i, f(P.getX(i)) * t, yy, f(P.getZ(i)) * t - 0.1 * yy); } s.computeVertexNormals(); g.add(s, col, g.at(x, y, z, 0, 0, 0, sx, sy, sz), code); }
function engine(g, lv, z, y, twin) {
  const xs = twin || lv >= 4 ? [-0.42, 0.42] : [0], s = 0.8 + lv * 0.06; for (const x of xs) { const k = xs.length > 1 ? 0.86 : 1; cowl(g, x, y + 0.4, z - 0.32, 0.25 * s * k, 0.3 * s, 0.4 * s, '#ffffff', PAINT); g.box(0.42 * s * k, 0.16, 0.7 * s, x, y + 0.13, z - 0.3, '#22262a', { e: TRIM }); g.box(0.16, 1, 0.3, x, y - 0.35, z - 0.3, '#30353a', { e: METAL }); g.box(0.36, 0.05, 0.5, x, y - 0.62, z - 0.34, '#30353a', { e: METAL }); g.cyl(0.1, 0.07, 0.55, x, y - 0.82, z - 0.32, '#454b50', { rx: Math.PI / 2, e: METAL }); for (let i = 0; i < 4; i++) g.box(0.1, 0.24, 0.03, x + Math.cos(i * 1.57) * 0.15, y - 0.82 + Math.sin(i * 1.57) * 0.15, z - 0.62, '#c9b26a', { rz: i * 1.57 + 1.57, ry: 0.4, e: METAL }); if (lv >= 1) g.box(0.44 * s * k, 0.05, 0.4, x, y + 0.5, z - 0.3, '#e8ecee', { e: METAL }); }
  if (lv >= 3) { const zz = z + 0.42; g.box(0.62, 0.34, 0.8, 0, y + 0.42, zz, '#3b4146', { e: METAL }); for (const x of [-0.24, 0.24]) for (let i = 0; i < 4; i++) { g.cyl(0.055, 0.055, 0.3, x, y + 0.7, zz - 0.28 + i * 0.19, '#d5dade', { e: METAL, seg: 8, rz: -x * 1.5 }); g.tube([[x * 1.3, y + 0.42, zz - 0.28 + i * 0.19, 0.045], [x * 2.3, y + 0.5, zz - 0.32 + i * 0.19, 0.045], [x * 2.6, y + 0.78, zz - 0.5 + i * 0.19, 0.05]], '#c4c9cc', 7, METAL); } g.box(0.4, 0.26, 0.5, 0, y + 0.93, zz, lv >= 5 ? '#d9a441' : '#1a1d20', { e: METAL }); g.box(0.34, 0.16, 0.06, 0, y + 0.97, zz + 0.25, '#050606', { e: TRIM }); }
}
function wing(g, type, z, y, w) { if (type === 'none') return; const H = { low: 0.5, race: 0.95, twin: 1.1 }[type], W = w * (type === 'low' ? 0.95 : 1.18), foil = (yy, ch) => g.sph(1, 0, yy, z, '#ffffff', { sx: W / 2, sy: 0.045, sz: ch, rx: 0.16, seg: 18, e: PAINT }); foil(y + H, 0.34); if (type === 'twin') foil(y + H * 0.62, 0.26); for (const s of [-1, 1]) { g.box(0.05, H, 0.24, s * w * 0.3, y + H / 2, z + 0.1, '#1b1e21', { rx: -0.15, e: TRIM }); g.box(0.05, type === 'twin' ? 0.75 : 0.36, 0.78, s * W / 2, y + H - (type === 'twin' ? 0.2 : 0), z, '#ffffff', { e: PAINT }); } }

export function boatGeometry(b) {
  const g = new Geo(), lv = b.parts, W = (w, h, z, y, tilt, len = 0.5) => { // wraparound windscreen
    const pos = [], idx = [], n = 10; for (let i = 0; i <= n; i++) { const a = lerp(-1.25, 1.25, i / n), x = Math.sin(a) * w, zz = z + (Math.cos(a) - 1) * len; pos.push(x, y, zz, x * 0.88, y + h, zz - tilt); if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals(); return ge; };
  let glass, beam, len, deckY, sternZ, nav = 0.7; const pit = (w, l, z, y) => { g.sph(1, 0, y, z, '#111417', { sx: w, sy: 0.12, sz: l, e: TRIM, seg: 20 }); g.add(new THREE.TorusGeometry(1, 0.035, 6, 30), '#b9bfc2', g.at(0, y + 0.05, z, Math.PI / 2, 0, 0, w, l, 1), METAL); };
  if (b.hull === 'skiff') { hull(g, { len: 6, beam: 2.2, deep: 0.42, high: 0.62, full: 0.36, sharp: 2.0, rake: 0.8, rise: 0.75, sheer: 0.8, crown: 0.14 }); pit(0.72, 1.05, -0.55, 0.78); glass = W(0.78, 0.46, 0.5, 0.78, 0.36); driver(g, -0.6, 0.55, '#e06a2b'); for (let i = 0; i < 9; i++) g.box(0.035, 0.012, 1.9, -0.56 + i * 0.14, 0.845 + 0.06 * (1 - Math.abs(i - 4) / 4), 1.35, '#5b3216', { e: DECK, rx: 0.045 }); g.box(1.2, 0.02, 0.9, 0, 0.82, -2.1, '#8a5227', { e: DECK }); beam = 1.1; len = 3; deckY = 0.72; sternZ = -3; }
  if (b.hull === 'viper') { hull(g, { len: 6.7, beam: 2.1, deep: 0.52, high: 0.55, full: 0.22, sharp: 1.75, rake: 1.1, rise: 0.85, sheer: 0.62, crown: 0.3 }); pit(0.62, 1.0, -0.85, 0.9); glass = W(0.68, 0.4, 0.25, 0.86, 0.52, 0.8); driver(g, -0.95, 0.52, '#1c3f66'); for (const s of [-1, 1]) { g.box(0.2, 0.2, 1.3, s * 0.72, 0.72, -1.9, '#ffffff', { e: PAINT }); g.box(0.15, 0.13, 0.04, s * 0.72, 0.73, -1.23, '#060708', { e: TRIM }); } g.sph(0.3, 0, 0.84, 1.1, '#15181b', { sx: 0.8, sy: 0.35, sz: 1.5, e: TRIM }); beam = 1.05; len = 3.35; deckY = 0.66; sternZ = -3.35; nav = 0.6; }
  if (b.hull === 'cat') { for (const s of [-1, 1]) hull(g, { len: 6.6, beam: 0.78, deep: 0.5, high: 0.48, full: 0.3, sharp: 2.1, rake: 0.7, rise: 0.7, sheer: 0.55, crown: 0.06, x: s * 0.92 }); g.sph(1, 0, 0.45, -0.7, '#ffffff', { sx: 1.0, sy: 0.32, sz: 2.35, e: PAINT, seg: 26, seg2: 14 }); g.box(1.5, 0.16, 3.4, 0, 0.36, -1, '#ffffff', { e: PAINT }); g.box(1.7, 0.09, 0.45, 0, 0.42, 1.75, '#15181b', { e: TRIM }); pit(0.52, 0.85, -0.75, 0.73); glass = W(0.55, 0.4, 0.05, 0.72, 0.5, 0.7); driver(g, -0.85, 0.36, '#2a2d31'); beam = 1.35; len = 3.3; deckY = 0.6; sternZ = -3.2; nav = 1.05; }
  if (b.hull === 'hydro') { hull(g, { len: 7.2, beam: 1.05, deep: 0.28, high: 0.5, full: 0.18, sharp: 1.6, rake: 0.7, rise: 0.8, sheer: 0.3, crown: 0.34 }); for (const s of [-1, 1]) { hull(g, { len: 3.6, beam: 0.72, deep: 0.38, high: 0.34, full: 0.3, sharp: 1.9, rake: 0.4, rise: 0.85, sheer: 0.4, crown: 0.05, x: s * 1.12, tail: 0.6 }); g.box(1.1, 0.12, 2.5, s * 0.7, 0.32, -0.3, '#ffffff', { e: PAINT }); g.box(0.07, 0.95, 0.9, s * 0.45, 0.95, -3.05, '#ffffff', { e: PAINT, rx: -0.35 }); } pit(0.42, 0.75, -0.4, 0.82); glass = W(0.44, 0.44, 0.3, 0.8, 0.45, 0.75); driver(g, -0.5, 0.42, '#1b1d20'); beam = 1.4; len = 3.6; deckY = 0.62; sternZ = -3.4; nav = 0.42; }
  engine(g, lv.engine, sternZ, deckY - 0.05, b.hull === 'cat'); wing(g, b.wing, sternZ + 0.75, deckY + 0.1, beam * 2);
  if (lv.nitro >= 1) for (let i = 0; i < Math.min(3, 1 + (lv.nitro >> 1)); i++) for (const s of [-1, 1]) g.cyl(0.075, 0.075, 0.6, s * (beam * 0.5 + i * 0.0), deckY + 0.2 + i * 0.17, sternZ + 1.35, '#1ea7ff', { rx: Math.PI / 2, e: METAL });
  if (lv.hull >= 2) for (const s of [-1, 1]) g.box(0.05, 0.1, len * 1.05, s * beam * (b.hull === 'hydro' ? 1.06 : 1.03), 0.22, -len * 0.3, '#23272b', { e: TRIM }); if (lv.rudder >= 2) for (const s of [-1, 1]) g.box(0.05, 0.5, 0.34, s * 0.55, -0.35, sternZ + 0.05, '#c4cace', { e: METAL });
  g.sph(0.055, -nav * 0.6, deckY + 0.24, len * 0.52, '#2bff6a', { e: LIGHT, seg: 8 }); g.sph(0.055, nav * 0.6, deckY + 0.24, len * 0.52, '#ff2a2a', { e: LIGHT, seg: 8 }); for (const s of [-1, 1]) g.box(0.26, 0.07, 0.05, s * nav * 0.8, deckY - 0.02, sternZ - 0.03, '#ff2a18', { e: LIGHT });
  const ge = g.build(); return { ge, glass, beam, len, sternZ, deckY };
}
const glassMat = new THREE.MeshStandardMaterial({ color: '#0d1a20', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, envMapIntensity: 1.6 });
export function liveryMaterial(b) {
  const u = { uPaint: { value: new THREE.Color(b.paint) }, uAcc: { value: new THREE.Color(b.accent) }, uDecal: { value: Math.max(0, DECALS.findIndex((d) => d[0] === b.decal)) }, uFin: { value: Math.max(0, FINISHES.findIndex((f) => f[0] === b.finish)) }, uBSun: { value: 1 }, uGlowC: { value: new THREE.Color(LIGHTS.find((l) => l[0] === b.light)?.[2] || '#000') }, uHeat: { value: 0 }, tRough: { value: TEX.waterRough } };
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 });
  patchProp(m, { key: 'boat', uniforms: u, vertPars: 'attribute float aS; varying float vS; varying vec3 vON; uniform float uBSun;', vert: 'vS=aS; vON=normal; vSun=uBSun;',
    extraPars: 'varying float vS; varying vec3 vON; uniform vec3 uPaint,uAcc,uGlowC; uniform float uDecal,uFin,uHeat; uniform sampler2D tRough; float bR,bM; vec3 bE;',
    color: `{ bE=vec3(0.); bM=0.; bR=.5; vec3 p=vOP; float n=texture2D(uNoise,p.zy*.23).r;
      if(vS<.5){ float k=0.; float aw=fwidth(p.z)+fwidth(p.x)+.004;
        if(uDecal>.5&&uDecal<1.5) k=smoothstep(aw,-aw,abs(abs(p.x)-.2)-.085);
        else if(uDecal<2.5&&uDecal>1.5) k=smoothstep(-aw,aw,p.y-.28-.07*p.z);
        else if(uDecal<3.5&&uDecal>2.5){ float f=texture2D(uNoise,vec2(p.y*.55+p.x*.3,p.z*.13)).r*2.6+texture2D(uNoise,vec2(p.y*1.7,p.z*.31+p.x*.2)).g*.8; k=smoothstep(-aw*2.,aw*2.,p.z-2.9+f*1.5); }
        else if(uDecal<4.5&&uDecal>3.5){ float a=texture2D(uNoise,p.zy*.33+p.x*.21).r, c=texture2D(uNoise,p.zy*.41+p.x*.13+.5).g; k=smoothstep(.55,.57,a)+.45*smoothstep(.6,.62,c)*(1.-smoothstep(.55,.57,a)); }
        else if(uDecal<5.5&&uDecal>4.5){ float w=sin(p.z*2.6+p.x)*.11+sin(p.z*5.3)*.04; k=smoothstep(aw,-aw,p.y-.18-w)+.55*smoothstep(aw,-aw,abs(p.y-.42-w*.8)-.045); }
        else if(uDecal<6.5&&uDecal>5.5){ vec2 q=vec2(p.z*3.2,(p.y+abs(p.x)*.8)*3.6); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-vec2(.5,1.); k=smoothstep(.42,.52,length(f))*.8; k*=smoothstep(2.2,-1.5,p.z); }
        else if(uDecal>6.5){ vec2 q=floor(vec2(p.z*2.4,(p.y+abs(p.x))*2.6)); k=mod(q.x+q.y,2.)*smoothstep(.3,-.2,p.z); }
        vec3 c=mix(uPaint,uAcc,clamp(k,0.,1.)); if(p.y<-.06) c=mix(c,vec3(.03),.8); c*=.93+.14*n; bR=.32; if(uFin>.5&&uFin<1.5) bR=.55; if(uFin>1.5){ bM=uFin<2.5?.75:.35; bR=.3; c*=1.15; }
        if(uFin>2.5){ float f=1.-abs(dot(normalize(vViewPosition),normalize(vNormal))); c=mix(c,c.gbr*1.2+.05,smoothstep(.15,.9,f)*.75); }
        float grime=smoothstep(.55,.8,texture2D(uNoise,p.zy*.6+.3).g)*smoothstep(.3,-.2,p.y); c*=1.-.3*grime; diffuseColor.rgb=c; }
      else if(vS<1.5){ bR=.62; } else if(vS<2.5){ bM=.9; bR=.24; diffuseColor.rgb*=1.1; } else if(vS<3.5){ bE=diffuseColor.rgb*7.; } else if(vS<4.5){ bR=.85; diffuseColor.rgb*=.7+.6*n; } else { diffuseColor.rgb*=.55+.9*texture2D(uNoise,vec2(p.x*2.,p.z*.12)).g; bR=.28; }
      float wl=smoothstep(.25,-.25,p.y); bR=mix(bR,.12,wl*.7); diffuseColor.rgb*=mix(1.,.72,wl); bE+=uGlowC*smoothstep(.16,-.3,p.y)*1.3; }`,
    rough: 'roughnessFactor=bR; metalnessOverride=bM;', emissive: 'totalEmissiveRadiance+=bE;', ao: 'float bao=mix(.5,1.,smoothstep(-.35,.5,vOP.y))*(.78+.22*vON.y); reflectedLight.indirectDiffuse*=bao;' });
  const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('void main() {', 'float metalnessOverride; void main() {').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=metalnessOverride;').replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat*(vS<.5&&uFin!=1.?1.:vS>4.5?.7:.08);')); }; m.userData.u = u; return m;
}
export function boatMesh(b) {
  const o = boatGeometry(b), grp = new THREE.Group(), mat = liveryMaterial(b), body = new THREE.Mesh(o.ge, mat), gl = new THREE.Mesh(o.glass, glassMat); body.castShadow = body.receiveShadow = true; gl.renderOrder = 5; grp.add(body, gl); grp.rotation.order = 'YXZ';
  Object.assign(grp.userData, { beam: o.beam, len: o.len, sternZ: o.sternZ, u: mat.userData.u, dispose: () => { o.ge.dispose(); o.glass.dispose(); mat.dispose(); grp.removeFromParent(); } }); return grp;
}

/* ---------- handling ---------- */
const TMP = {};
const FLIP = 4.2;
export class Boat {
  constructor(build, o = {}) {
    this.build = build; this.mesh = boatMesh(build); this.stats = o.stats || statsOf(build); this.name = o.name || 'You'; this.isPlayer = !!o.player; this.id = o.id || 'player'; this.color = build.paint; this.skill = o.skill || 1; this.beam = this.mesh.userData.beam;
    const s = this.stats; this.top = 26 + s.speed * 0.29; this.acc = 9.5 + s.accel * 0.15; this.yaw = 0.92 + s.grip * 0.0062; this.grip = 2.1 + s.grip * 0.03; this.tough = clamp(s.tough / 100, 0.2, 1.1); this.tankTime = 2 + s.nitro * 0.03; this.boost = 0.2 + s.nitro * 0.0016;
    Object.assign(this, { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, heading: 0, yawRate: 0, pitch: 0, roll: 0, air: 0, nitro: 0.35, nitroOn: false, drift: 0, driftCharge: 0, idx: -1, s: 0, lat: 0, prog: 0, lap: 0, finished: 0, input: { steer: 0, gas: 0, brake: 0, drift: false, nitro: false }, hit: 0, land: 0, surf: 0, stuck: 0, topMul: 1, coins: 0, airTotal: 0, hits: 0, steerVis: 0, kick: 0, flip: 0, flipRoll: 0, flipDir: 1 });
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  place(track, s, lat) { const P = track.at(s, lat, TMP); this.x = P.x; this.z = P.z; this.heading = P.heading; this.vx = this.vz = this.vy = 0; this.idx = P.i; this.s = s; this.lat = lat; this.yawRate = 0; }
  // Cheats. hop() throws the boat in the air; capsize() also rolls it over, and it rights itself after FLIP seconds.
  hop(v) { this.y = Math.max(this.y, this.surf) + 0.1; this.vy = v; this.jump = true; }
  capsize(dir) { this.flip = FLIP; this.flipDir = dir; this.stuck = 0; this.hop(8.5); }
  step(dt, W, t) {
    if (this.flip > 0) { this.flip = Math.max(0, this.flip - dt); const q = FLIP - this.flip; this.flipRoll = this.flipDir * Math.PI * (smooth(0, 1, q) + smooth(FLIP - 0.9, FLIP, q)); Object.assign(this.input, { gas: 0, brake: 0, steer: 0, nitro: false, drift: false }); this.vx -= this.vx * 1.5 * dt; this.vz -= this.vz * 1.5 * dt; if (!this.flip) this.flipRoll = 0; }
    const I = this.input, T = W.track, sw = W.swell; this.hit = Math.max(0, this.hit - dt * 3); this.land = Math.max(0, this.land - dt * 3);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading); let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx; const wet = this.air < 0.1, v = Math.abs(vf);
    // nitro
    this.nitroOn = I.nitro && this.nitro > 0.01 && I.gas > 0; if (this.nitroOn) this.nitro = Math.max(0, this.nitro - dt / this.tankTime); else this.nitro = Math.min(1, this.nitro + dt * 0.012); this.kick = damp(this.kick, this.nitroOn ? 1 : 0, 5, dt);
    const top = this.top * this.topMul * (1 + this.boost * this.kick), A = this.acc * (1 + this.kick * 0.75);
    if (wet) {
      if (I.gas > 0) vf += A * I.gas * Math.max(vf > top ? -0.55 : 0, 1 - Math.pow(Math.max(0, vf) / top, 2)) * dt * (vf < 9 ? 1.25 : 1); if (I.brake > 0) vf -= (vf > 0 ? 21 : 7 * Math.max(0, 1 + vf / 9)) * I.brake * dt; if (!I.gas) vf -= vf * 0.42 * dt; else if (vf > top) vf = damp(vf, top, 1.1, dt);
    } else vf -= vf * 0.03 * dt;
    // steering: strongest at mid speed, brake tightens, drift swings the stern
    const drifting = I.drift && v > 12 && Math.abs(I.steer) > 0.15 && wet; this.drift = damp(this.drift, drifting ? 1 : 0, 6, dt);
    const ys = smooth(0, 9, v) * lerp(1, 0.74, smooth(18, 62, v)) * (vf < -1 ? -1 : 1), want = -I.steer * this.yaw * ys * (1 + 0.34 * this.drift + 0.22 * I.brake) * (wet ? 1 : 0.6); this.yawRate = damp(this.yawRate, want, wet ? 6.5 : 2, dt); this.heading += this.yawRate * dt;
    const g = wet ? this.grip * lerp(1, 0.48, this.drift) : 0.55, lost = vl * (1 - Math.exp(-g * dt)); vl -= lost; if (wet) vf += Math.abs(lost) * 0.62 * Math.sign(vf || 1);
    if (drifting) { const q = clamp(Math.abs(vl) / 12); this.nitro = Math.min(1, this.nitro + dt * 0.17 * q); this.driftCharge += dt * q; }
    this.vx = fx * vf + fz * vl; this.vz = fz * vf - fx * vl;
    const cur = W.flow && T.nearest ? W.flow * 0.55 : 0; const P0 = T.at(this.s, 0, TMP); this.x += (this.vx + P0.tx * cur) * dt; this.z += (this.vz + P0.tz * cur) * dt;
    // course edges
    const n = T.nearest(this.x, this.z, this.idx, TMP), ps = this.s; this.idx = n.i; let ds = n.s - ps; if (T.closed) { if (ds > T.length / 2) ds -= T.length; if (ds < -T.length / 2) ds += T.length; } this.s = T.closed ? ((n.s % T.length) + T.length) % T.length : n.s; this.lat = n.lat; this.prog += ds;
    const lim = T.hw - 1.5, over = Math.abs(n.lat) - lim, tx = T.tx[n.i], tz = T.tz[n.i], sd = Math.sign(n.lat); let nx = tz * sd, nz = -tx * sd;
    if (over > 0) { this.x -= nx * over; this.z -= nz * over; const out = this.vx * nx + this.vz * nz; if (out > 0) { this.vx -= nx * out * 1.25; this.vz -= nz * out * 1.25; const k = 1 - clamp(out / 60) * (1.15 - this.tough * 0.7); this.vx *= k; this.vz *= k; if (out > 5) { this.hit = Math.min(1, out / 22); this.hits++; this.hitOn = 'wall'; } let a = Math.atan2(tx, tz) - this.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.6) this.heading += a * Math.min(1, dt * 3.2); } }
    for (const o of W.obstacles) { const dx = this.x - o.x, dz = this.z - o.z, R = o.r + 1.25, d2 = dx * dx + dz * dz; if (d2 > R * R || this.y > 2.2) continue; const d = Math.sqrt(d2) || 0.1; nx = dx / d; nz = dz / d; this.x = o.x + nx * R; this.z = o.z + nz * R; const inw = this.vx * nx + this.vz * nz; if (inw < 0) { this.vx -= nx * inw * 1.4; this.vz -= nz * inw * 1.4; const k = 1 - clamp(-inw / 45) * (1.1 - this.tough * 0.6); this.vx *= k; this.vz *= k; if (inw < -4) { this.hit = Math.min(1, -inw / 20); this.hits++; this.hitOn = 'rock'; } } }
    // ride the surface
    const L = 2.3, B = 0.95, H = (a, b) => { const px = this.x + fx * a + fz * b, pz = this.z + fz * a - fx * b; return Math.max(sw.height(px, pz, t), W.rampHeight(px, pz)); }, hb = H(L, 0), hs = H(-L, 0), hl = H(0, B), hr = H(0, -B), ride = Math.max((hb + hs + hl + hr) / 4, W.rampHeight(this.x, this.z)) + 0.12 + smooth(8, 40, v) * 0.16;
    const dh = clamp((ride - this.surf) / Math.max(dt, 1e-3), -9, 9.5); this.surf = ride; const ramp = W.rampHeight(this.x, this.z) > 0.05; this.vy -= (this.jump ? 15 : 24) * dt; this.y += this.vy * dt;
    if (this.y <= ride + 0.02) { if (this.air > 0.35) { this.land = Math.min(1, -this.vy / 8); this.airTotal += this.air; if (this.air > 0.5) this.justAir = this.air; } this.air = 0; this.y = this.y < ride - 0.6 ? damp(this.y, ride, 22, dt) : damp(this.y, ride, 26, dt); this.jump = ramp; this.vy = ramp ? dh * 0.98 : dh > 3 ? dh * 0.8 : dh * 0.35; } else if (this.y > ride + 0.4) this.air += dt;
    const slope = Math.atan2(hb - hs, 2 * L), tilt = Math.atan2(hl - hr, 2 * B), ac = clamp((I.gas - I.brake * 1.4) * (1 - v / top), -1, 1), pt = this.air > 0.12 ? clamp(this.vy * 0.028, -0.28, 0.3) : slope * 0.85 + 0.035 + ac * 0.085 + this.kick * 0.045 + Math.sin(t * 13 + this.x) * 0.006 * smooth(20, 50, v), lean = -this.yawRate * 0.34 * smooth(5, 25, v);
    this.pitch = damp(this.pitch, pt, 7, dt); this.roll = damp(this.roll, (this.air > 0.12 ? 0 : tilt * 0.6) - lean * -1, 6, dt); this.steerVis = damp(this.steerVis, I.steer, 8, dt);
  }
  sync(W) { const m = this.mesh; m.position.set(this.x, this.y + 0.6 * (1 - Math.cos(this.flipRoll)) / 2, this.z); m.rotation.set(-this.pitch, this.heading, this.roll + this.flipRoll); m.userData.u.uBSun.value = W.terrain ? W.terrain.sun(this.x, this.z) : 1; }
  local(a, b, c, out) { const s = Math.sin(this.heading), k = Math.cos(this.heading); return out.set(this.x + s * a + k * b, this.y + c + a * Math.sin(this.pitch), this.z + k * a - s * b); }
}
// Boats bump as two circles each
export function collide(A, B) {
  const dx = A.x - B.x, dz = A.z - B.z; if (dx * dx + dz * dz > 49 || Math.abs(A.y - B.y) > 1.4) return;
  for (const a of [1.6, -1.5]) for (const b of [1.6, -1.5]) { const ax = A.x + Math.sin(A.heading) * a, az = A.z + Math.cos(A.heading) * a, bx = B.x + Math.sin(B.heading) * b, bz = B.z + Math.cos(B.heading) * b, ex = ax - bx, ez = az - bz, d = Math.hypot(ex, ez) || 0.01, R = (A.beam + B.beam) * 1.02; if (d >= R) continue; const nx = ex / d, nz = ez / d, p = (R - d) / 2; A.x += nx * p; A.z += nz * p; B.x -= nx * p; B.z -= nz * p; const rv = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz; if (rv < 0) { const ma = 0.6 + A.tough, mb = 0.6 + B.tough, j = -rv * 1.35 / (ma + mb); A.vx += nx * j * mb; A.vz += nz * j * mb; B.vx -= nx * j * ma; B.vz -= nz * j * ma; if (rv < -4) { A.hit = Math.max(A.hit, Math.min(1, -rv / 18)); B.hit = Math.max(B.hit, Math.min(1, -rv / 18)); } } }
}
