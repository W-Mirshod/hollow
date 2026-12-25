// The Folded Town: what one hears in it. A deep, barely moving drone of ten kilometres of street hanging overhead; under it
// an ordinary wet street at two in the morning: sodium lamps that hum, a gutter, a drain, wires, a television through a wall.
// Everything is worked out as numbers in the workshop below (Web Audio only plays it): nothing is downloaded, nobody speaks.
//
//   P.sound(env) -> { load(), use(world), update(eye, dt, state), play(name, x, y, z, opts), hush(k, seconds), step(x, z),
//                     setQuality(q), stop(), free(), stats }
//     env            { quality: 'high' | 'medium' | 'low', audio() -> { ac, out, noise } or null before the first gesture }
//     load()         works the voices out in a worker of its own, some two seconds beside the game; a promise
//     use(world)     the world that is walked: its lamps, drains and rooms are what sounds
//     update         every frame, at the listener's place; it starts the sound by itself, and after stop() again. If it is not
//                    called for two seconds (a hidden page) everything fades. state, an object the caller keeps, all optional:
//       roll         seconds the siren still calls (0: it does not); while it is above 0 the sirens wind up and wail
//       dip          the mains are off for a moment: above 0
//       call         0..1: how far the mast's call has come (the helicopter is heard from .2 on, above the hanging town)
//       mast         { x, z } while it sends (stage 'call')
//       flares, lit  the flares' places [{ x, z }] and which of them burn
//       heli         { x, y, z } while there is one
//       quiet        true: nothing happens by itself (a cut scene, a test)
//     play           an event at a place (y may be left out; without x it is all round). false: no such sound, or not ready yet.
//                    P.sound.EVENTS lists them; opts: { gain, seconds (siren), power (groan), stage (doorBang) }
//     hush(k)        the town holds its breath: 1 wholly, 0 not at all; with seconds it lets go by itself
//     step(x, z)     a survivor's own foot falls here (city.js footing): water answers it
//   P.footing(world, x, z) -> 'grass' | 'carpet' | 'wood' | 'concrete': what a step sounds like there
//
// Cost: at most 24 sources sound at once (12 on low), each in a seat of a pool: source, low-pass, gain, panner. A seat stands
// where its thing stands (the game moves the listener), so a frame costs next to nothing: the street is looked over four
// times a second, a block at a time. Whatever starts or ends does so over some milliseconds: nothing clicks.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  /* ================================================================ the workshop */
  // Works out every voice as plain numbers. It uses nothing from outside itself: the worker is this function's own text.
  // table[name] = [how many different ones, samples a second, seconds, how it is made, goes round for ever?]
  function workshop() {
    const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, get = (v, u) => typeof v === 'function' ? v(u) : v;
    const hump = (u, k = 1) => Math.sin(Math.PI * clamp(u, 0, 1) ** k), dies = k => u => Math.exp(-u * k) * (1 - u);
    // A slow, never even swell that closes on itself: n waves a turn and two of its neighbours.
    const swell = (n, deep, p = 0) => u => 1 + deep * (Math.sin(TAU * (n * u + p)) * .5 + Math.sin(TAU * ((n + 1) * u + p * 2.3)) * .3 + Math.sin(TAU * ((2 * n + 1) * u + p * 4.1)) * .2);
    const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

    // One sound in the making. Times in seconds; `die`: seconds until a ring is 60 dB down; u runs 0..1 over a layer. In a loop
    // (round) whatever runs over the end goes on at the beginning, so it closes by itself.
    function bench(rate, seconds, seed, round) {
      const n = Math.round(rate * seconds), out = new Float32Array(n), rnd = dice(seed), R = (a, b) => a + rnd() * (b - a), last = round ? Infinity : n;
      const b = {
        out, rate, rnd, R, seconds,
        // A struck body's note; bend: the share of its pitch it ends on, after `over` seconds.
        ring(at, hz, amp, die, { attack = .001, bend = 1, over = die, phase = 0 } = {}) {
          if (hz > rate * .46) return; const i0 = Math.round(at * rate), end = Math.min(last - i0, Math.round((die * 1.1 + attack) * rate)), k = Math.exp(-6.91 / (die * rate)), a = Math.max(2, attack * rate), g = Math.pow(bend, 1 / (over * rate)), stop = over * rate;
          let w = TAU * hz / rate, e = amp, ph = phase; for (let i = Math.max(0, -i0); i < end; i++) { out[(i0 + i) % n] += Math.sin(ph) * e * (i < a ? i / a : 1); ph += w; if (i < stop) w *= g; if (i >= a) e *= k; }
        },
        // Noise through a filter ('band', 'low', 'high'); loudness, pitch and narrowness: numbers or functions of u. Equally loud
        // whatever its width. One as long as a loop closes on itself.
        hiss(at, long, amp, hz, q = .7, kind = 'band') {
          const i0 = Math.round(at * rate), len = Math.round(long * rate), closed = round && len >= n, over = closed ? Math.min(n >> 2, rate * .3 | 0) : 0, end = Math.min(len + over, last - i0); let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0, r = 1, g = get(amp, 0), dg = 0, scale = 1;
          for (let i = 0; i < end; i++) {
            if (!(i & 31)) {
              const u = (i / len) % 1, f0 = clamp(get(hz, u), 14, rate * .44), f = Math.tan(Math.PI * f0 / rate); r = 1 / get(q, u); a1 = 1 / (1 + f * (f + r)); a2 = f * a1; a3 = f * a2; scale = kind === 'high' ? 1 : Math.min(30, Math.sqrt(rate / 2 / (kind === 'low' ? 1.2 * f0 : 1.57 * f0 * r))) * (kind === 'band' ? r : 1);
              const v = (i + 32) / len; dg = (get(amp, closed ? v % 1 : Math.min(1, v)) - g) / 32;
            }
            const x = rnd() * 2 - 1, v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; g += dg; if (i0 + i < 0) continue;
            out[(i0 + i) % n] += (kind === 'band' ? v1 : kind === 'low' ? v2 : x - r * v1 - v2) * scale * g * (!over ? 1 : i < over ? Math.sin(i / over * Math.PI / 2) : i >= len ? Math.cos((i - len) / over * Math.PI / 2) : 1);
          }
        },
        // Tones that hold: [hz, loudness, how much it breathes, breaths a turn]. In a loop each comes out in whole waves.
        hold(notes, amp = 1, shape = null) {
          for (const [hz, loud, deep = 0, slow = 1] of notes) {
            const f = round ? Math.round(hz * seconds) / seconds : hz; if (f > rate * .46) continue; const w = TAU * f / rate, p = R(0, TAU), q = R(0, TAU), v = TAU * slow / n;
            for (let i = 0; i < n; i++) out[i] += Math.sin(p + w * i) * loud * amp * (deep ? 1 - deep + deep * Math.sin(q + v * i) : 1) * (shape ? shape(i / n) : 1);
          }
        },
        // By chance, `often` a second: what(time, u).
        many(at, long, often, what) { for (let t = 0; ;) { t += -Math.log(1 - rnd() * .9999) / Math.max(.05, get(often, clamp(t / long, 0, 1))); if (t >= long) return; what(at + t, t / long); } },
        // A push (samples) given to a body: [hz, loudness, die] each.
        body(at, push, modes) {
          const i0 = Math.round(at * rate); for (const [hz, loud, die] of modes) {
            if (hz > rate * .46) continue; const r = Math.exp(-6.91 / (die * rate)), w = TAU * hz / rate, b1 = 2 * r * Math.cos(w), b2 = -r * r, g = loud * Math.sin(w); let y1 = 0, y2 = 0;
            for (let i = 0, end = Math.min(last - i0, push.length + Math.round(die * rate)); i < end; i++) { const y = (i < push.length ? push[i] : 0) * g + b1 * y1 + b2 * y2; y2 = y1; y1 = y; if (i0 + i >= 0) out[(i0 + i) % n] += y; }
          }
        },
        // Something that sticks and slips: `often` jerks a second, each giving the body a push. soft: how round a jerk is.
        rub(at, long, often, amp, modes, { uneven = .25, soft = 1 } = {}) {
          const len = Math.round(long * rate), push = new Float32Array(len), w = Math.max(1.5, soft * rate / 5000);
          for (let t = 0; t < len;) { const u = t / len, a = get(amp, u) * R(1 - uneven, 1), p = Math.round(t); for (let j = 0; j < w * 5 && p + j < len; j++) push[p + j] += a * (j / w) * Math.exp(1 - j / w) / w; t += rate / Math.max(1, get(often, u)) * R(1 - uneven, 1 + uneven); }
          b.body(at, push, modes);
        },
        // A knock: every note of a body at once and the scrape of the blow.
        knock(at, amp, modes, scrape = .3, bright = 2400, by = 1) { for (const [hz, loud, die] of modes) b.ring(at, hz * by * R(.985, 1.015), amp * loud * R(.75, 1.15), die, { attack: .0006 }); if (scrape) b.hiss(at, .014, u => amp * scrape * (1 - u) ** 2, bright, .8); },
        // A bubble: its note climbs as the water shuts over it.
        bubble(at, hz, amp) { b.ring(at, hz, amp, .012 + 26 / hz, { attack: Math.min(.006, 1.2 / hz), bend: 1.45 }); },
        high(hz) { const k = 1 - Math.exp(-TAU * hz / rate); let a = 0; if (round) for (const v of out) a += (v - a) * k; for (let i = 0; i < n; i++) { a += (out[i] - a) * k; out[i] -= a; } },
        low(hz) { const k = 1 - Math.exp(-TAU * hz / rate); let a = 0; if (round) for (const v of out) a += (v - a) * k; for (let i = 0; i < n; i++) { a += (out[i] - a) * k; out[i] = a; } },
        drive(k) { let top = 1e-9; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / top * k); }
      };
      return b;
    }
    // Finished: a one-shot's loudest moment is 1 and its ends are soft; a loop is as loud as every other (.2 on average).
    function finish(b, round) {
      const { out, rate } = b, n = out.length; let mean = 0, top = 1e-9, sum = 0; for (const v of out) mean += v / n; const a = Math.max(2, rate * .0006), z = rate * .02;
      for (let i = 0; i < n; i++) { out[i] -= mean; if (!round) out[i] *= Math.min(1, i / a) * Math.min(1, (n - 1 - i) / z); top = Math.max(top, Math.abs(out[i])); sum += out[i] * out[i]; }
      const k = round ? .2 / Math.sqrt(sum / n + 1e-12) : 1 / top; for (let i = 0; i < n; i++) { const v = out[i] * k; out[i] = v > .8 && round ? .8 + .2 * Math.tanh((v - .8) / .2) : v < -.8 && round ? -.8 - .2 * Math.tanh((-v - .8) / .2) : v; } return out;
    }

    /* ---------------------------------------------------------------- bodies: [hz, loudness, die] */
    const LEAF = [[71, 1, .34], [104, .95, .3], [157, .8, .24], [223, .6, .2], [318, .5, .15], [446, .35, .11], [690, .24, .07], [1130, .12, .045]];       // a door's leaf in its frame
    const PANEL = [[132, .9, .1], [198, 1, .085], [291, .75, .06], [463, .55, .045], [811, .32, .028], [1390, .18, .016], [2350, .08, .01]];             // its panel under a knuckle
    const LATCH = [[1240, .8, .05], [2180, 1, .04], [3460, .7, .03], [5230, .4, .02], [7600, .2, .012]];
    const IRON = [[163, .7, .5], [311, .9, .42], [527, 1, .36], [842, .8, .3], [1376, .6, .22], [2230, .4, .15], [3610, .22, .09]];
    const LINK = [[1490, .7, .06], [2640, 1, .07], [4130, .8, .05], [6350, .5, .035], [8900, .25, .02]];
    const BEAM = [[58, 1, .5], [93, .9, .42], [141, .75, .34], [214, .55, .26], [327, .4, .2], [498, .25, .14], [760, .12, .1]];
    const TIMBER = [[176, 1, .07], [318, .85, .055], [577, .6, .04], [1010, .4, .028], [1820, .22, .016]], CHINA = [[2140, .8, .03], [3520, 1, .024], [5410, .7, .018], [8200, .35, .01]];
    const spread = (modes, by, more = 1) => modes.map(([hz, loud, die]) => [hz * by, loud, die * more]);
    const MAINS = [[100, .5], [200, 1], [300, .62], [400, .5], [500, .3], [600, .34], [800, .16], [900, .1], [1200, .1], [1700, .05], [2300, .035]];

    /* ---------------------------------------------------------------- the voices */
    const TABLE = {
      /* what goes on for ever */
      // Streets overhead: notes too low to follow that grate on one another, air moving up there, iron taking the weight.
      drone: [1, 6000, 18, b => {
        b.hold([[28.4, .8, .35, 2], [30.1, .55, .4, 3], [43.6, .7, .45, 1], [58.2, .5, .5, 2], [61.5, .35, .5, 5], [87.4, .3, .5, 3], [92.3, .16, .6, 4], [131, .14, .6, 2], [175.6, .08, .6, 5], [184.9, .05, .7, 3]]);
        b.hiss(0, 18, swell(2, .8), 74, 1.1); b.hiss(0, 18, u => .32 * swell(3, .9, .3)(u), u => 190 + 60 * Math.sin(TAU * 2 * u), 2.2); b.hiss(0, 18, u => .07 * swell(4, .9, .7)(u), 620, 1.2);
        for (let i = 0; i < 5; i++) { const at = b.R(0, 18), by = b.R(.8, 1.5); b.rub(at, b.R(1.4, 3), u => 5 + 13 * hump(u), u => .16 * hump(u), spread(BEAM, by), { soft: 5, uneven: .5 }); }
      }, true],
      // Wires: the wind's own notes, thin, never steady.
      wires: [1, 6000, 9, b => { for (const [hz, amp, q, n] of [[187, .5, 50, 2], [281, .9, 80, 3], [296, .5, 90, 1], [374, .7, 90, 2], [562, .8, 110, 4], [749, .4, 120, 3], [1123, .25, 120, 5], [1690, .1, 100, 2]]) { const p = b.rnd(), s = swell(n, .95, p); b.hiss(0, 9, u => amp * Math.max(0, s(u)) ** 2, u => hz * (1 + .012 * Math.sin(TAU * (u * 2 + p))), q); } b.hiss(0, 9, u => .12 * swell(2, .7)(u), 420, .8); }, true],
      // A sodium lamp: fifty waves a second, twice over, and the arc struck anew a hundred times.
      lamp: [1, 16000, 1, b => { b.hold(MAINS); b.rub(0, 1, 100, .9, [[1900, .5, .004], [3150, .5, .003], [4700, .3, .002]], { uneven: .06, soft: .4 }); b.hiss(0, 1, .05, 3000, .6); }, true],
      // Rain that is over, still on its way down: a gutter, a grate.
      gutter: [1, 16000, 5, b => { b.many(0, 5, 120, t => b.bubble(t, 420 * 7 ** b.rnd(), b.rnd() ** 3 * .8)); b.many(0, 5, 9, t => b.bubble(t, b.R(210, 480), b.R(.1, .5))); b.hiss(0, 5, u => .13 * swell(5, .5)(u), 1700, .5); b.hiss(0, 5, u => .05 * swell(7, .5, .4)(u), 4200, .6); }, true],
      drain: [1, 12000, 7, b => {
        b.hiss(0, 7, u => .16 * swell(3, .8)(u), 300, 3); b.hiss(0, 7, u => .06 * swell(4, .6, .2)(u), 1300, .8); b.many(0, 7, 26, t => b.bubble(t, b.R(500, 1500), b.rnd() ** 2 * .16));
        for (let t = .2; t < 6.8; t += b.R(.35, 1.5)) { const f = b.R(105, 210), k = 2 + b.rnd() * 5 | 0; for (let i = 0; i < k; i++) b.ring(t + i * b.R(.05, .085), f * (1 + i * .13), b.R(.5, 1), .13, { attack: .012, bend: 1.7, over: .1 }); b.hiss(t, .3, u => .24 * hump(u), 2.4 * f, 3); }
      }, true],
      // The river under the streets, and a main that has burst.
      rush: [1, 16000, 6, b => { b.hiss(0, 6, u => .9 * swell(4, .35)(u), 260, .6, 'low'); b.hiss(0, 6, u => .55 * swell(7, .5, .2)(u), u => 640 + 160 * Math.sin(TAU * 3 * u), .7); b.hiss(0, 6, u => .26 * swell(9, .5, .6)(u), 1900, .6); b.hiss(0, 6, .08, 4600, .6); b.many(0, 6, 40, t => b.bubble(t, b.R(150, 620), b.rnd() ** 2 * .7)); }, true],
      // A television nobody watches: snow, the mains, and the shape of a programme without a word in it.
      telly: [1, 12000, 7, b => {
        b.hold([[50, .2], [100, .22], [150, .12], [250, .06]]); b.hiss(0, 7, u => .17 * swell(2, .3)(u), 2600, .5); b.hiss(0, 7, .05, 700, .5);
        for (let t = .1; t < 6.6;) { const long = b.R(.09, .26); b.hiss(t, long, u => .42 * hump(u, .7), b.R(190, 330), 2); b.hiss(t, long, u => .16 * hump(u, .6), b.R(480, 900), 2.4); t += long * b.R(.75, 1.1); if (b.rnd() < .16) t += b.R(.3, .9); }
      }, true],
      // On the gas, long since boiled, and nobody comes.
      kettle: [1, 16000, 4, b => { b.hiss(0, 4, u => .4 * swell(5, .3)(u), 420, .7, 'low'); b.many(0, 4, 60, t => b.bubble(t, b.R(160, 520), b.rnd() ** 2 * .5)); b.hiss(0, 4, .12, 4200, .7); b.hiss(0, 4, u => .5 * swell(11, .5)(u), u => 2310 + 26 * Math.sin(TAU * 9 * u), 55); b.hold([[2318, .34, .2, 45], [2371, .2, .4, 31], [4636, .07]]); }, true],
      // A mantel clock, a hair uneven.
      clock: [1, 16000, 2, b => { for (const [at, by, k] of [[.02, 1, 1], [1.005, .87, .8]]) { b.knock(at, k * .5, [[640, .5, .03], [1190, .8, .025], [2680, 1, .018], [4350, .6, .012]], .3, 3800, by); b.knock(at + .009, k * .8, [[430, .7, .05], [980, .9, .04], [2150, .7, .02], [5100, .35, .01]], .25, 3000, by); b.ring(at + .01, 1873 * by, k * .06, .5); } b.hiss(0, 2, .004, 500, .6); }, true],
      fire: [1, 12000, 3.5, b => { b.hiss(0, 3.5, u => .5 * swell(6, .3)(u), 210, .6, 'low'); b.hiss(0, 3.5, u => .5 * swell(9, .35, .3)(u), 950, .5); b.hiss(0, 3.5, .16, 3300, .6); b.many(0, 3.5, 11, t => b.hiss(t, .03, u => .5 * (1 - u), b.R(90, 240), 1.2)); for (let i = 0; i < 3; i++) b.knock(b.R(0, 3.4), .5, CHINA, .2, 3500, .9); }, true],
      // What the mast sends: rows of five notes, and a row where one does not answer. The wireless in a shop has had them all along.
      rows: [1, 9000, 14, b => {
        const S = [523.3, 587.3, 622.3, 784, 830.6, 1046.5], ROWS = [[5, 3, 4, 2, 0], [5, 3, 4, 1, 0], [4, 2, 3, 1, 0], [5, 3, -1, 2, 0]]; let t = .7;
        for (const row of ROWS) { for (const k of row) { if (k >= 0) { const hz = S[k]; b.ring(t, hz, .62, 9, { attack: .012 }); b.ring(t, hz * 2.003, .12, 9, { attack: .012 }); b.ring(t, hz * 3, .07, 9, { attack: .012 }); } t += .5; } t += .74; }
        // (a tone is cut off after a third of a second, by the key that made it)
        let gate = 0; t = .7; const on = new Uint8Array(b.out.length); for (const row of ROWS) { for (const k of row) { if (k >= 0) on.fill(1, t * b.rate | 0, (t + .36) * b.rate | 0); t += .5; } t += .74; } for (let i = 0; i < on.length; i++) { gate += (on[i] - gate) * (6 / b.rate * 40); b.out[i] = Math.tanh(b.out[i] * 1.6) * gate; }
        b.hold([[1000, .05, .3, 9], [2117, .035, .8, 3], [50, .1], [100, .16], [300, .05]]); const fade = swell(3, .55, .2); for (let i = 0; i < b.out.length; i++) b.out[i] *= .5 + .5 * fade(i / b.out.length);
        b.hiss(0, 14, u => .13 * swell(5, .7)(u), 1500, .5); b.many(0, 14, 7, t => b.hiss(t, .012, u => b.R(.1, .6) * (1 - u), b.R(900, 3000), .8)); b.high(240);
      }, true],
      flare: [1, 22050, 3, b => { b.hiss(0, 3, u => .8 * swell(13, .4)(u), 3300, .5); b.hiss(0, 3, u => .5 * swell(17, .6, .3)(u), 1150, .8); b.hiss(0, 3, u => .3 * swell(7, .6, .6)(u), 240, .8); b.hiss(0, 3, .16, 7200, .6); b.many(0, 3, 55, t => b.hiss(t, b.R(.004, .02), u => b.rnd() * 1.6 * (1 - u) ** 2, b.R(1400, 6000), .9)); }, true],
      // Two blades: every eleventh of a second a thump, and the slap of it on its own wake.
      rotor: [1, 16000, 2, b => { for (let i = 0; i < 22; i++) { const t = i / 11, k = i % 2 ? .8 : 1; b.ring(t, 62, k, .16, { attack: .008, bend: .5, over: .07 }); b.ring(t + .004, 118, k * .6, .09, { attack: .005, bend: .55, over: .05 }); b.hiss(t, .04, u => k * .95 * (1 - u) ** 2, 300, .8); b.hiss(t + .005, .016, u => k * .5 * (1 - u) ** 2, 1250, .7); b.hiss(t + .01, .075, u => k * .2 * hump(u, .5), 640, .7); } b.hiss(0, 2, .1, 420, .6, 'low'); }, true],
      turbine: [1, 24000, 1.5, b => { b.hold([[56, .5], [112, .6], [168, .4], [224, .25], [336, .15], [1980, .3, .15, 3], [2314, .2, .2, 2], [3960, .16, .2, 5], [6130, .1, .2, 4]]); b.hiss(0, 1.5, .3, 5200, .8); b.hiss(0, 1.5, .34, 900, .5); }, true],
      // One turn after another of a siren's rotor at full speed, ten vanes and twelve: a note and the third above it. (It is run
      // up from standing by the player: its loudness and its pitch are the speed of the wheel.)
      siren: [1, 24000, 1, b => { for (const [f, k] of [[450, 1], [540, .88]]) for (let h = 1; h * f < 9200; h++) b.hold([[h * f, k * (h % 2 ? 1 : .55) / h ** 1.05]]); b.hold([[45, .14], [90, .1], [405, .06], [495, .1], [585, .06], [945, .05], [1035, .04]]); b.hiss(0, 1, u => .09 * (1 + .6 * Math.sin(TAU * 45 * u)), 1700, .5); b.drive(1.5); }, true],
      // The train that does not come.
      train: [1, 8000, 4.8, b => { b.hiss(0, 4.8, u => swell(6, .4)(u), 88, .8); b.hiss(0, 4.8, u => .4 * swell(9, .5, .4)(u), 260, .8); b.hiss(0, 4.8, u => .1 * Math.max(0, swell(3, .95, .1)(u)) ** 2, 2350, 22); for (let i = 0; i < 6; i++) for (const [d, k] of [[0, 1], [.17, .8], [.52, .55], [.69, .45]]) { b.knock(i * .8 + d * .8, k * 2.6, spread(BEAM, 1.5, .4), .2, 900); b.knock(i * .8 + d * .8 + .004, k * .9, spread(IRON, 1.2, .25), .1, 1900); } }, true],
      // Two gongs and a hammer between them, in a box with the door shut. Two short, two seconds of nothing.
      phone: [1, 16000, 3, b => { for (const from of [.03, .63]) for (let i = 0; i < 20; i++) { const t = from + i * .02, g = i % 2; for (const [r, k, d] of [[1, 1, .5], [2.02, .5, .28], [2.93, .5, .18], [4.4, .25, .08]]) b.ring(t, (g ? 1510 : 1262) * r, k * .2 * b.R(.7, 1), d); b.hiss(t, .003, .25, 3400, .7); } }, true],

      /* what happens once */
      // Iron that carries a street, giving. It bends down as it lets go, and the bricks behind it settle.
      groan: [3, 8000, 7.5, (b, i) => {
        const by = [1, .8, 1.22][i], M = spread([[52, .7, .5], [79, .9, .5], [118, 1, .45], [177, .8, .4], [262, .6, .3], [395, .4, .24], [612, .22, .16], [940, .1, .1]], by);
        const glide = u => (27 + 26 * hump(u, .5) - 11 * u) * by; b.rub(0, 5.4, glide, u => hump(u, .55) * (1 - .4 * u), M, { uneven: .1, soft: 3 }); b.rub(1.2, 3.6, u => glide(u) * 1.505, u => .55 * hump(u, .8), M, { uneven: .16, soft: 2 });
        b.ring(.2, 41 * by, 1.1, 6, { attack: 1.3, bend: .72 }); b.hiss(0, 7, u => .5 * hump(u, .45), 70, 1); b.many(2.4, 4.4, u => 11 * (1 - u) + 1, (t, u) => b.knock(t, b.R(.03, .2) * (1 - u), spread(TIMBER, b.R(.5, 1.1)), .5, 1100)); b.drive(1.3);
      }],
      // A tie-rod, a board, a hinge: something small under strain.
      strain: [4, 12000, 1.6, (b, i) => { const f = [34, 19, 62, 26][i], M = i % 2 ? spread(TIMBER, .8, 1.6) : spread(IRON, .7, .5); b.rub(.02, 1.3, u => f * (1 + 1.4 * hump(u, 1.4)), u => hump(u, .6), M, { uneven: .3 }); if (i > 1) b.knock(1.32, .7, M, .3, 1500); }],
      // Water again: into a puddle, on a stone, on a tin, down a hole; the first two twice.
      drip: [6, 24000, .5, (b, i) => { if (i < 3) { b.hiss(0, .003, .3, 3000, .7); b.ring(.012, [1240, 890, 1730][i], 1, .09, { attack: .002, bend: 1.5, over: .05 }); b.ring(.055, [1910, 1420, 2600][i], .3, .05, { bend: 1.4 }); } else if (i === 3) { b.hiss(0, .012, u => (1 - u) ** 2, 2700, .8); b.hiss(0, .03, u => .3 * (1 - u), 700, 1); for (let k = 0; k < 4; k++) b.hiss(b.R(.01, .05), .004, .2, b.R(3000, 6000), 1); } else if (i === 4) b.knock(0, 1, [[523, .7, .12], [1187, 1, .16], [2093, .6, .1], [3310, .3, .06]], .3, 3500); else { b.ring(.004, 402, 1, .2, { attack: .004, bend: 1.7, over: .1 }); b.ring(.08, 610, .35, .1, { bend: 1.5 }); } }],
      // A lamp's hood that cools and shrinks: a tick, some twice.
      tick: [4, 24000, .22, (b, i) => { const M = [[2870, .8, .025], [4710, 1, .02], [7390, .5, .012], [1480, .3, .02]], by = [1, .84, 1.2, .93][i]; b.knock(0, 1, M, .2, 5000, by); if (i > 1) b.knock(.075, .55, M, .2, 5000, by * 1.04); }],
      // A lamp that comes to life: the starter ticks, the arc catches, the choke takes up the hum.
      wake: [3, 16000, 1.5, (b, i) => { const on = [.34, .52, .24][i], n = [2, 4, 1][i]; for (let k = 0; k < n; k++) { const t = k * on / n + b.R(0, .03); b.knock(t, .8, LATCH, .2, 4000, .8); b.hiss(t + .004, .05, u => .3 * (1 - u), 2400, .7); } b.hold(MAINS, .5, u => { const t = u * 1.5 - on; return t < 0 ? 0 : (1 - Math.exp(-t * 40)) * (.35 + .9 * Math.exp(-t * 5)) * (1 - u) ** .7; }); b.hiss(on, .2, u => .5 * (1 - u) ** 2, 2900, .6); }],
      // A contactor dropping out behind an iron door.
      relay: [2, 16000, .5, (b, i) => { b.knock(0, 1, spread(IRON, i ? .8 : 1.05, .22), .5, 1700); b.ring(0, 74, 1.1, .16, { bend: .6, over: .1 }); b.knock(.043, .5, LATCH, .3, 3000, .7); }],
      // And the hum of a whole quarter running down.
      sag: [1, 8000, 3.4, b => { for (const [h, k] of [[1, .6], [2, 1], [3, .6], [4, .45], [6, .3], [9, .12]]) b.ring(0, 50 * h, k, 3.6, { attack: .01, bend: .32, over: 2.6, phase: h }); b.hiss(0, 1.4, dies(4), 160, .7); }],
      lever: [1, 24000, 1.7, b => { b.rub(0, .34, u => 40 + 60 * u, u => .22 * hump(u), spread(IRON, .9, .4)); b.knock(.36, 1, spread(IRON, .62, .5), .6, 1500); b.ring(.36, 66, 1.4, .3, { bend: .55, over: .18 }); b.knock(.4, .6, LATCH, .4, 2800, .7); b.rub(.39, .26, 100, u => .9 * (1 - u) ** 1.5, [[2100, .6, .003], [3600, .8, .002], [6200, .5, .0015]], { uneven: .3, soft: .3 }); b.hiss(.4, .5, u => .16 * (1 - u) ** 2, 4800, .6); b.knock(.62, .16, spread(IRON, .8), 0); }],
      // Glass: the bulb goes in on itself, then its pieces find the floor.
      glass: [2, 24000, 1.9, (b, i) => {
        b.hiss(0, .02, u => 1.2 * (1 - u) ** 2, 760, .8); b.ring(0, 210, .7, .05, { bend: .5 }); b.hiss(.001, .07, u => 1.3 * (1 - u) ** 2.4, 4200, .5, 'high'); const bit = (t, k) => { const f = 2100 * 4.4 ** b.rnd(); b.ring(t, f, k, b.R(.03, .15)); b.ring(t, f * b.R(1.4, 1.9), k * .6, b.R(.02, .08)); };
        b.many(.002, .2, u => 260 * (1 - u) + 20, (t, u) => bit(t, b.R(.1, .6) * (1 - u))); const down = i ? .52 : .6; b.many(down, .9, u => 70 * (1 - u) ** 2 + 5, (t, u) => { bit(t, b.R(.05, .42) * (1 - .7 * u)); if (b.rnd() < .4) b.hiss(t, .006, .2, 6000, .7); }); b.hiss(down, .3, u => .1 * hump(u, .5), 6500, .6); b.drive(1.8);
      }],
      // The bare ends spitting in the wet.
      sizzle: [1, 24000, 3.4, b => { const k = u => (1 - u) ** 1.4 * Math.max(0, swell(4, 1.3, .1)(u)); b.rub(0, 3.2, 100, u => 1.1 * k(u), [[1700, .5, .004], [2900, .8, .003], [4800, .6, .002], [7600, .3, .0015]], { uneven: .5, soft: .3 }); b.hiss(0, 3.2, u => .35 * k(u), 5200, .6); b.many(0, 3.2, u => 30 * (1 - u), (t, u) => b.hiss(t, b.R(.003, .02), v => b.R(.2, 1) * (1 - u) * (1 - v) ** 2, b.R(2000, 7000), .8)); b.knock(3.05, .25, LATCH, .1, 4000); }],
      // A knuckle on a door, from the inside.
      rap: [4, 24000, .4, (b, i) => { b.knock(0, 1, PANEL, .35, 1900, [1, .97, 1.02, .8][i]); b.ring(0, 84, .5, .11, { bend: .8 }); if (i === 3) { b.hiss(.02, .3, u => .05 * hump(u), 1500, 1.4); b.knock(.004, .4, spread(PANEL, .7, 1.8), 0); } }],
      // And a nail, drawn down the paint.
      nail: [1, 24000, 1.4, b => { b.rub(0, 1.25, u => 74 - 40 * u + 18 * Math.sin(u * 19), u => (.3 + .7 * hump(u, .6)) * (1 - u) ** .4, [[640, .5, .012], [1280, .8, .01], [2210, 1, .008], [3900, .5, .005], [6100, .2, .003]], { uneven: .4, soft: .5 }); b.hiss(0, 1.25, u => .05 * hump(u), 3600, .8); }],
      // Eighteen stone in rubber boots, on a wet road.
      boot: [3, 16000, .9, (b, i) => { const by = [1, .92, 1.07][i]; b.ring(0, 66 * by, 1.3, .3, { attack: .004, bend: .5, over: .16 }); b.ring(0, 122 * by, .5, .12, { bend: .6 }); b.hiss(0, .12, u => (1 - u) ** 2, 170, .8); b.hiss(.004, .05, u => .5 * (1 - u) ** 2, 1100 * by, .7); b.hiss(.09, .2, u => .13 * hump(u, .6), 1900, .7); b.many(.1, .4, 24, t => b.bubble(t, b.R(500, 1500), b.rnd() ** 2 * .13)); }],
      // The chain that comes after him.
      chain: [3, 24000, 1.5, b => { b.hiss(.02, 1.2, u => .13 * hump(u, .7), 2700, .8); b.hiss(.02, 1.2, u => .16 * hump(u, .7), 420, .9); b.many(.02, 1.15, u => 14 + 34 * hump(u), (t, u) => b.knock(t, b.R(.06, .6) * (.3 + .7 * hump(u, .7)), LINK, .12, 4200, b.R(.72, 1.15))); for (const t of [1.19, 1.27, 1.31]) b.knock(t, b.R(.4, .8), LINK, .2, 4000, b.R(.7, .9)); }],
      // A door that is beaten: it holds; it cracks; it is coming in. (which: the stage)
      beat: [3, 24000, 1.3, (b, i) => {
        b.knock(0, 1.1, LEAF, .5, 700); b.ring(0, 58, 1, .3, { bend: .7, over: .2 }); b.hiss(0, .07, u => .6 * (1 - u) ** 2, 260, .8); for (let k = 0; k < 5; k++) b.knock(.03 + k * b.R(.024, .04), .2 * (1 - k * .17), LATCH, .2, 3400, .85);
        if (i) { b.many(.004, .16, u => 120 * (1 - u) + 8, (t, u) => b.knock(t, b.R(.3, 1) * (1 - u), spread(TIMBER, b.R(1.3, 3.2), .6), .8, 3300)); b.hiss(.002, .09, u => .9 * (1 - u) ** 2, 2300, .6); }
        if (i > 1) { b.rub(.1, .75, u => 46 + 80 * hump(u, .7), u => .55 * hump(u, .5), spread(IRON, 1.5, .3), { uneven: .2 }); b.many(.05, .8, u => 60 * (1 - u) ** 2 + 4, (t, u) => b.knock(t, b.R(.08, .45) * (1 - .6 * u), spread(TIMBER, b.R(1.2, 3), .5), .6, 3600)); for (const t of [.55, .68, .74, .9]) b.knock(t, .16, LATCH, .2, 5000, 1.4); }
      }],
      smash: [1, 24000, 2.6, b => {
        b.knock(0, 1.3, LEAF, .8, 900); b.ring(0, 52, 1.4, .45, { bend: .6, over: .3 }); b.hiss(0, .12, u => (1 - u) ** 2, 1500, .5); b.many(.002, .5, u => 150 * (1 - u) ** 2 + 8, (t, u) => b.knock(t, b.R(.15, .8) * (1 - .8 * u), spread(TIMBER, b.R(.7, 2.6), .7), .8, 3100));
        b.knock(.62, .9, spread(LEAF, .9), .5, 600); b.knock(.71, .5, spread(LEAF, 1.1), .4, 800); for (const t of [.9, 1.08, 1.21, 1.42]) b.knock(t, b.R(.15, .4), spread(TIMBER, b.R(.6, 1.1), 1.6), .4, 1700); b.many(.8, 1.3, u => 22 * (1 - u) ** 2 + 2, (t, u) => b.knock(t, b.R(.03, .16) * (1 - u), LATCH, .3, 4200, b.R(.6, 1.3)));
      }],
      open: [2, 24000, 1.3, (b, i) => { b.knock(0, .8, LATCH, .3, 3000, .8); b.knock(.05, .3, PANEL, .2, 1200); b.rub(.12, i ? .9 : .7, u => (i ? 44 : 72) * (1 + 1.3 * hump(u, i ? .6 : 1.3)), u => .5 * hump(u, .5), [[410, .4, .03], [830, .8, .025], [1310, 1, .02], [2090, .7, .014], [3300, .3, .01]], { uneven: .12, soft: .8 }); }],
      shut: [2, 24000, 1, (b, i) => { b.rub(0, .17, u => 60 + 60 * u, u => .2 * hump(u), [[720, .8, .02], [1300, 1, .016], [2300, .5, .01]]); const t = .19; b.knock(t, 1, LEAF, .5, 800, i ? .88 : 1); b.ring(t, 63, .8, .22, { bend: .7 }); b.hiss(t, .05, u => .5 * (1 - u) ** 2, 340, .7); b.knock(t + .012, .6, LATCH, .3, 2800, .75); b.knock(t + .05, .2, LATCH, .2, 3600); if (i) for (let k = 0; k < 6; k++) b.knock(t + .03 + k * .027, .13 * (1 - k * .14), [[1900, .6, .05], [3100, 1, .04], [4700, .5, .03]], 0); }],
      rattle: [1, 24000, .95, b => { for (const [t, k] of [[0, .8], [.07, .5], [.3, 1], [.37, .6], [.42, .4]]) { b.knock(t, k, LATCH, .3, 2600, b.R(.65, .8)); b.knock(t + .004, k * .7, spread(LEAF, 1.3, .5), .2, 700); } }],
      keys: [1, 32000, .9, b => { b.many(0, .5, u => 34 * (1 - u) + 4, (t, u) => b.knock(t, b.R(.2, 1) * (1 - .6 * u), [[3150, .7, .09], [4870, 1, .1], [7240, .8, .06], [10300, .4, .03]], .1, 6000, b.R(.8, 1.25))); b.knock(.02, .22, TIMBER, .3, 1500); }],
      paper: [1, 24000, 1.1, b => { for (const [t, long, k] of [[0, .3, .8], [.34, .16, 1], [.55, .4, .7]]) { b.hiss(t, long, u => k * .35 * hump(u, .6), 3600, .5); b.many(t, long, 130, at => b.hiss(at, b.R(.002, .008), u => k * b.R(.1, 1) * (1 - u), b.R(1800, 7000), .8)); } }],
      // A fuse as long as a hand, out of its clips; and one pressed home.
      pull: [1, 24000, 1.2, b => { b.rub(0, .2, u => 90 + 70 * u, u => .3 * hump(u, 1.4), CHINA); b.knock(.21, 1, spread(LATCH, .62, 1.3), .5, 2000); b.knock(.225, .7, CHINA, .3, 3000); b.knock(.29, .55, spread(LATCH, .7, 1.3), .3, 2400); b.rub(.21, .24, 100, u => 1.1 * (1 - u) ** 2, [[2300, .7, .003], [4100, .8, .002], [6800, .4, .0015]], { uneven: .4, soft: .3 }); for (const [h, k] of [[1, .3], [2, .5], [3, .3], [4, .2]]) b.ring(.22, 50 * h, k, .9, { bend: .4, over: .7 }); }],
      push: [1, 24000, .7, b => { b.hiss(0, .12, u => .12 * hump(u), 2600, 1); b.knock(.12, 1, spread(LATCH, .55, 1.4), .5, 1800); b.knock(.13, .6, spread(IRON, 1.2, .2), .3, 1500); b.knock(.17, .4, CHINA, .2, 3000); b.hold([[100, .3], [200, .5], [300, .3], [400, .2]], .5, u => u < .19 ? 0 : (1 - u) ** 2 * (1 - Math.exp(-(u - .19) * 40))); }],
      // An iron lid over a stone lip, and the depth under it.
      lid: [1, 24000, 2.6, b => { b.rub(0, 1.05, u => 38 + 50 * hump(u, .7), u => .55 * hump(u, .5), spread(IRON, 1.1, .35), { uneven: .4 }); b.hiss(0, 1.05, u => .3 * hump(u, .5), 900, .6); b.knock(1.12, 1.1, spread(IRON, .7, 1.8), .5, 1300); b.ring(1.12, 71, 1, .5, { bend: .8 }); b.knock(1.23, .45, spread(IRON, .72, 1.4), .3, 1300); for (const t of [1.75, 2.12]) b.knock(t, .22, spread(IRON, 1.45, 1.1), .2, 2400); }],
      // It takes the face off: a breath drawn backwards, wet cloth torn, bowed iron. Nothing with a throat.
      tear: [1, 24000, 2.8, b => { b.hiss(0, .55, u => 1.1 * u ** 3, u => 300 + 2900 * u * u, 1.1); b.hiss(.56, .5, u => .9 * (1 - u) ** 2, 1500, .5); b.rub(.56, .7, u => 60 + 170 * u, u => 1.1 * (1 - u) ** .6, [[340, .8, .02], [720, 1, .014], [1500, .7, .01], [2900, .4, .006]], { uneven: .5 }); b.many(.58, .9, u => 60 * (1 - u), (t, u) => b.bubble(t, b.R(180, 900), b.R(.05, .4) * (1 - u))); for (const [hz, k] of [[187, .7], [279, .55], [396, .5], [561, .4], [798, .22]]) { b.ring(.58, hz, k, 2.6, { attack: .06, bend: .82, over: 1.8 }); b.ring(.6, hz * 1.034, k * .8, 2.2, { attack: .09, bend: .78, over: 1.8 }); } b.ring(.56, 68, 1.4, 1.3, { bend: .5, over: .7 }); b.drive(1.7); }],
      strike: [1, 22050, 1.5, b => { b.hiss(0, .13, u => .5 * hump(u), 3000, .8); b.ring(.15, 130, .8, .16, { bend: .5 }); b.hiss(.15, .09, u => 1.3 * (1 - u) ** 1.5, 900, .5); b.hiss(.16, 1.3, u => .75 * Math.min(1, u * 9) * (1 - u) ** .8, u => 1700 + 2000 * u, .5); b.many(.16, 1.1, u => 70 * (1 - u), (t, u) => b.hiss(t, .008, v => b.R(.2, 1) * (1 - v), b.R(1500, 6000), .8)); }],
      // The mast wakes: contactors, the transformer, and a carrier that climbs to its place through everybody else's.
      carrier: [1, 12000, 5.5, b => { for (const t of [0, .14, .52]) { b.knock(t, .8, spread(IRON, .85, .3), .5, 1500); b.ring(t, 70, .9, .2, { bend: .6 }); } b.hold([[50, .4], [100, .6], [200, .4], [300, .25], [600, .1]], .7, u => Math.min(1, u * 5) * (1 - u) ** .5); for (const [f0, k] of [[90, .5], [97, .3]]) { let ph = 0; for (let i = b.rate * .9 | 0; i < b.out.length; i++) { const u = (i / b.rate - .9) / 4.6, hz = f0 + 930 * (1 - Math.exp(-u * 4)) + 260 * Math.exp(-u * 5) * Math.sin(u * 34); ph += TAU * hz / b.rate; b.out[i] += Math.sin(ph) * k * Math.min(1, u * 14) * (1 - u) ** .6; } } b.hiss(.7, 4.6, u => .32 * hump(u, .4), u => 900 + 1700 * u, .6); }],
      // The town hall's clock: its fly whirrs, and it strikes two. The second is wrong.
      hour: [1, 12000, 9, b => { for (let i = 0; i < 26; i++) b.knock(i * .03 + .0006 * i * i, .09 + .1 * i / 26, LATCH, .2, 2500, .55); const at = (t, f, k) => { b.knock(t, .5 * k, spread(IRON, .6, .4), .6, 900); for (const [r, l, d] of [[.5, .55, 5], [1, .8, 3.6], [1.19, .7, 2.8], [1.5, .32, 2], [2, .75, 1.8], [2.61, .35, 1.1], [3.22, .22, .7], [4.1, .14, .4]]) { b.ring(t, f * r, l * k, d); b.ring(t, f * r * 1.006, l * k * .6, d * .9); } }; at(.98, 231, 1); at(4.1, 218, .8); b.rub(4.1, 1.1, 218, u => .3 * (1 - u) ** 3, [[900, .5, .01], [1700, 1, .008], [2900, .5, .005]], { uneven: .1, soft: .4 }); }],
      swing: [3, 12000, .5, (b, i) => { b.hiss(0, .36, u => hump(u, .8) ** 1.5, u => (420 + 900 * hump(u, .7)) * [1, .8, .62][i], 1.4); b.hiss(.05, .25, u => .3 * hump(u) ** 2, 2600, .8); }],
      splash: [5, 24000, .36, (b, i) => { const by = [1, .85, 1.15, .95, 1.3][i]; b.hiss(0, .05, u => .8 * (1 - u) ** 1.5, 900 * by, .6); b.hiss(.012, .14, u => .5 * hump(u, .5), 3100 * by, .5); b.many(.01, .24, u => 90 * (1 - u) + 6, (t, u) => b.bubble(t, b.R(500, 2600), b.rnd() ** 2 * .5 * (1 - .6 * u))); }],
      // Black water against a wall that used to be a front step.
      lap: [3, 12000, 1.9, (b, i) => { const t = [.1, .3, .2][i]; b.hiss(t, 1.2, u => .35 * hump(u, .6), u => 420 + 500 * hump(u), .8); b.many(t, 1.2, u => 34 * hump(u), at => b.bubble(at, b.R(190, 760), b.rnd() ** 2)); for (let k = 0; k < 3; k++) b.ring(t + b.R(.2, 1), b.R(120, 190), .7, .16, { attack: .015, bend: 1.6, over: .12 }); }]
    };
    // One voice, all its variants: each handed to give(name, which, rate, samples). few: half of the variants.
    function bake(name, seed, few, give) {
      const [count, rate, seconds, make, round] = TABLE[name]; let h = seed | 0; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
      for (let i = 0, n = few && name !== 'beat' && name !== 'rap' ? Math.ceil(count / 2) : count; i < n; i++) { const b = bench(rate, seconds, h + i * 7919, !!round); make(b, i); if (!round) b.high(22); give(name, i, rate, finish(b, !!round)); }
    }
    // What answers. 'street': the house fronts across the road, the next ones, and much later, from above, the hanging town.
    // 'under': brick vaults, one after another. As loud as what goes in.
    function room(kind, rate, seconds, seed) {
      const n = Math.round(rate * seconds), rnd = dice(seed), out = [new Float32Array(n), new Float32Array(n)], deep = kind === 'under', first = deep ? .012 : .034;
      out.forEach((d, ear) => {
        const walls = Array.from({ length: deep ? 14 : 9 }, (_, i) => [first + (deep ? i * .019 + rnd() * .014 : i * i * .008 + rnd() * .03), (deep ? 1.1 : 2.2) * .8 ** i * (rnd() < .5 ? -1 : 1), .002 + .0007 * i]); if (!deep) walls.push([.72 + ear * .03, .85, .05], [1.02 + ear * .05, .4, .08]); let a = 0, c = 0, sum = 0;
        for (let i = Math.round(first * rate); i < n; i++) {
          const t = i / rate, k = 1 - Math.exp(-TAU * (deep ? 420 + 3300 * Math.exp(-t * 2.6) : 350 + 4600 * Math.exp(-t * 4)) / rate); let x = (rnd() * 2 - 1) * (deep ? Math.exp(-5.6 * t / seconds) * (1 - Math.exp(-t * 30)) : .5 * Math.exp(-7 * t));
          for (const [at, amp, wide] of walls) { const u = (t - at) / wide; if (u >= 0 && u < 1) x += amp * (rnd() * 2 - 1) * (1 - u); } a += (x - a) * k; c += (a - c) * (TAU * 90 / rate); d[i] = (a - c) * Math.min(1, (n - i) / (rate * .2)); sum += d[i] * d[i];
        }
        const k = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= k;
      });
      return out;
    }
    return { TABLE, bake, room };
  }

  /* ================================================================ what sounds in the street, and how */
  const { UNDER, isUnder, SPOTS } = P, TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const SEATS = { high: 24, medium: 18, low: 12 }, BEDS = { high: 4, medium: 3, low: 2 };   // sources at once; those of them that are all round one
  const LAMPS = 0, HOMES = 1, WATERS = 2, SLOTS = { high: [3, 3, 2], medium: [3, 2, 2], low: [2, 2, 1] };   // how many of each may sound at once
  // What stands about and is heard while one is near. voice, gain; ref: metres within which it is as loud as it gets; roll: how fast
  // it dies beyond; reach: metres at which it begins; top: its brightness; share: how many of them do it; lit: only while the
  // house's lamp burns; rate, send (how much the street answers), y
  const kind = (group, voice, gain, ref, roll, reach, top, o) => Object.freeze({ group, voice, gain, ref, roll, reach, top, rate: 1, send: .1, share: 1, lit: false, y: 1, ...o });
  const KINDS = Object.freeze({
    lamp: kind(LAMPS, 'lamp', .14, 2.6, 1.35, 17, 5200), tube: kind(LAMPS, 'lamp', .1, 1.6, 1.4, 11, 6000, { send: .3 }),
    telly: kind(HOMES, 'telly', .5, 1.5, 1, 19, 7000, { lit: true, y: .8 }), kettle: kind(HOMES, 'kettle', .2, 1.3, 1, 21, 9000, { lit: true, share: .4, y: 1.1 }), clock: kind(HOMES, 'clock', .16, 1.1, 1.25, 9, 9000, { share: .75, y: 1.4 }),
    fire: kind(HOMES, 'fire', .14, 1.2, 1.2, 8, 6000, { lit: true, y: .4 }), wireless: kind(HOMES, 'rows', .12, 1.1, 1.1, 14, 2100, { y: 1.1 }), fridge: kind(HOMES, 'lamp', .1, 1, 1.4, 6, 300, { rate: .5, y: .5 }), drum: kind(HOMES, 'train', .26, 1.6, 1.2, 14, 480, { rate: 2.1, lit: true, y: .6 }),
    blaze: kind(HOMES, 'fire', .5, 3, 1.2, 30, 7000, { rate: .72, y: .6 }), boiler: kind(HOMES, 'fire', .3, 2.5, 1.2, 18, 500, { rate: .5, send: .5 }), pump: kind(HOMES, 'rotor', .3, 2.2, 1.2, 26, 420, { rate: .23, send: .7 }),
    drain: kind(WATERS, 'drain', .24, 1.5, 1.25, 13, 5000, { share: .6, y: -.3 }), burst: kind(WATERS, 'rush', .4, 2.4, 1.2, 32, 7000, { rate: 1.55, y: .3 }), river: kind(WATERS, 'rush', .2, 5, 1, 60, 5200, { send: .25, y: .2 }), pipe: kind(WATERS, 'gutter', .22, 1.4, 1.1, 15, 6000, { send: .7, share: .7 })
  });
  // Which of the things that lie in blocks, and which of a room's furniture (plan.insides), are one of those.
  const PARTS = { drain: 'drain', burst_main: 'burst', park_bonfire: 'blaze', terr_bonfire: 'blaze', tun_pump: 'pump', tun_boiler: 'boiler', tun_side_pipe: 'pipe', tun_side_gate: 'pipe' };
  const STUFF = { tv_on: 'telly', kettle: 'kettle', clock: 'clock', clock_wall: 'clock', fireplace: 'fire', radio: 'wireless', fridge: 'fridge', fridge_open: 'fridge', washers: 'drum' };
  const DARK = { house: 1, car: 1, sealed: 1, hatch: 1, lantern: 1, fire: 1 };             // (lamps that burn without a sound of their own)

  // Events: voice, gain, ref, roll, brightness, how much is answered, height, importance (what matters less gives up its seat).
  const CUES = Object.freeze({
    doorOpen: ['open', .2, 2.2, 1.1, 8000, .25, 1, 3], doorShut: ['shut', .42, 2.6, 1.05, 7000, .4, 1, 3], locked: ['rattle', .4, 2, 1.2, 8000, .25, 1, 4], doorBang: ['beat', .62, 4, 1, 9000, .55, 1.1, 5], doorBreak: ['smash', .6, 4.5, .95, 11000, .5, 1, 5],
    rap: ['rap', .62, 2.6, 1.05, 7000, .35, 1.4, 5], nail: ['nail', .2, 1.6, 1.3, 9000, .15, 1.2, 5], pop: ['glass', .5, 3.4, 1, 14000, .5, 2.4, 5], sizzle: ['sizzle', .4, 2.6, 1.2, 12000, .15, 2.3, 4], tread: ['boot', 1.5, 6, .95, 5000, .6, .1, 5], chain: ['chain', .55, 4, 1.05, 11000, .4, .1, 4],
    pick: ['pull', .4, 2, 1.2, 12000, .15, 1, 4], fuse: ['pull', .55, 2, 1.2, 12000, .3, 1.2, 5], set: ['push', .5, 2, 1.1, 12000, .3, 1.3, 5], key: ['keys', .36, 1.6, 1.3, 15000, .1, 1, 4], paper: ['paper', .32, 1.6, 1.3, 12000, .05, 1, 4], hatch: ['lid', .48, 3, 1, 9000, .7, .1, 5],
    reveal: ['tear', .42, 5, .8, 12000, .6, 1.5, 6], flare: ['strike', .6, 4, .9, 11000, .35, .2, 5], lever: ['lever', .62, 4, .8, 11000, .45, 1.3, 6], relay: ['relay', .5, 6, .8, 3000, .7, 2, 4], wake: ['wake', .55, 3.4, 1, 7000, .3, 4, 4], carrier: ['carrier', .3, 9, .7, 6000, .6, 2, 5],
    bell: ['hour', .55, 60, .8, 5000, .9, 14, 4], swing: ['swing', .3, 2.4, 1.2, 8000, .1, 1.4, 4], cleave: ['swing', .6, 3.4, 1.1, 6000, .2, 1.8, 5], tick: ['tick', .16, 1.8, 1.2, 12000, .1, 5, 2], drip: ['drip', .3, 1.8, 1.05, 11000, .3, .1, 1], strain: ['strain', .2, 6, .8, 3000, .7, 3, 1],
    lap: ['lap', .3, 2.4, 1.1, 5000, .2, .1, 1], far: ['shut', .55, 11, .8, 1100, 1, 1, 2], clang: ['lid', .5, 14, .9, 1300, 1, 2, 1], floor: ['boot', .34, 3, 1, 340, .1, 3.3, 2], groan: ['groan', .3, 260, .5, 900, .8, 60, 3]
  });

  /* ================================================================ playing it */
  const SHOP = typeof Blob === 'function' && typeof URL === 'function' && typeof Worker === 'function' && typeof document !== 'undefined' ? '(' + (() => {
    self.onmessage = ({ data: m }) => { const give = (name, i, rate, ...ch) => self.postMessage({ name, i, rate, ch }, ch.map(c => c.buffer)), W = self.shop; for (const [k, long] of m.rooms) give(k, 0, 24000, ...W.room(k, 24000, long, m.seed)); for (const n in W.TABLE) W.bake(n, m.seed, m.few, give); self.postMessage(null); };
  }).toString() + ')()' : null;
  let shop = null;                                   // (the workshop on this side, where there are no workers)
  const inside = new Map();                          // an interior's part -> what sounds in it, in the house's own metres

  function sound(env = {}) {
    let quality = SEATS[env.quality] ? env.quality : 'high', world = null, loading = null, settle = null, worker = null, ended = false, complete = false, g = null, dice = Math.random;
    const raw = new Map(), R = (a, b) => a + dice() * (b - a), audio = () => { const a = typeof env.audio === 'function' ? env.audio() : env.audio; return a && a.ac && a.out ? a : null; };

    /* ---------------------------------------------------------------- the voices arrive */
    // raw: name -> [{ rate, ch, buffer }]. They become buffers one at a time, when they are first wanted.
    const take = (name, i, rate, ...ch) => { let l = raw.get(name); if (!l) raw.set(name, l = []); l[i] = { rate, ch, buffer: null }; };
    function load() {
      if (loading) return loading; ended = false; const low = quality === 'low', seed = 1979, mine = {};
      const m = { rooms: [['street', low ? .8 : 1.5], ['under', low ? 1.8 : 3.4]], seed, few: low };
      const here = done => { shop = shop || workshop(); const jobs = [...m.rooms.map(([k, long]) => () => take(k, 0, 24000, ...shop.room(k, 24000, long, seed))), ...Object.keys(shop.TABLE).map(n => () => shop.bake(n, seed, low, take))], next = () => { if (loading !== mine.p) return done(); const j = jobs.shift(); if (!j) return done(); j(); setTimeout(next, 0); }; setTimeout(next, 0); };
      mine.p = loading = new Promise(over => {
        settle = over;                               // (whoever waits for a level that is given up is let go)
        const done = () => { complete = loading === mine.p && !ended; const a = complete && audio(); if (a && a.ac.state !== 'closed') { hall('street', a.ac); hall('under', a.ac); } over(); };
        if (!SHOP) return here(done); let url = null; const end = () => { if (worker) worker.terminate(); worker = null; if (url) URL.revokeObjectURL(url); url = null; };
        try { url = URL.createObjectURL(new Blob(['self.shop=(', workshop.toString(), ')();', SHOP], { type: 'text/javascript' })); worker = new Worker(url, { name: 'town-sound' }); } catch (e) { end(); return here(done); }
        worker.onmessage = ({ data: v }) => { if (v) take(v.name, v.i, v.rate, ...v.ch); else { end(); done(); } }; worker.onerror = () => { end(); here(done); }; worker.postMessage(m);
      });
      return loading;
    }
    function bufferOf(ac, name, which) {
      const l = raw.get(name); if (!l || !l.length) return null; const v = l[which < 0 ? Math.min(l.length - 1, dice() * l.length | 0) : Math.min(l.length - 1, which)]; if (!v) return null;
      if (!v.buffer) { v.buffer = ac.createBuffer(1, v.ch[0].length, v.rate); v.buffer.getChannelData(0).set(v.ch[0]); v.ch = null; } return v.buffer;
    }

    /* ---------------------------------------------------------------- the graph */
    // seat: source -> f (low-pass) -> a (gain) -> p (panner) -> near -> out; a -> w -> what answers. A bed: source -> f -> a -> p
    // (left and right) -> lid (the walls round one) -> breath (hush) -> out.
    const set = (param, v) => { param.value = v; return v; };
    function build(a) {
      const ac = a.ac, now = ac.currentTime, nodes = [], keep = n => { nodes.push(n); return n; }, gain = v => { const n = keep(ac.createGain()); n.gain.value = v; return n; }, pass = hz => { const n = keep(ac.createBiquadFilter()); n.type = 'lowpass'; n.frequency.value = Math.min(hz, ac.sampleRate * .45); n.Q.value = .5; return n; };
      const out = gain(0), near = gain(1), lid = pass(18000), breath = gain(1), send = gain(1), wet = gain(0);
      near.connect(out); lid.connect(breath); breath.connect(out); wet.connect(out); out.connect(a.out);
      out.gain.setValueAtTime(0, now); out.gain.setTargetAtTime(1, now, .5);
      const all = SEATS[quality], beds = [], seats = [];
      for (let i = 0; i < all; i++) {
        const bed = i < BEDS[quality], s = { i, bed, ear: false, src: null, left: 0, voice: '', e: null, group: -1, weight: 0, loop: false, ends: 0, x: 0, y: 0, z: 0, box: null, roof: 0, full: 0, ref: 1, roll: 1, top: 18000, rate: 1, v: 0, hz: 18000, send: 0, sent: 0, turn: 0, f: pass(18000), a: gain(0), p: null, w: null };
        s.f.connect(s.a);
        if (bed) { s.p = ac.createStereoPanner ? keep(ac.createStereoPanner()) : gain(1); s.p.connect(lid); beds.push(s); }
        else { const p = s.p = keep(ac.createPanner()); s.ear = quality === 'high' && i < BEDS.high + 6; p.panningModel = s.ear ? 'HRTF' : 'equalpower'; p.distanceModel = 'exponential'; p.maxDistance = 1e5; p.connect(near); s.w = gain(0); s.a.connect(s.w); s.w.connect(send); seats.push(s); }
        s.a.connect(s.p);
      }
      g = { ac, a, nodes, out, near, lid, breath, send, wet, hall: '', beds, seats, live: 0, closing: false, lidHz: 18000, breathV: 1, wetV: 0, keptAt: -9 };
      for (const k in job) job[k] = -1; roofT = scanT = 0; answer();
    }
    // What answers outlives a pause: making it is the only thing here that would cost a frame, so it is made with the level.
    const halls = {};
    function hall(k, ac) {
      if (halls[k] && halls[k].context === ac || !raw.has(k) || typeof ac.createConvolver !== 'function') return halls[k];
      const { ch, rate } = raw.get(k)[0], one = quality === 'low' ? 1 : 2, n = Math.floor(ch[0].length * ac.sampleRate / rate), b = ac.createBuffer(one, n, ac.sampleRate), by = rate / ac.sampleRate, loud = Math.sqrt(by);
      for (let c = 0; c < one; c++) { const d = b.getChannelData(c), v = ch[c]; for (let i = 0; i < n; i++) { const t = i * by, j = t | 0; d[i] = (v[j] + ((v[j + 1] || 0) - v[j]) * (t - j)) * loud; } }
      const h = ac.createConvolver(); h.normalize = false; h.buffer = b; return halls[k] = h;
    }
    // The street answers, or the vaults do: one of the two is joined up at a time.
    function answer() {
      const k = me.under ? 'under' : 'street', h = g && g.hall !== k ? hall(k, g.ac) : null; if (!h) return;
      const now = g.ac.currentTime; g.wet.gain.cancelScheduledValues(now); g.wet.gain.setTargetAtTime(0, now, .01); g.wetV = 0;
      if (g.hall) { g.send.disconnect(); halls[g.hall].disconnect(g.wet); } g.send.connect(h); h.connect(g.wet); g.hall = k;
    }
    // A value goes where it is told in `tau` seconds, and is only told when that is news.
    const go = (param, was, v, tau) => { if (Math.abs(v - was) <= Math.abs(was) * .02 + 1e-5) return was; param.setTargetAtTime(v, g.ac.currentTime, tau); return v; };
    function onended() { const s = this.seat, was = this.house; this.onended = null; this.disconnect(); if (s && s.src === this) { s.src = null; s.e = null; s.group = -1; s.voice = ''; } if (was && --was.live <= 0 && was.closing) gone(was); }
    const gone = was => { for (const n of was.nodes) n.disconnect(); was.nodes.length = 0; if (was.hall && halls[was.hall]) halls[was.hall].disconnect(was.wet); };
    // A source in a seat. What sat there before is let down in a few milliseconds first.
    function put(s, name, { which = -1, loop = false, rate = 1, wait = 0 }) {
      const ac = g.ac, buffer = bufferOf(ac, name, which); if (!buffer) return false; let at = ac.currentTime + .004 + wait;
      if (s.src) { const n = ac.currentTime; s.a.gain.cancelScheduledValues(n); s.a.gain.setTargetAtTime(0, n, .006); try { s.src.stop(n + .035); } catch (e) { /* Over already. */ } at = Math.max(at, n + .04); }
      const src = ac.createBufferSource(); src.buffer = buffer; src.loop = loop; src.playbackRate.value = rate; src.seat = s; src.house = g; src.onended = onended; src.connect(s.f); g.live++;
      if (loop) src.start(at, dice() * buffer.duration * .98); else src.start(at); s.src = src; s.voice = name; s.loop = loop; s.rate = rate; s.at = at; s.ends = loop ? Infinity : at + buffer.duration / rate; return true;
    }
    // Lets a seat go: silent in `over` seconds.
    function leave(s, over = .4) { if (!s || !s.src || s.left) return; const n = g.ac.currentTime; s.left = 1; s.v = 0; s.a.gain.cancelScheduledValues(n); s.a.gain.setTargetAtTime(0, n, over / 5); try { s.src.stop(n + over * 1.4 + .02); } catch (e) { /* Over already. */ } }

    /* ---------------------------------------------------------------- where one is, and what is in between */
    const me = { x: P.START.x, y: 0, z: P.START.z, under: false, roof: 0, high: 0, fold: 0, wet: 0, land: '' };
    // Under which roof (a number of its own for every roof), 0: under the sky. How high it is: roofHigh.
    let roofHigh = 0;
    function roofAt(x, z) {
      roofHigh = 0; if (!world || isUnder(z)) return 0; const bx = Math.floor(x / P.BLOCK), bz = Math.floor(z / P.BLOCK); if (!world.has(bx, bz)) return 0; const r = world.block(bx, bz).roofs; let id = 0;
      for (let i = 0; i < r.length; i += 7) { const dx = x - r[i], dz = z - r[i + 1]; if (Math.abs(dx * r[i + 4] - dz * r[i + 5]) < r[i + 2] && Math.abs(dx * r[i + 5] + dz * r[i + 4]) < r[i + 3] && r[i + 6] > roofHigh) { roofHigh = r[i + 6]; id = r[i] * 7919 + r[i + 1] + .5; } }
      return id;
    }
    // How a thing at a seat is heard from here: sets hearV (0..1), hearHz, and hearFar: what
    // answers dies with distance too, only more slowly.
    let hearV = 1, hearHz = 18000, hearFar = 1;
    function hear(s) {
      const dx = s.x - me.x, dy = s.y - 1.6, dz = s.z - me.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); hearV = 1; hearHz = s.top / (1 + d / (me.under ? 45 : 110)); hearFar = d > s.ref ? Math.pow(d / s.ref, -.6 * s.roll) : 1;
      if (s.free) return; if (isUnder(s.z) !== me.under) { hearV = 0; return; }
      if (s.roof !== me.roof) { hearV = s.roof && me.roof ? .4 : .7; hearHz = Math.min(hearHz, s.roof && me.roof ? 420 : 680); }
    }
    // A seat for a sound of that weight: an empty one, else that of what matters least (and of those the faintest). near: one with
    // ears of its own, if there is one. null: everything that sounds matters more.
    function seat(weight, near) {
      let found = null, least = weight + .5, faint = 0; const n = g.seats.length;
      for (let k = 0; k < n; k++) { const s = g.seats[near ? k : n - 1 - k]; if (!s.src) return s; const w = s.left ? -1 : s.weight; if (w < least || w === least && s.v < faint) { least = w; faint = s.v; found = s; } }
      return found;
    }
    // Plays a voice at a place. Returns its seat, or null.
    function sound3(name, weight, x, y, z, o) {
      if (!g || !raw.has(name)) return null; const d = Math.hypot(x - me.x, z - me.z), s = seat(weight, d < 13); if (!s) return null; const was = s.src;
      s.x = x; s.y = y; s.z = z; s.roof = o.roof !== undefined ? o.roof : o.free ? 0 : roofAt(x, z); if (s.roof && o.roof === undefined && y > roofHigh) s.roof = 0; s.free = !!o.free; s.top = o.top || 18000; s.full = o.gain; s.ref = o.ref || 2; s.roll = o.roll || 1; s.turn = o.turn || 0; hear(s);
      if (hearV * s.full * (d > s.ref ? Math.pow(d / s.ref, -s.roll) : 1) < .0012 && !o.always) return null;
      if (!put(s, name, o)) return null; const p = s.p, at = was ? s.at - .002 : g.ac.currentTime; p.refDistance = s.ref; p.rolloffFactor = s.roll;
      if (p.positionX) { p.positionX.cancelScheduledValues(at); p.positionY.cancelScheduledValues(at); p.positionZ.cancelScheduledValues(at); p.positionX.setValueAtTime(x, at); p.positionY.setValueAtTime(y, at); p.positionZ.setValueAtTime(z, at); } else p.setPosition(x, y, z);
      s.weight = weight; s.left = 0; s.e = null; s.group = -1; s.hz = Math.min(hearHz, g.ac.sampleRate * .45); s.f.frequency.cancelScheduledValues(at); s.f.frequency.setValueAtTime(s.hz, at);
      s.send = (o.send === undefined ? .2 : o.send) * (s.roof || me.roof && !me.under ? .4 : 1); s.sent = s.send * hearFar; s.w.gain.cancelScheduledValues(at); s.w.gain.setValueAtTime(s.sent, at);
      s.v = o.quiet ? 0 : s.full * hearV; const a = s.a.gain; if (!was) a.cancelScheduledValues(at); a.setValueAtTime(0, at); if (s.v) { if (o.loop) a.setTargetAtTime(s.v, at, o.rise || .25); else a.linearRampToValueAtTime(s.v, at + .003); } return s;
    }
    function move(s, x, y, z, tau = .12) { s.x = x; s.y = y; s.z = z; const p = s.p, n = g.ac.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, n, tau); p.positionY.setTargetAtTime(y, n, tau); p.positionZ.setTargetAtTime(z, n, tau); } else p.setPosition(x, y, z); }
    // One event out of CUES. A small object is made for it: events are rare.
    function cue(name, x, y, z, o = {}) {
      const c = CUES[name]; if (x === undefined || x === null) { x = me.x; z = me.z; }
      return sound3(c[0], o.weight ?? c[7], x, y ?? c[6], z, { gain: c[1] * (o.gain ?? 1), ref: c[2], roll: c[3], top: o.top || c[4], send: o.send ?? c[5], rate: (o.rate || 1) * R(.96, 1.05), which: o.which ?? -1, wait: o.wait || 0, turn: o.turn, free: o.free, roof: o.roof });
    }
    // What is still to come: [seconds, cue, x, y, z, more].
    const coming = []; const later = (t, ...what) => { if (coming.length < 40) coming.push([t, ...what]); };

    /* ---------------------------------------------------------------- the things in a block that sound */
    const lists = new WeakMap(), NONE = [];
    function within(name) {
      let l = inside.get(name); if (l) return l; const m = /^(.+)_in_(\w+)$/.exec(name), H = m && P.HOUSES.get(m[1]), S = H && H.insides && H.insides[m[2]]; l = NONE;
      if (S) { l = []; for (const q of S) if (STUFF[q.stuff]) l.push({ kind: STUFF[q.stuff], x: q.x, y: (q.y || 0) + (q.h || 0) * .6, z: q.z }); if (l.length) l.box = [H.w / 2, H.d / 2]; else l = NONE; } inside.set(name, l); return l;
    }
    // Worked out once a block: { kind, K, x, y, z, lamp (it needs), roof, h (its own number 0..1) }.
    function listOf(b) {
      let l = lists.get(b); if (l) return l; l = []; const h = (x, z) => P.hash(Math.round(x * 10), Math.round(z * 10), 77, world.seed);
      const add = (kind, x, y, z, lamp = null, home = false) => { const K = KINDS[kind], n = h(x, z); if (n < K.share || kind === 'phone') l.push({ kind, K, x, y, z, lamp, home, h: n }); };
      for (const it of b.items) {
        const name = it.part.name, k = PARTS[name], rooms = k ? NONE : within(name), phone = name === 'phone_box', river = name.startsWith('tun_riv'), sign = name.startsWith('high_sign_') || name === 'terr_swing' || name === 'park_gate'; if (!k && rooms === NONE && !phone && !river && !sign) continue;
        for (let i = 0; i < it.data.length; i += 8) {
          const d = it.data, X = b.x0 + d[i], Y = d[i + 1], Z = b.z0 + d[i + 2], s = d[i + 3], c = Math.cos(d[i + 4]), n = Math.sin(d[i + 4]);
          if (phone) l.push({ kind: 'phone', K: null, x: X, y: 1.3, z: Z, lamp: null, home: false, h: h(X, Z) }); else if (sign) l.push({ kind: 'sign', K: null, x: X, y: Y + 2.6, z: Z, lamp: null, home: false, h: h(X, Z) });
          else if (k || river) add(k || 'river', X, Y + KINDS[k || 'river'].y, Z);
          else { let lamp = null; for (const q of b.lamps) if (q.house && Math.abs(q.house[0] - X) + Math.abs(q.house[1] - Z) < 1) { lamp = q; break; } for (const q of rooms) add(q.kind, X + (q.x * c + q.z * n) * s, Y + Math.max(.3, q.y), Z + (q.z * c - q.x * n) * s, lamp, true); }
        }
      }
      for (const q of b.lamps) if (!q.house && !DARK[q.group] && q.y > 1.9) add(q.y > 2.9 ? 'lamp' : 'tube', q.x, q.y, q.z, q);
      lists.set(b, l); return l;
    }
    const best = [[], [], []].map(() => ({ e: [null, null, null], d: [9, 9, 9] })), near = { phone: null, phoneD: 1e9, sign: null, signD: 1e9, lamp: null, lampD: 1e9 };
    let scanT = 0, roofT = 0;
    // Looks the street over: what is nearest of each group gets a seat, what is no longer near gives it up.
    function scan() {
      const slots = SLOTS[quality], BL = P.BLOCK, reach = 40; for (const q of best) { q.e[0] = q.e[1] = q.e[2] = null; q.d[0] = q.d[1] = q.d[2] = 1; } near.phone = near.sign = near.lamp = null; near.phoneD = near.signD = near.lampD = 1e9;
      for (let bx = Math.floor((me.x - reach) / BL); bx <= Math.floor((me.x + reach) / BL); bx++) for (let bz = Math.floor((me.z - reach) / BL); bz <= Math.floor((me.z + reach) / BL); bz++) {
        if (!world.has(bx, bz)) continue; const l = listOf(world.block(bx, bz));
        for (let i = 0; i < l.length; i++) {
          const e = l[i], dx = e.x - me.x, dz = e.z - me.z, d2 = dx * dx + dz * dz; if (d2 > 3600) continue; const K = e.K;
          if (!K) { if (e.kind === 'phone') { if (d2 < near.phoneD && !rung.has(e)) { near.phoneD = d2; near.phone = e; } } else if (d2 < near.signD) { near.signD = d2; near.sign = e; } continue; }
          if (d2 > K.reach * K.reach) continue; if (e.lamp && (K.group === LAMPS || K.lit) && world.strength(e.lamp) < .2 || K.lit && !e.lamp && e.home) continue;
          if (K.group === LAMPS && d2 < near.lampD) { near.lampD = d2; near.lamp = e; }
          let d = Math.sqrt(d2) / K.reach; for (let k = 0; k < g.seats.length; k++) if (g.seats[k].e === e) { d *= .8; break; }
          const q = best[K.group], n = slots[K.group]; let p = n; while (p > 0 && q.d[p - 1] > d) p--; if (p >= n) continue; for (let k = n - 1; k > p; k--) { q.d[k] = q.d[k - 1]; q.e[k] = q.e[k - 1]; } q.d[p] = d; q.e[p] = e;
        }
      }
      for (let k = 0; k < g.seats.length; k++) { const s = g.seats[k]; if (s.e && s.group >= 0 && s.group < 3 && !s.left && !best[s.group].e.includes(s.e)) leave(s, s.group === LAMPS && s.e.lamp && world.strength(s.e.lamp) < .2 ? .06 : .7); }
      for (const q of best) for (let i = 0; i < 3; i++) {
        const e = q.e[i]; if (!e) continue; let has = false; for (let k = 0; k < g.seats.length; k++) if (g.seats[k].e === e && !g.seats[k].left) { has = true; break; } if (has) continue; const K = e.K;
        if (e.roof === undefined) e.roof = e.home ? roofAt(e.x, e.z) : 0;
        const s = sound3(K.voice, 1, e.x, e.y, e.z, { loop: true, gain: K.gain * (.8 + .4 * e.h), ref: K.ref, roll: K.roll, top: K.top, send: K.send, rate: K.rate * (K.voice === 'lamp' ? .994 + .012 * e.h : .95 + .1 * e.h), roof: e.roof, rise: .3 }); if (s) { s.e = e; s.group = K.group; }
      }
    }
    // The ground here: a mask's value 0..1 (0 where the block has none yet).
    function mask(name, x, z) { return masked(world, name, x, z); }
    // The nearest running gutter: the wettest of twelve places round one. It follows as one walks.
    const water = { s: null, x: 0, z: 0, v: 0 };
    function gutter(step) {
      let v = 0, x = 0, z = 0; if (!me.under) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .3, r = i & 1 ? 2.6 : 6.4, px = me.x + Math.sin(a) * r, pz = me.z + Math.cos(a) * r, w = mask('wet', px, pz) - (r > 3 ? .12 : 0); if (w > v) { v = w; x = px; z = pz; } }
      me.wet = mask('wet', me.x, me.z); water.v += ((v > .5 ? (v - .5) * 2 : 0) - water.v) * Math.min(1, step * 2);
      if (water.s && (water.s.e !== water || water.s.left)) water.s = null; if (water.v < .04) { if (water.s) { leave(water.s, .8); water.s = null; } return; } if (v > .5) { water.x = x; water.z = z; }
      if (!water.s) { const s = water.s = sound3('gutter', 1, water.x, .1, water.z, { loop: true, gain: .1, ref: 2, roll: 1, top: 7000, send: .06, roof: 0, quiet: true }); if (s) s.e = water; } else { move(water.s, water.x, .1, water.z, .5); water.s.full = .2 * water.v; }
    }

    /* ---------------------------------------------------------------- what is always there */
    const hushed = { k: 0, t: 0, now: 0 }; let gust = .5, gustTo = .5, gustT = 0;
    // The street overhead, the wind and the wires. Behind walls they are a murmur; under the ground only the weight is left.
    function beds(step, now) {
      if ((gustT -= step) <= 0) { gustT = R(2, 8); gustTo = dice() ** 1.6; } gust += (gustTo - gust) * (1 - Math.exp(-step / 2.2)); if (hushed.t > 0 && (hushed.t -= step) <= 0) hushed.k = 0;
      const outside = me.under ? 0 : 1, f = me.fold; hushed.now += (hushed.k - hushed.now) * (1 - Math.exp(-step / (hushed.k > hushed.now ? .12 : 1.4)));
      bed(0, 'drone', (me.under ? .055 : .085) * (1 + 1.6 * f), 420 + 1500 * f, me.under ? 0 : -.55, 1, .8); if (quality !== 'low') bed(1, 'drone', (me.under ? .03 : .07) * (1 + 1.6 * f), 380 + 1300 * f, .55, 1.127, .8);
      const w = g.beds[quality === 'low' ? 1 : 2]; if (w) wind(w, outside * (.012 + .03 * gust) * (1 + f), 170 + 330 * gust); if (g.beds[3]) bed(3, 'wires', outside * .06 * Math.max(0, gust - .15) ** 1.2 * (me.land === 'park' ? .4 : 1), 2600, .35, .9 + .14 * gust, 1.1);
      const walls = me.roof && !me.under; g.lidHz = go(g.lid.frequency, g.lidHz, walls ? 430 : Math.min(17000, g.ac.sampleRate * .45), .22); g.breathV = go(g.breath.gain, g.breathV, (walls ? .6 : 1) * (1 - hushed.now), .1); g.wetV = go(g.wet.gain, g.wetV, me.under ? .75 : walls ? .2 : .5, .4);
      // (nobody calls any more: a hidden page, a broken loop. Then it all sinks away by itself.)
      if (now - g.keptAt > .5) { g.keptAt = now; const o = g.out.gain; o.cancelScheduledValues(now); o.setTargetAtTime(1, now, .3); o.setTargetAtTime(0, now + 2.5, .35); }
    }
    function bed(i, name, v, hz, pan, rate, tau) { const s = g.beds[i]; if (!s.src) { if (v < .001 || !put(s, name, { loop: true, rate })) return; s.v = 0; s.a.gain.cancelScheduledValues(0); s.a.gain.setValueAtTime(0, g.ac.currentTime); if (s.p.pan) s.p.pan.value = pan; } s.v = go(s.a.gain, s.v, v, tau); s.hz = go(s.f.frequency, s.hz, hz, tau); if (name === 'wires') s.rate = go(s.src.playbackRate, s.rate, rate, 1.5); }
    // (the wind is the game's own noise: nothing of ours)
    function wind(s, v, hz) { if (!s.src) { const n = g.a.noise; if (!n) return; const src = g.ac.createBufferSource(); src.buffer = n; src.loop = true; src.seat = s; src.house = g; src.onended = onended; s.f.type = 'bandpass'; s.f.Q.value = .8; src.connect(s.f); src.start(); g.live++; s.src = src; s.voice = 'wind'; s.v = 0; s.a.gain.setValueAtTime(0, g.ac.currentTime); } s.v = go(s.a.gain, s.v, v, .8); s.hz = go(s.f.frequency, s.hz, hz, .8); }

    /* ---------------------------------------------------------------- what the story keeps sounding */
    const told = { roll: 0, dip: 0, call: 0, mast: null, flares: null, lit: null, heli: null, quiet: false };
    // Two sirens, on the town hall and on the waterworks (elsewhere on some roof as far away): w is the speed of the wheel.
    const sirens = [0, 1].map(i => ({ s: null, w: 0, x: 0, z: 0, i })), wail = { left: 0, t: 0, roll: false };
    function sirenStep(step) {
      if (told.roll > .02) { if (!wail.roll) { wail.roll = true; wail.t = 0; } wail.left = told.roll; } else if (wail.roll) { wail.roll = false; wail.left = 0; }
      const on = wail.left > 0; if (on) { wail.left -= step; wail.t += step; }
      for (const q of sirens) {
        // It winds down before the time is up: when nothing is to be heard any more, it is too late.
        const t = wail.t - q.i * 1.9, want = !on || wail.left < 5.5 || t < 0 ? 0 : (t < 8 ? 1 : .83 + .17 * Math.cos((t - 8) / 9.4 * TAU + q.i * 2.4)) * (q.i ? .957 : 1); q.w += (want - q.w) * (1 - Math.exp(-step / (want > q.w ? 2.4 : want ? 2.9 : 2.1)));
        if (q.w < .03 && !want) { if (q.s) { leave(q.s, .5); q.s = null; } q.w = Math.min(q.w, .03); continue; } if (q.s && (q.s.e !== q || q.s.left)) q.s = null;
        if (!q.s) { const c = 640, z = me.under ? me.z - UNDER : me.z; q.x = Math.round(me.x / c) * c + (q.i ? 330 : 30); q.z = Math.round(z / c) * c + (q.i ? -64 : -58) + (me.under ? UNDER : 0); q.s = sound3('siren', 6, q.x, 15, q.z, { loop: true, gain: .3, ref: 90, roll: .75, top: 6000, send: .9, free: true, quiet: true, always: true, rate: Math.max(.02, q.w) }); if (!q.s) continue; q.s.e = q; }
        const s = q.s; s.src.playbackRate.setTargetAtTime(Math.max(.02, q.w), g.ac.currentTime, Math.max(.12, step)); s.full = .56 * q.w ** 1.7 * (me.under ? .3 : me.roof ? .5 : 1) * (q.i ? .8 : 1); s.top = me.under ? 240 : (me.roof ? 700 : 260 + 7000 * q.w * q.w);
      }
    }
    const stay = {};                                 // the seats of what goes on: mast, flares, helicopter, train, telephone
    function hold(id, name, want, x, y, z, o) { let s = stay[id]; if (s && (s.e !== id || s.left)) s = stay[id] = null; if (!want) { if (s) { leave(s, o || .6); stay[id] = null; } return null; } if (!s) { s = stay[id] = sound3(name, o.weight, x, y, z, { ...o, loop: true, always: true }); if (s) s.e = id; } return s; }
    const MAST = { weight: 5, gain: .26, ref: 14, roll: .95, top: 4200, send: .55, rise: 1, roof: 0 }, BURN = { weight: 5, gain: .42, ref: 2.6, roll: 1.05, top: 9000, send: .2, rise: .5 }, ROTOR = { weight: 6, gain: 0, ref: 30, roll: .8, top: 200, send: .35, rise: 1.5, free: true }, TURBINE = { weight: 5, gain: 0, ref: 12, roll: 1.1, top: 9000, send: .1, rise: 1, free: true };
    const FLARE = ['flare0', 'flare1', 'flare2'], air = { x: 0, y: 400, z: 0, a: 0, v: 0, hz: 160 };
    function story(step) {
      sirenStep(step); const T = told, m = T.mast; hold('mast', 'rows', !!m && !me.under, m ? m.x : 0, 17, m ? m.z : 0, m && !me.under ? MAST : 1.5);
      for (let i = 0; i < 3; i++) { const f = T.flares && T.flares[i], on = !!f && !!T.lit && !!T.lit[i]; hold(FLARE[i], 'flare', on, on ? f.x : 0, .3, on ? f.z : 0, on ? BURN : .8); }
      // The helicopter: long before anybody sees it a beat circles above the hanging town, dull, now here, now there. Then it is
      // over the hole, and it comes through, and all of its noise with it.
      const h = T.heli, far = T.call > .2 && !me.under; let v = 0, hz = 150;
      if (h) { const k = ease((330 - h.y) / 250); air.x = h.x; air.y = h.y; air.z = h.z; v = .16 + .4 * k; hz = 190 + 5200 * k ** 3; } else if (far) { air.a += step * .16; const k = clamp((T.call - .2) / .8, 0, 1), r = 420 - 300 * k; air.x = SPOTS.pad.x + Math.sin(air.a) * r; air.z = SPOTS.pad.z + Math.cos(air.a) * r; air.y = 330; v = .05 + .17 * k * k; hz = 110 + 90 * k; }
      const on = (!!h || far) && !me.under, s = hold('rotor', 'rotor', on, air.x, air.y, air.z, on ? ROTOR : 2); if (s) { move(s, air.x, air.y, air.z, .25); s.full = v; s.top = hz * (me.roof ? .7 : 1); s.f.Q.value = .5; }
      const close = !!h && h.y < 170 && !me.under, u = hold('turbine', 'turbine', close, air.x, air.y, air.z, close ? TURBINE : 1.5); if (u) { move(u, air.x, air.y, air.z, .25); u.full = .34 * ease((170 - h.y) / 130); u.top = 1200 + 9000 * ease((120 - h.y) / 110); }
      // The mains come back, or the lamps after the roll: they wake one after another, the nearest first.
      if (was.dip > 0 && !(T.dip > 0) || was.roll > .02 && T.roll <= .02 && !T.heli) awaken(me.x, me.z, 7); if (was.roll <= .02 && T.roll > .02) { hush(.6, 3); for (let i = 0; i < 3; i++) { const a = R(0, TAU); later(.1 + i * R(.2, .4), 'relay', me.x + Math.sin(a) * (12 + 14 * i), 3, me.z + Math.cos(a) * (12 + 14 * i), { gain: .7, top: 1500 }); } } was.dip = T.dip; was.roll = T.roll;
    }
    const was = { dip: 0, roll: 0 }, awake = [];
    function awaken(x, z, n) {
      if (!world) return; awake.length = 0; const BL = P.BLOCK; for (let bx = Math.floor((me.x - 70) / BL); bx <= Math.floor((me.x + 70) / BL); bx++) for (let bz = Math.floor((me.z - 70) / BL); bz <= Math.floor((me.z + 70) / BL); bz++) if (world.has(bx, bz)) for (const e of listOf(world.block(bx, bz))) if (e.K && e.K.group === LAMPS && Math.hypot(e.x - me.x, e.z - me.z) < 70) awake.push(e);
      awake.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (let i = 0; i < Math.min(n, awake.length); i++) { const e = awake[i]; later(.25 + i * .42 + R(0, .3), 'wake', e.x, e.y, e.z, { rate: R(.96, 1.04) }); } scanT = -1.2;
    }

    /* ---------------------------------------------------------------- what happens by itself */
    const T = { groan: 9, strain: 6, doors: 50, still: 75, train: 100, floor: 30, sign: 8, drip: 2, land: 4, tick: 3, phone: 25 }, rung = new Set(), train = { t: 0, side: 1 }, call = { e: null, t: 0 };
    const due = (k, step, a, b) => (T[k] -= step) <= 0 && (T[k] = R(a, b), true);
    const round = (a, r) => { _x = me.x + Math.sin(a) * r; _z = me.z + Math.cos(a) * r; }; let _x = 0, _z = 0;
    function happen(step) {
      for (let i = coming.length - 1; i >= 0; i--) { const c = coming[i]; if ((c[0] -= step) > 0) continue; coming.splice(i, 1); if (c[1] === 'hush') hush(c[2], c[3]); else cue(c[1], c[2], c[3], c[4], c[5]); }
      ring(step); trainStep(step); if (told.quiet) return; const loud = told.roll > 0 || told.call > 0 || !!told.heli, calm = hushed.k > .5;
      if (due('groan', step, 34, 80)) groan(R(.35, .75) * (1 + .8 * me.fold)); if (calm) return;
      if (due('drip', step, me.under ? .35 : me.roof ? 2.5 : 1.1, me.under ? 2.6 : me.roof ? 9 : 5)) { round(R(0, TAU), me.under ? R(2, 26) : R(1.5, 9)); const n = me.under ? 5 : me.roof ? 4 : 3; cue('drip', _x, .1, _z, { which: dice() * (n + 1) | 0, rate: R(.82, 1.15), gain: R(.4, 1), send: me.under ? 1.4 : .25, roof: me.under || me.roof ? me.roof : 0 }); }
      if (due('strain', step, 9, 26)) { round(R(0, TAU), R(30, 90)); cue('strain', _x, me.under ? 3 : R(20, 60), _z, { gain: R(.5, 1.1) * (1 + me.fold), rate: R(.5, .9), top: 1500, roof: 0, weight: 1 }); }
      if (near.lamp && near.lampD < 36 && due('tick', step, near.lamp.lamp && near.lamp.lamp.live ? .5 : 1.6, near.lamp.lamp && near.lamp.lamp.live ? 2.2 : 6)) { const e = near.lamp; cue('tick', e.x, e.y, e.z, { gain: R(.4, 1), roof: 0 }); }
      if (near.sign && near.signD < 500 && due('sign', step, 4 - 2 * gust, 12 - 5 * gust)) { const e = near.sign; cue('strain', e.x, e.y, e.z, { which: 2, rate: R(1.5, 2.1), gain: .3 + .5 * gust, top: 6000, roof: 0 }); }
      if (me.under) { if (due('land', step, 14, 40)) { round(R(0, TAU), R(40, 90)); cue(dice() < .6 ? 'clang' : 'far', _x, 2, _z, { rate: R(.6, .9), top: 700, send: 1.6, roof: me.roof }); } return; }
      if (me.land === 'flood' && due('land', step, 1.4, 4.5)) { round(R(0, TAU), R(2, 8)); cue('lap', _x, .1, _z, { gain: R(.5, 1), roof: 0 }); } else if (me.land === 'works' && due('land', step, 11, 34)) { round(R(0, TAU), R(40, 110)); cue('clang', _x, 3, _z, { rate: R(.45, .8), roof: 0 }); }
      if (loud) return;
      // Somebody goes across the room above. There is no way up.
      if (me.roof && roofLow && due('floor', step, 28, 80)) { const a = R(0, TAU), n = 3 + (dice() * 3 | 0); for (let i = 0; i < n; i++) later(i * R(.85, 1.05), 'floor', me.x + Math.sin(a) * (i - n / 2) * .8, 3.3, me.z + Math.cos(a) * (i - n / 2) * .8, { roof: me.roof, gain: R(.7, 1) }); later(n + .4, 'strain', me.x + Math.sin(a) * n * .4, 3, me.z + Math.cos(a) * n * .4, { which: 1, roof: me.roof, gain: .7, top: 900 }); }
      if (!me.roof && due('doors', step, 70, 170)) doors(dice() < .55);
      if (due('still', step, 90, 210)) hush(.85, R(4, 7));
      if (train.t <= 0 && !me.roof && due('train', step, 170, 330)) { if (Math.abs(me.z + 256) < 620) { train.t = 34; train.side = dice() < .5 ? 1 : -1; } }
    }
    let roofLow = false;
    // Doors, streets away, shut one after another: going, or coming. What came stops, and so does everything.
    function doors(come) {
      const a = R(0, TAU), n = 5 + (dice() * 4 | 0); let t = 0;
      for (let i = 0; i < n; i++) { const u = come ? 1 - i / (n - 1) : i / (n - 1); round(a + .5 * u, 32 + 95 * u); later(t, 'far', _x, 1, _z, { roof: 0, top: 500 + 900 * (1 - u), rate: R(.9, 1.06), gain: .8 + .3 * (1 - u) }); t += (come ? 1.5 - i * .13 : .75 + i * .16) * R(.9, 1.15); }
      if (come) later(t + .3, 'hush', .92, 6);
    }
    // A groan goes round the horizon as it lasts; from the First Fold, or from the wall one is nearest to.
    function groan(k, x, z) { let a = R(0, TAU); if (x !== undefined && x !== null) a = Math.atan2(x - me.x, (me.under ? z + UNDER : z) - me.z) - .5; else if (P.foldDepth && !me.under && me.fold > .2) { const n = P.foldNormal(me.x, me.z); a = Math.atan2(-n.x, -n.z) - .4; } round(a, 240); const s = cue('groan', _x, 70, _z, { gain: k * (me.under ? .7 : 1), top: me.under ? 260 : 900 + 900 * me.fold, free: true, turn: (dice() < .5 && x === undefined ? -1 : 1) * R(.09, .2), rate: R(.86, 1.08) }); if (s) s.a0 = a; return !!s; }
    // The night express: heard from far down the line, nearer, nearer; and then it is not there.
    const RAIL = { weight: 2, gain: 0, ref: 60, roll: .9, top: 300, send: .7, rise: 2, roof: 0 };
    function trainStep(step) { if (train.t > 0) train.t -= step; const on = train.t > 0 && !me.under && !(told.roll > 0) && !told.quiet, u = 1 - train.t / 34, s = hold('train', 'train', on, me.x + train.side * 900, 1, P.RAIL * P.BLOCK, on ? RAIL : 1.2); if (!s) { if (!on) train.t = Math.min(train.t, 0); return; } const x = me.x + train.side * (900 - 840 * ease(u * 1.15)); move(s, x, 1, P.RAIL * P.BLOCK, .4); s.full = 1.1 * ease(u * 1.6) * (u > .86 ? Math.max(0, (1 - u) / .14) : 1); s.top = 170 + 900 * ease(u * 1.1); }
    // A telephone in a box down the street. It rings for somebody; it stops when somebody comes.
    const BOX = { weight: 3, gain: .5, ref: 2.4, roll: 1, top: 2600, send: .5, rise: .01 };
    function ring(step) {
      if (!call.e) { if (told.quiet || me.under || told.roll > 0 || told.call > 0 || (T.phone -= step) > 0) return; let e = null; const M = P.MARKED && P.MARKED.ring; if (M) for (const q of M) { const d = Math.hypot(q.x - me.x, q.z - me.z); if (d < 46 && d > 10 && !rung.has(q)) { e = q; break; } } if (!e && near.phone && near.phone.h < .55 && near.phoneD < 2100 && near.phoneD > 100) e = near.phone; if (!e) { T.phone = 1; return; } call.e = e; call.t = R(26, 44); }
      const e = call.e, d = Math.hypot(e.x - me.x, e.z - me.z), on = (call.t -= step) > 0 && d > 4.2 && d < 80 && !(told.roll > 0) && !me.under; hold('phone', 'phone', on, e.x, 1.4, e.z, on ? BOX : .5); if (on) return; rung.add(e); call.e = null; T.phone = R(120, 260); if (d <= 4.2) hush(.9, 5);
    }

    /* ---------------------------------------------------------------- the frame */
    const job = { follow: -1, beds: -1, happen: -1, scan: -1, look: -1 }, JOBS = Object.keys(job); let clock = 0, turnN = 0, spent = 0, frames = 0, worst = 0;
    // What still sounds goes on being heard from where one stands now: walls, distance, the way it goes.
    function follow(step) {
      const now = g.ac.currentTime; for (let i = 0; i < g.seats.length; i++) {
        const s = g.seats[i]; if (!s.src || s.left || !s.loop && s.ends - now < .25 || now < s.at + .05) continue;
        if (s.turn && s.voice === 'groan') { s.a0 += s.turn * step; move(s, me.x + Math.sin(s.a0) * 240, 70, me.z + Math.cos(s.a0) * 240, .2); }
        hear(s); s.v = go(s.a.gain, s.v, s.full * hearV, s.loop ? .12 : .05); s.hz = go(s.f.frequency, s.hz, Math.min(hearHz, g.ac.sampleRate * .45), .1); if (s.loop) s.sent = go(s.w.gain, s.sent, s.send * hearFar, .2);
      }
    }
    function look(step) {
      const under = isUnder(me.z), r = roofAt(me.x, me.z); me.roof = r; roofLow = roofHigh < 9 && !under; if (under !== me.under) { me.under = under; for (const s of g.seats) if (s.src && !s.free) leave(s, .12); for (const q of sirens) { leave(q.s, .3); q.s = null; } coming.length = 0; train.t = 0; answer(); } else if (!g.hall) answer();
      if (world && (roofT -= step) <= 0) { roofT = .7; me.land = P.landAt ? P.landAt(me.x, me.z) : ''; const ff = SPOTS.firstFold, a = under || !P.foldDepth ? 0 : clamp(1 - P.foldDepth(me.x, me.z) / 800, 0, 1), b = under ? 0 : clamp(1 - Math.hypot(me.x - ff.x, me.z - ff.z) / 300, 0, 1); me.fold = Math.max(a, b * .8); gutter(.7); }
    }
    const idle = ac => ac.state === 'closed' || typeof ac.startRendering !== 'function' && ac.state !== undefined && ac.state !== 'running';
    function update(eye, dt, state) {
      if (ended || !eye || !Number.isFinite(eye.x) || !Number.isFinite(eye.z)) return; const a = audio(); if (!a || idle(a.ac)) return; if (g && g.ac !== a.ac) g = null;
      me.x = eye.x; me.z = eye.z; if (state) for (const k in told) told[k] = state[k] === undefined ? k === 'mast' || k === 'flares' || k === 'lit' || k === 'heli' ? null : k === 'quiet' ? false : 0 : state[k];
      if (!g) { if (!raw.has('drone')) { load(); return; } me.under = isUnder(me.z); build(a); return; }
      const t0 = clockNow(); clock += Number.isFinite(dt) && dt > 0 ? Math.min(dt, .5) : 0; const name = JOBS[turnN = (turnN + 1) % JOBS.length], step = job[name] < 0 ? .05 : Math.min(1, clock - job[name]); job[name] = clock;
      if (name === 'follow') { follow(step); } else if (name === 'beds') beds(step, a.ac.currentTime); else if (name === 'happen') happen(step); else if (name === 'look') look(step); else { story(step); if (world && (scanT += step) > .22) { scanT = 0; scan(); } }
      const ms = clockNow() - t0; spent += ms; frames++; if (ms > worst) worst = ms;
    }
    const clockNow = typeof performance !== 'undefined' ? () => performance.now() : () => 0;

    /* ---------------------------------------------------------------- the story's calls */
    function hush(k = 1, seconds = 0) { hushed.k = clamp(k, 0, 1); hushed.t = seconds > 0 ? seconds : k > 0 ? 1e9 : 0; }
    const beaten = [];                               // the doors that are being beaten in: [x, z, how often, when last]
    const EVENTS = {
      // Three knocks from inside a door, as a neighbour knocks. Then, when one has thought about it, a fourth.
      knock(x, y, z) { const at = [0, R(.33, .37), R(.68, .74)], n = R(1.7, 2.3); at.forEach((t, i) => cueAt(t, 'rap', x, y ?? 1.45, z, { which: i, gain: [.85, 1, .92][i], weight: 5 })); cueAt(n, 'rap', x + R(-.3, .3), .7, z + R(-.3, .3), { which: 3, rate: .84, gain: .8 }); if (dice() < .45) cueAt(n + R(.6, 1), 'nail', x, .9, z); hush(.75, 4.5); },
      doorBang(x, y, z, o) { let b = null; for (let i = beaten.length - 1; i >= 0; i--) { const q = beaten[i]; if (clock - q[3] > 14) beaten.splice(i, 1); else if (Math.abs(q[0] - x) + Math.abs(q[1] - z) < 3) b = q; } if (!b) beaten.push(b = [x, z, 0, clock]); b[2]++; b[3] = clock; const stage = clamp(o.stage ?? (b[2] < 4 ? 0 : b[2] < 9 ? 1 : 2), 0, 2); cue('doorBang', x, y, z, { which: stage, gain: .72 + .14 * stage, rate: R(.93, 1.06) }); },
      doorBreak(x, y, z) { cue('doorBreak', x, y, z); hush(.5, 2); },
      pop(x, y, z) { cue('pop', x, y, z); cueAt(.12, 'sizzle', x, y, z); hush(.6, 3.5); scanT = 1; },
      tread(x, y, z, o) { cue('tread', x, y, z, { gain: o.gain }); cueAt(R(.3, .42), 'chain', x, .1, z, { rate: R(.9, 1.05) }); },
      // The lever, and the quarter comes to life round it: lamp by lamp, away into the streets.
      power(x, y, z) { cue('lever', x, y, z); cueAt(.42, 'relay', x, 2, z, { rate: .8 }); awaken(x, z, 10); },
      blackout() { for (let i = 0; i < 4; i++) { const a = R(0, TAU), r = 9 + i * 13; cueAt([0, .24, .55, 1.02][i], 'relay', me.x + Math.sin(a) * r, 2.5, me.z + Math.cos(a) * r, { rate: 1 - i * .07, gain: 1 - i * .12, roof: me.under ? undefined : 0 }); } const s = sound3('sag', 5, me.x, 3, me.z - 4, { gain: .5, ref: 8, roll: .5, top: 3000, send: .4, free: true }); hush(.8, 4); scanT = 1; return !!s || true; },
      siren(x, y, z, o) { wail.left = Math.max(wail.left, o.seconds > 0 ? o.seconds : 17); if (sirens[0].w < .1) wail.t = 0; },
      // Four fuses go home, and the mast draws breath.
      radio(x, y, z) { for (let i = 0; i < 4; i++) cueAt(i * .3, 'set', x, 1.4, z, { rate: .94 + i * .05 }); cueAt(1.3, 'carrier', x, 3, z); },
      groan(x, y, z, o, nowhere) { groan(clamp((o.power ?? 1) * (o.gain ?? 1), 0, 1.5) * 1.5, nowhere ? undefined : x, z); },
      doors: (x, y, z, o) => doors(o.near ?? dice() < .55), train() { if (train.t <= 0) { train.t = 34; train.side = dice() < .5 ? 1 : -1; } }
    };
    const cueAt = (t, ...what) => t > .01 ? later(t, ...what) : cue(...what);
    for (const k of ['doorOpen', 'doorShut', 'locked', 'pick', 'fuse', 'set', 'key', 'paper', 'hatch', 'flare', 'bell', 'swing', 'cleave', 'strain', 'drip', 'far', 'relay', 'wake']) EVENTS[k] = (x, y, z, o) => { cue(k, x, y, z, o); };
    EVENTS.reveal = (x, y, z) => { cue('reveal', x, y, z); hush(1, 5); };
    function play(name, x, y, z, opts) { if (!Object.prototype.hasOwnProperty.call(EVENTS, name) || ended || !g || !complete) return false; const ok = v => v === undefined || v === null || Number.isFinite(v); if (!ok(x) || !ok(y) || !ok(z)) return false; const nowhere = x === undefined || x === null || z === undefined || z === null; EVENTS[name](nowhere ? me.x : x, y ?? undefined, nowhere ? me.z : z, opts || NO, nowhere); return true; }
    const NO = Object.freeze({}); let steppedX = 0, steppedZ = 0;
    // (asked at a shot, too: only who has moved has stepped)
    function step(x, z) { if (!g || !world || me.under && me.wet < .5) return; if (Math.abs(x - steppedX) + Math.abs(z - steppedZ) < .5) return; steppedX = x; steppedZ = z; const deep = isUnder(z) ? 0 : P.waterAt(x, z), w = deep > .06 ? Math.min(1, .5 + deep) : roofAt(x, z) ? 0 : mask('wet', x, z); if (w < .34) return; sound3('splash', 2, x, .05, z, { gain: .05 + .3 * ((w - .34) / .66) ** 1.5, ref: 2.4, roll: 1, top: 3500 + 7000 * w, send: .12, rate: R(.88, 1.12), roof: me.roof }); }

    /* ---------------------------------------------------------------- on and off */
    // Everything sinks in a tenth of a second and is taken apart; the next update() begins anew.
    function stop() {
      if (!g) return; const old = g, n = old.ac.currentTime; g = null; old.closing = true; coming.length = 0; for (const k in stay) stay[k] = null; water.s = null; water.v = 0; call.e = null; train.t = 0; for (const q of sirens) q.s = null; hushed.k = hushed.t = hushed.now = 0;
      old.out.gain.cancelScheduledValues(n); old.out.gain.setTargetAtTime(0, n, .025); let any = false; for (const s of [...old.beds, ...old.seats]) if (s.src) { any = true; try { s.src.stop(n + .16); } catch (e) { /* Over already. */ } } if (!any && old.live <= 0) gone(old);
    }
    function free() { ended = true; stop(); if (worker) worker.terminate(); worker = null; if (settle) settle(); loading = settle = null; complete = false; raw.clear(); for (const k in halls) if (!g) delete halls[k]; world = null; rung.clear(); wail.left = 0; for (const q of sirens) q.w = 0; }
    return Object.freeze({
      load, update, play, hush, step, stop, free,
      use(w) { world = w; rung.clear(); wail.left = wail.t = 0; wail.roll = false; for (const q of sirens) q.w = 0; was.dip = was.roll = 0; beaten.length = 0; stop(); },
      setQuality(q) { if (!SEATS[q] || q === quality) return; quality = q; stop(); },
      get stats() { let n = 0; const playing = []; if (g) for (const s of [...g.beds, ...g.seats]) if (s.src) { n++; playing.push(s.voice); } return { ready: complete, voices: raw.size, built: !!g, sounding: n, most: SEATS[quality], nodes: g ? g.nodes.length + n : 0, hush: hushed.now, siren: sirens[0].w, coming: coming.length, playing, frames, ms: frames ? spent / frames : 0, worst, under: me.under, roof: me.roof !== 0, wet: me.wet, fold: me.fold, land: me.land, bytes: [...raw.values()].reduce((s, l) => s + l.reduce((t, v) => t + 4 * (v.buffer ? v.buffer.length : v.ch.length * v.ch[0].length), 0), 0) }; }
    });
  }

  /* ================================================================ what is underfoot */
  // One of the ground's masks at a place, 0..1; 0 where the block has not been painted yet (nothing is made for the asking).
  function masked(world, name, x, z) {
    const B = P.BLOCK, bx = Math.floor(x / B), bz = Math.floor(z / B); if (!world || !world.has(bx, bz)) return 0; const b = world.block(bx, bz), m = b.masks, c = P.CHANNELS[name]; if (!m) return 0;
    return (c < 4 ? m.a : m.b)[((Math.floor(z - b.z0) & 127) * B + (Math.floor(x - b.x0) & 127)) * 4 + (c & 3)] / 255;
  }
  // Streets, setts, flags and vaults ring alike ('concrete'); grass, mud and gravel swallow a step; a house has its boards behind and
  // a carpet in the front room. In standing water the ground is only a dull knock below the splash.
  function footing(world, x, z) {
    if (isUnder(z) || !world) return 'concrete'; if (P.waterAt(x, z) > .12) return 'grass'; const b = world.has(Math.floor(x / P.BLOCK), Math.floor(z / P.BLOCK)) && world.at(x, z); if (!b) return 'concrete'; const r = b.roofs;
    for (let i = 0; i < r.length; i += 7) { const dx = x - r[i], dz = z - r[i + 1], u = dx * r[i + 4] - dz * r[i + 5], v = dx * r[i + 5] + dz * r[i + 4]; if (Math.abs(u) < r[i + 2] && Math.abs(v) < r[i + 3]) return r[i + 2] > 9 || r[i + 3] > 9 ? 'concrete' : v > .4 && P.hash(Math.round(r[i]), Math.round(r[i + 1]), 78, world.seed) < .6 ? 'carpet' : 'wood'; }
    const hard = Math.max(masked(world, 'asphalt', x, z), masked(world, 'cobble', x, z), masked(world, 'pave', x, z), masked(world, 'yard', x, z)), soft = Math.max(masked(world, 'grass', x, z), masked(world, 'mud', x, z), masked(world, 'gravel', x, z)); return soft > .4 && soft > hard ? 'grass' : 'concrete';
  }

  P.sound = Object.assign(sound, { workshop, KINDS, CUES, SEATS, EVENTS: Object.freeze(['siren', 'knock', 'pop', 'doorOpen', 'doorShut', 'doorBang', 'doorBreak', 'locked', 'tread', 'cleave', 'swing', 'reveal', 'power', 'blackout', 'paper', 'key', 'pick', 'fuse', 'set', 'radio', 'flare', 'hatch', 'groan', 'bell', 'doors', 'train', 'far', 'relay', 'wake', 'strain', 'drip']) });
  P.footing = footing;
  return P;
});
