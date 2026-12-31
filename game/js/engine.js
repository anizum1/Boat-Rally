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
  low: { label: 'Low', px: 0.75, msaa: 0, shadow: 1024, extent: 65, reflect: 384, every: 2, wake: 256, rings: 90, spokes: 120, grid: 230, density: 0.4, ao: 6, vol: 8, mb: 5, spray: 900, sprayK: 0.4, weather: 0.4 },
  medium: { label: 'Medium', px: 1, msaa: 2, shadow: 1536, extent: 78, reflect: 640, every: 1, wake: 384, rings: 120, spokes: 170, grid: 310, density: 0.7, ao: 9, vol: 12, mb: 7, spray: 2000, sprayK: 0.75, weather: 0.75 },
  high: { label: 'High', px: 1.25, msaa: 4, shadow: 2048, extent: 90, reflect: 1024, every: 1, wake: 512, rings: 150, spokes: 220, grid: 390, density: 1, ao: 12, vol: 16, mb: 9, spray: 3600, sprayK: 1, weather: 1 },
  ultra: { label: 'Ultra', px: 1.75, msaa: 4, shadow: 4096, extent: 110, reflect: 1536, every: 1, wake: 512, rings: 190, spokes: 280, grid: 430, density: 1.25, ao: 18, vol: 24, mb: 12, spray: 5000, sprayK: 1.3, weather: 1.2 },
};

export class Engine {
  constructor(canvas, quality) {
    this.canvas = canvas; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    if (!r.capabilities.isWebGL2) throw new Error('WebGL 2 is not available'); r.getContext().getExtension('EXT_color_buffer_float'); installSoftShadows(); initTextures(r.capabilities.getMaxAnisotropy());
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.25, 6500); this.cam.layers.enable(1); this.sky = new Sky(r); this.time = 0; this.dyn = 1; this.ft = 16; this.frame = 0; this.focus = new THREE.Vector3(); this.flash = 0; this.nextFlash = 5; this.setQuality(quality);
  }
  setQuality(name) {
    const q = this.q = QUALITY[name] || QUALITY.medium; this.qName = name; if (this.water) { this.water.mesh.removeFromParent(); this.water.rt.dispose(); this.water.mesh.geometry.dispose(); this.water.mat.dispose(); this.spray.mesh.removeFromParent(); for (const t of this.post.all || []) t.dispose(); }
    this.sky.setShadow(q.shadow, q.extent); this.water = new Water(this.r, q); this.spray = new Spray(q.spray); this.post = new Post(this.r, q); this.scene.add(this.water.mesh, this.spray.mesh); this.dyn = 1; this.resize(true); if (this.map) { this.water.setMap(this.map); this.post.grade(this.map.grade, this.map.mist); if (this.world) this.world.swell = this.water.swell; }
  }
  resize(force) {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, px = Math.min(devicePixelRatio || 1, 2) >= 1 ? this.q.px * Math.min(1.15, Math.max(1, (devicePixelRatio || 1) / 1.6)) * this.dyn : this.q.px * this.dyn, W = Math.max(2, Math.round(w * px)), H = Math.max(2, Math.round(h * px)); if (!force && W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.r.setSize(W, H, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post.size(W, H); this.water.setReflection(this.q.reflect, w / h);
  }
  async load(map, progress) {
    if (this.world) this.world.dispose(); if (this.weather) { this.weather.dispose(); this.weather = null; } this.map = map; this.sky.apply(this.scene, map); progress(0.05, 'Mixing the sky'); await new Promise((r) => setTimeout(r));
    const w = this.world = new World(map); await w.build(this.q, progress); this.scene.add(w.group); this.water.setMap(map); w.swell = this.water.swell; w.flow = map.water.flow; this.post.grade(map.grade, map.mist); this.spray.reset(); if (map.weather) { this.weather = new Weather(map.weather, this.q.weather); this.scene.add(this.weather.mesh); }
    U.uWind.value.set(map.weather === 'rain' ? 2.6 : 0.8, map.weather === 'rain' ? 1.7 : 0.6); progress(0.95, 'Warming up the engines'); await new Promise((r) => setTimeout(r)); return w;
  }
  // boats: list for the wake solver, focus: world position the shadows and wake follow
  render(dt, boats, focus, fx, fz) {
    this.time += dt; U.uTime.value = this.time; this.frame++; const r = this.r, cam = this.cam; r.info.reset(); this.focus.set(focus.x, focus.y || 0, focus.z);
    if (this.map.weather === 'rain') { this.nextFlash -= dt; if (this.nextFlash <= 0) { this.nextFlash = 5 + Math.random() * 11; this.flash = 1; this.onThunder?.(); } this.flash = Math.max(0, this.flash - dt * 2.6); const f = this.flash * (0.55 + 0.45 * Math.sin(this.time * 60)); this.sky.uniforms.uFlash.value = f; this.sky.sun.intensity = this.sky.baseSun * (1 + f * 2.4); this.scene.environmentIntensity = this.map.sky.env * (1 + f * 1.6); }
    if (this.world.vents) for (const p of this.world.vents) this.spray.smoke(p, dt);
    cam.updateMatrixWorld(); this.sky.follow(focus, fx, fz); this.spray.update(dt); this.weather?.update(cam.position); this.world.updatePickups(dt, this.time, this.world.swell, cam.position); this.water.update(dt, cam, focus, boats);
    if (this.frame % this.q.every === 0 || this.frame < 3) { r.shadowMap.needsUpdate = false; this.water.renderReflection(this.scene, cam); }
    r.shadowMap.needsUpdate = true; this.sky.syncShadowUniforms(); if (!U.uShadowMap.value) { this.sky.sun.shadow.updateMatrices(this.sky.sun); } this.post.render(this.scene, cam, this.focus, dt); this.sky.syncShadowUniforms();
  }
  // Trades resolution for speed when frames run long
  adapt(ms) { if (ms > 200) return; this.ft += (ms - this.ft) * 0.04; if (this.auto === false || this.frame % 45) return; const d = this.dyn; if (this.ft > 21.5) this.dyn = Math.max(0.5, this.dyn - 0.08); else if (this.ft < 14.5) this.dyn = Math.min(1, this.dyn + 0.04); if (d !== this.dyn) this.resize(); }
}
