// Big natural features placed by maps.js `features`: glaciers and waterfalls, plus the baked tree shade.
import * as THREE from 'three';
import { TEX } from 'game/textures.js';
import { U } from 'game/shared.js';
import { propMat } from 'game/props.js';
import { fbm, ridged, smooth, clamp, lerp, rng } from 'game/noise.js';

// Local frame of a feature: v = metres outward from the course edge, u = metres along the bank.
export function frame(track, f) {
  const P = track.at(f.at, 0), ox = P.tz * f.side, oz = -P.tx * f.side, tx = P.tx, tz = P.tz, px = P.x + ox * track.hw, pz = P.z + oz * track.hw;
  return { to: (x, z) => [(x - px) * tx + (z - pz) * tz, (x - px) * ox + (z - pz) * oz], from: (u, v) => [px + tx * u + ox * v, pz + tz * u + oz * v] };
}
const iceTop = (v) => 21 + v * 0.17 + smooth(60, 250, v) * 42;
const iceHalf = (v) => 40 + v * 0.12;

// Reshapes the land under each feature. d = metres outside the course (measured to the nearest bend).
export function shapeLand(features, track, x, z, d, h) {
  if (d <= 0) return h;
  for (const f of features) {
    f.fr ??= frame(track, f); const [u, v] = f.fr.to(x, z); if (Math.abs(u) > 190 || v < -20 || v > 330) continue; const safe = smooth(0, 9, d);
    if (f.type === 'falls') {
      const w = f.wide || 42, n = fbm(x * 0.05, z * 0.05, 3) + (ridged(x * 0.045, z * 0.045, 3) - 0.4) * 0.8 * smooth(12, 30, Math.abs(u)), m = smooth(w + 26, w, Math.abs(u) + n * 14) * smooth(170, 70, v), top = f.height * (1 - 0.35 * smooth(8, w + 20, Math.abs(u))) * (1 + n * 0.12), face = smooth(5, 12.5, v + n * 2.5 * smooth(5, 12, Math.abs(u)));
      let t = top * (0.12 * smooth(1, 5, v) + 0.88 * face); if (v > 13) t -= 2.2 * smooth((f.water || 6) + 5, (f.water || 6) * 0.7, Math.abs(u)); h = Math.max(h, lerp(h, t, m) * safe + h * (1 - safe));
    } else {
      const w = iceHalf(v), a = Math.abs(u), top = iceTop(v), inside = smooth(w + 6, w - 8, a); const wall = top + 6 + (a - w) * 0.55 + ridged(x * 0.012, z * 0.012, 4) * 34 * smooth(0, 60, a - w); // rock walls either side of the ice
      const side = smooth(w - 4, w + 10, a) * smooth(w + 120, w + 50, a) * smooth(8, 45, v) * smooth(330, 285, v); h = lerp(h, Math.max(h, wall), side * safe); h = lerp(h, v < 15 ? -3 : top - 7, inside * smooth(320, 290, v));
    }
  }
  return h;
}

function glacier(f, seed) {
  const nu = 58, nv = 84, L = 300, pos = [], col = [], idx = [], r = rng(seed);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const q = i / nu * 2 - 1, k = Math.max(0, j - 3) / (nv - 3), jag = (fbm(q * 7 + seed, 2.3, 4) * 7 + Math.abs(q) ** 2 * 5), v = (2.5 + jag) * (1 - k) + k * L + (j < 3 ? (2 - j) * -0.7 : 0), w = iceHalf(v) + 5, u = q * w + Math.sin(v * 0.018) * 5 * k;
    const c1 = ridged(v * 0.052 + Math.abs(q) * 1.3, u * 0.011 + seed, 3), c2 = ridged(v * 0.15, u * 0.045, 2), lip = smooth(70, 6, v); let y = iceTop(v) - Math.abs(q) ** 4 * 7 - Math.pow(c1, 3) * (5 + lip * 5) - Math.pow(c2, 2) * (1 + lip * 2.6) + fbm(u * 0.05, v * 0.05, 3) * 3; if (j < 3) y = [-3, 3, 11][j] + (r() - 0.5) * 2.4;
    const [x, z] = f.fr.from(u, v); pos.push(x, y, z); const deep = clamp(Math.pow(c1, 3) * 1.1 + Math.pow(c2, 2) * 0.35 * lip), mor = Math.max(smooth(0.05, 0.015, Math.abs(q + 0.38 + fbm(v * 0.01, 4, 2) * 0.1)), smooth(0.92, 1, Math.abs(q))) * smooth(10, 60, v) * 0.6;
    const s = 1.02 - mor * 0.62, fr = smooth(22, 3, v) * 0.4; col.push(s * (1 - Math.min(0.85, deep * 0.8 + fr)), s * (1 - deep * 0.34 - fr * 0.35), s * (1 - deep * 0.1 + mor * 0.04));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; f.side > 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; let up = 0; for (let i = (nu + 1) * 20; i < n.count; i += 7) up += n.getY(i); if (up < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); } return g;
}

// Falling water: a sheet that runs along the stream bed, leaves the lip and drops into the river.
function sheet(f, terrain) {
  const pos = [], uv = [], nor = [], idx = [], nu = 12, H = f.height, prof = []; for (let i = 0; i <= 6; i++) { const v = 46 - i * 5.3; prof.push([v, null]); } for (let i = 1; i <= 16; i++) { const t = i / 16; prof.push([13.6 - 9.6 * t, t]); }
  let l = 0, pv = 0, py = 0; const top = (() => { const [x, z] = f.fr.from(0, 14); return terrain.height(x, z) + 1; })(); const ys = prof.map(([v, t]) => { const [x, z] = f.fr.from(0, v); return t === null ? Math.max(top, terrain.height(x, z) + 0.7) : top - (top + 0.6) * t * t; });
  prof.forEach(([v, t], j) => { if (j) l += Math.hypot(v - pv, ys[j] - py); pv = v; py = ys[j]; const hw = (f.water || 6) * (t === null ? 0.75 : 0.8 + 0.45 * t); for (let i = 0; i <= nu; i++) { const q = i / nu * 2 - 1, bulge = t === null ? 0 : (1 - q * q) * 1.5 * t + Math.sin(q * 9 + f.at) * 0.5 * t, [x, z] = f.fr.from(q * hw, v - bulge); pos.push(x, ys[j], z); uv.push(q, l); const [ax, az] = f.fr.from(0, 0), [bx, bz] = f.fr.from(0, -1), k = t === null ? 0.1 : 0.9; nor.push((bx - ax) * k, 1 - k * 0.6, (bz - az) * k); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const FOG = 'uniform vec3 uFogC; uniform float uFogD; vec3 fogged(vec3 c,float d){ return mix(c,uFogC,1.-exp(-uFogD*uFogD*d*d)); }';
function fallMat(m) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uAmb: U.uAmb, uSunDir: U.uSunDir, uNoise: { value: TEX.noise }, uFogC: { value: new THREE.Color(m.sky.horizon).multiplyScalar(0.96) }, uFogD: { value: m.fog } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN,vP; void main(){ vUv=uv; vN=normal; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN,vP; uniform float uTime; uniform vec3 uSunCol,uAmb,uSunDir; uniform sampler2D uNoise; ${FOG} void main(){ float fall=smoothstep(30.,46.,vUv.y), y=vUv.y-uTime*mix(4.,13.,fall);
      float a=texture2D(uNoise,vec2(vUv.x*.42,y*.012)).r, b=texture2D(uNoise,vec2(vUv.x*1.5+.3,y*.028)).g, c=texture2D(uNoise,vec2(vUv.x*.9+.7,y*.07)).r, s=a*.4+b*.38+c*.3; float edge=1.-abs(vUv.x); if(edge*2.6+s*1.15-.62<.18+fall*.12*(1.-s)) discard;
      float w=smoothstep(.36,.68,s+fall*.12); vec3 col=mix(vec3(.23,.47,.55),vec3(.93,.97,1.),w); float nl=max(dot(normalize(vN),uSunDir),0.)*.6+.4; col*=uSunCol*.24*nl*(.75+.5*c)+uAmb*.85; gl_FragColor=vec4(fogged(col,length(cameraPosition-vP)),1.); }` });
}
function mist(list, m) { // soft spray that billows up from the foot of each fall
  const n = 26, g = new THREE.InstancedBufferGeometry(), a = [], b = [], r = rng(5); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const f of list) for (let i = 0; i < n; i++) { const [x, z] = f.fr.from((r() - 0.5) * 2.4 * (f.water || 6), 3.5 - r() * 3.5), [ox, oz] = f.fr.from(0, 0), [qx, qz] = f.fr.from(0, -1); a.push(x, 0.5, z, r()); b.push((qx - ox) * (2 + r() * 4), 3 + r() * (4 + f.height * 0.12), (qz - oz) * (2 + r() * 4), 2.4 + r() * 3); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = a.length / 4;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uAmb: U.uAmb, uNoise: { value: TEX.noise }, uFogC: { value: new THREE.Color(m.sky.horizon).multiplyScalar(0.96) }, uFogD: { value: m.fog } },
    vertexShader: 'attribute vec4 iA,iB; uniform float uTime; varying vec2 vUv; varying float vA,vD,vR; void main(){ float t=fract(uTime*.23*(.7+.6*iA.w)+iA.w*7.); vec3 p=iA.xyz+iB.xyz*vec3(t,1.6*t*(1.-.55*t),t); vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*iB.w*(.6+1.5*t); vUv=position.xy; vR=iA.w; vA=smoothstep(0.,.15,t)*pow(1.-t,1.4)*smoothstep(2.,12.,-v.z); vD=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: `varying vec2 vUv; varying float vA,vD,vR; uniform float uTime; uniform vec3 uSunCol,uAmb; uniform sampler2D uNoise; ${FOG} void main(){ float r=length(vUv), n=texture2D(uNoise,vUv*.16+vR*5.+vec2(0.,-uTime*.03)).r; float a=smoothstep(1.,.1,r)*smoothstep(.25,.8,n+.18)*vA*.55; if(a<.01) discard; gl_FragColor=vec4(fogged(vec3(.9,.95,1.)*(uSunCol*.17+uAmb*.8),vD),a); }` });
  const me = new THREE.Mesh(g, mat); me.frustumCulled = false; me.renderOrder = 20; me.layers.set(1); return me;
}

export function buildFeatures(world) {
  const m = world.map, falls = []; U.uFalls.value.forEach((v) => v.set(0, 0, 0, 0));
  for (const f of m.features || []) {
    if (f.type === 'glacier') { const me = new THREE.Mesh(glacier(f, 3), propMat.ice()); me.castShadow = me.receiveShadow = true; world.group.add(me); }
    else { const me = new THREE.Mesh(sheet(f, world.terrain), world.fallMat ??= fallMat(m)); me.receiveShadow = false; world.group.add(me); const [x, z] = f.fr.from(0, 2.5); if (falls.length < 4) U.uFalls.value[falls.length].set(x, z, (f.water || 6) * 1.7, 1); falls.push(f); }
    const w = f.type === 'glacier' ? 48 : 9, L = f.type === 'glacier' ? 300 : 50; for (let v = 0; v <= L; v += 9) for (let u = -w - v * 0.1; u <= w + v * 0.1; u += 9) { const [x, z] = f.fr.from(u, v); world.take(x, z, 7); }
  }
  if (falls.length) world.group.add(mist(falls, m));
}

// Tree shade over the whole map: red = sky blocked by the canopy, green = sun blocked. The live shadow map takes over near the player.
export function bakeCanopy(trees, terrain) {
  const { x0, z0, cell, W, H } = terrain, w = Math.min(1024, Math.round(W * cell / 1.7)), h = Math.min(1024, Math.round(H * cell / 1.7)), sx = w / (W * cell), sz = h / (H * cell), bx = x0 - cell / 2, bz = z0 - cell / 2, A = new Float32Array(w * h).fill(1), S = new Float32Array(w * h).fill(1), d = U.uSunDir.value, sl = Math.hypot(d.x, d.z) || 1, ax = -d.x / sl, az = -d.z / sl, cot = Math.min(sl / Math.max(d.y, 0.05), 3.2);
  const blob = (B, x, z, r, len, k) => { const R = Math.max(r, len), i0 = Math.max(0, (x - R - bx) * sx | 0), i1 = Math.min(w - 1, (x + R - bx) * sx + 1 | 0), j0 = Math.max(0, (z - R - bz) * sz | 0), j1 = Math.min(h - 1, (z + R - bz) * sz + 1 | 0); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) / sx + bx - x, dz = (j + 0.5) / sz + bz - z, a = (dx * ax + dz * az) / len, b = (dx * az - dz * ax) / r, q = a * a + b * b; if (q < 1) B[j * w + i] *= 1 - k * smooth(1, 0.25, q); } };
  for (const [x, z, r, hh] of trees) { blob(A, x, z, r * 1.7, r * 1.7, 0.5); const y = hh * 0.52; blob(S, x + ax * y * cot, z + az * y * cot, r * 0.85, r * 0.7 + hh * 0.42 * cot, 0.88); }
  const px = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { px[i * 4] = 255 * (1 - A[i]); px[i * 4 + 1] = 255 * (1 - S[i]); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; U.uCanopy.value = t; return t;
}
