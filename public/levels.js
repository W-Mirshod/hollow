/* Connected levels: what each level of a run looks like when a survivor comes back to it.
 * Levels are linked both ways. A level's exit leads on to the next level, arriving at its entrance; a level's entrance
 * (the double doors the survivor came in by, or the stair-head on The Eclipse) leads back to the level before,
 * arriving just inside its exit. A level is remembered from the moment it is left: its layout seed, the pickups taken,
 * the objective items found, whether its exit was open, whether its boss is dead and whether The Eclipse was survived.
 * Going back rebuilds it from the same seed and puts all of that back, so the way through stays open. Its creatures
 * are not remembered: some of the dead get up again (`returnCounts`). Pure and renderer-free, shared with the tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowLevels = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 1;
  // At most this many ids of one kind are kept per level (a level holds far fewer; this bounds a forged save).
  const MAX_IDS = 256;
  const LIST_KEYS = Object.freeze(['loot', 'boxes', 'lasers', 'notes']);

  const int = (v, lo, hi, fallback) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback; };
  const ids = list => Array.isArray(list) ? [...new Set(list.filter(v => typeof v === 'string' && v.length > 0 && v.length <= 64 || Number.isInteger(v) && v >= 0 && v < 1e6))].slice(0, MAX_IDS) : [];

  // One level's record, checked field by field (it may come back from storage or a partner).
  function clean(rec) {
    if (!rec || typeof rec !== 'object') return null;
    const raw = Math.floor(Number(rec.seed));
    if (!Number.isFinite(raw) || raw < 1 || raw > 2147483647) return null;
    const seed = raw;
    const out = { seed, fuses: int(rec.fuses, 0, 3, 0), powered: !!rec.powered, open: !!rec.open, bossDead: !!rec.bossDead, eclipseDone: !!rec.eclipseDone, visits: int(rec.visits, 1, 999, 1) };
    for (const key of LIST_KEYS) out[key] = ids(rec[key]);
    return out;
  }

  // What the level's exit is like on coming back: open if it was open, or powered and releasing on a level with no
  // boss (the release finished while the survivor was away). A boss holds its gate until it is dead, so a level left
  // while its boss was up comes back with the keys found but the gate still to be used.
  function exitOnReturn(rec, level) {
    if (!rec) return { fuses: 0, powered: false, open: false };
    const boss = !!(level && level.boss) && !rec.bossDead;
    const open = rec.open || (rec.powered && !boss) || !!(level && level.eclipse && rec.eclipseDone);
    return { fuses: open ? 3 : rec.fuses, powered: open, open };
  }

  // Creatures on a level the survivor comes back to: about half of its hunters are up again, and half of its sleepers
  // lie in new places. Never fewer than one hunter.
  function returnCounts(level) {
    const active = int(level && level.active, 0, 20, 0), sleepers = int(level && level.sleepers, 0, 20, 0);
    return { active: Math.max(1, Math.ceil(active / 2)), sleepers: Math.ceil(sleepers / 2) };
  }

  // The play order: a list of level indexes, each once, walked first to last. A level added later can be appended to the
  // level list and still be played in the middle of the run (saves keep their indexes). Anything else falls back to
  // 0..count-1 in order.
  function playRoute(total, route) {
    if (!Array.isArray(route) || !route.length) return Array.from({ length: total }, (_, i) => i);
    const seen = new Set();
    for (const v of route) if (!Number.isInteger(v) || v < 0 || v >= total || seen.has(v)) return Array.from({ length: total }, (_, i) => i); else seen.add(v);
    return route.slice();
  }

  function create(count, route) {
    const total = int(count, 1, 64, 1), order = Object.freeze(playRoute(total, route));
    let levels = new Map();
    // A level's slot, or -1 for anything that is not one of this run's levels (never clamped onto another level).
    const slot = index => { const i = Number(index); return Number.isInteger(i) && i >= 0 && i < total ? i : -1; };
    const step = (index, by) => { const k = order.indexOf(slot(index)); return k < 0 ? -1 : order[k + by] ?? -1; };
    const api = {
      VERSION,
      get count() { return total; },
      // The levels in play order.
      get route() { return order.slice(); },
      // The level before `index` (where its entrance leads), or -1 on the first level or one off the route.
      backOf(index) { return step(index, -1); },
      // The level after `index` (where its exit leads), or -1 on the last.
      nextOf(index) { return step(index, 1); },
      // Where `index` stands in play order (0 = first), or -1 off the route.
      place(index) { return order.indexOf(slot(index)); },
      // How a survivor arrives on `to` from `from`: at its entrance going forward, inside its exit going back.
      arrival(from, to) { return order.indexOf(slot(to)) < order.indexOf(slot(from)) ? 'back' : 'start'; },
      has(index) { return levels.has(slot(index)); },
      get(index) { const r = levels.get(slot(index)); return r ? { ...r, ...Object.fromEntries(LIST_KEYS.map(k => [k, r[k].slice()])) } : null; },
      seed(index) { const r = levels.get(slot(index)); return r ? r.seed : 0; },
      // Records a level as it is left. Each visit is counted; ids already taken stay taken.
      remember(index, snapshot) {
        const i = slot(index), rec = clean(snapshot);
        if (i < 0 || !rec) return null;
        const was = levels.get(i);
        if (was && was.seed === rec.seed) {
          rec.visits = was.visits + 1;
          for (const k of LIST_KEYS) rec[k] = ids([...was[k], ...rec[k]]);
          rec.bossDead = rec.bossDead || was.bossDead; rec.eclipseDone = rec.eclipseDone || was.eclipseDone;
        }
        levels.set(i, rec);
        return api.get(i);
      },
      forget(index) { levels.delete(slot(index)); },
      clear() { levels = new Map(); },
      exitOnReturn: (index, level) => exitOnReturn(levels.get(slot(index)) || null, level),
      // A plain copy for a checkpoint, the device save or a partner: {v, levels: {index: record}}.
      save() { const out = {}; for (const [i, r] of levels) out[i] = api.get(i); return { v: VERSION, levels: out }; },
      // Replaces everything with a saved copy; anything unreadable is dropped. Returns how many levels came back.
      load(data) {
        levels = new Map();
        if (!data || typeof data !== 'object' || data.v !== VERSION || !data.levels || typeof data.levels !== 'object') return 0;
        for (const [key, value] of Object.entries(data.levels)) {
          const i = Number(key), rec = clean(value);
          if (Number.isInteger(i) && i >= 0 && i < total && rec) levels.set(i, rec);
        }
        return levels.size;
      }
    };
    return api;
  }

  return Object.freeze({ VERSION, create, clean, exitOnReturn, returnCounts });
});
