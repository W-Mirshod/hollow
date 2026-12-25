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
     boss          a boss hunts: the one time everything may be thrown at it
     omen          a long quiet: something far away, on bearing/distance
   Every monster has a level (LEVEL_OF): small, average, hunter (the Follower), boss. The level says how loud it is, how
   often it may speak (voice()) and how far the music may go for it (drama). Small ones are quiet and rare, so that a boss
   is heard as one. */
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
    behindNear: 9, behindFor: .7, behindGap: 25, behindEach: 45,
    bossNear: 45, bossEach: 90,
    omenAfter: [25, 45], omenGap: [45, 100], omenFar: [38, 62]
  });
  const SMALL = 1, AVERAGE = 2, HUNTER = 3, BOSS = 4;
  const LEVEL_OF = Object.freeze({
    zombie: SMALL, crawler: SMALL, skull: SMALL, hound: SMALL, drowned: SMALL, mimic: SMALL,
    ghoul: AVERAGE, burnt: AVERAGE, wraith: AVERAGE, fiend: AVERAGE, stonewing: AVERAGE, maw: AVERAGE, shade: AVERAGE, mourner: AVERAGE,
    ringer: AVERAGE, ashen: AVERAGE, lurker: AVERAGE, grinner: AVERAGE,
    follower: HUNTER, colossus: BOSS, eclipsed: BOSS, mother: BOSS, brute: BOSS, butcher: BOSS
  });
  // How far the music may go for the strongest thing hunting, and what a crowd of small ones adds.
  const DRAMA = Object.freeze([.3, .3, .6, .8, 1]), CROWD = .025, CROWDED = .25;
  // Per level: [loudness, farthest m, seconds before any other of that level may do the same].
  const VOICES = Object.freeze([null,
    { murmur: [.26, 12, 9], alert: [.34, 30, 9], attack: [.4, 12, 3], pain: null, death: [.32, 20, .8] },
    { murmur: [.45, 20, 7], alert: [.6, 36, 5], attack: [.62, 18, 1.8], pain: [.5, 16, 5], death: [.62, 30, .5] },
    { murmur: [.6, 22, 8], alert: [.85, 45, 4], attack: [.9, 24, 1], pain: [.7, 24, 3], death: [1, 60, 0] },
    { murmur: [.85, 60, 3.5], alert: [1, 70, 0], attack: [1, 60, 0], pain: [.9, 40, 3.5], death: [1, 80, 0] }]);
  const DOING = Object.freeze({ spot: 'alert', notice: 'alert', wake: 'alert', scream: 'alert', attack: 'attack', pain: 'pain', death: 'death' });
  const levelOf = species => LEVEL_OF[species] || AVERAGE;
  const NOTHING = Object.freeze([]);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const follow = (value, target, dt, tau) => value + (target - value) * (1 - Math.exp(-dt / tau));

  function create({ random = Math.random } = {}) {
    const rand = (a, b) => a + clamp(Number(random()) || 0, 0, .999999) * (b - a);
    const seen = new Map();
    const s = { threat: 0, target: 0, chase: false, dread: 0, hunters: 0, nearest: Infinity, level: 0, drama: DRAMA[0] };
    let clock = 0, fight = 0, quiet = 0, lost = 0, contactAt = -99, behindAt = -99, omenAt = 0, round = 0;
    const spoke = new Map(), bosses = new Map();
    let murmured = -99;
    const counts = { boss: 0, contact: 0, behind: 0, release: 0, omen: 0 };

    function reset() {
      seen.clear(); spoke.clear(); murmured = -99; s.level = 0; s.drama = DRAMA[0]; s.threat = s.target = s.dread = 0; s.chase = false; s.hunters = 0; s.nearest = Infinity;
      quiet = 0; lost = 0; fight = 0; contactAt = behindAt = clock - 99; omenAt = clock + rand(...TUNING.omenAfter);
    }
    /* May this monster say it now, and how loud (0: no)? One voice stands for the pack, small ones keep to themselves, and
       in front of a boss the rest only murmur under it. `must`: the moment was already chosen, only its loudness is asked. */
    function voice(species, cue, d, must = false) {
      const level = levelOf(species), doing = DOING[cue] || 'murmur', rule = VOICES[level][doing];
      if (!rule) return 0;
      const [loud, far, gap] = rule, key = level + doing, bossy = s.level === BOSS && level < HUNTER;
      if (!must) {
        if (d > far || clock - (spoke.has(key) ? spoke.get(key) : -99) < gap) return 0;
        if (doing === 'murmur' && level < BOSS && (bossy || clock - murmured < 2.5)) return 0;
      }
      spoke.set(key, clock);
      if (doing === 'murmur') murmured = clock;
      return bossy ? loud * .6 : loud;
    }
    /* threats: [{ id, d, x, z, hunting, seen, weight }]. d: metres; seen: on screen with nothing between; weight: 1 a man's
       size, more for a boss; level: see LEVEL_OF, none: no limit on the music. active: the survivor is up and playing;
       safe: nothing can touch them (grace, an intro). */
    function update(dt, { active = true, safe = false, threats = NOTHING } = {}) {
      const step = clamp(Number(dt) || 0, 0, .5);
      clock += step; round++;
      if (!active) { s.threat = follow(s.threat, 0, step, .6); s.dread = follow(s.dread, 0, step, .4); s.chase = false; return NOTHING; }
      let calm = 1, level = 0, crowd = 0, big = null, dread = 0, hunters = 0, nearest = Infinity, close = Infinity, first = null, behind = null, out = null;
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
        if (t.hunting && d < TUNING.leave) {
          const l = t.level || BOSS;
          hunters++; crowd += l === SMALL ? 1 : 0; if (d < close) close = d;
          if (l > level) { level = l; first = t; } else if (l === level && d < first.d) first = t;
        }
        if (t.hunting && t.level === BOSS && d < TUNING.bossNear && clock - (bosses.has(t.id) ? bosses.get(t.id) : -999) > TUNING.bossEach) big = t;
        else if (t.hunting && t.level === BOSS && bosses.has(t.id)) bosses.set(t.id, clock);
        if (d >= range) continue;
        const near = Math.pow(1 - d / range, 1.15), rush = 1 + .4 * clamp(was.speed / 5, 0, 1);
        calm *= 1 - clamp(near * rush * (t.hunting ? .85 : .32) * (t.weight || 1), 0, .97);
        if (!t.hunting || t.seen) continue;
        if (d < 24) dread = Math.max(dread, (24 - d) / 19);
        if (d < TUNING.behindNear && was.unseen > TUNING.behindFor && was.speed > .25 && clock - was.told > TUNING.behindEach && (!behind || d < behind.d)) behind = t;
      }
      for (const [id, was] of seen) if (was.round !== round) seen.delete(id);
      const most = Math.min(1, DRAMA[level] + (level < HUNTER ? Math.min(CROWDED, crowd * CROWD) : 0));
      s.level = level; s.drama = follow(s.drama, most, step, most > s.drama ? .3 : 4);
      s.nearest = nearest; s.hunters = hunters; s.target = safe ? 0 : Math.min(1 - calm, most);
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
          if (quiet >= TUNING.calm && clock - contactAt > TUNING.contactGap) { contactAt = clock; if (!big) say('contact', { id: first.id, level, x: first.x, z: first.z, d: first.d, seen: !!first.seen }); behindAt = clock - TUNING.behindGap * .7; }
        }
      } else if (s.chase && (close > TUNING.leave || safe) && (lost += step) > TUNING.hold) { s.chase = false; say('release'); }
      if (!safe && big) { for (const [id, at] of bosses) if (clock - at > TUNING.bossEach) bosses.delete(id); bosses.set(big.id, clock); behindAt = contactAt = clock; say('boss', { id: big.id, level: BOSS, x: big.x, z: big.z, d: big.d }); }
      if (!safe && behind && clock - behindAt > TUNING.behindGap) {
        behindAt = clock; seen.get(behind.id).told = clock; say('behind', { id: behind.id, level: behind.level || BOSS, x: behind.x, z: behind.z, d: behind.d });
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
    return Object.freeze({ update, voice, reset, snapshot, get threat() { return s.threat; }, get chase() { return s.chase; }, get dread() { return s.dread; }, get level() { return s.level; }, get drama() { return s.drama; } });
  }
  return Object.freeze({ create, TUNING, LEVEL_OF, levelOf, SMALL, AVERAGE, HUNTER, BOSS });
});
