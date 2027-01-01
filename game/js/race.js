// One race: grid, countdown, AI drivers, positions, pickups, cameras and results.
import * as THREE from 'three';
import { Boat, collide } from 'game/boat.js';
import { RIVALS, BONUS } from 'game/story.js';
import { newBuild } from 'game/parts.js';
import { clamp, lerp, damp, smooth, rng } from 'game/noise.js';

const P = {}, Q = {};
export const DIFF = { easy: -9, normal: 0, hard: 7 };
// Rival pace. tier 0-1 follows the season; quick races use the player's own boat instead.
export function rivalStats(r, tier, diff, base, ease = 0) { const s = (base != null ? base - 4 : lerp(33, 87, tier)) - ease, k = (r.skill - 0.85) * 26 + DIFF[diff]; return { speed: s + k + (r.hull === 'hydro' ? 4 : 0), accel: s + k * 0.7 + 6, grip: 48 + s * 0.38 + (r.hull === 'cat' ? 8 : 0), tough: 45 + tier * 25, nitro: s * 0.8 }; }

export class Race {
  constructor(eng, o) { // o: build, map, laps, count, tier, diff, base, reduced, shakes, sound, onEvent
    this.e = eng; this.o = o; this.W = eng.world; this.T = this.W.track; this.state = 'intro'; this.clock = 0; this.time = 0; this.count = 3.6; this.boats = []; this.r = rng(o.seed ?? 7); this.camMode = o.camMode ?? 0; this.events = []; this.lapTimes = []; this.driftBonus = 0; this.airBonus = 0; this.shake = 0; this.total = this.T.raceLen * o.laps; this.wrong = 0;
    const pool = [...RIVALS]; const pick = [pool.shift()]; while (pick.length < o.count - 1) pick.push(pool.shift()); pick.sort((a, b) => b.skill - a.skill); const n = o.count, slot = Math.max(1, Math.min(n - 1, Math.round(n * 0.6)));
    const order = [...pick]; order.splice(slot, 0, null); order.forEach((r, i) => {
      const b = r ? new Boat({ ...newBuild(r.hull), ...r, hull: r.hull, parts: { engine: Math.round(o.tier * 5), prop: 1, rudder: Math.round(o.tier * 3), hull: Math.round(o.tier * 4), nitro: Math.round(o.tier * 4) } }, { stats: rivalStats(r, o.tier, o.diff, o.base, o.ease), name: r.name, id: r.id, skill: r.skill }) : new Boat(o.build, { player: true, name: 'You' });
      const row = i >> 1, lat = (i % 2 ? -1 : 1) * Math.min(6.5, this.T.hw * 0.3), back = 9 + row * 11 + (i % 2) * 4.5; b.place(this.T, this.T.start - back, lat); b.prog = -back; b.bias = (this.r() - 0.5) * 7; b.ph = this.r() * 9; b.avoid = 0; this.boats.push(b); this.e.scene.add(b.mesh); if (b.isPlayer) this.me = b;
    });
    this.cp = new THREE.Vector3(); this.ct = new THREE.Vector3(); this.cd = 0; this.camInit = false; this.rank(); this.ps = this.boats.map(() => new Float64Array(12)); this.cs = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 60, p0: new THREE.Vector3(), q0: new THREE.Quaternion(), f0: 60, n: 0 };
  }
  // The simulation runs at a steady 60 steps a second. keep() stores each step and blend() draws in between, so motion is even at any refresh rate.
  keep() {
    this.boats.forEach((b, i) => { const s = this.ps[i], m = b.mesh; for (let k = 0; k < 6; k++) s[k] = s[k + 6]; s[6] = m.position.x; s[7] = m.position.y; s[8] = m.position.z; s[9] = m.rotation.x; s[10] = m.rotation.y; s[11] = m.rotation.z; if (!this.cs.n || Math.abs(s[6] - s[0]) + Math.abs(s[8] - s[2]) > 6) for (let k = 0; k < 6; k++) s[k] = s[k + 6]; });
    const c = this.e.cam, S = this.cs; S.p0.copy(S.p); S.q0.copy(S.q); S.f0 = S.f; S.p.copy(c.position); S.q.copy(c.quaternion); S.f = c.fov; if (!S.n || S.cut || S.p.distanceTo(S.p0) > 6) { S.p0.copy(S.p); S.q0.copy(S.q); S.f0 = S.f; } S.cut = !this.camInit; S.n++;
  }
  blend(a) {
    if (!this.cs.n) return; this.boats.forEach((b, i) => { const s = this.ps[i], m = b.mesh; let h = s[10] - s[4], z = s[11] - s[5]; h = Math.atan2(Math.sin(h), Math.cos(h)); z = Math.atan2(Math.sin(z), Math.cos(z)); m.position.set(lerp(s[0], s[6], a), lerp(s[1], s[7], a), lerp(s[2], s[8], a)); m.rotation.set(lerp(s[3], s[9], a), s[4] + h * a, s[5] + z * a); });
    const c = this.e.cam, S = this.cs; c.position.lerpVectors(S.p0, S.p, a); c.quaternion.slerpQuaternions(S.q0, S.q, a); c.fov = lerp(S.f0, S.f, a); c.updateProjectionMatrix();
  }
  start() { this.state = 'count'; this.count = 3.6; this.lastN = 4; }
  drive(b, dt) { // AI: aim ahead on the racing line, brake for bends, avoid traffic and rocks
    const T = this.T, v = b.speed, I = b.input, sk = b.skill, look = 9 + v * 0.62, s2 = b.s + look; let off = T.line(s2) * (0.55 + sk * 0.4) + b.bias * (1.15 - sk); let sh = 0;
    for (const o of this.boats) { if (o === b) continue; let ds = o.prog - b.prog; if (T.closed) { ds = ((ds % T.length) + T.length) % T.length; if (ds > T.length / 2) ds -= T.length; } if (ds > 0 && ds < 9 + Math.max(0, v - o.speed) * 1.6 + 6) { const dl = b.lat - o.lat; if (Math.abs(dl) < 4) sh += (dl >= 0 ? 1 : -1) * (5 - Math.abs(dl)); } }
    b.avoid = damp(b.avoid, sh, 3, dt); off += b.avoid; for (const o of this.W.obstacles) { let ds = o.s - b.s; if (T.closed && ds < -T.length / 2) ds += T.length; if (ds > -2 && ds < 20 + v * 1.5) { const dl = off - o.lat, need = o.r + 3.6; if (Math.abs(dl) < need) off = o.lat + (dl >= 0 && o.lat + need < T.hw - 2 || o.lat - need < -T.hw + 2 ? need : -need); } }
    off = clamp(off, -T.hw + 2.6, T.hw - 2.6); T.at(s2, off, P); let a = Math.atan2(P.x - b.x, P.z - b.z) - Math.atan2(b.vx * 0.55 + Math.sin(b.heading) * (6 + v * 0.45), b.vz * 0.55 + Math.cos(b.heading) * (6 + v * 0.45)); a = Math.atan2(Math.sin(a), Math.cos(a)); I.steer = clamp(-a * 2.7 + Math.sin(this.time * 0.7 + b.ph) * 0.05 * (1.1 - sk), -1, 1);
    let vm = 99; for (let d = 6; d < 24 + v * 1.7; d += 9) { const k = Math.abs(T.at(b.s + d, 0, Q).k) * 0.8 + 1e-4, vc = Math.sqrt((25 + b.stats.grip * 0.13) * (0.72 + sk * 0.36) / k); vm = Math.min(vm, Math.sqrt(vc * vc + 2 * 11 * Math.max(0, d - 6))); }
    I.gas = v < vm ? 1 : 0; I.brake = v > vm + 3.5 ? clamp((v - vm) / 9) : 0; I.drift = Math.abs(I.steer) > 0.8 && v > 24 && sk > 0.8; I.nitro = b.nitro > (b.nitroOn ? 0.03 : 0.45) && vm > b.top * 1.05 && Math.abs(I.steer) < 0.3 && this.time > 3;
    if (b.id !== 'player' && !b.finished) { const g = this.me.prog - b.prog; b.topMul = 1 + clamp(g / 1100, -0.075, 0.06); } if (b.flip > 0) b.stuck = 0; else if (v < 4 && this.state === 'race') { b.stuck += dt; if (b.stuck > 2.4) { this.rescue(b); b.stuck = 0; } } else b.stuck = 0;
  }
  rescue(b) { const s = b.s, prog = b.prog; let lat = clamp(b.lat * 0.4, -T0(this.T), T0(this.T)); for (const o of this.W.obstacles) if (Math.abs(o.s - s) < 14 && Math.abs(o.lat - lat) < o.r + 3) lat = o.lat > 0 ? o.lat - o.r - 5 : o.lat + o.r + 5; b.place(this.T, s, lat); b.prog = prog; const f = 9; b.vx = Math.sin(b.heading) * f; b.vz = Math.cos(b.heading) * f; b.y = 0.6; }
  // Cheat keys. Returns true when one was used.
  cheat(c) {
    const me = this.me, up = this.boats.filter((b) => b !== me && !b.finished && !b.flip), side = (b) => (b.lat >= me.lat ? -1 : 1); if (this.state !== 'race') return false;
    if (c === 'KeyS') { // the closest rival; boats ahead count as nearer than boats behind
      const far = (b) => Math.hypot(b.x - me.x, b.z - me.z) * (b.prog >= me.prog ? 1 : 2.5), b = up.sort((p, q) => far(p) - far(q))[0]; if (!b) return false; b.capsize(side(b)); this.emit('toast', ['Flipped', b.name]);
    } else if (c === 'KeyF') { if (!up.length) return false; up.forEach((b) => b.capsize(side(b))); this.emit('toast', ['Flipped', 'Every rival']); } else if (c === 'KeyT') { me.nitro = 1; this.emit('toast', ['Nitro', 'Tank full']); } else if (c === 'KeyJ') { if (me.air > 0) return false; me.hop(11); } else return false;
    return true;
  }
  emit(t, d) { this.o.onEvent?.(t, d); }
  rank() { this.order = [...this.boats].sort((a, b) => (a.finished && b.finished ? a.finished - b.finished : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog)); this.order.forEach((b, i) => { b.pos = i + 1; }); }
  update(dt, input) {
    const me = this.me, W = this.W, t = this.e.simTime + dt; this.clock += dt;
    if (this.state === 'intro' || this.state === 'count') { for (const b of this.boats) { b.input.gas = 0; b.input.steer = 0; b.input.brake = 0; b.input.nitro = b.input.drift = false; } }
    if (this.state === 'count') { this.count -= dt; const n = Math.ceil(this.count); if (n !== this.lastN && n >= 0 && n <= 3) { this.lastN = n; this.emit('count', n); if (n === 0) { this.state = 'race'; if (input.gasSince < 0.55 && input.gas > 0) { me.nitro = Math.min(1, me.nitro + 0.35); me.vx = Math.sin(me.heading) * 9; me.vz = Math.cos(me.heading) * 9; this.emit('toast', ['Perfect start', '+35% nitro']); } } } }
    const run = this.state === 'race' || this.state === 'done';
    if (run) { this.time += dt; for (const b of this.boats) if (!b.isPlayer || b.finished) this.drive(b, dt); if (!me.finished) Object.assign(me.input, { steer: input.steer, gas: input.gas, brake: input.brake, drift: input.drift, nitro: input.nitro }); for (const b of this.boats) if (b.finished) { b.input.nitro = false; if (!this.T.closed) { const left = this.T.length - b.s; b.input.gas = b.speed < left * 0.35 ? 0.5 : 0; b.input.brake = b.speed > left * 0.45 ? 1 : 0; } else if (b.speed > 24) b.input.gas = 0; } }
    const hz = Math.max(1, Math.ceil(dt / (1 / 60) - 0.01)), h = dt / hz; for (let k = 0; k < hz; k++) { const tk = t - dt + h * (k + 1); for (const b of this.boats) { if (run) b.step(h, W, tk); else { const px = b.x, pz = b.z, pr = b.prog; b.vx = b.vz = 0; const fl = W.flow; W.flow = 0; b.step(h, W, tk); W.flow = fl; b.x = px; b.z = pz; b.prog = pr; } } if (run) for (let i = 0; i < this.boats.length; i++) for (let j = i + 1; j < this.boats.length; j++) collide(this.boats[i], this.boats[j]); }
    if (run) for (const b of this.boats) {
      const lap = clamp(Math.floor(b.prog / this.T.raceLen), 0, this.o.laps); if (lap > b.lap && !b.finished) { b.lap = lap; if (b === me) { this.lapTimes.push(this.time - this.lapTimes.reduce((a, c) => a + c, 0)); if (lap < this.o.laps) this.emit('lap', lap + 1); } } if (b.prog >= this.total && !b.finished) { b.finished = this.time; if (b === me) { this.state = 'done'; this.doneT = 0; this.rank(); this.emit('finish', me.pos); } }
      for (const p of W.pickups) { if (!p.on) continue; const dx = p.x - b.x, dz = p.z - b.z; if (dx * dx + dz * dz > 7.5 || (p.y ? b.y < p.y - 2.6 : b.y > 2.6)) continue; if (p.kind === 'coin') { if (b !== me || me.finished) continue; me.coins++; p.on = false; p.t = 25; this.emit('coin'); } else { b.nitro = Math.min(1, b.nitro + 0.4); p.on = false; p.t = 9; if (b === me) this.emit('nitro'); } }
      this.e.spray.boat(b, dt, this.e.q.sprayK * (b === me ? 1 : clamp(1.1 - Math.hypot(b.x - this.e.cam.position.x, b.z - this.e.cam.position.z) / 130) * 0.8));
    }
    if (this.state === 'race') { if (me.justAir > 0.85) { const p = Math.round(me.justAir * 100) / 100; this.airBonus = Math.min(BONUS.maxStyle, this.airBonus + Math.round(p * BONUS.air)); this.emit('toast', ['Big air', `${p.toFixed(1)} s`]); me.justAir = 0; me.nitro = Math.min(1, me.nitro + 0.08); } else me.justAir = 0; if (me.drift < 0.2 && me.driftCharge > 1.1) { this.driftBonus = Math.min(BONUS.maxStyle, this.driftBonus + Math.round(me.driftCharge * BONUS.drift)); this.emit('toast', ['Drift', `${me.driftCharge.toFixed(1)} s`]); me.driftCharge = 0; } else if (me.drift < 0.1) me.driftCharge = 0; const k = Math.cos(me.heading - T1(this.T, me)); this.wrong = k < -0.3 && me.speed > 4 ? this.wrong + dt : 0; if (me.hit > 0.95) this.shake = Math.max(this.shake, me.hit * 0.8); if (me.land > 0.9) this.shake = Math.max(this.shake, 0.5); } else me.justAir = 0;
    if (this.state === 'done') this.doneT += dt; this.rank(); for (const b of this.boats) b.sync(W); this.camera(dt, input);
  }
  // Simulates the rest of the field after the player finishes, so the table is complete
  settle() { for (const b of this.boats) if (!b.finished) { const v = Math.max(22, b.top * 0.78); b.finished = this.time + Math.max(0.05, (this.total - b.prog) / v); } this.rank(); return this.order.map((b) => ({ id: b.id, name: b.name, time: b.finished, color: b.color, me: b.isPlayer })); }
  camera(dt, input) {
    const c = this.e.cam, b = this.me, rm = this.o.reduced, v = b.speed, k = clamp(v / 60); let fov = 60;
    if (this.state === 'intro') { const q = this.clock * 0.16 + 2.4, R = 15 + this.clock * 0.6, f = this.boats[0]; this.cp.set(f.x + Math.sin(f.heading + q) * R, 4.2 + Math.sin(this.clock * 0.2) * 1.4, f.z + Math.cos(f.heading + q) * R); this.ct.set(f.x * 0.6 + b.x * 0.4, 1.4, f.z * 0.6 + b.z * 0.4); fov = 50; this.camInit = false; }
    else if (this.state === 'done' && this.doneT > 0.6) { const q = b.heading + 2.5 + this.doneT * 0.16; this.cp.x = damp(this.cp.x, b.x + Math.sin(q) * 11, 2.6, dt); this.cp.z = damp(this.cp.z, b.z + Math.cos(q) * 11, 2.6, dt); this.cp.y = damp(this.cp.y, 3.1, 2, dt); this.ct.set(b.x, b.y + 0.9, b.z); fov = 52; }
    else {
      const [dist, up, ahead, tilt] = [[8.6, 3.25, 7, 1.15], [6.2, 2.1, 9, 1.2], [13.5, 5.6, 5, 0.6], [-0.5, 1.45, 30, 1.1]][this.camMode], vh = v > 5 ? Math.atan2(b.vx, b.vz) : b.heading; let d = vh - b.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); let want = b.heading + clamp(d, -0.7, 0.7) * 0.5 + (input.look ? Math.PI : 0), e = want - this.cd; e = Math.atan2(Math.sin(e), Math.cos(e)); if (!this.camInit || this.camMode === 3) { this.cd = want; } else this.cd += e * (1 - Math.exp(-(input.look ? 30 : 5.2) * dt));
      const s = Math.sin(this.cd), o = Math.cos(this.cd), pull = this.camMode === 3 ? 0 : k * 1.1 + b.kick * 1.3; const tx = b.x - s * (dist + pull), tz = b.z - o * (dist + pull), floor = this.W.swell.height(tx, tz, this.e.time) + 0.9, ty = Math.max(floor, b.y * (this.camMode === 3 ? 1 : 0.72) + up); this.cp.set(tx, this.camInit ? damp(this.cp.y, ty, this.camMode === 3 ? 30 : 7, dt) : ty, tz); this.ct.set(b.x + s * ahead, b.y * 0.6 + tilt, b.z + o * ahead); this.camInit = true; fov = lerp(60, 80, Math.pow(k, 1.3)) + b.kick * 9 * (rm ? 0.2 : 1);
    }
    this.shake = Math.max(0, this.shake - dt * 2.4); const sh = rm ? 0 : this.shake * 0.35 + k * k * 0.018 + b.kick * 0.03, t = this.clock * 34; c.position.copy(this.cp); c.position.x += Math.sin(t * 1.1) * sh; c.position.y += Math.sin(t * 1.37 + 1) * sh; const gh = this.W.terrain.height(c.position.x, c.position.z) + 0.8; if (c.position.y < gh) c.position.y = gh; c.up.set(0, 1, 0); c.lookAt(this.ct); if (!rm && this.state !== 'intro') c.rotateZ(-b.yawRate * 0.045 * k); c.fov = this.fov = damp(this.fov || fov, fov, 5, dt); c.updateProjectionMatrix(); this.e.post.boost = rm ? 0 : b.kick * 0.95 + Math.max(0, k - 0.72) * 0.7;
  }
  dispose() { for (const b of this.boats) b.mesh.userData.dispose(); this.e.post.boost = 0; }
}
const T0 = (T) => T.hw * 0.5, T1 = (T, b) => Math.atan2(T.tx[b.idx], T.tz[b.idx]);
