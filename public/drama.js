/* Drama: the moments that make a run feel like a film. A level opens on a short establishing shot under letterbox
   bars with its title; going down tips the view to the floor and drains the colour while the heart pounds; the last
   quarter of health narrows the view to the beat; a claw that only just misses whips past with a moment of slow
   motion; a hunter seen for the first time close up hits a stinger after a beat of silence, while unseen hunters
   closing in swell a low dread; a boss falling or a wave beaten lands in slow motion.
   Pure (no THREE, no DOM, no audio): the game says what happened and reads back one pose object per frame. Nothing
   here allocates per frame. Time scaling is solo only (the caller says co-op) and follows the effects preference;
   every camera offset follows the motion preference. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowDrama = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const TUNING = deepFreeze({
    // The establishing shot. length: seconds (outdoors a little longer, the camera has further to come); skip: how
    // fast a skipped shot rushes on into the eyes; reduced: the title alone, with reduced motion. back/up/side: where
    // the camera starts, from the survivor's eyes (clipped by the caller's clearance); ahead: how far ahead it looks;
    // orbit: outdoors it swings round this far (rad) as it comes down; dutch: a slight tilt that levels out.
    intro: { length: 4.2, outdoor: 4.6, skip: .45, reduced: 2.6, land: .08,
      indoor: { back: 3.4, up: 1.25, side: .7, ahead: 9, dutch: .05, orbit: .26 },
      open: { back: 10, up: 7.5, side: 3.2, ahead: 24, dutch: .07, orbit: .6 } },
    // Going down. fall: seconds to the floor; roll/pitch: how far the view tips (rad) as it falls, hold: where it rests
    // while down; rise: seconds to get back up; drain: colour taken; vignette and tunnel: how much the edges close;
    // sway: laboured breathing; fov: degrees narrower while down; muffle: how far the world goes dull.
    knock: { fall: .42, roll: .4, hold: .13, pitch: .2, rest: .05, rise: .85, drain: .55, vignette: .38, tunnel: .22,
      sway: .03, fov: -4, muffle: .55, pulse: .55 },
    // Below `from` health: the view narrows and darkens on each heartbeat, fully by `full`.
    critical: { from: 25, full: 8, drain: .5, vignette: .3, tunnel: .22, pulse: .5, muffle: .4, throb: .006 },
    // The blow that takes the survivor under `critical.from`: slow motion for `length` s at `scale` (solo).
    adrenaline: { length: .65, scale: .3, cooldown: 14 },
    // A creature's rush that comes within `slack` m of its reach and leaves without a blow, inside `window` s.
    miss: { cooldown: 9, length: .28, scale: .35, window: .95, slack: .95, inside: .55, fov: -2.5, recent: .8 },
    // First sight of a hunter within `range` m: once per encounter (forgotten after `forget` s out of sight or past
    // `far` m), one per `cooldown` s; the dread cuts out for `cut` s and the stinger lands `delay` s into the silence.
    reveal: { range: 12, far: 26, forget: 9, cooldown: 22, cut: 2.4, delay: .16, fov: -3 },
    // Unseen hunters closing in: the caller's 0..1 target, eased up over `rise` s and down over `fall` s.
    dread: { rise: 1.4, fall: .7, cut: .05 },
    // A boss falling, a wave beaten.
    climax: { boss: { length: 1.7, scale: .25, bars: .62, fov: -7, hold: 2.8, roll: .035 },
      // No bars for a wave: the fight goes on and the HUD (hidden under bars) is still needed.
      wave: { length: .9, scale: .45, bars: 0, fov: -3, hold: 1.5, roll: .015 } },
    // Slow motion eases in over `attack` s and back out over the last `release` of its length.
    slow: { attack: .05, release: .4, min: .2 },
    maxDt: .1
  });
  const KINDS = Object.freeze(['boss', 'wave']);
  function deepFreeze(o) { for (const k in o) if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]); return Object.freeze(o); }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const num = (v, d) => typeof v === 'number' && Number.isFinite(v) ? v : d;
  const smoothstep = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const smoother = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a <= -Math.PI ? a + TAU : a; };
  const bump = x => Math.exp(-x * x);
  // A heartbeat seen as light: a sharp "lub" at the beat and a softer "dub" `gap` s after it.
  function beatShape(since, gap) {
    if (!(since >= 0)) return 0;
    return clamp(bump(since / .075) + .6 * bump((since - gap) / .075), 0, 1);
  }
  // Slow motion envelope: 1 -> scale over `attack`, held, back to 1 over the last `release` part of `length`.
  function slowCurve(t, length, scale) {
    const S = TUNING.slow;
    if (!(t >= 0) || t >= length) return 1;
    const into = smoothstep(0, S.attack, t), out = smoothstep(length * (1 - S.release), length, t);
    return 1 - (1 - scale) * into * (1 - out);
  }

  function create(options) {
    const raw = options && typeof options === 'object' ? options.seed : options;
    let rngState = Number.isFinite(raw) ? raw | 0 : 2027;
    const rng = () => {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let r = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    const pose = {
      timeScale: 1, bars: 0, locked: false, title: false,
      // Added to the survivor's own view (radians, degrees for fov) by the caller.
      view: { pitch: 0, yaw: 0, roll: 0, fov: 0 },
      // The establishing shot: an absolute world camera (y up, yaw/pitch as the game's camera), blended by weight.
      cine: { weight: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
      // Picture: saturation multiplier, vignette and tunnel added, pulse (0..1, the beat), exposure multiplier.
      post: { saturation: 1, vignette: 0, tunnel: 0, pulse: 0, exposure: 1 },
      muffle: 0, dread: 0, beat: 0,
      // One-off cues this frame, for the caller to sound: 'impact' (the body hits the floor), 'introEnd'.
      events: []
    };
    const input = { play: false, health: 100, down: false, coop: false, motion: true, effects: true, bpm: 60, since: -1 };
    const intro = { on: false, t: 0, length: 0, skipAt: -1, reduced: false, outdoor: false, x: 0, y: 0, z: 0, yaw: 0,
      back: 0, up: 0, side: 0, orbit: 0, ahead: 0, dutch: 0, code: '', name: '', sub: '', count: 0 };
    const knock = { on: false, t: 0, side: 1, up: -1, impact: false, count: 0 };
    const slow = { t: 0, length: 0, scale: 1, kind: '' };
    const climax = { t: 0, hold: 0, bars: 0, fov: 0, roll: 0, kind: '', count: 0 };
    const cool = { adrenaline: 0, miss: 0, reveal: 0 };
    const counts = { adrenaline: 0, miss: 0, reveal: 0, climax: 0 };
    const dread = { target: 0, level: 0, cut: 0 };
    const watched = new Map(), sighted = new Map();
    let clock = 0, beatClock = 0, lastHealth = 100, hurtAt = -1e9, hurts = 0, missFov = 0, revealFov = 0;
    const last = { miss: null, reveal: null, climax: null };

    function reset() {
      intro.on = false; intro.t = 0; intro.skipAt = -1;
      knock.on = false; knock.t = 0; knock.up = -1; knock.impact = false;
      slow.t = slow.length = 0; slow.scale = 1; slow.kind = '';
      climax.t = climax.hold = 0; climax.kind = '';
      cool.adrenaline = cool.miss = cool.reveal = 0;
      dread.target = dread.level = dread.cut = 0;
      watched.clear(); sighted.clear();
      lastHealth = 100; hurtAt = -1e9; missFov = revealFov = 0;
      pose.timeScale = 1; pose.bars = 0; pose.locked = false; pose.title = false;
      pose.view.pitch = pose.view.yaw = pose.view.roll = pose.view.fov = 0;
      pose.cine.weight = 0; pose.post.saturation = pose.post.exposure = 1;
      pose.post.vignette = pose.post.tunnel = pose.post.pulse = 0; pose.muffle = pose.dread = pose.beat = 0;
      pose.events.length = 0;
    }

    /* ---------- the establishing shot ---------- */
    // o: { code, name, sub, eye: {x, y, z}, yaw, outdoor, motion, back, up (clearance, m), side (+1 right, -1 left) }.
    function startIntro(o) {
      const opts = o && typeof o === 'object' ? o : {};
      const eye = opts.eye && typeof opts.eye === 'object' ? opts.eye : {};
      const I = TUNING.intro, outdoor = !!opts.outdoor, shot = outdoor ? I.open : I.indoor;
      intro.on = true; intro.t = 0; intro.skipAt = -1; intro.count++;
      intro.reduced = opts.motion === false; intro.outdoor = outdoor;
      intro.length = intro.reduced ? I.reduced : outdoor ? I.outdoor : I.length;
      intro.x = num(eye.x, 0); intro.y = num(eye.y, 1.6); intro.z = num(eye.z, 0); intro.yaw = num(opts.yaw, 0);
      intro.back = clamp(num(opts.back, shot.back), 0, shot.back); intro.up = clamp(num(opts.up, shot.up), 0, shot.up);
      const side = num(opts.side, rng() < .5 ? -1 : 1) < 0 ? -1 : 1;
      intro.side = side * shot.side * (intro.back / Math.max(.01, shot.back)); intro.orbit = side * shot.orbit;
      intro.ahead = shot.ahead; intro.dutch = -side * shot.dutch;
      intro.code = String(opts.code || ''); intro.name = String(opts.name || ''); intro.sub = String(opts.sub || '');
      return true;
    }
    // Any key, click or tap: the shot rushes on into the eyes. True when the press was taken by the shot.
    function skipIntro() {
      if (!intro.on) return false;
      if (intro.reduced) { intro.t = Math.max(intro.t, intro.length - .5); return false; }
      if (intro.skipAt >= 0) return progress() < .9;
      if (progress() >= .9) return false;
      intro.skipAt = intro.t;
      return true;
    }
    // 0..1 along the shot (a skipped shot runs out its remainder in TUNING.intro.skip seconds).
    function progress() {
      if (!intro.on) return 1;
      if (intro.skipAt < 0) return clamp(intro.t / intro.length, 0, 1);
      const s0 = clamp(intro.skipAt / intro.length, 0, 1);
      return s0 + (1 - s0) * clamp((intro.t - intro.skipAt) / TUNING.intro.skip, 0, 1);
    }
    // The shot's camera this frame for the survivor's live eye (x, y, z, yaw, pitch): it ends exactly there.
    function cinema(x, y, z, yaw, pitch) {
      const C = pose.cine;
      if (!intro.on || intro.reduced || !input.motion) { C.weight = 0; return C; }
      const u = progress(), e = smoother(u), k = 1 - e;
      x = num(x, intro.x); y = num(y, intro.y); z = num(z, intro.z); yaw = num(yaw, intro.yaw); pitch = num(pitch, 0);
      // Start: behind and above the eyes as the shot began, off to one side, swung round by the orbit as it comes in.
      const a = intro.yaw + intro.orbit * k, bx = Math.sin(a), bz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
      const back = intro.back * k, up = intro.up * Math.pow(k, 1.15), side = intro.side * k;
      C.x = x + bx * back + rx * side; C.y = y + up; C.z = z + bz * back + rz * side;
      // Looks at a point ahead of where the survivor stood, sliding to straight down their own line of sight.
      const f0x = -Math.sin(intro.yaw), f0z = -Math.cos(intro.yaw), cp = Math.cos(pitch);
      const tx = (intro.x + f0x * intro.ahead) * k + (x - Math.sin(yaw) * cp * intro.ahead) * e;
      const ty = (intro.y - .35) * k + (y + Math.sin(pitch) * intro.ahead) * e;
      const tz = (intro.z + f0z * intro.ahead) * k + (z - Math.cos(yaw) * cp * intro.ahead) * e;
      const dx = tx - C.x, dy = ty - C.y, dz = tz - C.z;
      C.yaw = Math.atan2(-dx, -dz); C.pitch = Math.atan2(dy, Math.hypot(dx, dz)); C.roll = intro.dutch * k;
      // At the very end the shot is the survivor's own view: fade the last few percent so nothing pops.
      C.weight = 1 - smoothstep(1 - TUNING.intro.land, 1, u);
      return C;
    }
    function stepIntro(dt) {
      if (!intro.on) { pose.bars = 0; pose.title = false; pose.locked = false; return; }
      intro.t += dt;
      const u = progress();
      if (intro.reduced) {
        pose.bars = 0; pose.locked = false; pose.title = intro.t < intro.length - .45;
      } else {
        pose.bars = smoothstep(0, .12, u) * (1 - smoothstep(.8, 1, u));
        pose.title = u > .05 && u < .84;
        pose.locked = u < .92;
      }
      if (u >= 1 || intro.t >= intro.length + 1) {
        intro.on = false; pose.bars = 0; pose.title = false; pose.locked = false; pose.cine.weight = 0;
        pose.events.push('introEnd');
      }
    }

    /* ---------- going down and getting up ---------- */
    function knockdown(side) {
      if (knock.on && knock.up < 0) return false;
      knock.on = true; knock.t = 0; knock.up = -1; knock.impact = false; knock.count++;
      knock.side = num(side, 0) ? (side < 0 ? -1 : 1) : (rng() < .5 ? -1 : 1);
      return true;
    }
    function getUp() { if (!knock.on || knock.up >= 0) return false; knock.up = 0; return true; }
    // Weight of the downed look and its camera (1 down, easing to 0 as they rise).
    function knockWeight() {
      if (!knock.on) return 0;
      return knock.up < 0 ? 1 : 1 - smoothstep(0, TUNING.knock.rise, knock.up);
    }
    function stepKnock(dt) {
      if (!knock.on) return;
      knock.t += dt;
      if (knock.up >= 0) { knock.up += dt; if (knock.up >= TUNING.knock.rise) { knock.on = false; return; } }
      if (!knock.impact && knock.t >= TUNING.knock.fall) { knock.impact = true; pose.events.push('impact'); }
    }

    /* ---------- slow motion ---------- */
    function slowMo(kind, length, scale) {
      if (input.coop || !input.effects) return false;
      const S = TUNING.slow, s = clamp(scale, S.min, 1);
      // A stronger moment takes over; a weaker one never cuts a stronger one short.
      const now = slowCurve(slow.t, slow.length, slow.scale);
      if (slow.length > 0 && slow.t < slow.length && now < s) return false;
      slow.t = 0; slow.length = length; slow.scale = s; slow.kind = kind;
      return true;
    }

    /* ---------- hurts, near misses, reveals ---------- */
    // A blow landed (health after it). Crossing under the critical line in solo: adrenaline.
    function hurt(health) {
      const h = num(health, lastHealth), from = TUNING.critical.from, A = TUNING.adrenaline;
      hurtAt = clock; hurts++;
      let fired = false;
      if (lastHealth >= from && h < from && h > 0 && cool.adrenaline <= 0 && !input.coop && input.effects) {
        fired = slowMo('adrenaline', A.length, A.scale);
        if (fired) { cool.adrenaline = A.cooldown; counts.adrenaline++; }
      }
      lastHealth = h;
      return fired;
    }
    // A miss close by: x is the side it came from on screen (-1 left .. 1 right). True when it plays.
    function nearMiss(x, kind) {
      const M = TUNING.miss;
      if (cool.miss > 0 || clock - hurtAt < M.recent || (intro.on && !intro.reduced) || !input.play) return false;
      cool.miss = M.cooldown; counts.miss++; missFov = 1;
      last.miss = { x: clamp(num(x, 0), -1, 1), kind: String(kind || 'rush'), at: clock };
      slowMo('miss', M.length, M.scale);
      return true;
    }
    // Every creature that could rush the survivor, every frame (or sub-step): id, its distance (m), the distance at
    // which its blow lands, whether it is rushing (a lunge or a fast charge) and the side it is on (-1..1).
    // Returns true when a rush ends as a near miss (the caller flinches the view toward `x`).
    function watch(id, dist, reach, rushing, x) {
      const M = TUNING.miss;
      let w = watched.get(id);
      if (!w) { w = { on: false, start: 0, min: 99, hurts: 0, x: 0 }; watched.set(id, w); }
      dist = num(dist, 99); reach = Math.max(.1, num(reach, 1));
      if (!w.on) {
        if (rushing && dist < reach + M.slack) { w.on = true; w.start = clock; w.min = dist; w.hurts = hurts; w.x = num(x, 0); }
        return false;
      }
      if (dist < w.min) { w.min = dist; w.x = num(x, w.x); }
      const over = dist > reach + M.slack + .6 || clock - w.start > M.window || (!rushing && dist > reach + .15);
      if (!over) return false;
      w.on = false;
      if (w.hurts !== hurts || w.min < reach * M.inside || w.min > reach + M.slack) return false;
      return nearMiss(w.x, 'rush');
    }
    // A creature in (or out of) view: id, distance, whether the survivor can see it, whether it is hunting.
    // dt: time since this creature was last reported. Returns true when this is the reveal.
    function sight(id, dist, seen, hunting, dt) {
      const R = TUNING.reveal;
      let s = sighted.get(id);
      if (!s) { s = { revealed: false, away: 0 }; sighted.set(id, s); }
      dist = num(dist, 99);
      if (seen && hunting && dist < R.range) {
        s.away = 0;
        if (s.revealed) return false;
        s.revealed = true;
        if (cool.reveal > 0 || (intro.on && !intro.reduced) || !input.play) return false;
        cool.reveal = R.cooldown; counts.reveal++; revealFov = 1; dread.cut = R.cut;
        last.reveal = { id, dist: Math.round(dist * 10) / 10, at: clock };
        return true;
      }
      if (!seen || dist > R.far || !hunting) { s.away += Math.max(0, num(dt, 0)); if (s.away > R.forget) s.revealed = false; }
      return false;
    }
    function forget(id) { watched.delete(id); sighted.delete(id); }
    // Unseen hunters closing in: 0 (none) .. 1 (one right behind).
    function setDread(target) { dread.target = clamp(num(target, 0), 0, 1); }

    /* ---------- climaxes ---------- */
    function climaxBeat(kind) {
      const k = KINDS.includes(kind) ? kind : 'wave', C = TUNING.climax[k];
      climax.t = 0; climax.hold = C.hold; climax.bars = C.bars; climax.fov = C.fov; climax.roll = C.roll * (rng() < .5 ? -1 : 1);
      climax.kind = k; climax.count++; counts.climax++;
      last.climax = { kind: k, at: clock };
      slowMo(k, C.length, C.scale);
      return true;
    }

    /* ---------- the frame ---------- */
    // in: { play, health, down, coop, motion, effects, bpm (the heart's rate), since (s since the heart's last beat,
    // -1 when unknown) }.
    function update(dt, inp) {
      const I = inp && typeof inp === 'object' ? inp : {};
      dt = num(dt, 0); dt = dt > 0 ? Math.min(dt, TUNING.maxDt) : 0;
      input.play = !!I.play; input.down = !!I.down; input.coop = !!I.coop;
      input.motion = I.motion !== false; input.effects = I.effects !== false;
      input.bpm = clamp(num(I.bpm, 60), 40, 200); input.since = num(I.since, -1);
      const health = clamp(num(I.health, 100), 0, 1000);
      pose.events.length = 0;
      clock += dt;
      for (const k in cool) cool[k] = Math.max(0, cool[k] - dt);
      // Health as the frame begins: a blow later in this frame (hurt) is measured from here.
      lastHealth = health;

      stepIntro(dt);
      stepKnock(dt);
      if (slow.length > 0) { slow.t += dt; if (slow.t >= slow.length) { slow.length = 0; slow.kind = ''; } }
      pose.timeScale = input.coop || !input.effects ? 1 : slowCurve(slow.t, slow.length, slow.scale);
      if (climax.hold > 0) { climax.t += dt; if (climax.t >= climax.hold) { climax.hold = 0; climax.kind = ''; } }
      missFov *= Math.exp(-dt * 5); revealFov *= Math.exp(-dt * 3.2);
      if (missFov < 1e-4) missFov = 0; if (revealFov < 1e-4) revealFov = 0;

      // The heartbeat, as light: from the heart's own clock when the caller knows it, else our own at its rate.
      const gap = .3 - .1 * clamp((input.bpm - 60) / 90, 0, 1);
      beatClock = (beatClock + dt * input.bpm / 60) % 1;
      const beat = input.since >= 0 ? beatShape(input.since, gap) : beatShape(beatClock * 60 / input.bpm, gap);
      pose.beat = beat;

      // Dread eases toward its target, and cuts out for a reveal.
      const D = TUNING.dread;
      if (dread.cut > 0) { dread.cut = Math.max(0, dread.cut - dt); dread.level *= Math.exp(-dt / D.cut); }
      else dread.level += (dread.target - dread.level) * (1 - Math.exp(-dt / (dread.target > dread.level ? D.rise : D.fall)));
      if (!input.play) dread.level *= Math.exp(-dt / D.fall);
      if (dread.level < 1e-4) dread.level = 0;
      pose.dread = dread.level;

      // Picture and camera, composed from every moment that is on.
      const K = TUNING.knock, CR = TUNING.critical, kw = knockWeight();
      const crit = input.play && !input.down && health > 0 ? smoothstep(CR.from, CR.full, health) : 0;
      const slowness = 1 - pose.timeScale;
      // Effects off keeps the state readable (half the drain and the dark edge) but drops the pulse, blur and muffle.
      const P = pose.post, fx = input.effects ? 1 : 0, soft = fx ? 1 : .5;
      P.saturation = 1 - (1 - (1 - K.drain * kw) * (1 - CR.drain * crit) * (1 - .25 * slowness)) * soft;
      P.pulse = fx * Math.max(kw * K.pulse, crit * CR.pulse) * beat;
      P.vignette = (K.vignette * kw + CR.vignette * crit) * soft + .35 * P.pulse;
      // The tunnel (postfx's radial blur) pulls in with each heartbeat and in slow motion, and lets go in between, so
      // its taps are not paid for on every frame of a long stay on the floor or under a quarter health.
      const peak = beat > .08 ? (beat - .08) / .92 : 0;
      P.tunnel = fx * Math.max(.9 * slowness, Math.min(1, 1.2 * Math.max(K.tunnel * kw, CR.tunnel * crit) * peak));
      P.exposure = 1 - (.12 * kw + .06 * crit * beat * fx) * soft;
      pose.muffle = fx * Math.max(K.muffle * kw, CR.muffle * crit, .5 * slowness);

      const V = pose.view, mo = input.motion ? 1 : 0;
      let roll = 0, pitch = 0, fov = 0;
      if (kw > 0) {
        const fall = clamp(knock.t / K.fall, 0, 1), after = Math.max(0, knock.t - K.fall);
        const settle = smoothstep(0, .7, after), wobble = .06 * Math.exp(-after * 6) * Math.sin(after * 15);
        roll = knock.side * (fall < 1 ? K.roll * fall * fall : K.hold + (K.roll - K.hold) * (1 - settle) + wobble);
        pitch = fall < 1 ? -K.pitch * fall : -K.pitch + (K.pitch + K.rest) * settle;
        roll += K.sway * Math.sin(TAU * .21 * clock) * settle; pitch += K.sway * .5 * Math.sin(TAU * .17 * clock + 1) * settle;
        roll *= kw; pitch *= kw; fov += K.fov * kw;
      }
      if (crit > 0) { roll += .012 * crit * Math.sin(TAU * .13 * clock); pitch -= CR.throb * crit * beat; fov -= 1.5 * crit * beat; }
      fov += TUNING.miss.fov * missFov + TUNING.reveal.fov * revealFov;
      if (climax.hold > 0) {
        const c = climax.t / climax.hold, inn = smoothstep(0, .12, c), out = 1 - smoothstep(.55, 1, c);
        fov += climax.fov * inn * out; roll += climax.roll * inn * out;
      }
      V.roll = mo ? roll : 0; V.pitch = mo ? pitch : 0; V.yaw = 0; V.fov = mo ? fov : 0;
      // Bars: the shot's, or a climax's.
      if (climax.hold > 0) {
        const c = climax.t / climax.hold;
        pose.bars = Math.max(pose.bars, climax.bars * smoothstep(0, .1, c) * (1 - smoothstep(.7, 1, c)));
      }
      if (!intro.on) pose.cine.weight = 0;
      return pose;
    }

    function snapshot() {
      return {
        clock, timeScale: pose.timeScale, bars: pose.bars, locked: pose.locked, title: pose.title,
        intro: { on: intro.on, t: intro.t, length: intro.length, progress: intro.on ? progress() : 1, reduced: intro.reduced,
          skipped: intro.skipAt >= 0, outdoor: intro.outdoor, code: intro.code, name: intro.name, count: intro.count,
          back: intro.back, up: intro.up },
        knock: { on: knock.on, t: knock.t, side: knock.side, rising: knock.up >= 0, impact: knock.impact, weight: knockWeight(), count: knock.count },
        slow: { kind: slow.kind, t: slow.t, length: slow.length, scale: slow.scale },
        climax: { kind: climax.kind, t: climax.t, hold: climax.hold, count: climax.count },
        cooldowns: { ...cool }, counts: { ...counts }, last: { miss: last.miss, reveal: last.reveal, climax: last.climax },
        dread: { level: dread.level, target: dread.target, cut: dread.cut },
        view: { ...pose.view }, cine: { ...pose.cine }, post: { ...pose.post }, muffle: pose.muffle, beat: pose.beat,
        watching: watched.size, sighted: sighted.size
      };
    }
    reset();
    return Object.freeze({ update, cinema, startIntro, skipIntro, knockdown, getUp, hurt, nearMiss, watch, sight, forget,
      setDread, climax: climaxBeat, slowMo, reset, snapshot, pose, progress });
  }
  return Object.freeze({ create, TUNING, beatShape, slowCurve });
});
