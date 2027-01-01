// Ties everything together: screens, races, rewards and the frame loop.
import * as THREE from 'three';
import { Engine } from 'game/engine.js';
import { MAPS, MARINA } from 'game/maps.js';
import { CAMPAIGN, SHARE, BONUS } from 'game/story.js';
import { Race } from 'game/race.js';
import { Boat } from 'game/boat.js';
import { statsOf } from 'game/parts.js';
import { Save } from 'game/save.js';
import { Input } from 'game/input.js';
import { Sound } from 'game/audio.js';
import { UI, $, clock } from 'game/ui.js';
import { clamp, damp } from 'game/noise.js';

const STEP = 1 / 60;
// Picks a starting graphics level from the graphics card's name.
function gpuLevel(touch) {
  let n = ''; try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); n = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* the engine reports missing WebGL itself */ }
  const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(n), strong = /rtx|rx \d{4}|(gtx|geforce)[^0-9]*(1[06-9]|[2-5]0)\d\d|apple m\d+ (pro|max|ultra)|arc.{0,6} [ab]\d{3}/i.test(n), weak = /hd graphics|uhd graphics|mali|adreno|powervr|gt \d{3}\b|mx\d{3}/i.test(n); return { name: n.replace(/^ANGLE \((.*)\)$/, '$1').replace(/(direct3d|opengl|vulkan|metal).*$/i, '').replace(/^[^,]*, /, '').replace(/\(0x[0-9a-f]+\)|[, ]+$/gi, '').trim(), soft, level: soft || touch || weak ? 'low' : strong ? 'high' : 'medium' };
}

class App {
  constructor() {
    this.save = new Save(); this.sound = new Sound(); this.input = new Input(); this.v3 = new THREE.Vector3(); this.mode = 'menu'; this.paused = false; this.orbit = { a: 2.45, h: 2.5, d: 9.4, drag: 0 }; const mm = (q) => matchMedia(q).matches; this.touch = mm('(pointer: coarse)'); this.rm = mm('(prefers-reduced-motion: reduce)');
    const s = this.save.d.set, forced = location.hash.match(/^#q-(low|medium|high|ultra)$/); this.gpu = gpuLevel(this.touch); this.eng = new Engine($('#view'), forced ? forced[1] : s.quality || this.gpu.level); this.eng.setSave(forced ? 0 : Math.max(0, (s.save || 0) - 1)); this.eng.onSave = (k) => { this.save.d.set.save = k; this.save.local(); }; this.eng.onThunder = () => this.mode === 'race' && this.sound.thunder(); this.ui = new UI(this); this.input.press = (c) => this.key(c); this.input.buildTouch($('#touch')); this.applySettings();
    for (const e of ['pointerup', 'keydown', 'click']) addEventListener(e, () => this.sound.unlock()); addEventListener('resize', () => this.eng.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'race' && !this.paused && this.race?.state !== 'done') this.pause(); this.sound.ctx?.suspend(); } else this.sound.ctx?.resume(); }); addEventListener('contextmenu', (e) => e.preventDefault());
    const v = $('#ui'); let px = null; addEventListener('pointerdown', (e) => { if (this.mode === 'menu' && !e.target.closest('.panel,button,.box,.sheet')) px = e.clientX; if (e.pointerType === 'touch') this.setTouch(true); }); addEventListener('pointermove', (e) => { if (px !== null) { this.orbit.a -= (e.clientX - px) * 0.008; px = e.clientX; this.orbit.drag = 2.5; } }); addEventListener('pointerup', () => { px = null; }); void v;
    $('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.toast('The graphics driver stopped. Reload the page and pick a lower graphics setting.'); });
  }
  setTouch(on) { this.input.touch = on; $('#touch').hidden = !(on && this.mode === 'race' && !this.paused); }
  applySettings() { const s = this.save.d.set; this.sound.setVol(s.sfx, s.music); this.sound.funny = s.funny !== false; if (s.quality && s.quality !== this.eng.qName) { this.eng.setQuality(s.quality); s.save = 0; } this.eng.capped = s.cap !== false; this.eng.post.mbOn = s.blur && !this.rm; if (this.race) this.race.o.reduced = this.rm || !s.shake; }
  progress(f, t) { $('#loadBar').style.width = `${clamp(f) * 100}%`; if (t) $('#loadText').textContent = t; }
  async loading(map, name) { this.busy = true; $('#loadMap').textContent = name; this.progress(0.02, 'Getting ready'); $('#load').classList.remove('off'); await new Promise((r) => setTimeout(r, 60)); this.clearRace(); if (this.show) { this.show.mesh.userData.dispose(); this.show = null; } await this.eng.load(map, (f, t) => this.progress(f, t)); }
  loaded() { this.eng.warm(this.race?.boats); this.progress(1, 'Go'); this.acc = 0; this.last = performance.now(); this.busy = false; setTimeout(() => $('#load').classList.add('off'), 120); }
  clearRace() { if (this.race) { this.race.dispose(); this.race = null; } this.ui.hudEnd(); $('#touch').hidden = true; }

  async menu(screen) { if (this.busy) return; this.paused = false; this.ui.clear(); if (this.eng.map !== MARINA || !this.eng.world) { await this.loading(MARINA, 'Home cove'); this.loaded(); } this.mode = 'menu'; this.showBoat(this.save.build); this.ui[screen || 'home'](); }
  showBoat(b) { if (this.mode !== 'menu' || !this.eng.world) return; const k = JSON.stringify(b); if (this.show && this.showKey === k) return; if (this.show) this.show.mesh.userData.dispose(); this.showKey = k; this.show = new Boat(b, { player: true }); Object.assign(this.show, { x: 64, z: -18, heading: 1.75 }); this.eng.scene.add(this.show.mesh); }

  campaign(i) { const c = CAMPAIGN[i], go = () => this.startRace({ mapId: c.map, idx: i }); if (this.save.d.told[i]) return go(); this.save.d.told[i] = 1; this.save.write(); this.ui.story(c.before, go); }
  quickRace(q) { this.startRace({ mapId: q.map, count: q.count, laps: q.laps }); }
  async startRace(o) {
    if (this.busy) return; this.last0 = o; const m = MAPS.find((x) => x.id === o.mapId), again = this.eng.map === m && this.eng.world, s = this.save.d.set; this.ui.clear(); this.paused = false; if (again) { this.clearRace(); this.eng.spray.reset(); this.eng.water.wake.clear(); } else await this.loading(m, m.name);
    const st = statsOf(this.save.build), base = (st.speed + st.accel) / 2; this.race = new Race(this.eng, { build: this.save.build, map: m, laps: m.kind === 'loop' ? o.laps || m.laps : 1, count: o.count || m.boats, tier: o.idx != null ? o.idx / 11 : clamp((base - 38) / 60), base: o.idx != null ? null : base, ease: o.idx != null ? Math.min(8, (this.save.d.fails[o.idx] || 0) * 2) : 0, diff: s.diff, reduced: this.rm || !s.shake, camMode: s.cam, seed: Date.now() & 65535, onEvent: (t, d) => this.event(t, d) });
    this.mode = 'race'; this.ui.hudStart(this.race); this.setTouch(this.input.touch || this.touch); if (!again) this.loaded(); this.eng.nextFlash = 6; $('#view').focus({ preventScroll: true }); this.introT = again ? 0.7 : 3.6;
  }
  event(t, d) {
    const u = this.ui; if (t === 'count') { u.pop('#hCount', d || 'Go'); this.sound.beep(!d); } if (t === 'toast') u.pop('#hToast', `${d[0]}<small>${d[1]}</small>`); if (t === 'coin') this.sound.coin(); if (t === 'nitro') { this.sound.nitro(); u.pop('#hToast', 'Nitro<small>+40%</small>'); } if (t === 'lap') u.pop('#hToast', d === this.race.o.laps ? 'Final lap<small>Everything you have</small>' : `Lap ${d}<small>${clock(this.race.lapTimes.at(-1))}</small>`); if (t === 'finish') { u.pop('#hToast', d === 1 ? 'You win<small>Take a bow</small>' : 'Finished'); this.sound.win(); this.resT = 3.6; }
  }
  finish() {
    const R = this.race, S = this.save.d, o = this.last0, table = R.settle(), pos = table.findIndex((b) => b.me) + 1, camp = o.idx != null, c = camp ? CAMPAIGN[o.idx] : CAMPAIGN.find((x) => x.map === o.mapId), first = camp && !S.results[o.idx], pass = !camp || pos <= c.goal, prize = Math.round(c.purse * SHARE[pos - 1] * (camp ? 1 : 0.4) / 10) * 10, bonus = first && pass ? Math.round(prize * (BONUS.first - 1)) : 0, coins = R.me.coins * BONUS.coin, style = R.airBonus + R.driftBonus, clean = R.me.hits < 3 ? BONUS.clean : 0, total = prize + bonus + coins + style + clean;
    const pay = [[`Prize for ${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'}`, prize]]; if (bonus) pay.push(['First-clear bonus', bonus]); if (coins) pay.push([`${R.me.coins} coins`, coins]); if (style) pay.push(['Air and drift', style]); if (clean) pay.push(['Clean hull', clean]); S.credits += total; S.races++; if (pos === 1) S.wins++; const tm = R.me.finished, rec = (!camp && o.laps && o.laps !== R.o.map.laps && R.T.closed) ? false : !S.best[o.mapId] || tm < S.best[o.mapId]; if (rec) S.best[o.mapId] = tm; let adv = false; if (camp && !pass) S.fails[o.idx] = (S.fails[o.idx] || 0) + 1; if (camp && pass) { S.fails[o.idx] = 0; S.results[o.idx] = Math.min(S.results[o.idx] || 99, pos); if (o.idx === S.progress) { S.progress++; adv = true; } } this.save.write();
    const note = `${clock(tm)}${rec ? ', your best time here' : ''}. ${camp ? pass ? adv ? o.idx === 11 ? 'The Meridian Cup is yours.' : `Through to ${MAPS.find((m) => m.id === CAMPAIGN[o.idx + 1].map).name}.` : 'Race cleared.' : c.goal === 1 ? 'You need to win this one to take the cup. Rivals ease off a little each time you retry.' : `You need a top ${c.goal} finish to move on. Rivals ease off a little each time you retry.` : ''}`; this.ui.hudEnd(); $('#touch').hidden = true;
    this.ui.results({ pos, table, pay, total, title: pos === 1 ? 'Winner' : pos <= 3 ? 'Podium' : pass ? 'Finished' : 'Not enough', note, next: camp ? pass ? 'Continue' : 'Upgrade boat' : 'Done', onNext: () => { if (!camp) return this.menu('quick'); if (!pass) { this.ui.tab = 'parts'; return this.menu('garage'); } if (adv) this.ui.story(c.after, () => this.menu(o.idx === 11 ? 'home' : 'season')); else this.menu('season'); } }); this.shown = true;
  }
  pause() { if (this.mode !== 'race' || this.paused || this.shown) return; this.paused = true; $('#touch').hidden = true; this.ui.pause(); this.sound.update(null, [], null, false, ''); }
  resume() { this.paused = false; this.ui.clear(); this.last = performance.now(); this.setTouch(this.input.touch); $('#view').focus({ preventScroll: true }); }
  restart() { this.shown = false; this.startRace(this.last0); }
  fullscreen() { const d = document; try { (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen())?.catch?.(() => this.ui.toast('Full screen is not available here.')); } catch { this.ui.toast('Full screen is not available here.'); } }
  key(c) { if (this.mode === 'race' && !this.shown) { if (c === 'Escape' || c === 'KeyP') this.paused ? this.ui.screen === 'pause' && this.resume() : this.pause(); else if (this.paused) return; else if (c === 'KeyC') { this.race.camMode = (this.race.camMode + 1) % 4; this.race.camInit = false; this.save.d.set.cam = this.race.camMode; this.save.local(); } else if (c === 'KeyR' && this.race.state === 'race') { this.race.rescue(this.race.me); this.race.camInit = false; } else if (this.race.cheat(c)) this.sound.thump?.(0.35, 120, 0.25); else if (this.race.state === 'intro' && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(c)) this.introT = 0; } }

  step(dt) {
    const E = this.eng, i = this.input; i.update(dt);
    if (this.mode === 'race' && this.race) {
      const R = this.race; if (this.paused) { return; } if (R.state === 'intro' && (this.introT -= dt) <= 0) R.start(); this.acc = Math.min((this.acc || 0) + dt, 5 * STEP); let n = 0; while (this.acc >= STEP - 1e-6) { this.acc = Math.max(0, this.acc - STEP); R.update(STEP, i); E.simTime += STEP; R.keep(); n++; } const mix = this.acc / STEP; R.blend(mix); E.time = E.simTime - STEP * (1 - mix); if (R.state === 'done' && !this.shown && (this.resT -= dt) <= 0) this.finish(); const b = R.me; E.render(dt, R.boats, b.mesh.position, Math.sin(b.mesh.rotation.y), Math.cos(b.mesh.rotation.y), n); if (!this.shown) this.ui.hudUpdate(R, dt, 1000 / E.ft); this.sound.update(b, R.others ??= R.boats.filter((x) => x !== b), E.cam, R.state !== 'intro', E.map.weather);
    } else if (this.show) {
      const b = this.show, O = this.orbit, g = this.ui.screen === 'garage', t = E.time + dt; this.shown = false; O.drag = Math.max(0, O.drag - dt); if (!O.drag && !this.rm) O.a += dt * (g ? 0.16 : 0.05); b.step(dt, E.world, t); b.x = 64; b.z = -18; b.vx = b.vz = 0; b.sync(E.world); O.d = damp(O.d, g ? 9.2 : 11.5, 3, dt); O.h = damp(O.h, g ? 2.5 : 2.1, 3, dt); O.s = damp(O.s ?? 0, 1, 3, dt); const c = E.cam, w = innerWidth, h = innerHeight, wide = w > 820; const ox = wide ? (g ? 195 : -w * 0.2) : 0, oy = wide ? 0 : g ? h * 0.24 : -h * 0.02; c.position.set(b.x + Math.sin(O.a) * O.d * (wide ? 1 : g ? 2.1 : 1.35), O.h, b.z + Math.cos(O.a) * O.d * (wide ? 1 : g ? 2.1 : 1.35)); c.fov = 42; c.setViewOffset(w, h, ox, oy, w, h); c.lookAt(b.x, 0.75, b.z); c.updateProjectionMatrix(); E.post.boost = 0; E.time += dt; E.simTime = E.time; E.render(dt, [b], b, 0, 0); c.clearViewOffset(); this.sound.update(null, [], null, false, '');
    }
  }
  loop(now) {
    requestAnimationFrame((t) => this.loop(t)); const E = this.eng, raw = now - (this.raf || now); this.raf = now; if (this.busy || this.manual) { this.last = now; return; }
    // Learn the screen's refresh time, then draw on every 2nd or 3rd refresh of a fast screen: an even 60 to 90 looks smoother than an uneven 100.
    if (raw > 3 && raw < 40) { (this.rs ??= []).push(raw); if (this.rs.length >= 90) { this.rs.sort((a, b) => a - b); this.period = clamp(this.rs[22], 4, 17); this.rs = []; } }
    this.skip = (this.skip || 0) + 1; const every = E.capped ? Math.max(1, Math.ceil(1000 / (this.period || 16.7) / 92)) : 1; if (this.skip < every) return; this.skip = 0;
    const ms = now - (this.last || now); this.last = now; if (ms <= 0) return; const target = (this.period || 16.7) * every; this.sm = ms > target * 1.4 ? ms : (this.sm || ms) + (ms - (this.sm || ms)) * 0.25; // even out timer jitter
    this.step(Math.min(this.sm / 1000, 0.08)); if (!this.paused && !document.hidden) E.adapt(ms, target);
  }
}
export async function boot() { const a = window.__game = new App(); await a.menu('home'); a.save.cloud(() => { if (a.mode === 'menu') { a.showBoat(a.save.build); a.ui.home(); a.applySettings(); } }); requestAnimationFrame((t) => a.loop(t)); }
