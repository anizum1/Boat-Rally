// Height field, baked ambient occlusion and sun visibility, and the procedural ground material.
import * as THREE from 'three';
import { TEX } from 'game/textures.js';
import { U, patchProp, TRI_GLSL } from 'game/shared.js';
import { shapeLand } from 'game/nature.js';
import { fbm, ridged, smooth, clamp, lerp } from 'game/noise.js';

const terrace = (v, step, sharp = 0.3) => { const k = v / step, f = Math.floor(k), r = k - f; return (f + smooth(0.5 - sharp, 0.5 + sharp, r) * 0.88 + r * 0.12) * step; };
const F = 1;
// Land height for each terrain type. d = metres outside the course edge (negative = on the course).
export function landHeight(m, x, z, d, cx = 0, cz = 0) {
  const T = m.terrain, H = T.height, bed = -0.5 - (T.type === 'ruins' ? 3.4 : T.type === 'bayou' ? 3 : 5.5) * smooth(0, m.hw * 0.75, -d); if (d < 0) return bed + fbm(x * 0.05, z * 0.05, 2) * 0.5 * smooth(0, 8, -d);
  const bank = -0.5 + Math.min(d * 0.3, 2.6), n = fbm(x * 0.006 * F, z * 0.006 * F, 4), far = smooth(700, 2300, Math.hypot(x - cx, z - cz)); let h;
  switch (T.type) {
    case 'mountain': { const r = ridged(x * 0.0021 + 3, z * 0.0021, 6); h = bank + n * 3 * smooth(4, 40, d) + smooth(14, 330, d) * H * (0.12 + r * 1.05) * (1 + far * 0.9); break; }
    case 'desert': { const v = smooth(20, 170, d + n * 110) * H * (0.75 + 0.9 * fbm(x * 0.003 + 9, z * 0.003, 3)); h = bank + n * 2 * smooth(4, 30, d) + terrace(Math.max(0, v), H * 0.27, 0.16) + fbm(x * 0.05, z * 0.05, 3) * 1.6 * smooth(10, 40, d); break; }
    case 'canyon': { const v = smooth(0, 215, d + n * 70 - 3 + ridged(x * 0.011, z * 0.011, 3) * 22) * H * (0.85 + 0.35 * n); h = bank * 0.8 + terrace(Math.max(0, v), H * 0.155, 0.17) + fbm(x * 0.06, z * 0.06, 3) * 2.2 * smooth(4, 20, d); break; }
    case 'jungle': h = bank + smooth(3, 60, d) * (4 + n * 9) + smooth(80, 300, d) * H * (0.6 + n) + far * 120 * ridged(x * 0.0016, z * 0.0016, 4); break;
    case 'beach': { const c = -z - 95 + fbm(x * 0.008, 3.3, 3) * 55 - Math.max(0, Math.abs(x - 100) - 900) * 0.2; const land = -1.2 + smooth(-25, 60, c) * 5.2 + smooth(60, 260, c) * H * (0.5 + n) + far * smooth(60, 500, c) * 90; const isl = fbm(x * 0.0085 + 20, z * 0.0085 + 4, 4); h = Math.max(land, -5.5 + smooth(0.02, 0.3, isl) * 13 * (1 - far)); h = Math.min(h, -0.9 + d * 0.13); break; }
    case 'city': h = d < 4 ? -3 : 2.3; break;
    case 'harbor': { const q = smooth(150 + n * 60, 165 + n * 60, d); h = d < 4 ? -4 : lerp(2.6, -7, q); break; }
    case 'arctic': { const p = fbm(x * 0.02 + 8, z * 0.02, 4), pl = smooth(-0.05, 0.03, p + smooth(30, 130, d) * 0.35 - 0.12); h = lerp(-4, 1.7 + p * 5 + ridged(x * 0.03, z * 0.03, 3) * 2.2, pl) + smooth(70, 330, d) * H * ridged(x * 0.0032, z * 0.0032, 5) * (1 + far * 1.3); h = Math.min(h, -1 + d * 0.7); break; }
    case 'volcano': { h = bank + smooth(2, 30, d) * (2.5 + ridged(x * 0.017, z * 0.017, 4) * 13) + smooth(90, 320, d) * H * 0.42 * ridged(x * 0.003, z * 0.003, 5) * (1 + far); const c = T.cone, r = Math.hypot(x - c[0], z - c[1]) + n * 26; if (r < c[2]) { const k = 1 - r / c[2]; h = Math.max(h, 4 + c[3] * (Math.pow(k, 1.55) - 1.9 * Math.max(0, k - 0.8)) + ridged(x * 0.02, z * 0.02, 4) * 14 * k); } break; }
    case 'ruins': { const isl = fbm(x * 0.0095 + 11, z * 0.0095, 4); h = -2.1 + n * 1.2 + smooth(0.0, 0.32, isl) * 11 + smooth(150, 330, d) * H * (0.4 + n) + far * 90 * ridged(x * 0.002, z * 0.002, 4); h = Math.min(h, -0.8 + d * 0.2); break; }
    case 'lake': { const r = ridged(x * 0.0026 + 5, z * 0.0026, 4); h = bank + n * 2.5 * smooth(5, 50, d) + smooth(18, 320, d) * H * (0.25 + r * 0.95 + n * 0.3) * (1 + far * 1.6); if (m.id === 'sakura') { const q = Math.hypot(x - 700, z - 2700); if (q < 1300) h = Math.max(h, 760 * Math.pow(1 - q / 1300, 1.7) - Math.max(0, 1 - q / 140) * 40); } break; }
    case 'bayou': { const p = fbm(x * 0.03, z * 0.03, 4); h = Math.min(-0.7 + d * 0.09, 0.35 + p * 2.1 + n * 1.2) + smooth(120, 300, d) * H * 0.6; break; }
  }
  return h;
}

export async function buildTerrain(m, track, q, progress) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i <= track.n; i++) { x0 = Math.min(x0, track.x[i]); x1 = Math.max(x1, track.x[i]); z0 = Math.min(z0, track.z[i]); z1 = Math.max(z1, track.z[i]); }
  const M = m.marina ? 260 : 300; x0 -= M; x1 += M; z0 -= M; z1 += M; const cell = Math.max(4, Math.max(x1 - x0, z1 - z0) / q.grid), W = Math.ceil((x1 - x0) / cell) + 1, H = Math.ceil((z1 - z0) / cell) + 1, N = W * H;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, D = new Float32Array(N).fill(1e9), I = new Int32Array(N).fill(-1), R = 290, rc = Math.ceil(R / cell);
  for (let i = 0; i < track.n; i += 3) { const px = track.x[i], pz = track.z[i], ci = Math.round((px - x0) / cell), cj = Math.round((pz - z0) / cell); for (let b = Math.max(0, cj - rc); b < Math.min(H, cj + rc); b++) for (let a = Math.max(0, ci - rc); a < Math.min(W, ci + rc); a++) { const dx = x0 + a * cell - px, dz = z0 + b * cell - pz, d = dx * dx + dz * dz, k = b * W + a; if (d < D[k]) { D[k] = d; I[k] = i; } } }
  await progress(0.2);
  const h = new Float32Array(N); for (let b = 0, k = 0; b < H; b++) for (let a = 0; a < W; a++, k++) { D[k] = I[k] < 0 ? 330 : Math.min(330, Math.sqrt(D[k]) - m.hw); h[k] = landHeight(m, x0 + a * cell, z0 + b * cell, D[k], cx, cz); if (m.features) h[k] = shapeLand(m.features, track, x0 + a * cell, z0 + b * cell, D[k], h[k]); }
  await progress(0.4);
  const field = { x0, z0, cell, W, H, h, D, I, cx, cz };
  const samp = (arr) => (x, z) => { const u = clamp((x - x0) / cell, 0, W - 1.001), v = clamp((z - z0) / cell, 0, H - 1.001), a = u | 0, b = v | 0, fu = u - a, fv = v - b, k = b * W + a; return (arr[k] * (1 - fu) + arr[k + 1] * fu) * (1 - fv) + (arr[k + W] * (1 - fu) + arr[k + W + 1] * fu) * fv; };
  field.height = samp(h); field.dist = samp(D);
  // Bake: hemisphere occlusion from the horizon in 8 directions, and soft sun visibility.
  const ao = new Float32Array(N), sun = new Float32Array(N), sd = U.uSunDir.value, sl = Math.hypot(sd.x, sd.z), sx = sd.x / sl, sz = sd.z / sl, slope = sd.y / sl, dirs = [...Array(8)].map((_, i) => [Math.cos(i * 0.785), Math.sin(i * 0.785)]), steps = [1, 2.5, 5, 10, 19];
  const flat = ['city', 'harbor', 'beach', 'bayou'].includes(m.terrain.type), hmax = h.reduce((a, b) => Math.max(a, b), 0);
  for (let b = 0, k = 0; b < H; b++) { for (let a = 0; a < W; a++, k++) {
    const y = Math.max(h[k], 0.2); let o = 0; if (!flat) for (const [dx, dz] of dirs) { let t = 0; for (const s of steps) { const i = Math.round(a + dx * s), j = Math.round(b + dz * s); if (i < 0 || j < 0 || i >= W || j >= H) break; const v = (h[j * W + i] - y) / (s * cell); if (v > t) t = v; } o += t / Math.sqrt(1 + t * t); } ao[k] = Math.pow(1 - o / 8, 1.5);
    let v = 1; if (!flat) for (let s = 1.5; s < 130; s *= 1.13) { const e = y + 1 + s * cell * slope; if (e > hmax) break; const i = Math.round(a + sx * s), j = Math.round(b + sz * s); if (i < 0 || j < 0 || i >= W || j >= H) break; v = Math.min(v, 0.5 + (e - h[j * W + i]) / (s * cell) * 9 + (s < 3 ? 0.3 : 0)); if (v <= 0) { v = 0; break; } } sun[k] = clamp(v);
  } }
  await progress(0.6);
  field.sun = samp(sun); field.ao = samp(ao);
  // RGBA field texture for the water: bed height, flow direction, sun visibility
  const td = new Uint16Array(N * 4), hf = THREE.DataUtils.toHalfFloat; for (let k = 0; k < N; k++) { const i = I[k], fl = i < 0 ? 0 : smooth(6, -m.hw * 0.8, D[k]); td[k * 4] = hf(clamp(h[k], -60, 900)); td[k * 4 + 1] = hf(i < 0 ? 0 : track.tx[i] * fl); td[k * 4 + 2] = hf(i < 0 ? 0 : track.tz[i] * fl); td[k * 4 + 3] = hf(sun[k]); }
  const ft = new THREE.DataTexture(td, W, H, THREE.RGBAFormat, THREE.HalfFloatType); ft.minFilter = ft.magFilter = THREE.LinearFilter; ft.needsUpdate = true; U.uFieldTex.value = ft; U.uFieldBox.value.set(x0 - cell / 2, z0 - cell / 2, 1 / (W * cell), 1 / (H * cell)); field.tex = ft;

  const g = m.ground, col = (c) => ({ value: new THREE.Color(c) }), mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  patchProp(mat, {
    key: 'terrain', uniforms: { tRock: { value: TEX.rock }, tSoil: { value: TEX.soil }, cShore: col(g.shore), cA: col(g.a), cB: col(g.b), cR: col(g.rock), cR2: col(g.rock2), uG: { value: new THREE.Vector4(g.strata || 0, m.terrain.snow ?? 1e5, g.lava || 0, flat ? 1 : 0) } },
    vertPars: 'attribute vec2 aData; varying float vAO;', vert: 'vSun = aData.y; vAO = aData.x;',
    extraPars: `varying float vAO; uniform sampler2D tRock,tSoil; uniform vec3 cShore,cA,cB,cR,cR2; uniform vec4 uG; vec3 gN; float gR, gC; vec3 gE; ${TRI_GLSL}`,
    color: `{ vec3 P=vWP, G=normalize(vWNg); float dist=length(cameraPosition-P), fine=smoothstep(260.,30.,dist);
      float n1=texture2D(uNoise,P.xz*.0031).r, n2=texture2D(uNoise,P.xz*.019).g, n3=texture2D(uNoise,P.xz*.11).r;
      float rk=smoothstep(.16,.42,1.-G.y+(n2-.5)*.26); vec3 wn=G; vec2 r1=triRelief(tRock,P/19.,G,mix(.35,1.,rk)*.95,wn), r2=vec2(.5,1.); vec4 so=texture2D(tSoil,P.xz/5.5), s2=vec4(.5,.5,.5,1.); if(fine>.003){ if(rk>.01) r2=triRelief(tRock,P/4.7,G,rk*.7*fine,wn); if(rk<.99) s2=texture2D(tSoil,P.xz/1.4); } // close-up detail only where it can be seen
     
      wn+=(1.-rk)*fine*vec3(so.x+s2.x-1.,0.,so.y+s2.y-1.)*1.1;
      float band=texture2D(uNoise,vec2(P.y*.0105+n1*.09,.37)).r*.55+texture2D(uNoise,vec2(P.y*.043+n2*.05,.71)).g*.45; float st=smoothstep(.34,.66,band);
      vec3 rock=mix(cR,cR2,mix(r1.x*.75+n2*.3-.05,st,uG.x)); rock=mix(rock,rock*vec3(1.12,.9,.8),uG.x*smoothstep(.55,.75,texture2D(uNoise,vec2(P.y*.022,.13)).r)); rock*=.62+.55*r1.x+.28*(r2.x-.5)*fine;
      vec3 gr=mix(cA,cB,smoothstep(.3,.72,n1*.55+n2*.5)); gr*=.72+.5*n3+.45*(so.z-.5); float shore=smoothstep(3.6+n2*3.,.9,P.y); gr=mix(gr,cShore*(.8+.4*so.z),shore);
      vec3 c=mix(gr,rock,rk); float sn=smoothstep(uG.y-12.,uG.y+26.,P.y+(n1-.5)*70.+(r1.x-.5)*24.)*smoothstep(.46,.64,G.y+(r1.x-.5)*.13+(n2-.5)*.12); if(uG.y<5.) sn=smoothstep(.3,.62,G.y+(r1.x-.5)*.3)*smoothstep(.3,1.3,P.y); c=mix(c,vec3(.86,.9,.96)*(.9+.12*so.z),sn);
      float wet=smoothstep(1.5+n3*.5,.25,P.y); c*=mix(1.,.5,wet); gR=mix(mix(.93,.78,rk),.26,wet); gR=mix(gR,.55,sn); gC=mix(so.w,r1.y*mix(1.,r2.y,fine),rk); gE=vec3(0.);
      if(uG.z>0.){ float ck=pow(1.-abs(texture2D(uNoise,P.xz*.0082+.2).r*2.-1.+(n3-.5)*.10),34.)*smoothstep(120.,4.,P.y)*smoothstep(.40,.62,n1+.06); float hot=ck*(1.-rk*.6); gE=mix(vec3(1.,.1,.01),vec3(1.,.55,.12),hot)*hot*3.6*(.75+.25*sin(uTime*.9+n2*20.)); c=mix(c,vec3(.02),smoothstep(.0,.2,ck)*.6); }
      gN=normalize(wn); diffuseColor.rgb=c; }`,
    rough: 'roughnessFactor = gR;', normal: 'normal = normalize((viewMatrix*vec4(gN,0.)).xyz);', emissive: 'totalEmissiveRadiance += gE;',
    ao: 'reflectedLight.indirectDiffuse *= vAO*mix(.45,1.,gC); reflectedLight.indirectSpecular *= vAO*gC; reflectedLight.directDiffuse *= mix(.72,1.,gC);',
  });
  const group = new THREE.Group(), CH = 40, nrm = (a, b) => { const l = h[b * W + Math.max(0, a - 1)], r = h[b * W + Math.min(W - 1, a + 1)], d = h[Math.max(0, b - 1) * W + a], u = h[Math.min(H - 1, b + 1) * W + a], nx = (l - r) / (2 * cell), nz = (d - u) / (2 * cell), k = 1 / Math.hypot(nx, 1, nz); return [nx * k, k, nz * k]; };
  for (let cb = 0; cb < H - 1; cb += CH) for (let ca = 0; ca < W - 1; ca += CH) {
    const wa = Math.min(CH, W - 1 - ca), hb = Math.min(CH, H - 1 - cb), pos = [], no = [], da = [], idx = []; let top = -9;
    for (let b = 0; b <= hb; b++) for (let a = 0; a <= wa; a++) { const i = ca + a, j = cb + b, k = j * W + i; pos.push(x0 + i * cell, h[k], z0 + j * cell); no.push(...nrm(i, j)); da.push(ao[k], sun[k]); top = Math.max(top, h[k]); }
    if (top < -0.9) continue; // fully under water: the water shader draws the bed itself
    for (let b = 0; b < hb; b++) for (let a = 0; a < wa; a++) { const k = b * (wa + 1) + a; if (Math.max(pos[k * 3 + 1], pos[k * 3 + 4], pos[(k + wa + 1) * 3 + 1], pos[(k + wa + 2) * 3 + 1]) < -1) continue; idx.push(k, k + wa + 1, k + 1, k + 1, k + wa + 1, k + wa + 2); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); ge.setAttribute('aData', new THREE.Float32BufferAttribute(da, 2)); ge.setIndex(idx); ge.computeBoundingSphere();
    const me = new THREE.Mesh(ge, mat); me.receiveShadow = true; me.castShadow = !flat; me.renderOrder = 3; group.add(me); // drawn after props and water, so hidden ground costs nothing
  }
  // Distant land beyond the detailed grid
  { const S = 64, E = 3300, n = Math.ceil(2 * E / S), pos = [], no = [], da = [], idx = [], hh = (x, z) => landHeight(m, x, z, 330, cx, cz) - 1.5, inside = (x, z) => x > x0 + S && x < x1 - S && z > z0 + S && z < z1 - S;
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const x = cx - E + a * S, z = cz - E + b * S, y = hh(x, z), nx = (hh(x - 20, z) - hh(x + 20, z)) / 40, nz = (hh(x, z - 20) - hh(x, z + 20)) / 40, k = 1 / Math.hypot(nx, 1, nz); pos.push(x, y, z); no.push(nx * k, k, nz * k); da.push(0.9, 1); }
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = b * (n + 1) + a, x = pos[k * 3], z = pos[k * 3 + 2]; if (inside(x, z) && inside(x + S, z + S)) continue; if (Math.max(pos[k * 3 + 1], pos[k * 3 + 4], pos[(k + n + 1) * 3 + 1], pos[(k + n + 2) * 3 + 1]) < -1) continue; idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    if (idx.length) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); ge.setAttribute('aData', new THREE.Float32BufferAttribute(da, 2)); ge.setIndex(idx); const me = new THREE.Mesh(ge, mat); me.frustumCulled = false; me.renderOrder = 4; group.add(me); } }
  field.group = group; field.mat = mat; return field;
}
