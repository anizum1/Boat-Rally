// Course centre line: arc-length samples, nearest-point lookup and an optimised racing line.
import { clamp } from 'game/noise.js';

export class Track {
  constructor(m) {
    this.closed = m.kind === 'loop'; this.hw = m.hw; const P = m.pts, n = P.length, raw = [];
    const at = (i) => this.closed ? P[(i + n) % n] : i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i];
    for (let i = 0; i < (this.closed ? n : n - 1); i++) { // centripetal Catmull-Rom
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], D = (p, q) => Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1])) || 1e-3;
      const t1 = D(a, b), t2 = t1 + D(b, c), t3 = t2 + D(c, d);
      for (let k = 0; k < 90; k++) {
        const t = t1 + (t2 - t1) * k / 90, L = (p, q, u, v) => [(p[0] * (v - t) + q[0] * (t - u)) / (v - u), (p[1] * (v - t) + q[1] * (t - u)) / (v - u)];
        const A1 = L(a, b, 0, t1), A2 = L(b, c, t1, t2), A3 = L(c, d, t2, t3), B1 = L(A1, A2, 0, t2), B2 = L(A2, A3, t1, t3); raw.push(L(B1, B2, t1, t2));
      }
    }
    if (this.closed) raw.push(raw[0]); else raw.push(P[n - 1]);
    const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    this.length = acc[acc.length - 1]; this.n = Math.round(this.length / 2); this.ds = this.length / this.n; const N = this.n, mk = () => new Float32Array(N + 1);
    this.x = mk(); this.z = mk(); this.tx = mk(); this.tz = mk(); this.k = mk();
    for (let i = 0, j = 0; i <= N; i++) { const s = i * this.ds; while (j < acc.length - 2 && acc[j + 1] < s) j++; const f = clamp((s - acc[j]) / (acc[j + 1] - acc[j] || 1)); this.x[i] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f; this.z[i] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f; }
    for (let i = 0; i <= N; i++) { const a = this.i(i - 1), b = this.i(i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
    for (let i = 0; i <= N; i++) { const a = this.i(i - 4), b = this.i(i + 4); this.k[i] = Math.atan2(this.tz[a] * this.tx[b] - this.tx[a] * this.tz[b], this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b]) / (8 * this.ds); } // + = turns left
    this.start = this.closed ? 0 : 75; this.finish = this.closed ? this.length : this.length - 110; this.raceLen = this.finish - this.start;
    this.line = this.racingLine();
  }
  i(i) { return this.closed ? ((i % this.n) + this.n) % this.n : clamp(i, 0, this.n); }
  // Position + tangent at distance s, offset sideways by lat metres (+ = left of travel)
  at(s, lat = 0, o = {}) {
    const f = s / this.ds, i0 = Math.floor(f), a = this.i(i0), b = this.i(i0 + 1), t = this.closed || (i0 >= 0 && i0 < this.n) ? f - i0 : 0;
    const tx = this.tx[a] + (this.tx[b] - this.tx[a]) * t, tz = this.tz[a] + (this.tz[b] - this.tz[a]) * t, l = Math.hypot(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l; let x = this.x[a] + (this.x[b] - this.x[a]) * t, z = this.z[a] + (this.z[b] - this.z[a]) * t;
    if (!this.closed) { const e = s < 0 ? s : s > this.length ? s - this.length : 0; x += o.tx * e; z += o.tz * e; }
    o.x = x + o.tz * lat; o.z = z - o.tx * lat; o.k = this.k[a]; o.heading = Math.atan2(o.tx, o.tz); o.i = a; return o;
  }
  // Nearest sample; with a hint only the neighbourhood is searched. Returns {i, s, lat}
  nearest(x, z, hint = -1, o = {}) {
    let bi = 0, bd = 1e12; const test = (i) => { const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } };
    if (hint < 0) for (let i = 0; i < this.n; i += 2) test(i); else for (let q = -22; q <= 22; q++) test(this.i(hint + q));
    const dx = x - this.x[bi], dz = z - this.z[bi]; o.i = bi; o.s = bi * this.ds + dx * this.tx[bi] + dz * this.tz[bi]; o.lat = dx * this.tz[bi] - dz * this.tx[bi]; o.d = Math.sqrt(bd); return o;
  }
  // Iteratively straightens the path inside the course edges
  racingLine() {
    const st = 5, M = Math.floor(this.n / st), lim = this.hw * 0.62, off = new Float32Array(M), X = (j) => { const i = Math.min(this.n, j * st); return [this.x[i] + this.tz[i] * off[j], this.z[i] - this.tx[i] * off[j]]; };
    for (let it = 0; it < 220; it++) for (let j = 0; j < M; j++) { const a = this.closed ? (j - 1 + M) % M : Math.max(0, j - 1), b = this.closed ? (j + 1) % M : Math.min(M - 1, j + 1), p = X(a), q = X(b), i = j * st, mx = (p[0] + q[0]) / 2 - this.x[i], mz = (p[1] + q[1]) / 2 - this.z[i]; off[j] = clamp(off[j] + 0.55 * ((mx * this.tz[i] - mz * this.tx[i]) - off[j]), -lim, lim); }
    const g = (s) => { const f = ((s / this.ds / st) % M + M) % M, a = Math.floor(f), b = this.closed ? (a + 1) % M : Math.min(M - 1, a + 1); return off[a] + (off[b] - off[a]) * (f - a); }; return g;
  }
}
