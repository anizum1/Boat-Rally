// Career save: kept in this browser, and in the page's private cloud store when the host offers one.
import { newBuild } from 'game/parts.js';
const KEY = 'boat-rally-v1';
export const fresh = () => ({ v: 1, credits: 600, progress: 0, results: {}, best: {}, hull: 'skiff', hulls: { skiff: newBuild('skiff') }, cosm: ['decal:none', 'decal:stripe', 'finish:gloss', 'wing:none', 'light:none'], wins: 0, races: 0, told: {}, fails: {}, updated: 0, set: { quality: '', diff: 'normal', sfx: 0.8, music: 0.5, blur: true, shake: true, cam: 0, fps: false, cap: true, funny: true, save: 0 } });
const fill = (s) => { const f = fresh(); if (!s || typeof s !== 'object' || !s.hulls) return f; const o = { ...f, ...s, set: { ...f.set, ...s.set } }; for (const k in o.hulls) { const b = newBuild(k); o.hulls[k] = { ...b, ...o.hulls[k], hull: k, parts: { ...b.parts, ...o.hulls[k].parts } }; } if (!o.hulls[o.hull]) o.hull = Object.keys(o.hulls)[0]; return o; };
export class Save {
  constructor() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ } this.d = fill(s); this.busy = false; this.dirty = false; this.ready = false; }
  async cloud(onNewer) {
    try {
      if (!window.claude?.use) return; const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; this.ref = db.doc(`data/users/${id}/career`); const snap = await this.ref.get(); if (!snap.exists && snap.metadata?.fromCache) return; this.ready = true;
      if (snap.exists) { const o = JSON.parse(snap.data().json); if ((o.updated || 0) > this.d.updated) { const set = this.d.set; this.d = fill(o); this.d.set = set; this.local(); onNewer(); return; } } if (this.d.updated) this.push();
    } catch { /* playing without cloud save is fine */ }
  }
  local() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* ignore */ } }
  write() { this.d.updated = Date.now(); this.local(); this.push(); }
  async push() { if (!this.ready) return; if (this.busy) { this.dirty = true; return; } this.busy = true; try { await this.ref.set({ json: JSON.stringify(this.d) }); } catch { /* retried on the next save */ } this.busy = false; if (this.dirty) { this.dirty = false; setTimeout(() => this.push(), 1500); } }
  get build() { return this.d.hulls[this.d.hull]; }
}
