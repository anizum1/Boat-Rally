// Water spray, mist, exhaust, volcano smoke and weather particles.
import * as THREE from 'three';
import { TEX } from 'game/textures.js';
import { U } from 'game/shared.js';
import { clamp } from 'game/noise.js';

export class Spray {
  constructor(max) {
    this.max = max; this.n = 0; this.head = 0; this.d = new Float32Array(max * 8); this.life = new Float32Array(max); this.aux = new Float32Array(max * 3); // gravity, drag, growth
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const q of [this.a, this.b, this.c]) q.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c); g.instanceCount = 0; this.g = g;
    this.vel = new Float32Array(max * 3); this.pos = new Float32Array(max * 3); this.size = new Float32Array(max); this.max0 = new Float32Array(max); this.kind = new Float32Array(max); this.col = new Float32Array(max * 3);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tS: { value: TEX.soft }, uSunCol: U.uSunCol, uAmb: U.uAmb, uSunDir: U.uSunDir, uNoise: { value: TEX.noise } },
      vertexShader: `attribute vec4 iA,iB,iC; varying vec2 vUv; varying vec4 vC; varying vec3 vVP; varying float vK; void main(){ vec4 v=viewMatrix*vec4(iA.xyz,1.); vec3 vel=(viewMatrix*vec4(iB.xyz,0.)).xyz; vec2 dir=vel.xy; float l=length(dir); dir=l>.01?dir/l:vec2(0.,1.); float st=1.+min(l*.16*iB.w,5.); vec2 q=position.xy*iA.w; vec2 p=dir*q.y*st+vec2(dir.y,-dir.x)*q.x; v.xy+=p; vUv=position.xy*.5+.5; vC=iC; vK=iB.w; vVP=v.xyz; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; varying vec3 vVP; varying float vK; uniform sampler2D tS; uniform vec3 uSunCol,uAmb,uSunDir; void main(){ float a=texture2D(tS,vUv).a; if(vK>.5) a=smoothstep(.12,.55,a); a*=vC.a*smoothstep(1.2,5.,-vVP.z); if(a<.004) discard; vec3 L=(viewMatrix*vec4(uSunDir,0.)).xyz; float f=pow(max(dot(normalize(vVP),L),0.),4.); vec3 c=vC.rgb*(uSunCol*(.24+.55*f)+uAmb*.85); if(vC.r>1.5) c=vC.rgb; gl_FragColor=vec4(c,a); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.layers.set(1);
  }
  // k: 1 = droplets that stretch with speed, 0 = soft mist
  emit(x, y, z, vx, vy, vz, size, life, k, r = 0.92, g = 0.96, b = 1, grav = 11, drag = 0.6, grow = 0.5) {
    const i = this.head; this.head = (i + 1) % this.max; this.n = Math.min(this.max, this.n + 1); const j = i * 3; this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz; this.size[i] = size; this.life[i] = this.max0[i] = life; this.kind[i] = k; this.col[j] = r; this.col[j + 1] = g; this.col[j + 2] = b; this.aux[j] = grav; this.aux[j + 1] = drag; this.aux[j + 2] = grow;
  }
  update(dt) {
    let c = 0; const A = this.a.array, B = this.b.array, C = this.c.array; for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue; this.life[i] -= dt; const j = i * 3, k = Math.exp(-this.aux[j + 1] * dt); this.vel[j] *= k; this.vel[j + 1] = this.vel[j + 1] * k - this.aux[j] * dt; this.vel[j + 2] *= k; this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt; if (this.pos[j + 1] < -0.3 && this.aux[j] > 1) this.life[i] = 0; if (this.life[i] <= 0) continue;
      const t = 1 - this.life[i] / this.max0[i], q = c * 4; A[q] = this.pos[j]; A[q + 1] = this.pos[j + 1]; A[q + 2] = this.pos[j + 2]; A[q + 3] = this.size[i] * (1 + this.aux[j + 2] * t * 3); B[q] = this.vel[j]; B[q + 1] = this.vel[j + 1]; B[q + 2] = this.vel[j + 2]; B[q + 3] = this.kind[i]; C[q] = this.col[j]; C[q + 1] = this.col[j + 1]; C[q + 2] = this.col[j + 2]; C[q + 3] = (this.kind[i] > 0.5 ? 0.6 : 0.2) * Math.min(1, t * 12) * (1 - t) * (this.kind[i] > 0.5 ? 1.3 : 1); c++;
    }
    this.g.instanceCount = c; for (const q of [this.a, this.b, this.c]) { q.clearUpdateRanges(); q.addUpdateRange(0, c * 4); q.needsUpdate = true; }
  }
  // Rooster tail, bow sheets and landing splashes for one boat
  boat(b, dt, k) {
    const v = b.speed, R = Math.random, s = Math.sin(b.heading), c = Math.cos(b.heading); if (b.land > 0.92) this.splash(b, 46 * k); if (b.air > 0.1 || v < 4) return; const p = v / 45; let n = dt * k * (190 * p + (b.nitroOn ? 160 : 0)); const L = b.mesh.userData.sternZ - 0.3;
    for (n = Math.floor(n + R()); n > 0; n--) { const w = (R() - 0.5) * 0.7, up = 2.5 + p * (4 + R() * 4.5) * (b.nitroOn ? 1.35 : 1), bk = -v * (0.05 + R() * 0.22), sd = (R() - 0.5) * 4 * p - b.yawRate * 3 * R(); this.emit(b.x + s * L + c * w, b.y + 0.05, b.z + c * L - s * w, b.vx * 0.55 + s * bk + c * sd, up, b.vz * 0.55 + c * bk - s * sd, 0.018 + R() * R() * 0.06, 0.45 + R() * 0.5, 1); }
    let m = dt * k * 34 * p; for (m = Math.floor(m + R()); m > 0; m--) this.emit(b.x + s * (L - 0.6), b.y + 0.4, b.z + c * (L - 0.6), b.vx * 0.4 + (R() - 0.5) * 3, 1.6 + R() * 2.4 * p, b.vz * 0.4 + (R() - 0.5) * 3, 0.45 + R() * 0.5, 0.7 + R() * 0.7, 0, 0.95, 0.98, 1, 2.5, 1.2, 1);
    let e = dt * k * (130 * smoothT(p) + Math.abs(b.yawRate) * v * 1.3 + b.surf * 0); for (e = Math.floor(e + R()); e > 0; e--) { const sd = R() < 0.5 - b.yawRate * 0.35 ? 1 : -1, a = 1.3 + R() * 1.1, lat = b.beam * (0.95 + R() * 0.2) * sd; this.emit(b.x + s * a + c * lat, b.y + 0.05, b.z + c * a - s * lat, b.vx * 0.72 + c * sd * (2 + R() * 5 * p), 1.1 + R() * 3.4 * p, b.vz * 0.72 - s * sd * (2 + R() * 5 * p), 0.016 + R() * R() * 0.05, 0.35 + R() * 0.4, 1); }
    if (b.nitroOn) for (let i = 0; i < 2; i++) this.emit(b.x + s * L, b.y + 0.75, b.z + c * L, b.vx * 0.75 - s * 6 + (R() - 0.5), 0.4, b.vz * 0.75 - c * 6 + (R() - 0.5), 0.17 + R() * 0.12, 0.14 + R() * 0.1, 0, 2.2, 4.6, 9, 0, 1, 0.3);
  }
  splash(b, n) { const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.283, q = 2 + R() * 6; this.emit(b.x + Math.cos(a) * 1.4, b.y, b.z + Math.sin(a) * 1.8, b.vx * 0.6 + Math.cos(a) * q, 3 + R() * 6, b.vz * 0.6 + Math.sin(a) * q, 0.025 + R() * R() * 0.1, 0.6 + R() * 0.6, 1); if (i % 4 === 0) this.emit(b.x, b.y + 0.3, b.z, b.vx * 0.5 + Math.cos(a) * 3, 2 + R() * 2, b.vz * 0.5 + Math.sin(a) * 3, 0.7 + R() * 0.6, 0.9, 0, 0.95, 0.98, 1, 2, 1, 1); } }
  smoke(p, dt) { if (Math.random() < dt * 9) this.emit(p.x + (Math.random() - 0.5) * 5, 10, p.z + (Math.random() - 0.5) * 5, 1.4, 5 + Math.random() * 3, 0.8, 2.6, 5.5, 0, 0.3, 0.27, 0.27, -0.4, 0.15, 1.3); }
  reset() { this.life.fill(0); this.n = this.head = 0; this.g.instanceCount = 0; }
}
const smoothT = (x) => { x = clamp(x); return x * x; };

// Weather lives in a box that wraps around the camera, animated entirely on the GPU.
const KINDS = { // count, box, size, stretch, velocity, sway, colour, emissive, alpha, shape (0 soft, 1 flake/petal)
  rain: [5200, [44, 26, 44], 0.018, 26, [5, -30, 3], 0, '#b9cbd4', 0, 0.34, 0], snow: [3000, [60, 30, 60], 0.055, 1, [2.4, -1.7, 1.2], 1, '#ffffff', 0, 0.85, 0], petals: [700, [70, 26, 70], 0.13, 1, [2.2, -1.1, 1.0], 2, '#ffc6d2', 0, 1, 1], leaves: [170, [80, 28, 80], 0.17, 1, [1.6, -1.2, 0.8], 2.4, '#8fa63f', 0, 1, 1],
  embers: [900, [70, 30, 70], 0.05, 1, [1.6, 1.5, 0.9], 1.8, '#ff6a1c', 7, 1, 0], fireflies: [420, [90, 11, 90], 0.075, 1, [0.25, 0.05, 0.2], 3.4, '#c8ff4a', 6, 1, 2], dust: [420, [80, 24, 80], 0.05, 1, [2.6, 0.1, 1.2], 1.2, '#ffdfae', 0, 0.4, 0],
};
export class Weather {
  constructor(kind, q) {
    const [n0, box, size, stretch, vel, sway, col, em, al, shape] = KINDS[kind], n = Math.round(n0 * q), g = new THREE.InstancedBufferGeometry(); this.kind = kind; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n;
    this.u = { uTime: U.uTime, uEye: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) }, uVel: { value: new THREE.Vector3(...vel) }, uCol: { value: new THREE.Color(col) }, uP: { value: new THREE.Vector4(size, stretch, sway, em) }, uQ: { value: new THREE.Vector2(al, shape) }, uSunCol: U.uSunCol, uAmb: U.uAmb };
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: em ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: this.u,
      vertexShader: `attribute vec4 iR; uniform float uTime; uniform vec3 uEye,uBox,uVel; uniform vec4 uP; uniform vec2 uQ; varying vec2 vUv; varying float vA; void main(){ float t=uTime; vec3 p=iR.xyz*uBox+uVel*t*(.7+.6*iR.w); p.x+=sin(t*(.6+iR.w)+iR.y*40.)*uP.z; p.z+=cos(t*(.5+iR.x)+iR.w*40.)*uP.z; p.y+=sin(t*.9+iR.z*30.)*uP.z*.3; vec3 lo=uEye-uBox*.5; lo.y=max(lo.y,-1.); p=mod(p-lo,uBox)+lo; vec4 v=viewMatrix*vec4(p,1.); float s=uP.x*(.6+.8*iR.w);
        vec2 q=position.xy; if(uP.y>1.5){ vec2 d=normalize((viewMatrix*vec4(uVel,0.)).xy+1e-4); v.xy+=d*q.y*s*uP.y+vec2(d.y,-d.x)*q.x*s*.55; } else if(uQ.y>.5&&uQ.y<1.5){ float a=t*(1.+2.*iR.x)+iR.y*6.; mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 w=m*(q*vec2(1.,.6)); v.xyz+=vec3(w.x*(.3+.7*abs(sin(a*1.3))),w.y,0.)*s; } else v.xy+=q*s;
        vUv=q; float d=-v.z; vA=smoothstep(uBox.x*.5,uBox.x*.3,d)*smoothstep(.4,1.6,d); if(uQ.y>1.5) vA*=pow(.5+.5*sin(t*(1.+iR.x*2.)+iR.w*60.),3.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 vUv; varying float vA; uniform vec3 uCol,uSunCol,uAmb; uniform vec4 uP; uniform vec2 uQ; void main(){ float r=length(vUv); float a=uQ.y>.5&&uQ.y<1.5?smoothstep(1.,.85,r):smoothstep(1.,.0,r); a*=vA*uQ.x; if(a<.01) discard; vec3 c=uCol*(uP.w>0.?vec3(uP.w):uSunCol*.3+uAmb*.8); gl_FragColor=vec4(c,a); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 25; this.mesh.layers.set(1);
  }
  update(eye) { this.u.uEye.value.copy(eye); }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
