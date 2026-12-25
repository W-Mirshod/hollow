/* The danger director: it watches every monster near the survivor and decides how tight the sound should be. No sound of
   its own and no engine: update() takes the monsters as plain facts and answers with levels and moments, which game.js
   turns into music, drums, hushes and stings.
     threat 0..1   how much danger there is right now (music, drums, heart)
     chase         something is hunting close by, with a memory so it does not flicker
     dread 0..1    a hunter closing in that the survivor cannot see
   Moments (update() returns them, usually none):
     contact       the calm is over: a first hunter after a quiet stretch. The world holds its breath, then it hits
     behind        a hunter is close and unseen, at x/z. Always true: it never cries wolf
     release       the last hunter is gone
     omen          a long quiet: something far away, on bearing/distance */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.HollowTension = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TUNING = Object.freeze({
    hunt: 34, roam: 15,                         // metres at which a hunter / a wanderer starts to count
    enter: 30, leave: 40, hold: 3.5,            // the chase: begins inside, ends outside or after so many seconds
    rise: .45, fall: 3.2,                       // seconds for the threat to climb and to let go
    calm: 9, contactGap: 24,                    // quiet needed before a contact counts, and between two
    behindNear: 9, behindFor: .7, behindGap: 15, behindEach: 30,
    omenAfter: [16, 34], omenGap: [26, 60], omenFar: [38, 62]
  });
  const NOTHING = Object.freeze([]);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const follow = (value, target, dt, tau) => value + (target - value) * (1 - Math.exp(-dt / tau));

  function create({ random = Math.random } = {}) {
    const rand = (a, b) => a + clamp(Number(random()) || 0, 0, .999999) * (b - a);
    const seen = new Map();
    const s = { threat: 0, target: 0, chase: false, dread: 0, hunters: 0, nearest: Infinity };
    let clock = 0, fight = 0, quiet = 0, lost = 0, contactAt = -99, behindAt = -99, omenAt = 0, round = 0;
    const counts = { contact: 0, behind: 0, release: 0, omen: 0 };

    function reset() {
      seen.clear(); s.threat = s.target = s.dread = 0; s.chase = false; s.hunters = 0; s.nearest = Infinity;
      quiet = 0; lost = 0; fight = 0; contactAt = behindAt = clock - 99; omenAt = clock + rand(...TUNING.omenAfter);
    }
    /* threats: [{ id, d, x, z, hunting, seen, weight }]. d: metres; seen: on screen with nothing between; weight: 1 a man's
       size, more for a boss. active: the survivor is up and playing; safe: nothing can touch them (grace, an intro). */
    function update(dt, { active = true, safe = false, threats = NOTHING } = {}) {
      const step = clamp(Number(dt) || 0, 0, .5);
      clock += step; round++;
      if (!active) { s.threat = follow(s.threat, 0, step, .6); s.dread = follow(s.dread, 0, step, .4); s.chase = false; return NOTHING; }
      let calm = 1, dread = 0, hunters = 0, nearest = Infinity, close = Infinity, first = null, behind = null, out = null;
      for (const t of threats) {
        const d = t.d;
        if (!(d >= 0)) continue;
        let was = seen.get(t.id);
        if (!was) seen.set(t.id, was = { d, speed: 0, unseen: 0, told: -99, round });
        // Metres a second towards the survivor, smoothed: something running in counts for more than something standing.
        // Faster than anything runs is a jump (a rise from the ground, a survivor set down elsewhere), not an approach.
        const rate = step > 0 ? (was.d - d) / step : 0;
        was.speed = Math.abs(rate) > 18 ? 0 : follow(was.speed, rate, step, .35);
        was.d = d; was.round = round; was.unseen = t.seen ? 0 : was.unseen + step;
        const range = t.hunting ? TUNING.hunt : TUNING.roam;
        nearest = Math.min(nearest, d);
        if (t.hunting && d < TUNING.leave) { hunters++; if (d < close) { close = d; first = t; } }
        if (d >= range) continue;
        const near = Math.pow(1 - d / range, 1.15), rush = 1 + .4 * clamp(was.speed / 5, 0, 1);
        calm *= 1 - clamp(near * rush * (t.hunting ? .85 : .32) * (t.weight || 1), 0, .97);
        if (!t.hunting || t.seen) continue;
        if (d < 24) dread = Math.max(dread, (24 - d) / 19);
        if (d < TUNING.behindNear && was.unseen > TUNING.behindFor && was.speed > .25 && clock - was.told > TUNING.behindEach && (!behind || d < behind.d)) behind = t;
      }
      for (const [id, was] of seen) if (was.round !== round) seen.delete(id);
      s.nearest = nearest; s.hunters = hunters; s.target = safe ? 0 : 1 - calm;
      s.threat = follow(s.threat, s.target, step, s.target > s.threat ? TUNING.rise : TUNING.fall);
      dread = safe ? 0 : clamp(dread, 0, 1); s.dread = dread * dread * (3 - 2 * dread);
      // Dread is for what is coming. Once the fight is on it steps back, and the drums and the monsters have the room.
      if (s.chase) fight += step; else fight = Math.max(0, fight - step * 2);
      s.dread *= 1 - .65 * clamp((fight - 6) / 6, 0, 1);

      const say = (type, more) => { counts[type]++; (out || (out = [])).push({ type, ...more }); };
      if (!safe && close < TUNING.enter) {
        lost = 0;
        if (!s.chase) {
          s.chase = true;
          if (quiet >= TUNING.calm && clock - contactAt > TUNING.contactGap) { contactAt = clock; say('contact', { id: first.id, x: first.x, z: first.z, d: close, seen: !!first.seen }); behindAt = clock - TUNING.behindGap * .7; }
        }
      } else if (s.chase && (close > TUNING.leave || safe) && (lost += step) > TUNING.hold) { s.chase = false; say('release'); }
      if (!safe && behind && clock - behindAt > TUNING.behindGap) {
        behindAt = clock; seen.get(behind.id).told = clock; say('behind', { id: behind.id, x: behind.x, z: behind.z, d: behind.d });
      }
      // Quiet is only quiet when nothing hunts and nothing stands near.
      if (s.chase || s.target > .22) { quiet = 0; omenAt = clock + rand(...TUNING.omenAfter); }
      else {
        quiet += step;
        if (!safe && clock >= omenAt) { omenAt = clock + rand(...TUNING.omenGap); say('omen', { bearing: rand(0, Math.PI * 2), distance: rand(...TUNING.omenFar) }); }
      }
      return out || NOTHING;
    }
    const snapshot = () => ({ ...s, nearest: Number.isFinite(s.nearest) ? s.nearest : null, quiet, tracked: seen.size, counts: { ...counts } });
    reset();
    return Object.freeze({ update, reset, snapshot, get threat() { return s.threat; }, get chase() { return s.chase; }, get dread() { return s.dread; } });
  }
  return Object.freeze({ create, TUNING });
});
