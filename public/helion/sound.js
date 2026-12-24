// The Hollow: the sound of Helion. A city without one living sound: wind that comes from the wave and hums in columns and
// pierced lanterns, salt ticking in the light like cooling glass, awnings and ropes, small bronze suns in dead trees; far
// under everything the Standing Sea, felt more than heard. Then what the survivor sets going: the cranks and their weights,
// the bell, stone rising through stone, three beams that sing. At totality the wind stops.
//
// Nothing is downloaded: every voice is worked out once as plain numbers, in a worker of its own (workshop(), below, which
// uses nothing outside itself), while the level loads. Playing one is a buffer, a filter, a gain and a place in the room.
// What sounds all the time is some seven loops and one reverb; never more than 14 voices are heard at once, 9 on phones.
// The tools that measure all of it: scripts/helion/sound.mjs.
//
// It is one chord. The great bell's prime, tierce and quint are D, F and A; each mirror that burns sings one of them, an
// octave down, like a man singing overtones. The sun hums the same three a hair too high, so the more of them burn the
// harder they beat against it. When it is freed it sinks into tune, and the third turns major.
//
// HollowHelion.sound(env) -> { load(), update(dt, state, ear), on(event, x, y, z, more), stop(), setIndoors(k), free(), snapshot() }
//   env        what the game gives its levels: audio() -> { ac, out } or null, quality() ('low': the phones' version), and
//              creepy() (false: nothing walks behind anyone)
//   load()     works the voices out beside the game, about two seconds; a promise. Call it while the level loads.
//   update     every frame. state: the story's (docs/HELION.md). ear: { x, y, z, yaw }, and if the caller likes `wind`, the one
//              life.js moves the salt by ({ gust }), so that one hears the gust one sees. It starts what stop() ended.
//              From state alone come: the wind and the stages, the mirrors' voices, the crank (while a mirror's number
//              climbs, and more softly while it sinks back), the lens burning, the gate's leaves while they move and their last blow, the bell when
//              `state.bell` falls back to 0, the dawn. The events of these may be told as well: nothing sounds twice.
//   on         what happens once, at a place, in metres. more:
//     turn        how far that mirror is turned, 0..1            catch       a mirror takes the sun, and its light leaves it
//     beam        told at the lens: the light is there now (told at a mirror: it leaves; it takes 1.15 s)
//     hiccup      time slips: half a second runs backward; more: how hard, 0..1
//     slab        seconds it takes, or { seconds, up }
//     bell        the great bell                                 gate        the Sun Gate's bolts
//     tear        a weeping statue's tear falls on the marble    mourner     a statue has moved: stone on stone, short
//     shade-rise, shade-hiss                                     boss-roar
//     boss-come   seconds until it touches the ground (4.5)      boss-down   it falls; the same stroke without the descent
//     burn        the lens catches fire                          freed       the moon is torn off the sun
//     sea-fall    the wave lets go                               step        a survivor's foot came down, more: how hard, 0..1.
//                 (the lanes answer steps late. footing(x, z), which the game asks for at every step, is the place to tell it)
//     crows, river, salt, stone, gold   what life.js tells through its `hear`: life.hear = sound.on will do
//   setIndoors 0 under the sky .. 1 behind walls
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  /* ================================================================ the voices, worked out as numbers */
  // All of this also runs in a worker that is given nothing but this function's own text: it may not use anything outside.
  function workshop() {
    const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
    const ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
    const hump = u => Math.sin(Math.PI * clamp(u, 0, 1)), dies = k => u => Math.exp(-u * k) * (1 - u);
    // A line through [u, value] points.
    const line = (...p) => u => { for (let i = 1; i < p.length; i++) if (u <= p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return lerp(x, y, (u - a) / (b - a || 1)); } return p[p.length - 1][1]; };
    // The same with its corners taken off.
    const curve = (...p) => { const f = line(...p); return u => { let s = 0; for (let k = -3; k <= 3; k++) s += f(clamp(u + k * .025, 0, 1)); return s / 7; }; };
    const spread = (body, by, R) => body.map(([hz, loud, t60]) => [hz * by * R(.97, 1.03), loud * R(.7, 1.2), t60]);
    function numbers(seed) {
      let a = seed >>> 0;
      return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }

    // A bench holds one sound in the making. Times in seconds; t60: the time a ring takes to die; u runs 0..1 over a layer.
    function bench(rate, seconds, seed) {
      const rnd = numbers(seed), R = (a, b) => a + rnd() * (b - a), from = at => Math.max(0, Math.round(at * rate)), get = (v, u) => typeof v === 'function' ? v(u) : v;
      let out = new Float32Array(Math.round(rate * seconds)), n = out.length;
      const self = {
        rate, R, rnd, get out() { return out; },
        // A struck or blown tone that dies away. bend: where its pitch ends, as a share of hz, after `over` seconds; wob: how
        // far it wavers, `slow` times a second.
        ring(at, hz, amp, t60, { attack = .0015, bend = 1, over = t60, wob = 0, slow = .7, phase = R(0, TAU) } = {}) {
          if (hz > rate * .46) return;
          const i0 = from(at), end = Math.min(n, i0 + Math.round((t60 * 1.15 + attack) * rate)), k = Math.exp(-6.91 / (t60 * rate)), a = Math.max(1, attack * rate); let w = TAU * hz / rate, i = i0;
          if (bend === 1 && !wob) {      // (a plain ring needs no sine for every number of it)
            const c = 2 * Math.cos(w); let y1 = Math.sin(phase - w), y2 = Math.sin(phase - 2 * w), e = amp;
            for (; i < end; i++) { const y = c * y1 - y2, j = i - i0; y2 = y1; y1 = y; out[i] += y * e * (j < a ? .5 - .5 * Math.cos(Math.PI * j / a) : 1); if (j >= a) e *= k; }
            return;
          }
          const g = Math.pow(bend, 1 / (over * rate)), stop = over * rate, dw = TAU * slow / rate; let e = amp, ph = phase, sw = R(0, TAU);
          for (; i < end; i++) {
            const j = i - i0; out[i] += Math.sin(ph) * e * (j < a ? .5 - .5 * Math.cos(Math.PI * j / a) : 1);
            if (wob) { ph += w * (1 + wob * Math.sin(sw)); sw += dw; } else ph += w;
            if (j < stop) w *= g; if (j >= a) e *= k;
          }
        },
        // Noise through a filter ('band', 'low' or 'high'), its loudness, pitch and narrowness each a number or a function of u.
        hiss(at, seconds, amp, hz, q = 1, type = 'band') {
          const i0 = from(at), len = Math.round(seconds * rate), end = Math.min(n, i0 + len); let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0, r = 1, g = 0, dg = 0, scale = 1;
          for (let i = i0; i < end; i++) {
            if (!((i - i0) & 31)) {
              const u = (i - i0) / len, f = Math.tan(Math.PI * clamp(get(hz, u), 12, rate * .45) / rate); r = 1 / get(q, u); a1 = 1 / (1 + f * (f + r)); a2 = f * a1; a3 = f * a2;
              // (as loud whatever the width of the band)
              scale = type === 'band' ? r * Math.sqrt(clamp(.32 / (f * r), .3, 40)) : type === 'low' ? Math.sqrt(clamp(.32 / f, .3, 40)) : 1;
              const to = get(amp, Math.min(1, u + 32 / len)); if (i === i0) g = get(amp, 0); dg = (to - g) / 32;
            }
            const x = rnd() * 2 - 1, v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; g += dg;
            out[i] += (type === 'band' ? v1 : type === 'low' ? v2 : x - r * v1 - v2) * scale * g;
          }
        },
        // Pink noise: as much in every octave, which is what moving air is made of.
        pink(amp = 1) { let a = 0, c = 0, d = 0; for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; a = .99765 * a + w * .099046; c = .963 * c + w * .2965164; d = .57 * d + w * 1.0526913; out[i] += (a + c + d + w * .1848) * .2 * amp; } },
        // Things that happen by chance, `often` a second (a number or a function of u): each calls what(time, u).
        many(at, seconds, often, what) { const dt = Math.min(.005, seconds / 60); let due = -Math.log(1 - rnd() * .9999), sum = 0; for (let t = 0; t < seconds; t += dt) for (sum += Math.max(0, get(often, t / seconds)) * dt; sum >= due; due -= Math.log(1 - rnd() * .9999)) what(at + t + rnd() * dt, t / seconds); },
        // Something dragged that sticks and slips: pulses, `often` a second and never quite even, that ring the body they are
        // in. body: [hz, loudness, t60] each.
        slip(at, seconds, often, amp, body, { uneven = .3, soft = 2 } = {}) {
          const i0 = from(at), len = Math.min(n - i0, Math.round(seconds * rate)), push = new Float32Array(Math.max(0, len));
          for (let t = 0; t < len;) {
            const u = t / len, a = get(amp, u) * R(1 - uneven, 1), w = Math.max(1, soft * rate / 4000), p = Math.round(t);
            for (let j = 0; j < w * 4 && p + j < len; j++) push[p + j] += a * (j / w) * Math.exp(1 - j / w) / w;
            t += rate / Math.max(1, get(often, u)) * R(1 - uneven, 1 + uneven);
          }
          self.body(i0, push, body);
        },
        body(i0, push, body) {
          for (const [hz, loud, t60] of body) {
            if (hz > rate * .45) continue;
            const r = Math.exp(-6.91 / (t60 * rate)), w = TAU * hz / rate, b1 = 2 * r * Math.cos(w), b2 = -r * r, g = loud * Math.sin(w), tail = Math.min(n, i0 + push.length + Math.round(t60 * rate)); let y1 = 0, y2 = 0;
            for (let i = i0; i < tail; i++) { const j = i - i0, y = (j < push.length ? push[j] : 0) * g + b1 * y1 + b2 * y2; y2 = y1; y1 = y; out[i] += y; }
          }
        },
        // A knock: all the notes of a body at once, with the scrape of the blow.
        knock(at, amp, body, scrape = .3, bright = 2400) {
          for (const [hz, loud, t60] of body) self.ring(at, hz, amp * loud, t60, { attack: .0008, phase: 0 });
          if (scrape) self.hiss(at, .018, u => amp * scrape * (1 - u) * (1 - u), bright, .8);
        },
        // A tone and its overtones (partials: how loud each is) whose pitch goes where hz(u) says; rough: how hard it flutters,
        // `flutter` times a second; drift: how uncertain its pitch is.
        voice(at, seconds, hz, amp, partials, { rough = 0, flutter = 30, drift = 0 } = {}) {
          const i0 = from(at), len = Math.round(seconds * rate), end = Math.min(n, i0 + len), many = partials.length; let ph = 0, w = 0, dw = 0, g = 0, dg = 0, fl = 0, wander = 0, bad = 0;
          for (let i = i0; i < end; i++) {
            if (!((i - i0) & 31)) { const u = (i - i0) / len, u2 = Math.min(1, u + 32 / len); wander += (rnd() - .5 - wander) * .1; const f = get(hz, u2) * (1 + drift * wander); if (i === i0) { w = get(hz, 0); g = get(amp, 0); } dw = (f - w) / 32; dg = (get(amp, u2) - g) / 32; bad = rnd(); }
            w += dw; g += dg; ph += TAU * w / rate; if (ph > 1e4 * TAU) ph -= 1e4 * TAU; let y = 0;
            for (let h = 1; h <= many && w * h < rate * .45; h++) if (partials[h - 1]) y += Math.sin(ph * h) * partials[h - 1];
            if (rough) { fl += TAU * flutter * (.8 + .4 * bad) / rate; y *= 1 - rough * (.5 + .5 * Math.sin(fl)); }
            out[i] += y * g;
          }
        },
        // Over all of it.
        low(hz) { const k = 1 - Math.exp(-TAU * hz / rate); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (out[i] - a) * k; b += (a - b) * k; out[i] = b; } },
        high(hz) { const k = 1 - Math.exp(-TAU * hz / rate); let a = 0; for (let i = 0; i < n; i++) { a += (out[i] - a) * k; out[i] -= a; } },
        drive(k) { let top = 1e-6; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / top * k); },
        shape(f) { for (let i = 0; i < n; i++) out[i] *= f(i / n); },
        backward() { out.reverse(); },
        // Its loudness (the loudest moment is 1), and ends that do not click.
        done(fall = .02, rise = .0004) {
          let mean = 0; for (const v of out) mean += v / n; let top = 1e-6; const a = Math.max(1, rise * rate), b = Math.max(1, fall * rate);
          for (let i = 0; i < n; i++) { out[i] = (out[i] - mean) * Math.min(1, i / a) * Math.min(1, (n - 1 - i) / b); top = Math.max(top, Math.abs(out[i])); }
          for (let i = 0; i < n; i++) out[i] /= top; return out;
        },
        // Made to go round for ever: its last `over` seconds are laid over its beginning. What is added with tone() after this
        // goes round by itself, as every tone in it is a whole number of turns long.
        close(over = 1) {
          const m = Math.round(over * rate), l = n - m, round = out.slice(0, l);
          for (let i = 0; i < m; i++) { const k = i / m * Math.PI / 2; round[i] = out[i] * Math.sin(k) + out[l + i] * Math.cos(k); }
          out = round; n = l;
        },
        // swell(u): its loudness over the round, u 0..1 (the same at both ends).
        tone(hz, amp, swell = null) {
          const w = TAU * Math.round(hz * n / rate) / n, c = 2 * Math.cos(w), p = R(0, TAU); let y1 = Math.sin(p - w), y2 = Math.sin(p - 2 * w), g = swell ? amp * swell(0) : amp, dg = 0;
          for (let i = 0; i < n; i++) { if (swell && !(i & 63)) dg = (amp * swell(Math.min(1, (i + 64) / n)) - g) / 64; g += dg; const y = c * y1 - y2; y2 = y1; y1 = y; out[i] += y * g; }
        },
        // All loops are equally loud, so far as their peaks allow.
        level() { let mean = 0, sum = 0, top = 1e-9; for (const v of out) mean += v / n; for (let i = 0; i < n; i++) { const v = out[i] -= mean; sum += v * v; top = Math.max(top, Math.abs(v)); } const k = Math.min(.2 / Math.sqrt(sum / n + 1e-12), .98 / top); for (let i = 0; i < n; i++) out[i] *= k; return out; }
      };
      return self;
    }

    /* ---- what things here are made of: [hz, loudness, t60] of each of their notes */
    const TOOTH = [[412, .7, .22], [893, 1, .19], [1710, .8, .14], [2890, .55, .1], [4630, .3, .06]];                                 // a bronze pawl as long as a hand
    const PLATE = [[94, 1, 1.5], [176, .8, 1.2], [263, .6, .95], [431, .5, .7], [702, .35, .5], [1190, .22, .3], [1870, .12, .16]];
    const LEAF = [[41, 1, .7], [63, .95, .6], [97, .85, .5], [142, .7, .42], [205, .55, .34], [287, .42, .27], [398, .33, .2], [561, .24, .15], [792, .16, .1], [1240, .09, .06]];   // a door twenty metres high
    const ROCK = [[47, 1, .55], [71, .9, .45], [113, .7, .35], [167, .45, .28], [239, .25, .2], [371, .12, .12]];
    const MARBLE = [[212, .8, .07], [447, 1, .06], [905, .7, .045], [1630, .5, .03], [2870, .25, .018]];                                // what one hears of it underfoot
    const WATER = [[52, 1, .5], [83, .9, .45], [121, .75, .38], [180, .5, .3], [262, .3, .22], [410, .13, .15], [690, .05, .1]];
    const WOOD = [[188, 1, .06], [334, .8, .05], [612, .6, .035], [1080, .35, .025], [1900, .2, .015]];
    const LINK = [[1, 1, 1.5], [2.71, .5, .8], [5.18, .25, .4], [8.1, .1, .2]];
    const DISC = [[1, .8, 1], [1.73, 1, .8], [2.33, .6, .7], [3.91, .45, .4], [4.11, .4, .38], [6.3, .2, .2]];                          // a free round plate, struck at its edge
    const HULL = [[38, 1, 3.4], [57, .8, 2.9], [91, .75, 2.4], [134, .55, 1.9], [203, .4, 1.4], [318, .24, .9], [507, .12, .5]];
    const D = 73.4, F = 88.1, A = 110.1;                // the chord (pure thirds), in tenths so that ten seconds hold whole turns

    // name: [how many different ones, on a phone (0: it goes without), samples a second, seconds, how it is made (bench, which, ear), ears]
    const VOICES = {
      /* ---- always there */
      wind: [1, 1, 24000, 11.5, b => { b.pink(); b.high(40); b.close(1.5); return b.level(); }, 2],
      // Air across the mouths of hollow things as big as a man. Each note speaks only when the breath is right for it.
      hum: [1, 1, 12000, 13.5, (b, i, ear) => {
        const base = [98, 130.6][ear]; for (const [r, amp, q] of [[1, 1, 26], [2.003, .5, 34], [3.01, .2, 40], [1.498, .34, 30], [4.52, .06, 40]]) {
          const p = b.R(0, 9), s = b.R(.8, 1.2); b.hiss(0, 13.5, u => amp * (.15 + .85 * Math.pow(.5 + .5 * Math.sin(p + s * u * 21) * Math.sin(p * 2 + s * u * 34), 2)), u => base * r * (1 + .012 * Math.sin(u * 40 * s + p)), q);
        }
        b.hiss(0, 13.5, .1, base * 2.6, 1.2); b.close(1.5); return b.level();
      }, 2],
      // Pierced lanterns: a small high breath that catches on the holes and leaps to its next note.
      flute: [1, 0, 16000, 9.2, (b, i, ear) => {
        for (const hz of ear ? [622, 934] : [523, 1244]) { let to = 0; const p = b.R(0, 9), leap = u => { const s = Math.sin(u * 23 + p) + Math.sin(u * 37 + p * 2); return s > 1.1 ? 1.5 : 1; }; b.hiss(0, 9.2, u => { to += (Math.pow(Math.max(0, Math.sin(u * 19 + p) * .6 + Math.sin(u * 47 + 3 * p) * .5), 1.5) - to) * .08; return .1 + to; }, u => hz * leap(u) * (1 + .006 * Math.sin(u * 190)), 55); }
        b.hiss(0, 9.2, .09, 1700, 1.4); b.close(1.2); return b.level();
      }, 2],
      // The Standing Sea. What moves in it is below hearing; one hears it as two notes that lie a breath apart and throb.
      deep: [1, 1, 8000, 18, b => {
        b.hiss(0, 18, u => .5 + .2 * Math.sin(u * 27), u => 58 + 14 * Math.sin(u * 31), .9, 'low'); b.hiss(0, 18, u => .12 + .08 * Math.sin(u * 53), 150, 1.4); b.close(2);
        for (const [hz, apart, amp] of [[31, .44, .9], [46.5, .31, .8], [62, .88, .6], [93, .62, .5], [124, 1.06, .3], [155, .44, .18], [186, .94, .12]]) { b.tone(hz, amp * .5); b.tone(hz + apart, amp * .5); } return b.level();
      }],
      // Water running down a hundred metres of glass.
      sheet: [1, 1, 24000, 8, b => { b.hiss(0, 8, u => .5 + .14 * Math.sin(u * 61) + .1 * Math.sin(u * 143), u => 1500 + 300 * Math.sin(u * 29), .5); b.hiss(0, 8, .3, 420, .7); b.many(0, 8, 26, t => { const l = b.R(.1, .6), hz = b.R(900, 3800); b.hiss(t, l, u => .7 * hump(u ** .4) * (1 - u), u => hz * (1 - .45 * u), 2.2); }); b.close(1); return b.level(); }],
      // The three beams: a grown man's throat, held on one note for ever, and over it the overtones it opens on. Or metal, bowed.
      sung: [3, 3, 8000, 10, (b, i) => {
        const f = [D, F, A][i], path = [[8, 9, 8, 6, 12, 9], [6, 8, 9, 8, 10, 6], [8, 6, 8, 9, 6, 6]][i], open = u => { const s = u * path.length, k = s | 0; return lerp(path[k % path.length], path[(k + 1) % path.length], ease(.55, 1, s - k)); };
        for (let h = 1; h <= 15; h++) { const throat = .75 / h ** .85 * (.35 + Math.exp(-(((h * f - 340) / 170) ** 2)) + .5 * Math.exp(-(((h * f - 150) / 90) ** 2))), p = b.R(0, TAU), m = 1 + (b.rnd() * 3 | 0); b.tone(h * f, 1, u => throat * (.8 + .2 * Math.sin(TAU * m * u + p)) + .34 * Math.exp(-(((h - open(u)) / .42) ** 2)) * (.8 + .2 * Math.sin(TAU * 3 * u + p))); }
        return b.level();
      }],
      // The sun's own note, the same chord two thirds of a hertz in a hundred too high: it was stopped, not silenced.
      sun: [1, 0, 12000, 10, b => { for (const [hz, amp] of [[D, 1], [F, .8], [A, .8]]) for (let h = 1; h <= 9; h++) { const m = 1 + (b.rnd() * 2 | 0), p = b.R(0, TAU); b.tone(hz * h * 1.0069, amp / h ** 1.15, u => .75 + .25 * Math.sin(TAU * m * u + p)); } return b.level(); }],
      // Dawn: the first chord in this world that is in tune.
      day: [1, 1, 16000, 10, b => { for (const [r, amp] of [[1, .3], [2, .7], [3, .6], [4, .8], [5, .75], [6, .5], [8, .45], [10, .32], [12, .2], [16, .14], [20, .07]]) for (const d of [0, .1, -.1]) { const m = 1 + (b.rnd() * 3 | 0), p = b.R(0, TAU); b.tone(D * r + d * r ** .4, amp * .5, u => .6 + .4 * Math.sin(TAU * m * u + p)); } return b.level(); }],
      // Weights on a chain going up inside the tower while the crank is turned.
      chain: [1, 1, 24000, 6, b => {
        for (let t = 0; t < 6;) { const k = b.R(.8, 1.25); b.knock(t, b.R(.25, .8), LINK.map(([r, l, s]) => [430 * k * r, l, s * .16]), .35, 2100); if (b.rnd() < .5) b.knock(t + .03, b.R(.1, .3), MARBLE, .3, 1300); t += b.R(.11, .17); }
        b.hiss(0, 6, u => .22 + .06 * Math.sin(u * 67), 140, .8); b.slip(0, 6, 23, .3, LEAF, { uneven: .35, soft: 4 }); b.close(1); return b.level();
      }],
      // The lens: light so thick that it roars, and the glass sings in it.
      burning: [1, 1, 24000, 9, b => {
        const flap = u => .62 + .38 * Math.sin(u * TAU * 160 + 3 * Math.sin(u * 53)) * Math.sin(u * 91); b.hiss(0, 9, u => .9 * flap(u), u => 240 + 60 * Math.sin(u * 37), .55); b.hiss(0, 9, u => .7 * (.7 + .3 * Math.sin(u * 71)), 84, 1); b.hiss(0, 9, u => .2 * flap(1 - u), 1500, .6);
        b.many(0, 9, 34, t => b.knock(t, b.R(.03, .35) * b.rnd(), [[b.R(900, 4600), 1, .006]], .8, 3400)); for (const hz of [2349, 2809, 3524]) { const p = b.R(0, 9); b.hiss(0, 9, u => .16 * Math.max(0, Math.sin(u * 25 + p)) ** 2, u => hz * (1 + .004 * Math.sin(u * 300)), 90); } b.close(1); return b.level();
      }],
      // Stone dragged through stone, under the paving. Played for as long as a slab moves.
      grind: [1, 1, 24000, 6.5, b => {
        b.slip(0, 6.5, u => 15 + 7 * Math.sin(u * 23) + 3 * Math.sin(u * 61), u => 1.6 * (.6 + .4 * Math.sin(u * 41)), ROCK, { uneven: .5, soft: 4 }); b.slip(0, 6.5, u => 61 + 21 * Math.sin(u * 19), u => .55 * (.5 + .5 * Math.sin(u * 47)) ** 2, ROCK.map(([h, l, s]) => [h * 3.1, l, s * .4]), { uneven: .25, soft: 1.5 });
        b.hiss(0, 6.5, u => .34 * (.55 + .45 * Math.sin(u * 41) * Math.sin(u * 151)), 420, .8); b.many(0, 6.5, 95, t => b.hiss(t, b.R(.004, .016), u => b.R(.1, .7) * (1 - u), b.R(900, 3600), 1.3)); b.close(1); return b.level();
      }],
      // The Sun Gate's leaves on their pins: they have not moved since the day the sun stopped.
      hinge: [1, 1, 24000, 7, b => {
        const cry = line([0, 41], [.14, 78], [.27, 57], [.4, 104], [.55, 66], [.7, 92], [.86, 49], [1, 41]); b.slip(0, 7, cry, u => 2.2 * (.35 + .65 * Math.sin(u * 19) ** 2), LEAF, { uneven: .06, soft: .8 }); b.slip(0, 7, u => cry(u) * .665, u => 1.3 * (.4 + .6 * Math.cos(u * 23) ** 2), spread(LEAF, .86, b.R), { uneven: .09, soft: .9 });
        b.slip(0, 7, 12, .9, ROCK, { uneven: .6, soft: 4 }); b.hiss(0, 7, .1, 240, .7); b.close(1); return b.level();
      }],
      // A wall of water ten kilometres long, coming down; and, when it lies still again, the sea.
      fall: [1, 1, 24000, 9.5, b => { b.pink(1.1); b.high(34); b.hiss(0, 9.5, u => .7 + .3 * Math.sin(u * 33), u => 92 + 24 * Math.sin(u * 21), .7, 'low'); b.many(0, 9.5, 5, t => { const l = b.R(.5, 1.6), hz = b.R(140, 900); b.hiss(t, l, u => .5 * hump(u ** .5), u => hz * (1 - .4 * u), .9); }); b.close(1.5); return b.level(); }, 2],

      /* ---- the city by itself */
      // Salt in the light: one tick like cooling glass, and what it sets off.
      tick: [8, 4, 32000, .55, b => { const k = b.R(.75, 1.45); for (let i = 0, t = 0, a = 1; i < 1 + b.rnd() * 5 && t < .42; i++, t += b.R(.012, .11), a *= b.R(.35, .8)) { const s = k * b.R(.9, 1.15); b.knock(t, a, [[3150 * s, 1, .06], [5230 * s, .6, .035], [7890 * s, .35, .02], [1240 * s, .25, .02]], .35, 6800); } return b.done(.04); }],
      // A crack that runs through a crust as wide as a square: the high of it travels faster than the low, so it falls like a shot.
      crust: [4, 2, 24000, 1.5, b => { const run = b.R(.035, .1), hi = b.R(2400, 4300), fall = u => 190 + hi * Math.pow(1 - u, 2.6); for (let i = 0; i < 3; i++) { const at = i * b.R(.03, .17), a = [1, .45, .25][i], l = run * b.R(1, 1.8); b.hiss(at, l, u => 1.3 * a * hump(u ** .3) * (1 - u), fall, 5); b.voice(at, l, fall, u => a * .4 * hump(u ** .3) * (1 - u), [1, .25], { drift: .5 }); b.hiss(at, .012, u => a * (1 - u), 4600, .7); b.knock(at, a * .55, MARBLE, .6, 2600); } b.many(.05, 1.2, u => 44 * (1 - u) ** 2, (t, u) => b.knock(t, b.R(.02, .2) * (1 - u), [[b.R(2200, 6200), 1, .03], [b.R(700, 1500), .5, .02]], .5, 4800)); return b.done(.15); }],
      // An awning, as wide as a lane: it fills, slaps against its ropes, and flutters after.
      flap: [5, 3, 16000, 1.1, b => { let t = b.R(.06, .14); b.hiss(0, t + .06, u => .22 * u, 380, .8); for (let i = 0, a = 1; i < 2 + b.rnd() * 4 && t < .95; i++) { b.ring(t, b.R(74, 112), a * .9, .12, { bend: .7, phase: 0 }); b.hiss(t, b.R(.03, .06), u => a * dies(4)(u), b.R(900, 1700), .6); b.hiss(t, .14, u => a * .35 * dies(3)(u), 330, .8); t += b.R(.06, .19) * (1 + i * .15); a *= b.R(.4, .75); } b.low(3400); return b.done(.15, .004); }],
      creak: [4, 2, 24000, 2, (b, i) => { const s = 1.75 - i * .25, k = b.R(.75, 1.1); b.slip(.02, s, line([0, 38 * k], [.3, 92 * k], [.5, 61 * k], [.8, 128 * k], [1, 44 * k]), u => hump(u ** .8) * (.4 + .6 * Math.sin(u * 9 + i) ** 2), spread([[352, 1, .05], [741, .8, .055], [1290, .5, .04], [2140, .22, .03]], k, b.R), { uneven: .2, soft: 1 }); b.hiss(.02, s, u => .05 * hump(u), 900, 1); return b.done(.2, .01); }],
      // Small bronze suns in a dead tree: thin discs, each with a note of its own, that find one another in the wind.
      tinkle: [4, 2, 32000, 2.6, b => { const own = [0, 1, 2, 3].map(() => b.R(1050, 2300)); let t = 0; for (let i = 0; i < 3 + b.rnd() * 6 && t < 1.7; i++) { const hz = own[b.rnd() * 4 | 0], a = b.R(.25, 1); b.knock(t, a, DISC.map(([r, l, s]) => [hz * r, l * b.R(.6, 1.2), s * 1500 / hz]), .12, 6000); if (b.rnd() < .4) b.knock(t + b.R(.012, .03), a * .4, DISC.map(([r, l, s]) => [hz * r, l, s * .4]), .1, 6000); t += b.R(.04, .5); } return b.done(.5); }],
      // A drum of a column lets itself down by the width of a hair.
      settle: [3, 2, 12000, 2.2, b => { b.ring(.02, b.R(52, 70), 1, .5, { attack: .006, bend: .7, over: .3 }); b.slip(0, .7, u => 38 - 26 * u, u => .9 * (1 - u), spread(ROCK, 1.3, b.R), { uneven: .5, soft: 4 }); b.many(.1, 1.7, u => 20 * (1 - u), (t, u) => b.knock(t, b.R(.02, .16) * (1 - u), spread(MARBLE, 1.2, b.R), .7, 2300)); return b.done(.3, .003); }],
      // Salt that runs over paving before the wind.
      sift: [3, 2, 24000, 3.2, b => { const p = b.R(.3, .55), f = u => (u < p ? ease(0, p, u) : ease(1, p, u)) ** 1.6; b.hiss(0, 3.2, u => .5 * f(u) * (.8 + .2 * Math.sin(u * 70)), u => 3300 + 1500 * f(u), .9); b.many(0, 3.1, u => 260 * f(u) + 2, (t, u) => b.hiss(t, .004, v => b.R(.1, .9) * f(u) * (1 - v), b.R(4200, 9000), 1.4)); return b.done(.3, .1); }],
      // A steamer's side, in which the sun moves one plate.
      hull: [3, 2, 12000, 5, b => { const k = b.R(.85, 1.2); b.slip(.05, 1.6, u => 19 + 34 * u, u => .8 * u * u, spread(HULL, k, b.R), { uneven: .22, soft: 3 }); b.knock(1.65, 1.1, spread(HULL, k, b.R), .2, 900); b.knock(b.R(1.9, 2.5), .35, spread(HULL, k * 1.2, b.R), .2, 900); return b.done(1, .03); }],
      link: [3, 2, 24000, 2.2, b => { for (let i = 0, t = 0; i < 2 + b.rnd() * 4 && t < .9; i++, t += b.R(.06, .34)) { const hz = b.R(480, 1300); b.knock(t, b.R(.35, 1), LINK.map(([r, l, s]) => [hz * r, l, s * 760 / hz]), .25, 3800); } return b.done(.3); }],
      // A footfall as the wall across the lane gives it back.
      step: [4, 3, 12000, .32, b => { b.knock(.002, 1, spread(MARBLE, .8, b.R), .7, 1500); b.ring(.002, b.R(92, 120), .7, .09, { bend: .6, phase: 0 }); b.knock(b.R(.05, .085), .4, spread(MARBLE, 1.1, b.R), .9, 2100); b.low(2600); return b.done(.06); }],
      // Bones and rags taking off.
      wings: [2, 1, 16000, 2.4, b => { for (let k = 0; k < 7; k++) { let t = b.R(0, .5); const f = b.R(6, 8.5), a = b.R(.4, 1); while (t < 2.2) { b.hiss(t, .07, u => a * (1 - t / 2.4) * hump(u ** .5), b.R(420, 1200), .8); if (b.rnd() < .25) b.knock(t, .3 * a, WOOD, .2, 2400); t += b.R(.9, 1.1) / f; } } return b.done(.4, .01); }],

      /* ---- the Standing Sea */
      // A hundred metres of water that would like to lie down. It holds, slips, holds: so evenly that it is a note, and the note glides.
      groan: [3, 2, 8000, 10.5, (b, i) => {
        const at = [curve([0, 21], [.3, 44], [.55, 38], [.8, 63], [1, 24]), curve([0, 57], [.4, 34], [.7, 47], [1, 19]), curve([0, 29], [.2, 33], [.5, 71], [.6, 52], [1, 30])][i]; const body = spread(WATER, [1, .84, 1.15][i], b.R);
        b.slip(.2, 9.4, at, u => 2 * hump(u) ** 1.2 * (.5 + .5 * Math.sin(u * 13 + i) ** 2), body, { uneven: .035, soft: 5 }); b.slip(1.6, 7.4, u => at(u) * 1.498, u => .8 * hump(u) ** 2, body, { uneven: .05, soft: 5 }); b.many(2, 6.5, 1.1, t => b.slip(t, b.R(.3, .8), b.R(80, 190), u => .5 * hump(u), WATER, { uneven: .12, soft: 2 })); b.hiss(0, 10.3, u => .22 * hump(u), 78, .9); b.high(22); return b.done(1.2, .1);
      }],
      // What the water still holds of the whales: no breath in it, only length.
      whale: [3, 2, 8000, 9.5, (b, i) => {
        const f = [curve([0, 88], [.25, 71], [.5, 76], [.8, 47], [1, 41]), curve([0, 52], [.35, 98], [.5, 94], [1, 43]), curve([0, 63], [.15, 61], [.4, 82], [.45, 55], [1, 38])][i]; b.voice(.1, 8.2, f, u => hump(u ** .7) ** 1.5, [1, .55, .5, .22, .16, .06, .03], { drift: .02 }); b.voice(.5, 7.2, u => f(u) * .5, u => .7 * hump(u), [1, .8, .3], { rough: .7, flutter: 7 });
        b.hiss(0, 9, u => .16 * hump(u), u => f(u) * 2, 8); b.low(480); return b.done(1.5, .2);
      }],
      // Its heart, or the moon's hand on it: once in nine seconds, when nothing else is left.
      pulse: [1, 1, 8000, 7.5, b => { for (const [at, a] of [[0, 1], [.62, .6]]) { b.ring(at, 43, a, 2.2, { attack: .07, bend: .76, over: 1.2, phase: 0 }); b.ring(at, 86, a * .6, 1.3, { attack: .06, bend: .8, phase: 0 }); b.ring(at, 131, a * .34, .8, { attack: .05, bend: .85, phase: 0 }); b.ring(at, 176, a * .16, .5, { attack: .05, bend: .85, phase: 0 }); } b.hiss(.05, 7, u => .24 * hump(u ** .3) * (1 - u) ** 2, u => 130 - 70 * u, 1.2); return b.done(1.5, .01); }],
      // A palm against the glass, from the inside.
      palm: [2, 1, 12000, 3.4, (b, i) => { for (let k = 0; k < 3 - i; k++) { const at = .02 + k * b.R(.78, .92), a = [1, .8, .9][k]; b.knock(at, a, [[96, 1, .5], [151, .8, .4], [283, .55, .3], [522, .3, .2], [911, .12, .12]], .15, 700); b.hiss(at, .05, u => .35 * a * (1 - u), 420, .7); } b.many(2.2, .9, 24, t => b.hiss(t, .04, u => .05 * hump(u), 1100, 2)); return b.done(.6, .001); }],
      // The kneeling, all of them, once: air going out of ten thousand chests of salt. Nobody's voice.
      breath: [2, 1, 16000, 7, b => { b.many(0, 5.4, u => 60 * hump(u) ** 2, (t, u) => { const l = b.R(.5, 1.4), hz = b.R(320, 1100); b.hiss(t, l, v => b.R(.1, .34) * hump(v ** .4) ** 1.4, v => hz * (1 - .3 * v), 1.4); }); b.many(3, 3.4, u => 40 * (1 - u), t => b.hiss(t, .005, .2, b.R(3000, 6000), 1.2)); return b.done(1, .2); }],
      // One tooth of the wheel the city stands on.
      wheel: [1, 1, 12000, 5.5, b => { b.slip(0, 1.9, u => 24 + 20 * u, u => .5 * u * u, ROCK, { uneven: .3, soft: 5 }); b.knock(1.95, 1.2, [[36, 1, 2.6], [55, .9, 2.9], [73.4, .8, 3], [110, .6, 2.4], [155, .4, 1.6], [233, .25, 1.1], [371, .12, .6]], .2, 600); b.knock(2.13, .4, PLATE, .2, 700); return b.done(1.2, .1); }],

      /* ---- the story */
      pawl: [4, 2, 32000, .5, b => { const k = b.R(.94, 1.06); b.knock(0, .28, spread(TOOTH, 1.25 * k, b.R), .5, 3900); b.knock(b.R(.036, .05), 1, spread(TOOTH, k, b.R), .5, 2700); b.ring(.045, 104, 1, .16, { bend: .7, phase: 0 }); b.knock(.05, .5, [[187, 1, .2], [271, .6, .16]], 0); return b.done(.08); }],
      // The mirror comes round into its seat, and the whole disc of it takes the light and rings.
      catch: [1, 1, 32000, 3.9, b => {
        b.knock(0, 1, PLATE, .5, 1700); b.knock(.09, .5, spread(TOOTH, .7, b.R), .4, 2400); b.ring(0, 66, .9, .5, { attack: .004, bend: .6, over: .3 });
        for (const [r, a, s] of [[8, .36, 3], [12, .3, 2.8], [16.1, .3, 2.4], [24.3, .2, 1.8], [32.6, .14, 1.5], [41, .1, 1.1], [57.7, .06, .8]]) b.ring(.12, D * r, a, s, { attack: .42, bend: 1.004, over: 1 }); b.hiss(.1, 2.4, u => .1 * hump(u ** .5), u => 2600 + 4200 * u, 1.6); return b.done(.8);
      }],
      // Light set loose from it: a rush, for as long as the beam takes to cross the city.
      rush: [1, 1, 24000, 2.2, b => { b.hiss(0, 2.1, u => (u < .55 ? (u / .55) ** 1.8 : (1 - (u - .55) / .45) ** 2.5), u => 260 + 3600 * Math.min(1, u / .55) ** 1.7, 1.1); b.hiss(0, 1.8, u => .5 * hump(u), u => 120 + 160 * u, 1.2); for (const r of [4, 6, 8, 12]) b.voice(0, 1.9, u => D * r * (.5 + .5 * ease(0, .6, u)), u => .16 * hump(u ** .8) ** 2, [1, .3]); return b.done(.2, .01); }],
      // And where it strikes the lens: gongs of gold and bronze.
      gong: [1, 1, 24000, 6, b => { for (const [r, a, s, up] of [[1, .8, 6, .01], [2, 1, 5.4, .02], [2.98, .6, 4.6, .05], [4.02, .6, 4, .1], [5.19, .35, 3.2, .2], [6.03, .4, 3, .3], [8.1, .3, 2.4, .4], [10.7, .2, 1.8, .45], [13.4, .14, 1.3, .5]]) { b.ring(0, D * r, a * .6, s, { attack: up }); b.ring(0, D * r * 1.0055, a * .45, s * .9, { attack: up }); } b.ring(0, 62, 1.1, .6, { attack: .004, bend: .6, over: .4, phase: 0 }); b.hiss(0, .5, u => .4 * dies(4)(u), 900, .7); b.hiss(.05, 3, u => .1 * hump(u ** .4), 4200, 1.1); return b.done(1.5); }],
      // Half a second run backward: a bell, a slap, a breath, all of them returning to where they came from.
      suck: [2, 1, 32000, .56, (b, i) => { for (const [r, a] of [[2, .7], [2.4, .5], [3, .5], [4, .7], [6, .4], [9.1, .25]]) b.ring(0, D * r * (i ? .84 : 1), a, .62, { bend: .8, phase: 0 }); b.hiss(0, .56, dies(3.2), u => 5200 - 4300 * u, .8); b.hiss(0, .5, u => .7 * dies(4)(u), 320, .9); for (const t of [0, .06, .15, .27]) b.knock(t, .5 * (1 - t), MARBLE, .5, 2600); b.ring(0, 88, 1, .4, { bend: .55, phase: 0 }); b.backward(); return b.done(.003, .05); }],
      // and the world falling back into its place.
      back: [1, 1, 16000, 1.4, b => { b.ring(0, 64, 1, .7, { attack: .004, bend: .55, over: .4, phase: 0 }); b.ring(0, 128, .5, .35, { attack: .004, bend: .6, over: .3, phase: 0 }); b.hiss(0, 1.2, dies(5), u => 380 - 260 * u, .7); b.many(.03, .9, u => 40 * (1 - u) ** 2, (t, u) => b.knock(t, b.R(.02, .12) * (1 - u), spread(MARBLE, 1.4, b.R), .5, 3000)); return b.done(.3); }],
      seat: [2, 1, 16000, 2.4, b => { b.ring(0, b.R(48, 56), 1.4, 1, { attack: .005, bend: .62, over: .5, phase: 0 }); b.knock(.004, 1, ROCK, .4, 700); b.knock(.02, .6, spread(MARBLE, .5, b.R), .5, 1100); b.hiss(0, 1, u => .5 * dies(4)(u), u => 500 - 330 * u, .6); b.many(.1, 1.9, u => 60 * (1 - u) ** 2, (t, u) => b.knock(t, b.R(.01, .1) * (1 - u), spread(MARBLE, b.R(1, 1.8), b.R), .8, 2700)); return b.done(.4); }],
      // The great bell, 2.6 m across and cracked at the lip. Every note of it is two, because a bell is not quite round and a
      // cracked one less so. While it swings wide the lips of the crack meet, once in every turn of its hum, and rattle; as it
      // dies they miss, then only now and then find each other, and are quiet long before the hum is.
      bell: [1, 1, 24000, 20, b => {
        const out = b.out, S = b.rate, hum = D * 1.004; for (const [r, a, s, apart] of [[1.004, .62, 26, .23], [2, 1, 12, .55], [2.4, .8, 13, .8], [2.985, .34, 7.5, 1.1], [4, .92, 8.5, 1.3], [5.02, .3, 4.6, 1.6], [5.96, .52, 4.4, 2.1], [8.03, .42, 3, 2.7], [10.4, .28, 2.1, 3.4], [13.1, .2, 1.5, 4.1], [16.2, .13, 1, 5], [19.6, .09, .75, 6]]) { b.ring(0, D * r, a * .58, s, { phase: 0 }); b.ring(0, D * r + apart, a * .42, s * .84, { phase: 0 }); }
        let ph = 0, a = 1.05, y1 = 0, y2 = 0, s1 = 0, s2 = 0, hit = 0; const w1 = TAU * 1730 / S, w2 = TAU * 3180 / S, r1 = Math.exp(-6.91 / (.016 * S)), r2 = Math.exp(-6.91 / (.009 * S)), fade = Math.exp(-1 / (1.5 * S)), c1 = 2 * r1 * Math.cos(w1), c2 = 2 * r2 * Math.cos(w2);
        for (let i = 0; i < out.length; i++) {
          ph += TAU * hum / S; a *= fade; hit *= .93; if (ph > TAU) { ph -= TAU; const lap = a * b.R(.55, 1.25) - .13; if (lap > 0) hit = lap * 1.5; }
          const x = hit * (b.rnd() * 2 - 1) * .5, p = x + c1 * y1 - r1 * r1 * y2, q = x * .7 + c2 * s1 - r2 * r2 * s2; y2 = y1; y1 = p; s2 = s1; s1 = q; out[i] += p * .3 + q * .24;
        }
        b.hiss(0, .045, u => 1.1 * dies(3)(u), 1500, .6); b.hiss(0, .2, u => .5 * dies(5)(u), 260, .8); b.ring(0, 96, .8, .16, { bend: .6, phase: 0 }); return b.done(6);
      }],
      // One tear: brine on marble, and the ring of the drop closing.
      tear: [3, 1, 32000, .9, b => { const hz = b.R(1500, 2300); b.hiss(0, .005, u => .7 * (1 - u), 6200, .8); b.ring(.004, hz, 1, .07, { attack: .001, bend: 1.35, over: .07, phase: 0 }); b.ring(.05, hz * 1.62, .35, .05, { attack: .001, bend: 1.3, phase: 0 }); b.ring(.004, hz * 2.02, .12, .7, { attack: .01 }); b.knock(.002, .25, MARBLE, 0); return b.done(.2); }],
      scrape: [3, 2, 16000, 1.2, b => { const l = b.R(.45, .95); b.slip(.01, l, u => 34 + 50 * hump(u), u => hump(u ** .6), spread(MARBLE.map(([h, a, s]) => [h * .7, a, s]), 1, b.R), { uneven: .45, soft: 2 }); b.hiss(.01, l, u => .4 * hump(u ** .6) * (.6 + .4 * Math.sin(u * 40)), u => 700 + 300 * u, .9); b.ring(l, 74, .7, .16, { bend: .7, phase: 0 }); b.knock(l, .4, MARBLE, .4, 1500); return b.done(.15, .004); }],
      // A shade stands up: everything that lay on the ground there is drawn upward into it.
      rise: [2, 1, 24000, 2.8, (b, i) => { b.hiss(0, 2.5, u => .8 * u ** 2 * (u < .92 ? 1 : (1 - u) / .08), u => (110 + 210 * u * u) * (i ? .85 : 1), 2.4); b.hiss(0, 2.5, u => .45 * u ** 2.6 * (u < .94 ? 1 : (1 - u) / .06), u => 700 + 2600 * u, 1.3); b.many(0, 2.45, u => 12 + 260 * u * u, (t, u) => b.hiss(t, .008, v => b.R(.1, .7) * (.2 + u) * hump(v), 1400 + 3800 * u * b.R(.7, 1.2), 1.5)); b.ring(2.42, 58, 1, .4, { attack: .01, bend: .6, phase: 0 }); b.hiss(2.4, .3, dies(5), 500, .7); return b.done(.15, .05); }],
      // Its warning: salt poured on fire.
      hiss: [4, 2, 24000, 1.7, b => { const l = b.R(1, 1.55), hz = b.R(900, 1350), f = u => ease(0, .08, u) * (1 - u) ** .8 * (.72 + .28 * Math.sin(u * b.R(60, 64))); b.hiss(0, l, u => .8 * f(u), u => hz * (1.25 - .5 * u), 1.8); b.hiss(0, l, u => .75 * f(u), u => 5400 - 1500 * u, 1.1); b.hiss(0, l, u => .35 * f(u), 230, 1.3); b.many(0, l, u => 30 - 18 * u, (t, u) => b.knock(t, .35 * (1 - u), [[b.R(1500, 3300), 1, .008]], .9, 4200)); return b.done(.1, .004); }],
      // The Eclipsed comes down: a plate of bronze as wide as the plaza, bowed slower and slower.
      come: [1, 1, 16000, 5.2, b => { const g = u => u ** 1.7 * (u < .97 ? 1 : (1 - u) / .03); b.slip(0, 5.1, u => 62 - 25 * u, u => 2 * g(u), [[73, 1, .3], [117, .8, .25], [196, .7, .2], [311, .5, .14], [497, .35, .1], [830, .2, .06]], { uneven: .045, soft: 1.6 }); b.slip(.4, 4.7, u => 93 - 37 * u, u => 1.1 * g(u), [[73, 1, .3], [196, .7, .2], [415, .4, .1], [690, .25, .07]], { uneven: .06, soft: 1.4 }); b.hiss(0, 5.1, u => .5 * g(u), u => 2400 - 1900 * u, .8); b.hiss(0, 5.1, u => .6 * g(u), u => 90 - 30 * u, 1.2); return b.done(.05, .3); }],
      land: [1, 1, 24000, 4.6, b => { b.ring(0, 66, 1.7, 1.6, { attack: .005, bend: .44, over: .7, phase: 0 }); b.ring(0, 132, .7, .6, { attack: .004, bend: .5, over: .4, phase: 0 }); b.knock(0, 1.1, ROCK, .7, 900); b.hiss(0, 2.4, u => 1 * dies(4.5)(u), u => 900 - 780 * u, .55); for (const [hz, a, s] of [[41.2, .5, 4], [44, .4, 4], [87, .4, 3], [92.5, .35, 3], [139, .25, 2], [208, .16, 1.4]]) b.ring(.02, hz, a, s, { attack: .08 }); b.many(.15, 3, u => 60 * (1 - u) ** 2, (t, u) => b.knock(t, b.R(.02, .2) * (1 - u), spread(MARBLE, b.R(.6, 1.6), b.R), .7, 2500)); b.drive(1.6); return b.done(.8); }],
      // Its roar: a throat as long as a street, and the plates of it. Lower than any man.
      roar: [2, 2, 24000, 4.2, (b, i) => {
        const f = [line([0, 38], [.12, 61], [.45, 55], [.8, 40], [1, 31]), line([0, 52], [.2, 47], [.4, 66], [.7, 50], [1, 28])][i], a = u => ease(0, .09, u) * (1 - u) ** .7, tract = [[128, 1, .05], [246, .95, .036], [480, .6, .024], [890, .26, .014], [1500, .1, .008]];
        b.slip(.02, 3.9, f, u => 2.4 * a(u), tract, { uneven: .1, soft: .8 }); b.slip(.02, 3.9, u => f(u) * .5, u => 1.7 * a(u), tract, { uneven: .16, soft: 1.2 }); b.slip(.1, 3.6, u => f(u) * 2.98, u => .7 * a(u) * (.5 + .5 * Math.sin(u * 37) ** 2), PLATE, { uneven: .1, soft: .7 }); b.hiss(0, 3.8, u => .5 * a(u) * (.7 + .3 * Math.sin(u * 150)), u => 620 - 330 * u, .9); b.hiss(0, 3.8, u => .5 * a(u), 74, 1.3); b.high(28); b.drive(2); return b.done(.5, .01);
      }],
      kindle: [1, 1, 24000, 4.6, b => { b.hiss(0, .5, u => .4 * u * u, u => 500 + 3800 * u, 1); b.ring(.44, 84, 1.5, .9, { attack: .02, bend: .45, over: .5, phase: 0 }); b.hiss(.42, 4, u => ease(0, .04, u) * (.3 + .7 * Math.exp(-u * 5)) * (1 - u) * (.8 + .2 * Math.sin(u * 120 + 3 * Math.sin(u * 21))), u => 260 + 420 * Math.exp(-u * 6), .55); for (const r of [16, 20.3, 24, 32.4]) b.ring(.5, D * r, .16, 3, { attack: .6, bend: 1.01 }); b.many(.45, 3.6, u => 40 * (1 - u), t => b.knock(t, b.R(.04, .3), [[b.R(900, 4200), 1, .007]], .8, 3400)); return b.done(.8, .02); }],
      // The moon torn off the sun: one crack over the whole sky, nothing, then the chord it has been waiting for.
      freed: [1, 1, 24000, 10, b => {
        b.hiss(0, .09, u => 1.6 * dies(3)(u), 2600, .5); b.ring(0, 92, 1.8, 1.1, { attack: .003, bend: .28, over: .6, phase: 0 }); b.many(.002, .5, u => 130 * (1 - u) ** 2 + 6, (t, u) => b.hiss(t, .02, v => b.R(.2, 1.1) * (1 - u) * (1 - v), b.R(700, 3600), .9)); b.hiss(.01, 1.1, u => .8 * dies(4)(u), u => 620 - 500 * u, .6);
        for (const [r, a, up] of [[1, .4, .9], [2, .5, 1], [3, .42, 1.3], [4, .5, 1.6], [5, .5, 1.9], [6, .34, 2.1], [8, .32, 2.4], [10, .22, 2.6], [12, .15, 2.8], [16, .1, 3], [20, .05, 3.2]]) for (const d of [.9988, 1, 1.0012]) b.ring(1.25, D * r * d, a * .3, 8.4, { attack: up }); return b.done(2.5);
      }],
      // Ten kilometres of water let go.
      collapse: [1, 1, 16000, 13, b => { const g = u => u < .42 ? (u / .42) ** 2 : 1 - .75 * ease(.42, 1, u); b.slip(0, 3.4, u => 28 + 60 * u, u => 1.6 * hump(u), WATER, { uneven: .06, soft: 4 }); b.hiss(0, 13, u => 1.5 * g(u), u => 50 + 40 * g(u), .8, 'low'); b.hiss(.5, 12.5, u => .8 * g(u) * (.8 + .2 * Math.sin(u * 61)), u => 160 + 520 * g(u), .6); b.hiss(2, 11, u => .5 * g(u) ** 1.5, u => 3400 - 1500 * u, .6); b.many(1, 8, u => 7 * hump(u), t => { const a = b.R(.3, 1); b.ring(t, b.R(52, 88), a * 1.2, .8, { attack: .02, bend: .6, over: .5 }); b.hiss(t, 1, u => .5 * a * dies(3)(u), b.R(260, 900), .7); }); return b.done(3, .1); }],
      bolts: [1, 1, 24000, 4, b => { for (const [t, a, k] of [[0, .8, 1], [.95, .9, .94], [2, 1.2, .84]]) { b.slip(t, .32, u => 40 + 60 * u, .6 * a, spread(TOOTH, .5, b.R), { uneven: .2, soft: 1 }); b.knock(t + .34, a, spread(PLATE, k, b.R), .5, 1500); b.ring(t + .34, 64 * k, a, .5, { attack: .004, bend: .6, over: .3, phase: 0 }); } return b.done(.7); }],
      boom: [1, 1, 16000, 5, b => { b.ring(0, 58, 1.5, 1.8, { attack: .008, bend: .7, over: .8, phase: 0 }); b.knock(0, 1.1, LEAF.map(([h, l, s]) => [h, l, s * 4]), .3, 700); b.knock(.21, .5, LEAF.map(([h, l, s]) => [h * .9, l, s * 3]), .3, 700); b.hiss(0, 2, u => .7 * dies(4)(u), 150, .8); return b.done(1); }],
      // Gulls: great ones, a long way off, and rough in the throat. The first living thing.
      gull: [4, 2, 24000, 2, (b, i) => { const calls = [1, 4, 6, 2][i], top = b.R(.9, 1.1); let t = .02; for (let k = 0; k < calls && t < 1.75; k++) { const l = calls > 2 ? b.R(.17, .23) : b.R(.38, .55), a = calls > 2 ? 1 - .1 * k : 1, hz = top * (1 - .025 * k); b.voice(t, l, u => hz * (430 + 380 * hump(u ** .55) ** .8), u => a * hump(u ** .5) ** .7, [.35, .8, 1, .75, .45, .3, .16, .08], { rough: .55, flutter: 63, drift: .06 }); b.hiss(t, l, u => .16 * a * hump(u), 2100, 1.4); t += l + (calls > 2 ? b.R(.05, .08) : b.R(.18, .3)); } b.high(300); return b.done(.05, .005); }]
    };

    // The city's answer: walls a lane apart, that throw it to and fro, then marble and open sky, which forget it in two
    // seconds. As loud as what is sent into it.
    function room(rate, seconds, seed) {
      const n = Math.round(rate * seconds), rnd = numbers(seed), first = Math.round(rate * .019), ears = [new Float32Array(n), new Float32Array(n)];
      ears.forEach((d, ear) => {
        let a = 0, b = 0, h = 0, sum = 0; const walls = [];
        for (let i = 0; i < 9; i++) walls.push([Math.round(rate * (.021 + i * .0365 + ear * .009 + rnd() * .004)), 2.6 * Math.pow(.72, i) * (i % 2 ? -1 : 1), Math.round(rate * .0016)]);
        walls.push([Math.round(rate * (.31 + rnd() * .03)), 1, Math.round(rate * .006)], [Math.round(rate * (.52 + rnd() * .05)), .7, Math.round(rate * .009)]); const hk = 1 - Math.exp(-TAU * 90 / rate);
        for (let i = first; i < n; i++) {
          const t = (i - first) / rate, k = 1 - Math.exp(-TAU * (420 + 5200 * Math.exp(-t * 3)) / rate); let x = (rnd() * 2 - 1) * (1 - Math.exp(-t * 26)) * Math.exp(-6.91 * t / (seconds * 1.05)) * .8;
          for (const [at, amp, wide] of walls) { const j = i - at; if (j >= 0 && j < wide) x += amp * (rnd() * 2 - 1) * (1 - j / wide); }
          a += (x - a) * k; b += (a - b) * k; h += (b - h) * hk; d[i] = b - h;
        }
        for (let i = 0; i < n; i++) { d[i] *= Math.min(1, (n - i) / (rate * .3)); sum += d[i] * d[i]; }
        const k = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= k;
      });
      return ears;
    }
    // Works out one voice: its variants, one after another, each handed to give(name, index, rate, channels).
    function bake(name, seed, lite, give) {
      const [many, few, rate, seconds, make, ears = 1] = VOICES[name]; let h = seed | 0; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
      const hz = lite && rate > 16000 ? rate * 2 / 3 : rate;           // (a phone's own speaker ends at some eight thousand)
      for (let i = 0; i < (lite ? few : many); i++) { const ch = []; for (let ear = 0; ear < (lite ? 1 : ears); ear++) ch.push(make(bench(Math.round(hz), seconds, h + i * 7919 + ear * 104729), i, ear)); give(name, i, Math.round(hz), ch); }
    }
    return { VOICES, bake, room, numbers };
  }
  const BENCH = workshop(), VOICES = BENCH.VOICES;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

  /* ================================================================ what each land sounds like */
  // echo: how much the walls answer. wind: two bands of it, [hz, narrowness] each, how loud, how much it gusts. hum: how loud
  // hollow things sing, and how high (a share of the note that was worked out: the bigger the thing the lower). flute: pierced
  // lanterns. lane: how plainly a footfall comes back. life: what is heard now and then: [voice, times a minute, loudness,
  // metres off from, to, how it is played]. gusty: only when the wind has the breath for it.
  const UP = { y: 5, gusty: 1 }, LOW = { y: .2 }, ROPE = { y: 4, gusty: 1, rate: [.7, 1.1] }, BIG = { y: 3, near: 40, top: 1800 }, FAR = { near: 60, top: 3200, y: 0 };
  const LANDS = Object.freeze({
    tenement: { echo: .9, wind: [205, .8, 520, 1.7, .75, .7], hum: [.3, 1.19], flute: .2, lane: 1, life: [['flap', 5, .1, 7, 32, UP], ['creak', 3, .035, 6, 22, ROPE], ['tick', 7, .05, 2, 14, LOW], ['sift', 4, .05, 4, 14, LOW], ['settle', .8, .07, 14, 50], ['tinkle', .6, .035, 12, 40, UP]] },
    market: { echo: .7, wind: [185, .8, 430, 1.3, .65, .7], hum: [.2, 1.1], flute: .8, lane: .6, life: [['flap', 14, .12, 4, 26, UP], ['creak', 8, .045, 4, 18, ROPE], ['link', 2.5, .04, 6, 24, UP], ['tinkle', 1.6, .035, 6, 26, UP], ['tick', 4, .045, 2, 12, LOW]] },
    colonnade: { echo: .85, wind: [150, 1.1, 330, 4, .8, .85], hum: [1, 1], flute: 0, lane: .8, life: [['settle', 2, .09, 14, 60], ['tick', 8, .055, 2, 16, LOW], ['sift', 6, .05, 4, 16, LOW]] },
    dials: { echo: .5, wind: [235, .9, 700, 6, .8, .85], hum: [.35, 1.5], flute: .1, lane: .25, life: [['tick', 9, .055, 2, 18, LOW], ['tinkle', 1.2, .035, 10, 36, UP], ['sift', 5, .05, 4, 16, LOW], ['settle', .6, .07, 20, 60]] },
    kneeling: { echo: .3, wind: [150, .7, 380, 1.1, .7, .5], hum: [.12, .9], flute: 0, lane: .1, life: [['tick', 17, .06, 1.5, 14, { y: 1 }], ['sift', 8, .05, 3, 14, LOW], ['crust', 1, .06, 20, 90, FAR]] },
    salt: { echo: .06, wind: [125, .6, 300, .8, 1, .6], hum: [0, 1], flute: 0, lane: 0, life: [['tick', 22, .055, 1.5, 16, LOW], ['crust', 7, .09, 18, 140, FAR], ['sift', 14, .06, 3, 16, LOW]] },
    harbour: { echo: .4, wind: [165, .8, 610, 5, .95, .9], hum: [.55, .67], flute: .1, lane: .2, life: [['hull', 3, .13, 20, 90, BIG], ['creak', 6, .05, 6, 28, { ...ROPE, rate: [.45, .8] }], ['link', 5, .05, 6, 30, { y: 3, gusty: 1, rate: [.5, .9] }], ['tick', 5, .05, 2, 14, LOW]] },
    reef: { echo: .3, wind: [255, 3, 520, 6, .85, .9], hum: [.8, 1.34], flute: .3, lane: .1, life: [['tick', 11, .05, 2, 14, LOW], ['sift', 7, .05, 3, 14, LOW], ['settle', .8, .06, 14, 50]] },
    orchard: { echo: .12, wind: [225, .7, 900, 1, .8, .8], hum: [0, 1], flute: .1, lane: .05, life: [['tinkle', 11, .05, 4, 26, { y: 3, gusty: 1 }], ['creak', 5, .045, 5, 20, { ...ROPE, rate: [.5, .8] }], ['sift', 6, .045, 3, 14, LOW], ['tick', 2, .04, 2, 12, LOW]] },
    quarry: { echo: 1, wind: [140, .9, 310, 1.5, .8, .7], hum: [.25, .75], flute: 0, lane: .8, life: [['settle', 3.5, .1, 16, 80], ['link', 2, .05, 10, 40, UP], ['creak', 2, .045, 8, 30, { ...ROPE, rate: [.45, .7] }], ['crust', 1, .06, 20, 90, FAR]] },
    tombs: { echo: .65, wind: [115, .8, 270, 2, .7, .5], hum: [.55, .6], flute: 0, lane: .4, life: [['settle', 2.2, .09, 12, 50], ['tick', 7, .05, 2, 14, LOW], ['sift', 5, .05, 4, 16, LOW], ['tinkle', .5, .03, 14, 40, UP]] }
  });
  const NAMES = Object.keys(LANDS), TABLE = NAMES.map(n => LANDS[n]), N = NAMES.length;
  // How hard the wind blows in each stage: at totality not at all.
  const BLOW = [.8, .95, 1.15, 0, .45];
  const HEADS = 8, CONTROL = .05, SOUND = 340, TEETH = 36, BEAT = 9;     // heads kept ready; seconds between two looks at the world; metres a second; pawls in one turn of a mirror; the sea's heart
  const FLIGHT = 1.15, LENS = Object.freeze({ x: 0, y: P.PLACES.altar.lens, z: 0 }), SHORE = P.SEA.z - P.SEA.halfZ;   // how long a beam takes (life.js); the wave behind the gate
  const NONE = Object.freeze({ k: 0, stage: 0, dawn: 0, mirrors: Object.freeze([0, 0, 0]), burn: 0, gate: 0, bell: 1e9 });

  /* ================================================================ playing them */
  function sound(env, { random = Math.random } = {}) {
    const lite = !!env && typeof env.quality === 'function' && env.quality() === 'low', MOST = lite ? 9 : 14;
    const source = () => { const a = env && (typeof env.audio === 'function' ? env.audio() : env.audio); return a && a.ac && a.out ? a : null; }, calm = () => !!(env && typeof env.creepy === 'function' && !env.creepy());
    const R = (a, b) => a + random() * (b - a);
    const raw = new Map(), buffers = new Map();      // name -> what the worker sent, and the same once there is an audio context
    let worker = null, url = '', loading = null, settle = null, asking = false, hall = null, hallAt = null, g = null;
    const live = [], me = { x: P.START.x, y: 1.68, z: P.START.z, yaw: 0 }, at = { d: 0, pan: 0, back: 0 };
    const share = new Float32Array(N), want = new Float32Array(N), mix = Object.fromEntries(NAMES.map(n => [n, 0]));
    // What the story was when last looked at.
    const was = { turned: [0, 0, 0], bell: 1e9, gate: 0, stage: 0, dawn: 0, known: false };
    const crank = { x: 0, z: 0, p: 0, at: -9, tooth: 0, on: false, back: false, rate: 1 }, shore = { x: 0, z: SHORE, d: 440 }, touched = [-9, -9, -9], due = [0, 0, 0];
    let last = -1, asked = -1, indoors = 0, clock = 0, gust = .5, still = 0, struck = -9, bellAt = -9, comeAt = -9, slipEnds = -1, dark = 0, beatAt = 0, beats = 0, fallAt = -1, freedAt = -1, gullAt = 0, unbolted = -9, crackle = 0, stepAt = -9, told = false, walked = 0, stood = 0, wasX = NaN, wasZ = NaN;

    /* ---------------------------------------------------------------- the voices arrive */
    function take(name, i, hz, ch) {
      const a = source(); if (name === 'room') { hall = { hz, ch }; if (a) echo(a.ac); return; }
      const list = raw.get(name) || []; list[i] = { hz, ch }; raw.set(name, list); if (a) adopt(a.ac, name);
    }
    function adopt(ac, name) {
      const list = raw.get(name), done = buffers.get(name) || [];
      for (const v of list) if (v) { const b = ac.createBuffer(v.ch.length, v.ch[0].length, v.hz); v.ch.forEach((d, i) => b.getChannelData(i).set(d)); done.push(b); }
      raw.delete(name); buffers.set(name, done);
    }
    // The worker, or without one the voices one at a time between the frames. hz: the rate the echo is wanted at, 0: none yet.
    // (It is given workshop()'s own text: these files reach the page as one, which no worker could run without its page.)
    function work(names, hz, done) {
      const seed = random() * 1e9 | 0, seconds = lite ? 1 : 2.2;
      const here = () => {
        const left = names.filter(n => !buffers.has(n) && !raw.has(n)), mine = loading; if (hz) left.unshift('room');
        const next = () => { if (loading !== mine) return; const n = left.shift(); if (!n) return done(); if (n === 'room') take(n, 0, hz, BENCH.room(hz, seconds, seed)); else BENCH.bake(n, seed, lite, take); setTimeout(next, 25); }; next();
      };
      if (typeof Worker !== 'function' || typeof Blob !== 'function' || typeof document === 'undefined') return here();
      let w; const end = () => { w.terminate(); if (worker === w) worker = null; URL.revokeObjectURL(url); };
      try {
        url = URL.createObjectURL(new Blob([`'use strict';const W=(${workshop})();self.onmessage=({data:m})=>{const give=(name,i,rate,ch)=>self.postMessage({name,i,rate,ch},ch.map(c=>c.buffer));if(m.room)give('room',0,m.room,W.room(m.room,m.seconds,m.seed));for(const name of m.names)W.bake(name,m.seed,m.lite,give);self.postMessage({done:true});};`], { type: 'text/javascript' }));
        w = new Worker(url, { name: 'helion-sound' });
      } catch (e) { return here(); }
      worker = w;
      w.onmessage = ({ data: m }) => { if (m.done) { end(); done(); } else take(m.name, m.i, m.rate, m.ch); };
      w.onerror = () => { end(); here(); };
      w.postMessage({ names, room: hz, seconds, seed, lite });
    }
    function load() {
      if (loading) return loading;
      const mine = loading = new Promise(done => { settle = done; });
      setTimeout(() => { if (loading !== mine) return; const a = source(); work(Object.keys(VOICES), a ? a.ac.sampleRate : 0, settle); }, 0); return mine;
    }
    // The echo outlives a pause: making one is the only thing here that costs a frame, so it is made as the level loads.
    function echo(ac) {
      if (hall && hall.hz === ac.sampleRate && typeof ac.createConvolver === 'function') {
        const b = ac.createBuffer(2, hall.ch[0].length, hall.hz); for (let c = 0; c < 2; c++) b.getChannelData(c).set(hall.ch[c]);
        hallAt = ac.createConvolver(); hallAt.normalize = false; hallAt.buffer = b;
      }
      hall = null; if (g && !g.hall && hallAt && hallAt.context === g.ac) { g.hall = hallAt; g.send.connect(hallAt); hallAt.connect(g.wet); }
    }

    /* ---------------------------------------------------------------- the graph */
    // A value that follows what it is told, and is only told when that is news.
    const knob = (param, v) => { param.value = v; return { param, v }; };
    function turn(k, v, tau) { if (Math.abs(v - k.v) <= Math.abs(k.v) * .012 + 1e-5) return; k.v = v; k.param.setTargetAtTime(v, g.ac.currentTime, tau); }
    function make(ac, kind, more) { const n = ac['create' + kind](); if (more) for (const k in more) { if (n[k] && typeof n[k] === 'object' && 'value' in n[k]) n[k].value = more[k]; else n[k] = more[k]; } return n; }
    const panner = ac => ac.createStereoPanner ? ac.createStereoPanner() : null;
    function chain(...nodes) { const list = nodes.filter(Boolean); for (let i = 1; i < list.length; i++) list[i - 1].connect(list[i]); return list; }

    // voices -> veil (what walls take away) -> main (what a slip of time takes away) -> out; and beside it the echo.
    function build(a) {
      const ac = a.ac, now = ac.currentTime, gain = v => make(ac, 'Gain', { gain: v });
      const out = gain(0), main = gain(1), veil = make(ac, 'BiquadFilter', { type: 'lowpass', frequency: 18000, Q: .5 }), veiled = gain(1), send = gain(1), wet = gain(0);
      chain(veil, veiled, main, out, a.out); chain(wet, veil); out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + 1.2);
      g = { ac, nodes: [out, main, veil, veiled, send, wet], out, main, veil, send, wet, heads: [], hall: null, beds: new Map(), k: { veil: knob(veil.frequency, 18000), veiled: knob(veiled.gain, 1), wet: knob(wet.gain, 0) } };
      // Heads for what has a place, made now and used again and again: making one is the dearest thing a sound could ask for.
      // How loud things are is worked out in play(), so these only turn them.
      if (!lite && ac.createPanner) for (let i = 0; i < HEADS; i++) { const h = make(ac, 'Panner', { panningModel: 'HRTF', distanceModel: 'linear', rolloffFactor: 0 }); h.connect(veil); g.heads.push(h); g.nodes.push(h); }
      for (const name of [...raw.keys()]) adopt(ac, name);
      echo(ac); if (!g.hall && !worker && !asking && loading) { asking = true; work([], ac.sampleRate, () => { asking = false; }); }
      last = asked = -1; was.known = false; slipEnds = -1; crank.on = crank.back = false; crank.at = struck = stepAt = hinging = -9; for (let i = 0; i < 3; i++) { touched[i] = caught[i] = -9; due[i] = 0; } wasX = NaN;
    }
    // The quietest of what sounds once; and whether there is a voice left, or can be if that one gives way to a loop.
    function least(name) { let low = null; for (const v of live) if ((!name || v.name === name) && (!low || v.level < low.level)) low = v; return low; }
    function room() { if (live.length + g.beds.size < MOST) return true; const v = least(); if (v) drop(v, .05); return !!v; }
    // A bed: a loop that is there while it can be heard.
    function bed(id, voice, level, { hz = 0, q = .7, type = 'lowpass', pan = 0, rate = 1, to = 'veil', tau = .7, which = 0 } = {}) {
      let b = g.beds.get(id);
      if (!b) {
        const list = buffers.get(voice); if (level < .003 || !list || !list[which] || !room()) return;
        const ac = g.ac, src = make(ac, 'BufferSource', { loop: true, playbackRate: rate }); src.buffer = list[which];
        const f = hz ? make(ac, 'BiquadFilter', { type, frequency: hz, Q: q }) : null, amp = make(ac, 'Gain', { gain: 0 }), p = panner(ac); if (p) p.pan.value = pan;
        const nodes = chain(src, f, amp, p, g[to]); nodes.pop(); src.start(ac.currentTime, random() * src.buffer.duration * .98);
        g.beds.set(id, b = { src, nodes, amp: knob(amp.gain, 0), hz: f && knob(f.frequency, hz), q: f && knob(f.Q, q), pan: p && knob(p.pan, pan), rate: knob(src.playbackRate, rate), quiet: 0 });
      }
      turn(b.amp, level, tau); if (b.hz) { turn(b.hz, hz, tau); turn(b.q, q, tau); } if (b.pan) turn(b.pan, pan, .12); if (g.ac.currentTime > slipEnds) turn(b.rate, rate, .5);
      b.quiet = level < .002 ? b.quiet + CONTROL : 0;
      if (b.quiet > tau * 7) { g.beds.delete(id); end(b, g.ac.currentTime); }
    }
    function end(b, when) {
      b.src.onended = () => { b.src.onended = null; for (const n of b.nodes) n.disconnect(); if (b.head) b.it.heads.push(b.head); };
      try { b.src.stop(when); } catch (e) { /* Ended already. */ }
    }
    // Where a place lies from the survivor: metres, left or right, how far behind. y: what hangs overhead is less to one side.
    function look(x, z, y = 1.6) {
      const dx = x - me.x, dz = z - me.z, flat = Math.hypot(dx, dz), d = at.d = Math.hypot(flat, y - me.y), c = Math.cos(me.yaw), s = Math.sin(me.yaw), k = d > .3 ? Math.min(1, d / 3) / d : 0;
      at.pan = clamp((dx * c - dz * s) * k * .85, -.85, .85); at.back = clamp((dx * s + dz * c) * k, 0, 1);
    }
    const heardAt = (d, near, carry) => Math.pow(1 + d / near, -carry), dull = (d, top, air, back) => Math.max(200, top / (1 + d / air) * (1 - (lite ? .35 : .15) * back));

    // One voice, once. x, y, z: the place it stays at while the survivor turns and walks (without one it is all round). near:
    // metres at which it is still about half as loud, carry: how fast it dies beyond; top, air: its brightness, and metres of
    // air that halve that; send: how much the walls answer; wait: seconds; bend: where its pitch ends; last: a loop, for so many
    // seconds; far: its sound takes its time to arrive; to: 'veil' (outside) or 'out' (even a slip of time does not stop it).
    function play(name, level, { x = NaN, y = 1.6, z = 0, near = 12, carry = 1, top = 15000, air = 150, send = .5, wait = 0, rate = 1, bend = 1, last: lasts = 0, to = 'veil', which = -1, most = 5, far = false } = {}) {
      if (!g || !(level > 0)) return null;
      const list = buffers.get(name); if (!list || !list.length) return null;
      const placed = x === x, ac = g.ac; let k = 1, hz = top; at.pan = 0; if (placed) { look(x, z, y); k = heardAt(at.d, near, carry); hz = dull(at.d, top, air, at.back); if (far) wait += Math.min(5, at.d / SOUND); }
      if (level * k < .0009) return null;
      let same = 0; for (const v of live) if (v.name === name) same++;
      const full = live.length + g.beds.size >= MOST, gives = same >= most ? least(name) : full ? least() : null; if (gives) { if (gives.level >= level * k) return null; drop(gives, .05); } else if (full) return null;
      const buffer = list[which < 0 ? Math.min(list.length - 1, random() * list.length | 0) : which % list.length], when = ac.currentTime + .012 + wait, long = lasts || buffer.duration / rate, first = lasts ? 0 : level * k; hz = Math.min(hz, ac.sampleRate * .45);
      const src = make(ac, 'BufferSource', { playbackRate: rate, loop: lasts > 0 }), f = make(ac, 'BiquadFilter', { type: 'lowpass', frequency: hz, Q: .4 }), amp = make(ac, 'Gain', { gain: first });
      // (with a real head between the ears where one is free: the game keeps the listener at the camera)
      let p = null, pan = null; const it = g, head = placed && to === 'veil' && it.heads.length ? it.heads.pop() : null;
      if (head) { if (head.positionX) { head.positionX.value = x; head.positionY.value = y; head.positionZ.value = z; } else head.setPosition(x, y, z); } else if (placed) { p = panner(ac); if (p) pan = knob(p.pan, at.pan); }
      src.buffer = buffer; if (bend !== 1) { src.playbackRate.setValueAtTime(rate, when); src.playbackRate.linearRampToValueAtTime(rate * bend, when + long); }
      const nodes = head ? chain(src, f, amp, head) : chain(src, f, amp, p, g[to]); nodes.pop();
      if (send > 0 && to !== 'out') { const e = make(ac, 'Gain', { gain: send }); amp.connect(e); e.connect(g.send); nodes.push(e); }
      const v = { name, src, nodes, head, it, level: level * k, full: level, x: placed && long > .8 ? x : NaN, y, z, near, carry, top, air, born: when, lasts, rate, amp: knob(amp.gain, first), hz: knob(f.frequency, hz), pan };
      src.onended = () => { src.onended = null; for (const n of nodes) n.disconnect(); if (head) it.heads.push(head); leave(v); };
      src.start(when, lasts ? random() * buffer.duration * .9 : 0); if (lasts) src.stop(when + lasts + .1); live.push(v); return v;
    }
    function leave(v) { const i = live.indexOf(v); if (i >= 0) { live[i] = live[live.length - 1]; live.pop(); } }
    function drop(v, over) { const n = g.ac.currentTime; v.amp.param.cancelScheduledValues(n); v.amp.param.setTargetAtTime(0, n, over / 4); leave(v); end(v, n + over * 1.5); }

    /* ---------------------------------------------------------------- what goes on by itself */
    function utter(e, k) {
      const [name, , level, a, b, how] = e; if (how && how.gusty && random() > gust * 1.5) return;
      const turned = R(0, Math.PI * 2), d = Math.sqrt(R(a * a, b * b)), x = me.x + Math.sin(turned) * d, z = me.z + Math.cos(turned) * d, rate = how && how.rate ? R(how.rate[0], how.rate[1]) : R(.88, 1.12);
      const loud = 4.2 * level * R(.45, 1) * Math.sqrt(k) * (how && how.gusty ? .5 + gust : 1), o = { x, y: how && how.y !== undefined ? how.y : 1, z, near: how && how.near || 14, top: how && how.top || 15000, rate, send: .7 };
      play(name, loud, o);
      // Salt that has cracked once is not yet at rest.
      if (name === 'tick') for (let i = 0, n = R(0, 3.4) | 0, w = 0; i < n; i++) { w += R(.08, .9); play(name, loud * R(.25, .7), { ...o, x: x + R(-2, 2), z: z + R(-2, 2), wait: w, rate: R(.85, 1.2) }); }
      if (name === 'crust' && random() < .4) play(name, loud * .5, { ...o, x: x + R(-60, 60), z: z + R(-60, 60), wait: R(.12, .5), rate: R(.7, 1) });
    }
    // The nearest of the wave's foot, and how far it is.
    function coast() {
      const d = P.sea(me.x, me.z), nx = P.sea(me.x + 12, me.z) - d, nz = P.sea(me.x, me.z + 12) - d, l = Math.hypot(nx, nz) || 1;
      shore.d = Math.max(0, d); shore.x = me.x - nx / l * shore.d; shore.z = me.z - nz / l * shore.d;
    }
    // A sound of the sea: from somewhere along its foot, high or low in it.
    function fromSea(name, level, o) {
      const dx = shore.x - me.x, dz = shore.z - me.z, along = R(-1, 1) * (120 + shore.d * .5), l = shore.d || 1; play(name, level, { x: shore.x - dz / l * along, y: R(5, 60), z: shore.z + dx / l * along, near: 170, carry: .7, top: 2600, air: 500, send: .6, ...o });
    }
    function lands(now, step, blow) {
      if (now - asked > .25 || asked < 0) { asked = now; P.landAt(me.x, me.z, mix); for (let i = 0; i < N; i++) want[i] = mix[NAMES[i]] || 0; coast(); }
      let sum = 0, echoes = 0, f1 = 0, q1 = 0, f2 = 0, q2 = 0, force = 0, gusty = 0, hum = 0, pitch = 0, flute = 0; Z.lane = 0;
      const k = last < 0 ? 1 : 1 - Math.exp(-step / 1.3), alive = (1 - still) * (1 - .55 * indoors);
      for (let i = 0; i < N; i++) {
        const w = share[i] += (want[i] - share[i]) * k; if (w < .01) continue;
        const L = TABLE[i], v = L.wind; sum += w; echoes += w * L.echo; f1 += w * Math.log(v[0]); q1 += w * v[1]; f2 += w * Math.log(v[2]); q2 += w * v[3]; force += w * v[4]; gusty += w * v[5]; hum += w * L.hum[0]; pitch += w * L.hum[1]; flute += w * L.flute; Z.lane += w * L.lane;
        if (alive > .05) for (let j = 0; j < L.life.length; j++) { const e = L.life[j], often = e[0] === 'tick' || e[0] === 'crust' ? 1 + crackle : 1; if (random() < step * e[1] / 60 * w * alive * often) utter(e, w); }
      }
      if (sum < .01) return;
      turn(g.k.wet, .8 * echoes / sum * (1 - .4 * indoors) + .25 * indoors, .9);
      // The wind, out of the north, louder in the ear that is turned to it; close to the wave it comes over one's head.
      look(me.x, me.z - 40); const side = at.pan * .45, b = blow * (1 - .75 * indoors) * (1 + .35 / (1 + shore.d / 200)), up = 1 - gusty / sum * (1 - gust), down = 1 - gusty / sum * (1 - gust * gust) * .9;
      WIND1.hz = Math.exp(f1 / sum) * (.84 + .34 * gust); WIND1.q = q1 / sum; WIND1.pan = side; bed('wind1', 'wind', .58 * b * force / sum * up * Math.sqrt(q1 / sum), WIND1);
      WIND2.hz = Math.exp(f2 / sum) * (.78 + .5 * gust); WIND2.q = q2 / sum; WIND2.pan = -side; bed('wind2', 'wind', .41 * b * force / sum * down * Math.sqrt(q2 / sum), WIND2);
      HUM.rate = pitch / sum * (.955 + .09 * gust); bed('hum', 'hum', .28 * b * hum / sum * (.25 + .75 * gust), HUM);
      FLUTE.rate = .93 + .14 * gust; bed('flute', 'flute', .09 * b * flute / sum * ease(.35, .85, gust), FLUTE);
    }
    const Z = { lane: 0 }, WIND1 = { hz: 200, q: 1, type: 'bandpass', pan: 0, tau: .9 }, WIND2 = { hz: 400, q: 1, type: 'bandpass', pan: 0, rate: .87, tau: 1.1 }, HUM = { hz: 1500, rate: 1, tau: 1.3 }, FLUTE = { hz: 3200, rate: 1, tau: .8 };

    // The sea, through all of it.
    function sea(now, step, stage, dawn) {
      const close = 1 / (1 + Math.pow(shore.d / 170, 1.4)), foot = 1 / (1 + Math.pow(shore.d / 48, 2)), stands = 1 - ease(0, .25, dawn); look(shore.x, shore.z, 20); const pan = at.pan * .7;
      DEEP.hz = 130 + 520 * close; DEEP.pan = pan * ease(700, 80, shore.d); bed('deep', 'deep', (.09 + .26 * close) * (1 + (stage === 2 ? .35 : 0)) * (1 - .86 * still) * stands * (1 - .35 * indoors), DEEP);
      SHEET.pan = pan; SHEET.hz = 900 + 5200 * foot; bed('sheet', 'sheet', stage > 0 && stage < 4 ? .16 * foot * (1 - .8 * still) * stands : 0, SHEET);
      if (stands > .5) {
        const lean = stage === 2 ? 2.4 : stage === 1 ? 1.3 : 1, hush = 1 - .88 * still;
        if (random() < step / 60 * (.7 + 2.6 * close) * lean * hush) fromSea('groan', .34 * R(.55, 1), { rate: R(.75, 1.1) });
        if (random() < step / 60 * (.45 + .7 * close) * hush) fromSea('whale', .26 * R(.5, 1), { rate: R(.7, 1.1), send: 1, top: 900 });
      }
      // The fall of it, and then for good a sea that lies where a sea should, and breathes.
      if (fallAt >= 0 || dawn > .02) {
        const t = fallAt >= 0 ? now - fallAt : 60, breathing = .5 + .5 * Math.sin(clock * 6.2832 / BEAT), loud = .34 * ease(1.5, 6, t) * Math.exp(-Math.max(0, t - 7) / 14) + .016 * ease(12, 40, t) * (.35 + .65 * breathing); look(0, me.z - 600); FALL.pan = at.pan * .5; FALL.hz = 700 + 5000 * Math.exp(-Math.max(0, t - 5) / 16); bed('fall', 'fall', loud * (1 - .5 * indoors), FALL);
      } else bed('fall', 'fall', 0, FALL);
    }
    const DEEP = { hz: 130, tau: 1.5 }, SHEET = { hz: 2000, tau: 1.2 }, FALL = { hz: 700, tau: .8 };

    // The chord: the sun's note, what the mirrors sing, the lens, the day.
    function chord(now, state, stage, dawn) {
      const m = state.mirrors || NONE.mirrors; let n = 0; for (let i = 0; i < 3; i++) n += m[i] >= 1 ? 1 : 0;
      const burn = state.burn || 0, fire = burn > 0 && burn < 1 && stage < 4 ? 1 : 0, free = ease(0, .12, dawn), true_ = ease(0, .3, dawn); look(me.x, me.z - 100);
      SUNG.pan = at.pan * .5; SUNG.rate = 1 - .00686 * true_; bed('sun', 'sun', (.018 + .012 * n + .02 * fire) * (stage === 3 && !fire ? .25 : 1) * (1 - .7 * ease(.3, 1, dawn)), SUNG);
      for (let i = 0; i < 3; i++) {
        const lit = m[i] >= 1 && !due[i] && now >= touched[i] + FLIGHT ? 1 : 0, M = P.MIRRORS[i], o = BEAM[i], vx = LENS.x - M.x, vz = LENS.z - M.z, t = clamp(((me.x - M.x) * vx + (me.z - M.z) * vz) / (vx * vx + vz * vz), 0, 1);
        look(M.x + vx * t, M.z + vz * t, 23); o.pan = at.pan; o.hz = 700 + 2600 / (1 + at.d / 60); bed(o.id, 'sung', lit * .085 * (stage === 3 && !fire ? .3 : 1) * heardAt(Math.max(0, at.d - 18), 42, .95) * (1 + .5 * fire * burn) * (1 - (i === 1 ? 1 : .75) * free), o);
      }
      look(LENS.x, LENS.z, 14); BURN.pan = at.pan; BURN.hz = 900 + 7000 / (1 + at.d / 50); BURN.rate = .88 + .3 * burn; bed('burning', 'burning', fire * (.13 + .15 * burn) * heardAt(Math.max(0, at.d - 12), 34, 1.05), BURN);
      bed('day', 'day', dawn > 0 ? .05 * ease(.02, .3, dawn) * (1 - .72 * ease(.35, 1, dawn)) : 0, DAY);
    }
    const SUNG = { hz: 1500, tau: 2, pan: 0 }, BEAM = [0, 1, 2].map(i => ({ id: 'sung' + i, which: i, hz: 2400, tau: .8, pan: 0 })), BURN = { hz: 5000, tau: .7, rate: 1 }, DAY = { hz: 5000, tau: 2.2 };

    // The crank, the gate, the bell: what the story's numbers do.
    function machines(now, state, stage) {
      const m = state.mirrors || NONE.mirrors, gate = state.gate || 0, bell = state.bell === undefined ? 1e9 : state.bell;
      if (!was.known) { was.known = true; for (let i = 0; i < 3; i++) was.turned[i] = m[i]; was.bell = bell; was.gate = gate; }
      for (let i = 0; i < 3; i++) {
        const M = P.MIRRORS[i], c = M.crank, d = m[i] - was.turned[i], full = m[i] >= 1 && was.turned[i] < 1; was.turned[i] = m[i];
        if (d > 0 && d < .2) wind(now, c.x, c.z, m[i]); else if (d < 0 && d > -.1) unwind(now, c.x, c.z, m[i]);
        // (nobody has told of a mirror that burns now: it is told here)
        if (full) due[i] = now + 1.2; if (due[i] && now > due[i]) once.catch(M.x, M.dish, M.z);
      }
      const winding = now - crank.at < .3; look(crank.x, crank.z, 3); CHAIN.pan = at.pan; CHAIN.rate = crank.back ? .5 : crank.rate; CHAIN.hz = 500 + 4500 / (1 + at.d / 30);
      bed('chain', 'chain', winding ? (crank.back ? .06 : .13) * heardAt(at.d, 14, 1.1) : 0, CHAIN);
      if (crank.on && !winding) { crank.on = false; if (crank.p < .99) play('pawl', .13, { x: crank.x, y: 1, z: crank.z, near: 12, rate: .82 }); }
      if (bell < was.bell && bell < 1.2) once.bell(P.PLACES.bell.x, 4, P.PLACES.bell.z); was.bell = bell;
      const G = P.PLACES.gate, moves = gate > was.gate + 1e-6 && gate - was.gate < .3; look(G.x, G.z, 8); HINGE.pan = at.pan; HINGE.hz = 400 + 6000 / (1 + at.d / 60); HINGE.rate = .8 + .25 * gate;
      if (moves && was.gate <= 0 && now - unbolted > 20) once.gate(G.x, 6, G.z);
      if (moves) hinging = now; bed('hinge', 'hinge', now - hinging < .35 ? .3 * heardAt(at.d, 40, .75) : 0, HINGE);
      if (moves && gate >= 1) play('boom', .55, { x: G.x, y: 8, z: G.z, near: 60, carry: .7, far: true, send: .8 }); was.gate = gate;
    }
    const caught = [-9, -9, -9]; let hinging = -9; const CHAIN = { hz: 4000, tau: .12, rate: 1 }, HINGE = { hz: 4000, tau: .25, rate: 1 };
    // The crank has been turned as far as p: a tooth of the ratchet falls for every 36th of the way.
    function wind(now, x, z, p) {
      const same = Math.hypot(crank.x - x, crank.z - z) < 4 && now - crank.at < 1.5 && !crank.back, gone = p - crank.p, tooth = Math.floor(p * TEETH);
      if (same && gone <= 0) return;                 // (told twice, and once a little late)
      if (same) crank.rate += (clamp(gone / Math.max(.02, now - crank.at) * 9, .7, 1.7) - crank.rate) * .06;
      if (!same || tooth !== crank.tooth) play('pawl', .3 * R(.8, 1), { x, y: 1, z, near: 13, rate: R(.95, 1.05) * (1 - .07 * p), send: .6 });     // (lower as the weights come up)
      crank.at = now; crank.x = x; crank.z = z; crank.p = p; crank.tooth = tooth; crank.on = true; crank.back = false;
    }
    // Let go, it winds itself back: the weights sink slowly, and the wheel ticks as a clock does. Only the nearest is heard.
    function unwind(now, x, z, p) {
      const here = crank.back && Math.hypot(crank.x - x, crank.z - z) < 4, tooth = Math.floor(p * TEETH);
      if (!here && now - crank.at < .5 && (!crank.back || Math.hypot(crank.x - me.x, crank.z - me.z) <= Math.hypot(x - me.x, z - me.z))) return;
      if (here && tooth !== crank.tooth) play('pawl', .12, { x, y: 1, z, near: 13, rate: tooth & 1 ? .74 : .68, send: .7 });
      crank.at = now; crank.x = x; crank.z = z; crank.p = p; crank.tooth = tooth; crank.on = false; crank.back = true;
    }

    // Totality. The wind has died; nothing is left but the sea's heart. When one has listened to it twice, one hears what the
    // wind has always covered: palms on glass, the wheel under the city, ten thousand kneeling chests.
    function silence(now, stage) {
      if (stage !== 3) { dark = 0; return; }
      if (!dark) { dark = now; beatAt = now + 4; beats = 0; }
      if (now >= beatAt) { beatAt = now + BEAT; beats++; look(shore.x, shore.z); play('pulse', .42, { x: me.x + (shore.x - me.x) * .1, y: 0, z: me.z + (shore.z - me.z) * .1, near: 400, top: 900, air: 4000, send: .3 }); if (beats > 2 && random() < .72) { const what = random(), uneasy = calm(); heard(uneasy ? 'wheel' : what < .4 ? 'palm' : what < .72 ? 'wheel' : 'breath', R(3.4, 5.2)); } }
    }
    function heard(what, wait) {
      if (what === 'palm') fromSea('palm', .3, { near: 260, carry: .6, top: 1500, wait, y: 3 });
      else if (what === 'wheel') play('wheel', .3, { x: 0, y: -30, z: 0, near: 180, carry: .6, top: 1300, wait, send: .8 });
      else { const a = R(0, 6.28); play('breath', .2, { x: me.x + Math.sin(a) * 26, y: 1, z: me.z + Math.cos(a) * 26, near: 40, top: 2600, wait, send: .4 }); }
    }
    // Dawn has gulls.
    function gulls(now, step, dawn) {
      if (dawn < .3 || calm() && dawn < .3) return; if (!gullAt) gullAt = now + 2;
      if (now < gullAt) return; gullAt = now + R(3, 9) * (2 - dawn);
      const a = R(0, 6.28), d = R(60, 170), x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d, n = 1 + (random() * 3 | 0); for (let i = 0; i < n; i++) play('gull', .16 * R(.4, 1), { x: x + R(-30, 30), y: R(25, 60), z: z + R(-30, 30), near: 60, top: 5200, air: 160, rate: R(.88, 1.06), wait: i * R(.5, 1.6), send: .8 });
    }

    /* ---------------------------------------------------------------- footfalls */
    // The lanes answer late: the wall across the way, then sometimes the next one. In the deep hours one step too many.
    function answer(k, now) {
      const lane = Z.lane * (1 - .7 * indoors); stepAt = now; if (lane < .04) return;
      const a = me.yaw + Math.PI + R(-.9, .9), d = R(9, 16), x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d; play('step', .085 * lane * k, { x, y: 1.4, z, near: 14, wait: .21 + d * .006, top: 3000, rate: R(.93, 1.06), send: 1, most: 4 });
      if (random() < .4) play('step', .034 * lane * k, { x: me.x - Math.sin(a) * 24, y: 2, z: me.z - Math.cos(a) * 24, near: 14, wait: .46 + R(0, .05), top: 1700, rate: R(.85, .95), send: 1, most: 4 });
    }
    function feet(now, stage) {
      // (without anyone to tell of steps they are guessed from the way that was walked)
      const d = Math.hypot(me.x - wasX, me.z - wasZ); wasX = me.x; wasZ = me.z; if (!(d < 1.5)) return;
      if (!told) { walked += d; if (walked > .95) { walked = 0; answer(Math.min(1, .4 + d * 3), now); } }
      if (d > .02) stood = 0; else { const before = stood; stood += CONTROL; if (before < .62 && stood >= .62 && now - stepAt < 1.6 && Z.lane > .3 && stage > 0 && stage < 4 && !calm() && random() < .09 + .07 * stage) play('step', .11, { x: me.x + Math.sin(me.yaw) * 7, y: .1, z: me.z + Math.cos(me.yaw) * 7, near: 9, top: 2600, rate: .84, send: .9 }); }
    }

    /* ---------------------------------------------------------------- the story */
    const mirrorAt = (x, z) => { let best = 0, d = 1e9; for (const m of P.MIRRORS) { const e = Math.hypot(x - m.x, z - m.z); if (e < d) { d = e; best = m.id; } } return best; };
    const time = () => g ? g.ac.currentTime : 0, number = (v, or) => Number.isFinite(v) ? v : or;
    // The beam has reached the lens (once, whoever says so).
    function strikes(wait) { const now = time() + wait; if (Math.abs(now - struck) < 2.5) return; struck = now; play('gong', .4, { x: LENS.x, y: LENS.y, z: LENS.z, near: 80, carry: .65, top: 9000, air: 400, send: .7, wait, far: true }); }
    const once = {
      turn(x, y, z, p) { if (g) wind(time(), x, z, clamp(number(p, 0), 0, 1)); },
      catch(x, y, z) { const i = mirrorAt(x, z), now = time(); due[i] = 0; if (now - caught[i] < 4) return; caught[i] = now; play('catch', .42, { x, y: Math.max(number(y, 0), 6), z, near: 34, carry: .8, far: true, send: .7 }); once.beam(x, y, z); },
      beam(x, y, z) {
        if (Math.hypot(x - LENS.x, z - LENS.z) < 20) return strikes(0);
        const i = mirrorAt(x, z), now = time(); if (now - touched[i] < 4) return; touched[i] = now; due[i] = 0; play('rush', .36, { x: x * .8, y: 24, z: z * .8, near: 60, carry: .7, send: .6 }); strikes(FLIGHT);
      },
      // Everything is drawn back into where it came from, is held for a moment, and is let go.
      hiccup(x, y, z, k) {
        if (!g) return; const hard = .6 + .4 * clamp(number(k, 1), 0, 1); const n = g.ac.currentTime, m = g.main.gain; if (n < slipEnds) return; slipEnds = n + 1.4;
        play('suck', .5 * hard, { to: 'out', most: 1 }); play('back', .36 * hard, { to: 'out', wait: .6 });
        m.cancelScheduledValues(n); m.setValueAtTime(1, n); m.linearRampToValueAtTime(.35, n + .16); m.setValueAtTime(.35, n + .5); m.linearRampToValueAtTime(0, n + .54); m.setValueAtTime(0, n + .63); m.linearRampToValueAtTime(1, n + 1.1);
        for (const b of g.beds.values()) slur(b.rate.param, b.rate.v, n); for (const v of live) if (v.to !== 'out' && v.name !== 'suck' && v.name !== 'back') slur(v.src.playbackRate, v.rate, n);
        fromSea('groan', .4, { wait: 1, rate: .7 });
      },
      slab(x, y, z, more) {
        const s = clamp(number(more && typeof more === 'object' ? more.seconds : more, 3.5), .6, 12), up = !(more && typeof more === 'object' && more.up === false);
        play('seat', .2, { x, y: .2, z, near: 20, rate: 1.3 }); play('grind', .6, { x, y: up ? .6 : .2, z, near: 22, carry: .95, last: s, rate: R(.9, 1.08), send: .55, most: 3 }); play('seat', up ? .46 : .32, { x, y: .2, z, near: 24, rate: up ? 1 : .8, wait: s - .08 });
      },
      // Heard over the whole city, later the further off, until only its hum is left; and once more, seconds after, from the wave.
      bell(x = P.PLACES.bell.x, y = 4, z = P.PLACES.bell.z) {
        const now = time(); if (!g || now - bellAt < 1.3) return; bellAt = now;
        play('bell', .48, { x, y, z, near: 95, carry: .55, top: 12000, air: 330, send: .75, far: true, most: 2 }); if (was.dawn < .1 && fallAt < 0) play('bell', .24, { x, y: 50, z: 2 * SHORE - z, near: 95, carry: .55, top: 1500, air: 1500, send: .6, far: true, rate: .998, most: 2 });
      },
      gate(x = P.PLACES.gate.x, y = 6, z = P.PLACES.gate.z) { const now = time(); if (now - unbolted < 6) return; unbolted = now; play('bolts', .5, { x, y, z, near: 55, carry: .75, far: true, send: .75 }); },
      tear(x, y, z) { play('tear', .1, { x, y: 1, z, near: 6, rate: R(.92, 1.08), send: 1 }); },
      mourner(x, y, z) { play('scrape', .3, { x, y: .2, z, near: 10, rate: R(.85, 1.1), send: .6, most: 3 }); },
      'shade-rise'(x, y, z) { play('rise', .4, { x, y: 1, z, near: 12, rate: R(.9, 1.08), send: .4, most: 3 }); },
      'shade-hiss'(x, y, z) { play('hiss', .4, { x, y: 2, z, near: 11, rate: R(.86, 1.08), send: .35, most: 3 }); },
      'boss-come'(x, y, z, more) { const s = clamp(number(more, 4.5), 0, 9), now = time(); if (now - comeAt < 2) return; comeAt = now; if (s > 1) play('come', .36, { x, y: 30, z, near: 90, carry: .6, rate: clamp(5.15 / s, .6, 2), wait: Math.max(0, s - 5.15 / clamp(5.15 / s, .6, 2)), send: .8 }); play('land', .32, { x, y: .5, z, near: 60, carry: .7, wait: s, send: .7 }); },
      'boss-roar'(x, y, z) { play('roar', .19, { x, y: number(y, 3) || 3, z, near: 34, carry: .8, rate: R(.93, 1.05), send: .7, most: 2 }); },
      'boss-down'(x, y, z) { play('land', .3, { x, y: .5, z, near: 40, carry: .8, rate: .86 }); play('roar', .14, { x, y: 1, z, near: 34, rate: .7, bend: .7 }); },
      burn(x = 0, y = 14, z = 0) { play('kindle', .5, { x, y: Math.max(number(y, 14), 10), z, near: 60, carry: .75, send: .6 }); },
      // One crack over all of it, and for a breath nothing else.
      freed() {
        if (!g) return; const n = g.ac.currentTime, m = g.main.gain; freedAt = n; play('freed', .8, { x: me.x, y: 60, z: me.z - 130, near: 900, to: 'out', top: 16000, air: 5000 });
        m.cancelScheduledValues(n); m.setValueAtTime(1, n); m.linearRampToValueAtTime(.1, n + .5); m.setValueAtTime(.1, n + 1.3); m.linearRampToValueAtTime(1, n + 5); slipEnds = Math.max(slipEnds, n);
      },
      'sea-fall'() { const now = time(); if (!g || fallAt >= 0 && now - fallAt < 40) return; fallAt = now; play('collapse', .48, { x: me.x + (shore.x - me.x) * .3, y: 20, z: me.z + (shore.z - me.z) * .3, near: 500, top: 9000, air: 3000, send: .5 }); },
      step(x, y, z, k) { told = true; answer(clamp(number(k, .6), .1, 1), time()); },
      /* ---- what life.js sees */
      crows(x, y, z) { play('wings', .14, { x, y: 2, z, near: 14 }); },
      river(x, y, z) { play('wings', .1, { x, y: 30, z, near: 40, rate: .8 }); gullAt = 0; },
      salt(x, y, z) { play('crust', .2, { x, y: .2, z, near: 12, send: .3 }); play('sift', .14, { x, y: .2, z, near: 10, rate: 1.1, wait: .05 }); },
      stone(x, y, z) { play('settle', .2, { x, y: .3, z, near: 16 }); },
      gold() {}
    };
    // A loop's speed dragged down and let go, as a thumb does to a record.
    function slur(param, v, n) { param.cancelScheduledValues(n); param.setValueAtTime(v, n); param.linearRampToValueAtTime(v * .3, n + .5); param.setValueAtTime(v * .55, n + .63); param.linearRampToValueAtTime(v, n + 1.25); }
    function on(event, x, y, z, more) { if (!g || g.ac.state === 'closed') return; const f = Object.prototype.hasOwnProperty.call(once, event) ? once[event] : null; if (f) f(x, y, z, more); }

    /* ---------------------------------------------------------------- the frame */
    function start() { const a = source(); if (g) return true; if (!a) return false; load(); build(a); return true; }
    function update(dt, state, ear) {
      if (!g && !start()) return;
      if (g.ac.state === 'closed') return;
      const now = g.ac.currentTime; if (ear) { me.x = ear.x; me.y = Number.isFinite(ear.y) ? ear.y : 1.68; me.z = ear.z; me.yaw = ear.yaw || 0; }
      const step = last < 0 ? CONTROL : now - last; if (step < CONTROL * .98) return; last = now;
      const s = state || NONE, stage = s.stage || 0, dawn = s.dawn || 0, over = Math.min(.5, step); clock += over;
      // (another run has begun)
      if (stage < was.stage - (was.stage === 4 ? 0 : 1) || dawn < was.dawn - .3) { fallAt = freedAt = -1; gullAt = 0; dark = 0; still = 0; }
      if (stage !== was.stage) crackle = 2.2; crackle *= Math.exp(-over / 25); was.stage = stage; was.dawn = dawn;
      still += ((stage === 3 ? 1 : 0) - still) * (1 - Math.exp(-over / 1.7));
      gust = ear && ear.wind && Number.isFinite(ear.wind.gust) ? ear.wind.gust : clamp(.5 + Math.sin(clock * .21) * .22 + Math.sin(clock * .083 + 2) * .2 + Math.sin(clock * .57 + 4) * .1, 0, 1);
      blow += (BLOW[stage] - blow) * (1 - Math.exp(-over / (stage === 3 ? 1.6 : 3))); if (stage === 3 && blow < .004) blow = 0;
      turn(g.k.veil, 18000 * Math.pow(.045, indoors), .2); turn(g.k.veiled, 1 - .32 * indoors, .2);
      lands(now, over, blow); sea(now, over, stage, dawn); chord(now, s, stage, dawn); machines(now, s, stage); silence(now, stage); gulls(now, over, dawn); feet(now, stage);
      // What is still sounding stays where it is while the survivor walks.
      for (let i = 0; i < live.length; i++) {
        const v = live[i]; if (v.x !== v.x) continue; look(v.x, v.z, v.y);
        const u = v.lasts ? clamp((now - v.born) / v.lasts, 0, 1) : 0, left = v.lasts ? ease(0, .1, u) * (.8 + .2 * u) * ease(1, .94, u) : 1;
        turn(v.amp, v.full * heardAt(at.d, v.near, v.carry) * left, .09); turn(v.hz, dull(at.d, v.top, v.air, at.back), .09); if (v.pan) turn(v.pan, at.pan, .07);
      }
    }
    let blow = BLOW[0];
    function setIndoors(k) { indoors = clamp(number(k, 0), 0, 1); }
    function stop() {
      if (!g) return;
      const it = g, n = it.ac.currentTime; it.out.gain.cancelScheduledValues(n); it.out.gain.setValueAtTime(it.out.gain.value, n); it.out.gain.linearRampToValueAtTime(0, n + .35);
      for (const v of live) end(v, n + .4); live.length = 0; for (const b of it.beds.values()) end(b, n + .4); it.beds.clear();
      const gone = () => { if (it.hall) { try { it.send.disconnect(it.hall); it.hall.disconnect(it.wet); } catch (e) { /* Gone. */ } } for (const node of it.nodes) node.disconnect(); };
      const ends = make(it.ac, 'Oscillator'), none = make(it.ac, 'Gain', { gain: 0 }); chain(ends, none, it.out); ends.onended = () => { ends.onended = null; ends.disconnect(); none.disconnect(); gone(); }; ends.start(n); ends.stop(n + .45); g = null;
    }
    function free() { stop(); if (worker) { worker.terminate(); worker = null; URL.revokeObjectURL(url); } raw.clear(); buffers.clear(); hall = hallAt = loading = null; if (settle) settle(); settle = null; asking = false; fallAt = freedAt = -1; gullAt = dark = still = 0; indoors = 0; }
    // For the tests and for whoever wonders what is playing.
    const snapshot = () => ({ built: !!g, ready: buffers.size + raw.size, voices: live.map(v => v.name), beds: g ? [...g.beds.keys()] : [], most: MOST, heads: g ? g.heads.length + live.filter(v => v.head).length : 0, nodes: g ? g.nodes.length + live.reduce((n, v) => n + v.nodes.length, 0) + [...g.beds.values()].reduce((n, b) => n + b.nodes.length, 0) : 0 });
    return Object.freeze({ load, update, on, stop, setIndoors, free, snapshot });
  }
  P.sound = Object.assign(sound, { VOICES: Object.freeze(Object.fromEntries(Object.entries(VOICES).map(([n, v]) => [n, Object.freeze({ many: v[0], few: v[1], rate: v[2], seconds: v[3], ears: v[5] || 1 })]))), LANDS, workshop, bake: BENCH.bake, room: BENCH.room });
  return P;
});
