/* The Follower: one creature that comes with the survivors from level to level and learns how they play.
 *
 * Two parts, after the two-layer design of the best-known stalker AIs (a director that knows roughly where you are and
 * sets the rhythm, and a creature that has to find you itself):
 *
 *  - The memory (createMemory) watches the survivors and keeps, per level, where they hide (places they stand still,
 *    crouch or hide for a while) and where they walk (a coarse heat map of 4 m cells), plus their style over the whole
 *    run: how often the torch is on, how much they run, crouch and shoot. It also counts how they got rid of it
 *    (hiding, the torch, the gun, running), and each tactic that works twice unlocks a counter to it: it checks the
 *    hiding places it has learned, it stands the torch longer, it comes from behind, it waits on the routes they take.
 *    It is kept on the device between levels and runs (older habits fade), so it remembers you.
 *
 *  - The brain (createBrain) is the creature on one level. It arrives some while after the survivors do, shows itself
 *    at a distance (and slips away when looked at), stalks the most exposed survivor, and strikes after a clear
 *    wind-up. Every encounter has a way out: a torch held on it drives it off, enough damage drives it off, a strike can
 *    be stepped out of, and an unlearned hiding place hides you. It never kills from out of sight: the wind-up is loud,
 *    and a strike takes about a third of a survivor's health. After each encounter it goes away for a while (the
 *    rhythm a horror game needs between scares). It dies one way only: TUNE.heads shots to the head, from any survivor,
 *    counted over the whole run (they stay when it gets away and when it follows on to the next level). Each one makes
 *    it reel. Anything else at most drives it off. Once dead it lies where it fell, and the run is rid of it.
 *
 * Pure and renderer-free: the game passes in what the creature can sense and how it moves (game.js), the tests drive
 * it directly. Distances in metres, times in seconds. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowNemesis = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 1;
  const CELL = 4;              // route heat-map cell (m)
  const MAX_CELLS = 320;       // per level (the least-walked are dropped first)
  const MAX_SPOTS = 10;        // hiding places kept per level
  const MAX_LEVELS = 12;
  const SPOT_R = 2.6;          // stillness within this of a spot adds to it
  const LEARNED = 16;          // a hiding place with this much weight (s) is known to it
  const SAMPLE = .25;          // observe at 4 Hz
  const TACTICS = Object.freeze(['hide', 'light', 'gun', 'run']);
  // What each tactic teaches it once it has worked twice, and how the survivors are told.
  const ADAPT = Object.freeze({
    hide: Object.freeze({ id: 'sniff', at: 2, line: 'IT KNOWS WHERE YOU HIDE', kicker: 'It will look there first' }),
    light: Object.freeze({ id: 'shade', at: 2, line: 'YOUR LIGHT HOLDS IT LESS', kicker: 'Keep the beam on it longer' }),
    gun: Object.freeze({ id: 'wary', at: 2, line: 'IT COMES FROM BEHIND NOW', kicker: 'It has learned your gun' }),
    run: Object.freeze({ id: 'cutoff', at: 2, line: 'IT WAITS ON YOUR WAY', kicker: 'It knows the ways you take' })
  });
  const TUNE = Object.freeze({
    graceFirst: 55, grace: 32,          // before it first shows on a level (the first level it meets you on, a later one)
    gone: [38, 62], relief: 18,         // away between encounters; longer after it has hurt someone
    shadow: 14, shadowSeen: .45, shadowNear: 9,
    stalk: 45, creep: 1.7, prowl: 4.3, freeze: .75,
    strikeRange: 2.5, windup: 1.15, reach: 2.9, damage: 34, lunge: 1.4,
    lit: .9, litShade: 1.8, litRange: 14,
    heads: 10, reel: .5,                // shots to the head that kill it; how long each one stops it (s)
    hp: 60, flee: 5.2, fleeFar: 16, fleeMax: 9,
    scratch: 3.6, search: 9
  });
  const PHASE_CODES = Object.freeze(['dormant', 'shadow', 'slip', 'stalk', 'scratch', 'windup', 'strike', 'flee', 'gone', 'dead']);

  const finite = (v, f) => Number.isFinite(v) ? v : f;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const num = (v, lo, hi, f) => { const n = Number(v); return Number.isFinite(n) ? clamp(n, lo, hi) : f; };
  const levelKey = id => typeof id === 'string' && /^[a-z0-9-]{1,24}$/.test(id) ? id : null;

  /* ---------- the memory ---------- */
  function cleanLevel(rec) {
    const out = { heat: {}, spots: [] };
    if (!rec || typeof rec !== 'object') return out;
    if (rec.heat && typeof rec.heat === 'object') {
      let n = 0;
      for (const k of Object.keys(rec.heat)) {
        if (n >= MAX_CELLS) break;
        if (!/^-?\d{1,4},-?\d{1,4}$/.test(k)) continue;
        const w = num(rec.heat[k], 0, 1e5, 0); if (w > 0) { out.heat[k] = w; n++; }
      }
    }
    if (Array.isArray(rec.spots)) for (const s of rec.spots.slice(0, MAX_SPOTS)) {
      if (!s || typeof s !== 'object') continue;
      const x = Number(s.x), z = Number(s.z);
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 5000 || Math.abs(z) > 5000) continue;
      out.spots.push({ x, z, w: num(s.w, 0, 1e4, 0), n: Math.floor(num(s.n, 0, 999, 0)) });
    }
    return out;
  }
  function cleanSave(saved) {
    const out = { v: VERSION, levels: {}, style: { light: .5, run: .3, sneak: .3, aggro: .3 }, tactics: { hide: 0, light: 0, gun: 0, run: 0 }, meets: 0, strikes: 0 };
    if (!saved || typeof saved !== 'object' || saved.v !== VERSION) return out;
    if (saved.levels && typeof saved.levels === 'object') {
      for (const k of Object.keys(saved.levels).slice(0, MAX_LEVELS)) { const key = levelKey(k); if (key) out.levels[key] = cleanLevel(saved.levels[k]); }
    }
    if (saved.style && typeof saved.style === 'object') for (const k of Object.keys(out.style)) out.style[k] = num(saved.style[k], 0, 1, out.style[k]);
    if (saved.tactics && typeof saved.tactics === 'object') for (const k of TACTICS) out.tactics[k] = Math.floor(num(saved.tactics[k], 0, 99, 0));
    out.meets = Math.floor(num(saved.meets, 0, 1e5, 0));
    out.strikes = Math.floor(num(saved.strikes, 0, 1e5, 0));
    return out;
  }

  function createMemory(saved) {
    const M = cleanSave(saved);
    const still = new Map();   // per survivor: {x, z, t} where they have stood still since
    let acc = 0;
    const level = id => { const k = levelKey(id); if (!k) return null; return M.levels[k] || (M.levels[k] = cleanLevel(null)); };
    const cellKey = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
    const ema = (k, v, rate) => { M.style[k] += (clamp(v, 0, 1) - M.style[k]) * rate; };

    function trimHeat(L) {
      const keys = Object.keys(L.heat);
      if (keys.length <= MAX_CELLS) return;
      keys.sort((a, b) => L.heat[a] - L.heat[b]);
      for (let i = 0; i < keys.length - MAX_CELLS; i++) delete L.heat[keys[i]];
    }
    function addSpot(L, x, z, w, fresh) {
      let best = null, bd = SPOT_R;
      for (const s of L.spots) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
      if (!best) {
        if (L.spots.length >= MAX_SPOTS) { L.spots.sort((a, b) => b.w - a.w); L.spots.length = MAX_SPOTS - 1; }
        best = { x, z, w: 0, n: 0 }; L.spots.push(best);
      }
      // The spot drifts toward where they actually stand, weighted by time spent there.
      const k = w / (best.w + w || 1); best.x += (x - best.x) * k; best.z += (z - best.z) * k;
      best.w = Math.min(1e4, best.w + w); if (fresh) best.n++;
      return best;
    }

    return {
      TUNE, ADAPT,
      // A new visit to a level: what was learned there fades a little, so new habits can replace old ones.
      enter(levelId) {
        const L = level(levelId); if (!L) return;
        for (const k of Object.keys(L.heat)) { L.heat[k] *= .8; if (L.heat[k] < .25) delete L.heat[k]; }
        for (const s of L.spots) s.w *= .75;
        L.spots = L.spots.filter(s => s.w > 1);
        still.clear(); acc = 0;
      },
      // Called every frame with the survivors in play; samples at 4 Hz.
      observe(levelId, list, dt) {
        acc += dt; if (acc < SAMPLE) return; const step = acc; acc = 0;
        const L = level(levelId); if (!L || !Array.isArray(list)) return;
        for (const t of list) {
          if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
          const k = cellKey(t.x, t.z); L.heat[k] = Math.min(1e5, (L.heat[k] || 0) + step);
          const id = String(t.id ?? 'local'), s = still.get(id);
          const moved = !s || Math.hypot(s.x - t.x, s.z - t.z) > 1.2;
          if (moved) still.set(id, { x: t.x, z: t.z, t: 0, spot: null });
          else {
            s.t += step;
            // Hiding (a locker, a shelter), or standing still crouched or in the dark for a while, is a hiding place.
            const hiding = t.hidden ? 2 : (t.crouching || !t.torch) && s.t > 3 ? 1 : s.t > 7 ? .5 : 0;
            if (hiding > 0) { const fresh = !s.spot; s.spot = addSpot(L, t.x, t.z, step * hiding, fresh); }
          }
          ema('light', t.torch ? 1 : 0, .004 * step / SAMPLE);
          ema('run', t.running ? 1 : 0, .004 * step / SAMPLE);
          ema('sneak', t.crouching || t.hidden ? 1 : 0, .004 * step / SAMPLE);
        }
        trimHeat(L);
      },
      // A survivor fired: how readily they reach for the gun.
      shot() { ema('aggro', 1, .02); },
      calm(dt) { ema('aggro', 0, .002 * dt); },
      // It was got rid of by `tactic`. Returns the counter it just learned (ADAPT entry), if any.
      escaped(tactic) {
        if (!TACTICS.includes(tactic)) return null;
        const before = M.tactics[tactic]; M.tactics[tactic] = Math.min(99, before + 1);
        const a = ADAPT[tactic];
        return before < a.at && M.tactics[tactic] >= a.at ? a : null;
      },
      met() { M.meets = Math.min(1e5, M.meets + 1); },
      struck() { M.strikes = Math.min(1e5, M.strikes + 1); },
      has(id) { for (const t of TACTICS) if (ADAPT[t].id === id) return M.tactics[t] >= ADAPT[t].at; return false; },
      adaptations() { return TACTICS.filter(t => M.tactics[t] >= ADAPT[t].at).map(t => ADAPT[t].id); },
      tactics() { return { ...M.tactics }; },
      style() { return { ...M.style }; },
      meets() { return M.meets; },
      // Hiding places on a level, most used first.
      spots(levelId, min = 0) { const L = level(levelId); return L ? L.spots.filter(s => s.w >= min).sort((a, b) => b.w - a.w).map(s => ({ ...s })) : []; },
      // The learned hiding place at (x, z), if it is one.
      learned(levelId, x, z) {
        const L = level(levelId); if (!L) return null;
        for (const s of L.spots) if (s.w >= LEARNED && Math.hypot(s.x - x, s.z - z) < SPOT_R + .6) return { ...s };
        return null;
      },
      heat(levelId, x, z) { const L = level(levelId); return L ? L.heat[cellKey(x, z)] || 0 : 0; },
      // Where a survivor moving along (vx, vz) is most likely headed: the most-walked cell ahead of them, 6 to 20 m on.
      ahead(levelId, x, z, vx, vz) {
        const L = level(levelId), sp = Math.hypot(vx, vz); if (!L || sp < .5) return null;
        const fx = vx / sp, fz = vz / sp; let best = null, bw = 0;
        for (const k of Object.keys(L.heat)) {
          const i = k.indexOf(','), cx = (+k.slice(0, i) + .5) * CELL, cz = (+k.slice(i + 1) + .5) * CELL;
          const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz); if (d < 6 || d > 20) continue;
          const along = (dx * fx + dz * fz) / d; if (along < .75) continue;
          const w = L.heat[k] * along / (1 + d * .05);
          if (w > bw) { bw = w; best = { x: cx, z: cz }; }
        }
        return best;
      },
      save() { return JSON.parse(JSON.stringify(M)); }
    };
  }

  /* ---------- the brain ---------- */
  // W, the world as the creature senses it (game.js fills it in each frame):
  //   targets: [{id, x, z, yaw, torch, running, crouching, hidden, vx, vz}]  survivors in play
  //   seen(x, z): is that point in some survivor's view, with a clear line?
  //   lit(x, z): is a torch beam on it (in the beam, close enough, clear line)?
  //   place(kind, target): somewhere to appear: 'shadow' (ahead of them, far, where they will see it) or 'behind'
  //       (out of their view, some way back); {x, z} or null
  //   move(pos, x, z, speed, dt): walks pos toward (x, z) the way bodies walk on this level; returns the distance left
  //   rnd(): 0..1
  function createBrain(memory, opts = {}) {
    const T = { ...TUNE, ...(opts.tune || {}) };
    const B = {
      phase: 'dormant', timer: T.graceFirst, pos: { x: 0, z: 0 }, yaw: 0, hp: T.hp, visible: false,
      victim: null, strikeN: 0, levelId: null, litT: 0, seenT: 0, freezeT: 0, goal: null, speed: 0, mode: '',
      firstShow: true, events: [], hurtBy: 0, unseenT: 0, struckHome: false, cueT: 0, misses: 0,
      heads: 0, reel: 0
    };
    const ev = (type, extra) => { B.events.push(extra ? { type, ...extra } : { type }); };
    const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const face = (x, z) => { B.yaw = Math.atan2(x - B.pos.x, z - B.pos.z); };

    function goneFor(base) { const r = opts.rnd ? opts.rnd() : .5; return base + T.gone[0] + (T.gone[1] - T.gone[0]) * r; }
    function to(phase, timer) { B.phase = phase; B.timer = timer; B.litT = 0; B.seenT = 0; B.freezeT = 0; B.unseenT = 0; }
    // In co-op it goes for the straggler: whoever stands farthest from the others (then whoever has no light).
    function pickVictim(targets) {
      let best = null, score = -Infinity;
      for (const t of targets) {
        let near = Infinity; for (const o of targets) if (o !== t) near = Math.min(near, Math.hypot(o.x - t.x, o.z - t.z));
        const s = (Number.isFinite(near) ? near : 0) + (t.torch ? 0 : 3) + (t.hidden ? -2 : 0);
        if (s > score) { score = s; best = t; }
      }
      return best;
    }
    function victimOf(targets) { return targets.find(t => t.id === B.victim) || null; }
    function flee(tactic, W) {
      if (tactic) { const a = memory.escaped(tactic); ev('driven', { tactic }); if (a) ev('learned', { adapt: a.id, line: a.line, kicker: a.kicker }); }
      to('flee', T.fleeMax); B.mode = '';
    }

    function wake(W) {
      const targets = W.targets; if (!targets.length) { B.timer = 2; return; }
      const v = pickVictim(targets);
      let p = W.place('shadow', v);
      if (!p) {
        // Nowhere in view to stand (a closed room, a tight stair): after a few tries it comes from behind instead.
        if (++B.misses < 3) { B.timer = 2; return; }
        p = W.place('behind', v);
        if (!p) { B.timer = 2; return; }
        B.misses = 0; B.victim = v.id; B.pos.x = p.x; B.pos.z = p.z; face(v.x, v.z); B.hp = T.hp; B.visible = true; B.struckHome = false;
        memory.met(); to('stalk', T.stalk); ev('appear', { first: B.firstShow }); ev('stalk'); B.firstShow = false;
        return;
      }
      B.misses = 0;
      B.victim = v.id; B.pos.x = p.x; B.pos.z = p.z; face(v.x, v.z); B.hp = T.hp; B.visible = true; B.struckHome = false;
      memory.met(); to('shadow', T.shadow);
      ev('appear', { first: B.firstShow }); B.firstShow = false;
    }

    // Where to go while stalking, and how: it plans from what it has learned of them.
    function plan(v, W) {
      const level = B.levelId;
      if (v.hidden) {
        const spot = memory.has('sniff') ? memory.learned(level, v.x, v.z) : null;
        if (spot) { B.mode = 'sniff'; return { x: v.x, z: v.z }; }
        B.mode = 'search';
        // It does not know: it prowls near where it lost them, and gives up.
        return { x: v.x + Math.sin(B.timer * .7) * 4, z: v.z + Math.cos(B.timer * .7) * 4 };
      }
      if (memory.has('cutoff') && v.running) {
        const a = memory.ahead(level, v.x, v.z, v.vx || 0, v.vz || 0);
        if (a && dist(a, B.pos) < dist(v, B.pos) + 6) { B.mode = 'cutoff'; return a; }
        B.mode = 'cutoff'; return { x: v.x + (v.vx || 0) * 1.2, z: v.z + (v.vz || 0) * 1.2 };
      }
      if (memory.has('wary') || v.torch) {
        // From behind them, outside the beam: a point a couple of metres back along their view.
        const fx = -Math.sin(v.yaw || 0), fz = -Math.cos(v.yaw || 0);
        if (dist(v, B.pos) > 4.5) { B.mode = 'flank'; return { x: v.x - fx * 2.4, z: v.z - fz * 2.4 }; }
      }
      B.mode = 'close'; return { x: v.x, z: v.z };
    }

    function update(dt, W) {
      B.events.length = 0;
      if (!(dt > 0)) return B;
      dt = Math.min(dt, .1);
      const targets = Array.isArray(W.targets) ? W.targets : [];
      memory.observe(B.levelId, targets, dt);
      memory.calm(dt);
      if (B.phase === 'dead') { B.speed = 0; return B; }
      // Reeling from a shot to the head: whatever it was doing waits.
      if (B.reel > 0) { B.reel -= dt; B.speed = 0; return B; }
      B.timer -= dt; B.cueT -= dt;
      const v = victimOf(targets);

      switch (B.phase) {
        case 'dormant': case 'gone':
          B.visible = false; B.speed = 0;
          if (B.timer <= 0) wake(W);
          break;
        case 'shadow': {
          if (!v) { to('gone', 4); B.visible = false; break; }
          face(v.x, v.z); B.speed = 0;
          if (B.cueT <= 0) { ev('cue', { cue: 'breath' }); B.cueT = 3.5 + 2 * (W.rnd ? W.rnd() : .5); }
          if (W.seen(B.pos.x, B.pos.z)) { B.seenT += dt; if (B.seenT >= T.shadowSeen) { ev('glimpsed'); ev('cue', { cue: 'growl' }); to('slip', 6); } }
          else B.seenT = Math.max(0, B.seenT - dt * .5);
          if (B.phase === 'shadow' && (dist(v, B.pos) < T.shadowNear || B.timer <= 0)) to('slip', 6);
          break;
        }
        case 'slip': {
          // Out of sight, then it comes round behind them.
          if (!v) { to('gone', 4); B.visible = false; break; }
          const ax = B.pos.x - v.x, az = B.pos.z - v.z, l = Math.hypot(ax, az) || 1;
          W.move(B.pos, B.pos.x + ax / l * 8, B.pos.z + az / l * 8, T.flee, dt); B.speed = T.flee; face(B.pos.x + ax, B.pos.z + az);
          if (!W.seen(B.pos.x, B.pos.z)) B.unseenT += dt; else B.unseenT = 0;
          if (B.unseenT > .35 || B.timer <= 0) {
            const p = W.place('behind', v);
            if (p) { B.pos.x = p.x; B.pos.z = p.z; face(v.x, v.z); to('stalk', T.stalk); ev('stalk'); }
            else { B.visible = false; to('gone', 6); }
          }
          break;
        }
        case 'stalk': {
          if (!v) { flee(null, W); break; }
          if (B.cueT <= 0) { ev('cue', { cue: dist(v, B.pos) < 9 ? 'whisper' : 'breath' }); B.cueT = 3 + 2.5 * (W.rnd ? W.rnd() : .5); }
          if (W.lit(B.pos.x, B.pos.z)) {
            B.litT += dt; ev('lit');
            if (B.litT >= (memory.has('shade') ? T.litShade : T.lit)) { ev('cue', { cue: 'scream' }); flee('light', W); break; }
          } else B.litT = Math.max(0, B.litT - dt * .6);
          B.goal = plan(v, W);
          const seen = W.seen(B.pos.x, B.pos.z);
          // Seen in the dark, it goes still for a moment, then comes on slowly; unseen, it moves fast.
          if (seen) { if (B.seenT === 0) B.freezeT = T.freeze; B.seenT += dt; } else B.seenT = 0;
          let speed = seen ? (B.freezeT > 0 ? 0 : T.creep) : T.prowl;
          B.freezeT = Math.max(0, B.freezeT - dt);
          if (B.mode === 'search') speed = Math.min(speed, 2.2);
          B.speed = speed;
          const d = dist(v, B.pos);
          if (speed > 0) W.move(B.pos, B.goal.x, B.goal.z, speed, dt);
          face(v.x, v.z);
          if (B.mode === 'sniff' && d < 2.4) { to('scratch', T.scratch); B.cueT = 0; ev('scratch'); break; }
          if (B.mode === 'search' && B.timer < T.stalk - T.search) { flee('hide', W); break; }
          if (!v.hidden && d < T.strikeRange) { to('windup', T.windup); ev('windup'); ev('cue', { cue: 'scream' }); break; }
          if (B.timer <= 0) flee(v.running ? 'run' : null, W);
          break;
        }
        case 'scratch':
          // At a learned hiding place: it claws at it, loudly, long enough to get out.
          if (!v) { flee(null, W); break; }
          face(v.x, v.z); B.speed = 0;
          if (B.cueT <= 0) { ev('cue', { cue: 'chatter' }); B.cueT = .9; }
          if (W.lit(B.pos.x, B.pos.z)) { B.litT += dt; if (B.litT >= T.lit) { flee('light', W); break; } }
          if (B.timer <= 0) { to('windup', T.windup * .8); ev('windup'); ev('cue', { cue: 'scream' }); }
          break;
        case 'windup':
          if (!v) { flee(null, W); break; }
          face(v.x, v.z); B.speed = 0;
          // A beam in its face now counts double.
          if (W.lit(B.pos.x, B.pos.z)) { B.litT += dt * 2; ev('lit'); if (B.litT >= (memory.has('shade') ? T.litShade : T.lit)) { flee('light', W); break; } }
          if (B.timer <= 0) {
            B.strikeN++; const fx = Math.sin(B.yaw), fz = Math.cos(B.yaw);
            W.move(B.pos, B.pos.x + fx * T.lunge, B.pos.z + fz * T.lunge, 12, .12);
            const home = dist(v, B.pos) <= T.reach;
            B.struckHome = home; if (home) memory.struck();
            ev('strike', { victim: v.id, home }); ev('cue', { cue: 'attack' });
            to('strike', .5);
          }
          break;
        case 'strike':
          B.speed = 0;
          if (B.timer <= 0) {
            // Stepped out of the way: that counts as outrunning it.
            if (B.struckHome) to('flee', T.fleeMax); else flee('run', W);
            B.hurtBy = B.struckHome ? T.relief : 0;
          }
          break;
        case 'flee': {
          let nx = null, nd = Infinity; for (const t of targets) { const d = dist(t, B.pos); if (d < nd) { nd = d; nx = t; } }
          if (nx) { const ax = B.pos.x - nx.x, az = B.pos.z - nx.z, l = Math.hypot(ax, az) || 1;
            W.move(B.pos, B.pos.x + ax / l * 10, B.pos.z + az / l * 10, T.flee, dt); face(B.pos.x + ax, B.pos.z + az); }
          B.speed = T.flee;
          const hidden = !W.seen(B.pos.x, B.pos.z);
          if (hidden) B.unseenT += dt; else B.unseenT = 0;
          if ((nd > T.fleeFar && B.unseenT > .4) || (B.timer <= 0 && hidden) || B.timer < -6) {
            B.visible = false; to('gone', goneFor(B.hurtBy)); B.hurtBy = 0; ev('gone');
          }
          break;
        }
      }
      return B;
    }

    return {
      state: B, TUNE: T,
      update,
      // A new level: it follows on some while after.
      enterLevel(levelId, first) {
        B.levelId = levelKey(levelId); memory.enter(B.levelId);
        B.visible = false; B.victim = null; B.hurtBy = 0; B.events.length = 0; B.firstShow = true;
        B.reel = 0; to(B.heads >= T.heads ? 'dead' : 'dormant', first ? T.graceFirst : T.grace);
      },
      // Shot (damage in creature health points; head: this shot met its head). Returns true when this drove it off or
      // killed it. A shot to the head counts whatever it is doing, and only those can kill it. late: a partner's shot
      // that met its head on their own machine, and may arrive when it has got out of sight here.
      hit(damage, W, head = false, late = false) {
        B.events.length = 0;   // (the game has dealt with the last ones by now)
        if (!(damage > 0) || B.phase === 'dead' || !B.visible && !(head && late)) return false;
        if (head) {
          B.heads++; B.reel = B.visible ? T.reel : 0; ev('head', { heads: B.heads });
          if (B.heads >= T.heads) { B.reel = 0; B.speed = 0; B.mode = ''; B.visible = true; to('dead', 0); ev('died'); return true; }
          if (B.phase === 'shadow') to('slip', 6);
          return false;
        }
        if (B.phase === 'flee' || B.phase === 'strike') return false;
        B.hp -= damage; ev('hurt');
        if (B.hp <= 0) { ev('cue', { cue: 'scream' }); flee('gun', W); return true; }
        if (B.phase === 'shadow') to('slip', 6);
        return false;
      },
      // The shots to the head so far, taken from a save or from the co-op host; a new run starts from none.
      setHeads(n) {
        B.heads = clamp(Math.floor(finite(n, 0)), 0, T.heads);
        const dead = B.heads >= T.heads;
        if (dead !== (B.phase === 'dead')) { B.visible = false; B.reel = 0; to(dead ? 'dead' : 'dormant', T.grace); }
      },
      // Sends it away at once (a level change, a QA reset). A dead one is only taken out of sight.
      banish(seconds) { B.visible = false; B.reel = 0; if (B.phase !== 'dead') to('gone', finite(seconds, 30)); },
      // QA: brings it out now.
      summon(W) { if (B.phase === 'dead') return false; if (B.phase !== 'dormant' && B.phase !== 'gone') to('gone', 0); for (let i = 0; i < 3 && !B.visible; i++) { B.timer = 0; update(.016, W); } return B.visible; },
      // The 9-number frame the host sends its partners (10 per second), and reading one.
      frame(victimIndex = -1) {
        return [Math.round(B.pos.x * 20), Math.round(B.pos.z * 20), Math.round(B.yaw * 100), PHASE_CODES.indexOf(B.phase), B.visible ? 1 : 0, B.strikeN, victimIndex, Math.round(B.speed * 10), B.hp | 0];
      }
    };
  }
  function readFrame(f) {
    if (!Array.isArray(f) || f.length < 9 || !f.every(n => Number.isFinite(n))) return null;
    const phase = PHASE_CODES[f[3] | 0]; if (!phase) return null;
    return { x: clamp(f[0] / 20, -5000, 5000), z: clamp(f[1] / 20, -5000, 5000), yaw: f[2] / 100, phase, visible: f[4] === 1, strikeN: f[5] | 0, victim: f[6] | 0, speed: clamp(f[7] / 10, 0, 20), hp: f[8] | 0 };
  }
  // Does a strike from (x, z) reach a survivor at (px, pz)?
  const strikeLands = (x, z, px, pz) => Math.hypot(px - x, pz - z) <= TUNE.reach;

  return Object.freeze({ VERSION, CELL, LEARNED, TACTICS, ADAPT, TUNE, PHASE_CODES, createMemory, createBrain, readFrame, strikeLands, cleanSave });
});
