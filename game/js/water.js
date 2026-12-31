// Water: vertex swell, scrolling normal + roughness maps, planar reflection, depth colour, foam, and a live wake simulation.
import * as THREE from 'three';
import { TEX } from 'game/textures.js';
import { U, SHADOW_GLSL, CANOPY_GLSL } from 'game/shared.js';
import { rng, smooth } from 'game/noise.js';

const NW = 5;
// Swell is evaluated both here (boats float on it) and in the shader with the same formula.
export class Swell {
  constructor(m) {
    const r = rng(m.id.length * 91 + 5), w = m.water; this.dir = []; this.amp = [];
    for (let i = 0; i < NW; i++) { const L = [46, 29, 17, 10.5, 6.4][i], a = 0.6 + (r() - 0.5) * 2.1, k = 6.2832 / L; this.dir.push(new THREE.Vector4(Math.cos(a), Math.sin(a), k, Math.sqrt(9.8 * k) * 0.85)); this.amp.push(w.wave * [1, 0.72, 0.46, 0.27, 0.15][i]); }
  }
  height(x, z, t, depth = 9) { let h = 0; for (let i = 0; i < NW; i++) { const d = this.dir[i], p = (d.x * x + d.y * z) * d.z - d.w * t; h += this.amp[i] * (Math.sin(p) - 0.25 * Math.cos(2 * p)); } return h * smooth(0.1, 3, depth); }
}
const SWELL_GLSL = `uniform vec4 uW[${NW}]; uniform float uA[${NW}];
vec3 swell(vec2 p, float t){ vec3 r = vec3(0.); for(int i=0;i<${NW};i++){ vec4 d=uW[i]; float f=dot(d.xy,p)*d.z-d.w*t; r.x += uA[i]*(sin(f)-.25*cos(2.*f)); r.yz += uA[i]*d.z*d.xy*(cos(f)+.5*sin(2.*f)); } return r; }`;

// Wave-equation solver in a window around the player. R height, G velocity, B foam.
const WAKE_BOATS = 10, WAKE_SIZE = 150;
class Wake {
  constructor(renderer, res) {
    this.r = renderer; this.res = res; this.center = new THREE.Vector2(); this.acc = 0;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(res, res, o); this.b = this.a.clone();
    const v4 = () => ({ value: [...Array(WAKE_BOATS)].map(() => new THREE.Vector4()) });
    this.u = { tP: { value: null }, uShift: { value: new THREE.Vector2() }, uPx: { value: 1 / res }, uC: { value: this.center }, uB: v4(), uB2: v4(), uNoise: { value: TEX.noise }, uTime: U.uTime };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D tP,uNoise; uniform vec2 uShift,uC; uniform float uPx,uTime; uniform vec4 uB[${WAKE_BOATS}],uB2[${WAKE_BOATS}];
      void main(){ vec2 uv=vUv+uShift; vec4 c=texture2D(tP,uv); vec2 e=vec2(uPx,0.);
        vec4 l=texture2D(tP,uv-e.xy),r=texture2D(tP,uv+e.xy),d=texture2D(tP,uv-e.yx),u=texture2D(tP,uv+e.yx);
        float lap=(l.r+r.r+d.r+u.r)*.25-c.r; float v=(c.g+lap*.72)*.988, h=(c.r+v)*.994; float foam=mix(c.b,(l.b+r.b+d.b+u.b)*.25,.09)*.9915;
        vec2 w=(vUv-.5)*${WAKE_SIZE}.+uC;
        for(int i=0;i<${WAKE_BOATS};i++){ vec4 b=uB[i], q=uB2[i]; if(q.x<=0.) continue; vec2 p=w-b.xy; vec2 f=b.zw; float z=dot(p,f), x=dot(p,vec2(f.y,-f.x)); if(abs(z)>9.||abs(x)>7.) continue;
          float hull=smoothstep(1.3*q.y,.5*q.y,abs(x))*smoothstep(3.4,1.6,abs(z-.4)); h=mix(h,-.42*q.x,hull*.30); v-=hull*.012*q.x;
          float bow=exp(-(pow(abs(x)-1.25*q.y,2.)*2.2+pow(z-1.6,2.)*.35)); h+=bow*.055*q.x;
          float n=texture2D(uNoise,w*.21+uTime*.4).g, st=smoothstep(1.55*q.y,.2,abs(x)+(n-.5)*1.3)*smoothstep(-6.4,-3.,z)*smoothstep(-1.8,-3.2,z); foam+=st*q.x*(.085+.13*q.z)*(.45+1.1*n);
          foam+=bow*q.x*.06*step(.42,n); h+=st*(n-.5)*.10*q.x; }
        vec2 ed=smoothstep(vec2(.5),vec2(.44),abs(vUv-.5)); float k=ed.x*ed.y; foam+=max(0.,abs(lap)-.09)*.10;
        gl_FragColor=vec4(clamp(h,-1.2,1.2)*k,clamp(v,-1.,1.)*k,min(foam,1.3)*k,1.); }`,
    });
    this.scene = new THREE.Scene(); this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)); this.scene.children[0].frustumCulled = false; this.cam = new THREE.Camera(); this.clear();
  }
  clear() { const t = this.r.getRenderTarget(); for (const q of [this.a, this.b]) { this.r.setRenderTarget(q); this.r.setClearColor(0, 1); this.r.clear(); } this.r.setRenderTarget(t); }
  update(dt, x, z, boats, steps) {
    this.acc = steps == null ? Math.min(this.acc + dt, 0.05) : Math.min(steps, 3) / 60 + 1e-5; const step = 1 / 60, px = WAKE_SIZE / this.res, old = this.r.getRenderTarget(); let first = true;
    while (this.acc >= step) {
      this.acc -= step; const nx = Math.round(x / px) * px, nz = Math.round(z / px) * px;
      this.u.uShift.value.set(first ? (nx - this.center.x) / WAKE_SIZE : 0, first ? (nz - this.center.y) / WAKE_SIZE : 0); if (first) this.center.set(nx, nz); first = false;
      for (let i = 0; i < WAKE_BOATS; i++) {
        const b = boats[i], q = this.u.uB2.value[i]; if (!b) { q.x = 0; continue; }
        const s = Math.hypot(b.vx, b.vz); this.u.uB.value[i].set(b.x, b.z, Math.sin(b.heading), Math.cos(b.heading)); q.set(b.air > 0.05 ? 0 : Math.min(1, 0.12 + s / 26), b.beam || 1.2, b.nitroOn ? 1 : 0, 0);
      }
      this.u.tP.value = this.a.texture; this.r.setRenderTarget(this.b); this.r.render(this.scene, this.cam); [this.a, this.b] = [this.b, this.a];
    }
    this.r.setRenderTarget(old);
  }
}

export class Water {
  constructor(renderer, q) {
    this.r = renderer; this.wake = new Wake(renderer, q.wake);
    this.rt = new THREE.WebGLRenderTarget(q.reflect, q.reflect >> 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.vcam = new THREE.PerspectiveCamera(); this.texMat = new THREE.Matrix4(); this.plane = new THREE.Plane();
    const V = (v) => ({ value: v });
    const u = this.u = {
      uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmb: U.uAmb, uShadowMap: U.uShadowMap, uShadowMat: U.uShadowMat, uShadowTexel: U.uShadowTexel, uFieldTex: U.uFieldTex, uFieldBox: U.uFieldBox, uCanopy: U.uCanopy, uFalls: U.uFalls,
      tRef: V(this.rt.texture), uRefM: V(this.texMat), tN: V(TEX.waterNormal), tR: V(TEX.waterRough), tWake: V(null), uWakeC: V(this.wake.center), uNoise: V(TEX.noise), uW: V([]), uA: V([]),
      uDeep: V(new THREE.Color()), uScat: V(new THREE.Color()), uBed: V(new THREE.Color()), uAbs: V(new THREE.Vector3()), uChop: V(1), uRough: V(0.1), uFlow: V(0), uCrest: V(0), uGlow: V(0), uLava: V(0),
      uFogC: V(new THREE.Color()), uFogD: V(0), uCenter: V(new THREE.Vector2()), uRain: V(0), uEye: V(new THREE.Vector3()),
    };
    // Radial grid: dense near the camera, kilometres wide at the rim.
    const R = q.rings, S = q.spokes, pos = [0, 0, 0], idx = [];
    for (let i = 1; i <= R; i++) { const rr = 1.2 * i + 5200 * Math.pow(i / R, 7); for (let j = 0; j < S; j++) { const a = j / S * 6.2831853; pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); } }
    for (let j = 0; j < S; j++) idx.push(0, 1 + (j + 1) % S, 1 + j);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: u, fog: false, defines: q.lite ? { LITE: 1 } : {},
      vertexShader: /* glsl */`
      varying vec3 vW; varying vec4 vR; varying float vH; uniform vec2 uCenter,uWakeC; uniform float uTime; uniform mat4 uRefM; uniform sampler2D uFieldTex,tWake; uniform vec4 uFieldBox; ${SWELL_GLSL}
      void main(){ vec3 p=position; p.xz+=uCenter; float dist=length(position.xz); vec4 f=texture2D(uFieldTex,(p.xz-uFieldBox.xy)*uFieldBox.zw); float k=smoothstep(.1,3.,-f.r)*smoothstep(1400.,250.,dist);
        vH=swell(p.xz,uTime).x*k; p.y=vH; vec2 wu=(p.xz-uWakeC)/${WAKE_SIZE}.+.5; if(dist<60.&&wu.x>0.&&wu.x<1.&&wu.y>0.&&wu.y<1.) p.y+=texture2D(tWake,wu).r*.8;
        vW=p; vR=uRefM*vec4(p.x,0.,p.z,1.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */`
      varying vec3 vW; varying vec4 vR; varying float vH; uniform float uTime,uChop,uRough,uFlow,uCrest,uGlow,uLava,uFogD,uRain; uniform sampler2D tRef,tN,tR,tWake,uNoise,uFieldTex; uniform vec4 uFalls[4];
      uniform vec3 uSunDir,uSunCol,uAmb,uDeep,uScat,uBed,uAbs,uFogC,uEye; uniform vec2 uWakeC; ${SWELL_GLSL} ${SHADOW_GLSL} ${CANOPY_GLSL}
      vec2 nm(vec2 uv){ return texture2D(tN,uv).xy*2.-1.; }
      void main(){
        vec3 V=uEye-vW; float dist=length(V); V/=dist; vec2 P=vW.xz; vec4 F=texture2D(uFieldTex,(P-uFieldBox.xy)*uFieldBox.zw); float depth=max(0.,vW.y-F.r), t=uTime;
        // two-phase flow map keeps the current running along the river bends
        vec2 fl=F.gb*uFlow; float ph=t*.45, p0=fract(ph), p1=fract(ph+.5), wt=abs(p0*2.-1.); vec2 o0=fl*(p0-.5)*2.2, o1=fl*(p1-.5)*2.2;
        vec2 n; float rough,foamT,cau;
        #ifdef LITE
        { vec2 a=P-o0,b=P-o1+7.3,w1=vec2(t*.035,t*.021); n=mix(nm(a/7.5+w1),nm(b/7.5+w1),wt)+nm(P.yx/3.1+vec2(-t*.05,t*.043)).yx*.7;
          vec4 r=texture2D(tR,P/11.+t*.008); rough=r.r; foamT=mix(r.g,mix(texture2D(tR,a/3.9+.31).g,texture2D(tR,b/3.9+.31).g,wt),.62); cau=texture2D(tR,P/6.+t*.021).b*.8; }
        #else
        { vec2 a=P-o0,b=P-o1+7.3; vec2 A=nm(a/7.5+vec2(t*.035,t*.021))+nm(a.yx/3.1+vec2(-t*.05,t*.043)).yx*.7, B=nm(b/7.5+vec2(t*.035,t*.021))+nm(b.yx/3.1+vec2(-t*.05,t*.043)).yx*.7; n=mix(A,B,wt);
          vec4 r=mix(texture2D(tR,a/11.+t*.008),texture2D(tR,b/11.+t*.008),wt); rough=r.r; foamT=mix(r.g,mix(texture2D(tR,a/3.9+.31).g,texture2D(tR,b/3.9+.31).g,wt),.62); cau=min(texture2D(tR,a/6.+t*.021).b,texture2D(tR,a/5.1-t*.017).b*1.2+.1); }
        #endif
        n+=nm(P/38.+vec2(t*.009,-t*.007))*1.1; float gust=texture2D(uNoise,P*.0021+t*.0012).r; n*=uChop*(.42+.95*gust)*mix(1.,.42,smoothstep(30.,700.,dist));
        if(uRain>0.) n+=(nm(P*.9+vec2(t*1.9,t*2.7))+nm(P*1.3-vec2(t*2.3,t*1.7)))*.22*uRain*smoothstep(90.,5.,dist);
        float sk=smoothstep(.1,3.,-F.r)*smoothstep(1400.,250.,dist); vec2 slope=swell(P,t).yz*sk-n*.17;
        vec2 wu=(P-uWakeC)/${WAKE_SIZE}.+.5; float wf=0.;
        if(wu.x>0.&&wu.x<1.&&wu.y>0.&&wu.y<1.){ vec2 e=vec2(1./512.,0.); slope+=vec2(texture2D(tWake,wu+e.xy).r-texture2D(tWake,wu-e.xy).r,texture2D(tWake,wu+e.yx).r-texture2D(tWake,wu-e.yx).r)*1.15; wf=texture2D(tWake,wu).b; }
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y)); float nv=max(dot(N,V),.02);
        float sh=min(sunShadowSoft(vW+vec3(0.,.05,0.),3.2,ign(gl_FragCoord.xy)),F.a); vec2 can=canopyAt(vec3(P.x,0.,P.y),uShadowMat); sh*=1.-can.y;
        // refraction: bed colour seen through absorbing water, with caustics
        vec2 rp=P-V.xz/max(V.y,.25)*depth*.45-n*min(depth,2.)*.35; float bd=max(0.,vW.y-texture2D(uFieldTex,(rp-uFieldBox.xy)*uFieldBox.zw).r), path=bd*(1.+.42/max(V.y,.25));
        vec3 bed=uBed*(.55+.7*texture2D(uNoise,rp*.06).r)*(.72+.45*texture2D(uNoise,rp*.7).g), light=uSunCol*max(uSunDir.y,.12)*sh*.32+uAmb*.6;
        bed*=light+uSunCol*sh*cau*.55*smoothstep(7.,.5,bd)*smoothstep(.0,.4,bd); vec3 tr=exp(-uAbs*path), body=mix(uDeep,uScat,.32+.42*gust)*(light*.62);
        // light through the back of a crest
        float sss=pow(max(dot(-V,uSunDir),0.)*.6+.4,3.)*max(0.,vH*1.1+.25+dot(slope,uSunDir.xz)); body+=uScat*uSunCol*sss*sh*.16;
        vec3 col=mix(body,bed,tr);
        float r=clamp(uRough*(.45+1.25*rough)+smoothstep(60.,900.,dist)*.12+wf*.25,.03,.6), fr=.02+.98*pow(1.-nv,5.); fr*=mix(1.,.72,smoothstep(.1,.4,r));
        // planar reflection, bent by the normal and blurred by roughness
        vec2 ruv=vR.xy/vR.w; ruv+=vec2(N.x*.20,-abs(N.z)*.10-N.x*.03)*mix(.9,.32,smoothstep(10.,300.,dist)); ruv=clamp(ruv,.002,.998);
        vec3 ref=min(texture2D(tRef,ruv,clamp(log2(1.+r*34.),0.,5.)-.6).rgb,vec3(14.)); col=mix(col,ref,fr);
        // GGX sun glitter
        vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.),a2=pow(max(r,.055),4.),D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)),nl=max(dot(N,uSunDir),0.),fh=.02+.98*pow(1.-max(dot(V,H),0.),5.);
        col+=uSunCol*min(D*fh*nl*.25/max(nv,.12),26.)*sh;
        // foam: shore wash, crests, rapids and wake
        float shore=smoothstep(.62,.02,depth+(gust-.5)*.5+.14*sin(t*1.1+P.x*.12+P.y*.09)), crest=uCrest*smoothstep(.55,1.5,vH-n.x*.5), fast=smoothstep(1.2,3.4,length(fl))*smoothstep(.55,.95,gust+rough*.35)*.45;
        float spl=0.; for(int i=0;i<4;i++){ vec4 q=uFalls[i]; if(q.w>0.){ float l=length(P-q.xy)/q.z; spl=max(spl,smoothstep(1.7,.35,l+.18*sin(l*9.-t*5.)+(rough-.5)*.5)); } }
        float fa=clamp(shore*.62+crest*.9+fast+wf*1.1+spl*1.15,0.,1.25), foam=smoothstep(1.02-fa,1.42-fa*.9,foamT+.22*rough+.12)*step(.012,fa); foam=clamp(foam+smoothstep(.8,1.3,wf)*.4,0.,.92);
        vec3 fc=vec3(.86,.91,.93)*(uSunCol*(.09+.26*nl)*sh+uAmb*.72); fc+=uGlow*vec3(.05,.9,.55)*wf*.9; col=mix(col,fc,foam); col+=uGlow*vec3(.02,.55,.42)*smoothstep(.05,.8,wf)*foamT*1.2;
        if(uLava>0.) col+=vec3(1.,.22,.04)*uLava*shore*smoothstep(.4,.7,texture2D(uNoise,P*.004+.3).r)*.55;
        col=mix(col,uFogC,1.-exp(-uFogD*uFogD*dist*dist)); gl_FragColor=vec4(col,1.); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  setMap(m) {
    this.swell = new Swell(m); const u = this.u, w = m.water; u.uW.value = this.swell.dir; u.uA.value = this.swell.amp; u.uDeep.value.set(w.deep); u.uScat.value.set(w.scatter); u.uBed.value.set(w.bed); u.uAbs.value.fromArray(w.absorb);
    u.uChop.value = w.chop; u.uRough.value = w.rough; u.uFlow.value = w.flow; u.uCrest.value = w.crest || 0; u.uGlow.value = w.glow || 0; u.uLava.value = m.ground.lava || 0; u.uRain.value = m.weather === 'rain' ? 1 : 0;
    u.uFogC.value.set(m.sky.horizon).multiplyScalar(0.96); u.uFogD.value = m.fog; this.wake.clear();
  }
  setReflection(size, aspect) { const w = Math.round(size), h = Math.round(size / Math.max(1, aspect)); if (w !== this.rt.width || h !== this.rt.height) this.rt.setSize(w, h); }
  // Render the world mirrored in the water plane.
  renderReflection(scene, cam) {
    const v = this.vcam, n = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), rot = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(p); v.position.set(p.x, -p.y, p.z); v.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); v.lookAt(look.x, -look.y, look.z);
    v.far = cam.far; v.near = cam.near; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); v.matrixWorldInverse.copy(v.matrixWorld).invert();
    this.texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // oblique near plane clips everything under the surface
    const pl = this.plane.setFromNormalAndCoplanarPoint(n, new THREE.Vector3(0, -0.12, 0)).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements, q = new THREE.Vector4();
    q.x = (Math.sign(c.x) + e[8]) / e[0]; q.y = (Math.sign(c.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14]; c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert(); v.layers.mask = 1 | 4; // layer 2: light trees, for the mirror only
    const old = this.r.getRenderTarget(); this.mesh.visible = false; this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(scene, v); this.mesh.visible = true; this.r.setRenderTarget(old);
  }
  update(dt, cam, focus, boats, steps) { this.u.uCenter.value.set(cam.position.x, cam.position.z); this.u.uEye.value.copy(cam.position); this.wake.update(dt, focus.x, focus.z, boats, steps); this.u.tWake.value = this.wake.a.texture; }
}
