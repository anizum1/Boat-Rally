// Procedural HDR sky: sun, clouds, stars, moon and aurora in floating point, also captured as the scene's HDRI environment light.
import * as THREE from 'three';
import { TEX } from 'game/textures.js';
import { U } from 'game/shared.js';

const C = (h) => new THREE.Color(h);
export class Sky {
  constructor(renderer) {
    this.renderer = renderer; this.pmrem = new THREE.PMREMGenerator(renderer);
    this.uniforms = {
      uNoise: { value: TEX.noise }, uTime: U.uTime, uSunDir: U.uSunDir, uZen: { value: C('#000') }, uHor: { value: C('#000') }, uSC: { value: C('#fff') }, uSunI: { value: 1 }, uDisk: { value: 1 },
      uCloud: { value: 0 }, uCC: { value: C('#fff') }, uCD: { value: C('#fff') }, uStars: { value: 0 }, uAur: { value: 0 }, uMoon: { value: 0 }, uFlash: { value: 0 },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position*100., 1.); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
      varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uSunDir,uZen,uHor,uSC,uCC,uCD; uniform float uTime,uSunI,uDisk,uCloud,uStars,uAur,uMoon,uFlash;
      float N(vec2 p){ return texture2D(uNoise,p).r; }
      float clouds(vec2 p){ float w = N(p*.31+uTime*.0006); vec2 q = p + (w-.5)*.35; return N(q*.5+uTime*.0011)*.62 + N(q*1.7-uTime*.0017)*.26 + N(q*5.1)*.12; }
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec3 d = normalize(vD); float y = d.y, mu = max(dot(d,uSunDir),0.);
        vec3 c = mix(uHor, uZen, pow(clamp(y,0.,1.), .46)); c = mix(c, uHor*.55, smoothstep(0.,-.35,y));
        // forward scattering glow
        c += uSC*(pow(mu,6.)*.13 + pow(mu,48.)*.28 + pow(mu,420.)*1.1)*mix(1.,.25,uMoon);
        c += uHor*uSC*exp(-abs(y)*9.)*.14;
        if (uStars > 0. && y > 0.) {
          vec2 sp = d.xz/(1.+y)*170., id = floor(sp), f = fract(sp)-.5; float s = h21(id); vec2 o = vec2(h21(id+7.),h21(id+3.))-.5;
          float b = smoothstep(.17,0.,length(f-o*.6))*step(.86,s);
          c += b*uStars*(.35+3.5*pow(h21(id+11.),6.))*(.7+.3*sin(uTime*2.+s*90.))*mix(vec3(1.,.86,.72),vec3(.72,.84,1.),h21(id+5.))*smoothstep(0.,.25,y);
          c += uStars*vec3(.05,.055,.09)*pow(N(d.xz/(1.+y)*.6+.2),3.)*2.;
        }
        if (uAur > 0. && y > .02) {
          vec2 p = d.xz/(y+.22);
          for (int i=0;i<3;i++) { float fi = float(i), b = N(vec2(p.x*.10+fi*.31+uTime*.0016, p.y*.055+fi*.17)), band = pow(1.-abs(b*2.-1.), 9.), ray = .5+.5*N(vec2(p.x*1.3+fi, uTime*.004));
            c += uAur*band*ray*mix(vec3(.10,1.,.52),vec3(.46,.25,1.), clamp(y*1.3+fi*.17,0.,1.))*smoothstep(.02,.24,y)*smoothstep(1.05,.35,y)*.8; }
        }
        // sun or moon disc
        float ang = acos(clamp(dot(d,uSunDir),-1.,1.));
        if (uMoon > .5) { float m = smoothstep(.034,.031,ang); vec3 rt = normalize(cross(vec3(0,1,0),uSunDir)), up = cross(uSunDir,rt); vec2 mp = vec2(dot(d,rt),dot(d,up)); c = mix(c, uSC*(1.5+1.9*N(mp*4.+.3)), m*uDisk); c += uSC*.45*exp(-ang*9.); }
        else c += uSC*uSunI*uDisk*(smoothstep(.024,.017,ang)*22. + exp(-ang*26.)*.6);
        if (y > .004) {
          vec2 p = d.xz/(y+.09)*.16; float n = clouds(p), cov = 1.-uCloud, a = smoothstep(cov*.72+.12, cov*.72+.40, n)*smoothstep(.0,.13,y);
          float n2 = clouds(p + uSunDir.xz*.045/(uSunDir.y+.3)), lit = clamp(.52+(n-n2)*3.4,0.,1.);
          vec3 cc = mix(uCD, uCC*1.12, lit) + uSC*pow(mu,9.)*(1.-a)*.9; cc = mix(uHor, cc, smoothstep(.0,.3,y)); c = mix(c, cc + uFlash*vec3(1.3,1.5,2.), a*.93);
        }
        c += uFlash*vec3(.35,.42,.6)*exp(-max(y,0.)*2.);
        gl_FragColor = vec4(max(c,0.), 1.);
      }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true;
    const s = this.sun.shadow; s.camera.near = 10; s.camera.far = 760; s.bias = -0.0006; s.normalBias = 0.12; s.radius = 1; this.setShadow(2048, 85);
    this.envScene = new THREE.Scene();
  }
  setShadow(size, extent) {
    const s = this.sun.shadow; if (s.mapSize.x !== size) { s.mapSize.set(size, size); if (s.map) { s.map.dispose(); s.map = null; } }
    this.extent = extent; const c = s.camera; c.left = c.bottom = -extent; c.right = c.top = extent; c.updateProjectionMatrix(); U.uShadowTexel.value = 1 / size;
  }
  apply(scene, m) {
    const s = m.sky, u = this.uniforms, az = s.sun[0] * Math.PI / 180, el = s.sun[1] * Math.PI / 180;
    U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    u.uZen.value.set(s.zenith); u.uHor.value.set(s.horizon); u.uSC.value.set(s.sunCol); u.uSunI.value = s.sunI / 4; u.uCloud.value = s.clouds; u.uCC.value.set(s.cloudCol); u.uCD.value.set(s.cloudDark);
    u.uStars.value = s.stars || 0; u.uAur.value = s.aurora || 0; u.uMoon.value = s.moon || 0; u.uFlash.value = 0;
    this.sun.color.set(s.sunCol); this.sun.intensity = s.sunI; U.uSunCol.value.set(s.sunCol).multiplyScalar(s.sunI);
    // Capture the HDR sky (disc removed so it is not counted twice) as image-based light.
    this.envScene.add(this.mesh); u.uDisk.value = 0; if (this.env) this.env.dispose();
    this.env = this.pmrem.fromScene(this.envScene, 0.01, 0.1, 200); u.uDisk.value = 1;
    scene.environment = this.env.texture; scene.environmentIntensity = s.env; scene.add(this.mesh, this.sun, this.sun.target);
    scene.fog = new THREE.FogExp2(new THREE.Color(s.horizon).multiplyScalar(0.96), m.fog);
    U.uAmb.value.copy(u.uZen.value).lerp(u.uHor.value, 0.45).multiplyScalar(s.env); this.baseSun = s.sunI;
  }
  // Keep the shadow box around the player, snapped to whole texels so shadow edges do not crawl.
  follow(p, fx, fz) {
    const d = U.uSunDir.value, l = this.sun, t = l.target.position, k = this.extent * 0.5; t.set(p.x + fx * k, 0, p.z + fz * k);
    const step = this.extent * 2 / l.shadow.mapSize.x, r = new THREE.Vector3(0, 1, 0).cross(d).normalize(), up = new THREE.Vector3().crossVectors(d, r);
    const a = t.dot(r), b = t.dot(up); t.addScaledVector(r, Math.round(a / step) * step - a).addScaledVector(up, Math.round(b / step) * step - b);
    l.position.copy(t).addScaledVector(d, 380); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }
  syncShadowUniforms() { const s = this.sun.shadow; if (s.map) { U.uShadowMap.value = s.map.texture; U.uShadowMat.value.copy(s.matrix); } }
}
