// Owns the renderer and draws one frame: shadows, mirrored scene, water, particles, post.
import * as THREE from 'three';
import { initTextures } from 'game/textures.js';
import { U, installSoftShadows } from 'game/shared.js';
import { Sky } from 'game/sky.js';
import { Water } from 'game/water.js';
import { World } from 'game/world.js';
import { Spray, Weather } from 'game/effects.js';
import { Post } from 'game/post.js';

export const QUALITY = {
  // px: pixels per CSS pixel, max: most pixels drawn (millions). lod: metres at which trees switch to the light version
  low: { label: 'Low', px: 0.75, max: 0.8, msaa: 0, shadow: 1024, extent: 60, reflect: 384, wake: 256, rings: 90, spokes: 120, grid: 230, density: 0.4, ao: 6, vol: 6, mb: 5, spray: 900, sprayK: 0.4, weather: 0.4, lod: 40, lite: true },
  medium: { label: 'Medium', px: 1, max: 1.5, msaa: 2, shadow: 1536, extent: 74, reflect: 512, wake: 256, rings: 110, spokes: 150, grid: 280, density: 0.65, ao: 7, vol: 9, mb: 6, spray: 1600, sprayK: 0.65, weather: 0.7, lod: 110, lite: true },
  high: { label: 'High', px: 1.1, max: 2.6, msaa: 4, shadow: 2048, extent: 86, reflect: 768, wake: 384, rings: 140, spokes: 200, grid: 360, density: 0.95, ao: 10, vol: 13, mb: 8, spray: 3000, sprayK: 0.9, weather: 1, lod: 200 },
  ultra: { label: 'Ultra', px: 1.6, max: 6, msaa: 4, shadow: 4096, extent: 110, reflect: 1536, wake: 512, rings: 190, spokes: 280, grid: 430, density: 1.25, ao: 18, vol: 24, mb: 12, spray: 5000, sprayK: 1.3, weather: 1.2, lod: 420 },
};

export class Engine {
  constructor(canvas, quality) {
    this.canvas = canvas; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    if (!r.capabilities.isWebGL2) throw new Error('WebGL 2 is not available'); r.getContext().getExtension('EXT_color_buffer_float'); installSoftShadows({ low: 5, medium: 7, high: 9, ultra: 12 }[quality]); initTextures(Math.min(r.capabilities.getMaxAnisotropy(), { low: 2, medium: 4, high: 8, ultra: 16 }[quality]));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.25, 6500); this.cam.layers.enable(1); this.sky = new Sky(r); this.time = 0; this.simTime = 0; this.dyn = 1; this.ft = 16; this.samples = []; this.saving = 0; this.capped = true; this.frame = 0; this.focus = new THREE.Vector3(); this.flash = 0; this.nextFlash = 5; this.setQuality(quality);
  }
  setQuality(name) {
    const q = this.q = QUALITY[name] || QUALITY.medium; this.qName = name; if (this.water) { this.water.mesh.removeFromParent(); this.water.rt.dispose(); this.water.mesh.geometry.dispose(); this.water.mat.dispose(); this.spray.mesh.removeFromParent(); for (const t of this.post.all || []) t.dispose(); }
    this.sky.setShadow(q.shadow, q.extent); this.water = new Water(this.r, q); this.spray = new Spray(q.spray); this.post = new Post(this.r, q); this.scene.add(this.water.mesh, this.spray.mesh); this.setSave(0); this.resize(true); if (this.map) { this.water.setMap(this.map); this.post.grade(this.map.grade, this.map.mist); if (this.world) this.world.swell = this.water.swell; }
  }
  resize(force) {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, px = this.q.px * Math.min(1.15, Math.max(1, (devicePixelRatio || 1) / 1.6)) * this.dyn; let W = Math.max(2, Math.round(w * px)), H = Math.max(2, Math.round(h * px)); { const f = Math.sqrt(this.q.max * 1e6 * this.dyn * this.dyn / (W * H)); if (f < 1) { W = Math.round(W * f); H = Math.round(H * f); } } if (!force && W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.r.setSize(W, H, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post.size(W, H); this.water.setReflection(this.q.reflect, w / h);
  }
  async load(map, progress) {
    if (this.world) this.world.dispose(); if (this.weather) { this.weather.dispose(); this.weather = null; } this.map = map; this.sky.apply(this.scene, map); progress(0.05, 'Mixing the sky'); await new Promise((r) => setTimeout(r));
    const w = this.world = new World(map); await w.build(this.q, progress); this.scene.add(w.group); this.water.setMap(map); w.swell = this.water.swell; w.flow = map.water.flow; this.post.grade(map.grade, map.mist); this.spray.reset(); if (map.weather) { this.weather = new Weather(map.weather, this.q.weather); this.scene.add(this.weather.mesh); }
    U.uWind.value.set(map.weather === 'rain' ? 2.6 : 0.8, map.weather === 'rain' ? 1.7 : 0.6); progress(0.95, 'Warming up the engines'); await new Promise((r) => setTimeout(r)); return w;
  }
  // boats: list for the wake solver, focus: world position the shadows and wake follow
  render(dt, boats, focus, fx, fz, steps) {
    U.uTime.value = this.time; this.frame++; const r = this.r, cam = this.cam; r.info.reset(); this.focus.set(focus.x, focus.y || 0, focus.z);
    if (this.map.weather === 'rain') { this.nextFlash -= dt; if (this.nextFlash <= 0) { this.nextFlash = 5 + Math.random() * 11; this.flash = 1; this.onThunder?.(); } this.flash = Math.max(0, this.flash - dt * 2.6); const f = this.flash * (0.55 + 0.45 * Math.sin(this.time * 60)); this.sky.uniforms.uFlash.value = f; this.sky.sun.intensity = this.sky.baseSun * (1 + f * 2.4); this.scene.environmentIntensity = this.map.sky.env * (1 + f * 1.6); }
    if (this.world.vents) for (const p of this.world.vents) this.spray.smoke(p, dt);
    cam.updateMatrixWorld(); this.sky.follow(focus, fx, fz); this.spray.update(dt); this.weather?.update(cam.position); this.world.updatePickups(dt, this.time, this.world.swell, cam.position); this.water.update(dt, cam, focus, boats, steps); this.world.lod(cam.position, this.q.lod);
    if (this.saving < 4 || this.frame % 2 === 0) { r.shadowMap.needsUpdate = false; this.water.renderReflection(this.scene, cam); }
    r.shadowMap.needsUpdate = true; this.sky.syncShadowUniforms(); if (!U.uShadowMap.value) { this.sky.sun.shadow.updateMatrices(this.sky.sun); } this.post.render(this.scene, cam, this.focus, dt); this.sky.syncShadowUniforms();
  }
  // Draws everything once behind the loading screen, so shaders and buffers are ready and nothing hitches when it first comes into view.
  warm(boats) {
    const all = []; this.scene.traverse((o) => { if (o.isMesh) { all.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; o.visible = true; } }); const f = boats?.[0]?.mesh.position || new THREE.Vector3(), n = this.spray.g.instanceCount; this.spray.g.instanceCount = 1;
    this.world.lod(f, 1e9); this.render(1 / 60, boats || [], f, 0, 1, 1); this.world.lod(f, 0); this.render(1 / 60, boats || [], f, 0, 1, 1); this.r.getContext().finish(); for (const [o, c, v] of all) { o.frustumCulled = c; o.visible = v; } this.spray.g.instanceCount = n; this.post.first = true; this.samples = []; this.settle = 60;
  }
  // Saving levels, used one at a time when the computer can't keep up. It only ever steps down, so the picture never jumps back and forth.
  setSave(k) { this.saving = k; this.dyn = [1, 0.85, 0.72, 0.72, 0.6, 0.5][k]; if (this.post) this.post.lite = k >= 3; this.samples = []; this.settle = 45; }
  adapt(ms, target) {
    this.ft += (ms - this.ft) * 0.05; if (ms > 250 || this.auto === false) return; if (this.settle > 0) { this.settle--; return; } this.samples.push(ms); if (this.samples.length < 100) return;
    const s = this.samples.sort((a, b) => a - b), slow = Math.max(target, 16.7) * 1.18, late = s.filter((v) => v > slow).length; this.samples = []; if (late > 30 && this.saving < 5) { this.setSave(this.saving + (s[50] > 34 ? 2 : 1) > 5 ? 5 : this.saving + (s[50] > 34 ? 2 : 1)); this.resize(); this.onSave?.(this.saving); }
  }
}
