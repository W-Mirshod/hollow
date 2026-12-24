// The Hollow: the sound of the country of The Hollow Heart. The Heart itself, felt through the ground everywhere in it; the
// cave (drops, the vault's groans, a draught that takes the colour of each land); four bells and the arteries that die of
// them; the machines, the burst, the collapse, the daylight.
//
// How it stays cheap: every voice is worked out once as plain numbers, in a worker (this same file, started as
// 'sound.js#baker'), so the game never waits for it and nothing is downloaded. Playing one is a buffer, a filter, a gain and
// a pan. What sounds all the time is about twenty nodes and one reverb; the beds of a land are there only while it is near.
//
// HollowAbyss.sound(audio, { random, lite, calm }) -> { load, start, stop, free, update, once, set, snapshot }
//   audio      what the levels get from the game: () => ({ ac, out, ... }) or null while there is no audio yet; or that object
//   lite       true: a shorter reverb and fewer voices at once. calm: () => true keeps the whispers away
//   load()     works the voices out (some seconds, beside the game; a promise). Call it while the level loads.
//   start()    may be left out: update() starts it. stop() fades and frees every node; the next update() starts it again
//              (so a pause is a stop). free() also lets go of the voices: call it when the level is left.
//   update(s)  every frame, s an object the caller keeps:
//     x, z, yaw   the survivor (yaw 0 looks north)
//     land        the land underfoot, when the caller knows it; else the map is asked
//     beat        the Heart's own count of beats: the first stroke falls when it passes a whole number (a phase 0..1 that wraps
//                 does as well). Left out, `rate` keeps the time.
//     rate        beats a minute; 0: there is no Heart any more
//     stage       'towers', 'ritual', 'rupture' or 'escape' (the vault has cracked: daylight, and `front` counts)
//     rung        [4]: which bells have rung: the Heart stumbles more with each, and that artery is still
//     inside      1 shut in the Narthex, 0 in the open: follow the door's opening down
//     front       z of the line behind which the vault has come down, moving north; null when nothing falls
//     lamps       how many flames burn within some twelve metres
//   once       i counts in the order of map.js BELFRIES; a place left out is the one the map has for it
//     bell(i, answer = true)     heard over the whole country; its artery groans 2.8 s later, or call artery(i) as it goes dark
//     pawl(x, z), run(x, z)      a tooth of a winch; the chain running out until the bell stands
//     clang(x, z, k)             iron on iron: a winch wound tight, a bell set down
//     sluice(x, z, seconds = 16) the gate, the lake going out, the last of it
//     key(), locked(), door()    at the Narthex
//     chime(i, x, z), wrong(x, z)
//     vent(x, z)                 hisses for .9 s, then roars for 1.4, as the level's vents do: call it as the warning begins
//     altar(i), gutter(i)        an altar catches; one goes out
//     burst()                    the tear (2.5 s, as the Heart takes to open), 2.8 s of nothing, then rain. No Heart is heard until stage is 'towers' again
//     split(x, z, k), fall(x, z, k)   the vault cracks (the run does it by itself, left and right of the front); stone comes down
//   set        winch(i, speed, x, z): the pawls of a winch while somebody turns it; speed 0 stops them
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  function numbers(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ================================================================ the voices, worked out as numbers */
  // A bench holds one sound in the making. at, seconds, t60 (the time a ring takes to die) in seconds, u runs 0..1 over a layer.
  function bench(rate, seconds, seed) {
    const n = Math.round(rate * seconds), out = new Float32Array(n), rnd = numbers(seed), R = (a, b) => a + rnd() * (b - a);
    const from = at => Math.max(0, Math.round(at * rate)), get = (v, u) => typeof v === 'function' ? v(u) : v;
    const self = {
      out, rate, R, rnd,
      // A struck or blown tone that dies away. bend: where its pitch ends, as a share of hz, after `over` seconds; wob: how far
      // it wavers, at `slow` a second.
      ring(at, hz, amp, t60, { attack = .0015, bend = 1, over = t60, wob = 0, slow = .7, phase = R(0, TAU) } = {}) {
        const i0 = from(at), end = Math.min(n, i0 + Math.round((t60 * 1.15 + attack) * rate)), k = Math.exp(-6.91 / (t60 * rate)), a = Math.max(1, attack * rate);
        const g = Math.pow(bend, 1 / (over * rate)), stop = over * rate; let w = TAU * hz / rate, e = amp, ph = phase, sw = R(0, TAU); const dw = TAU * slow / rate;
        for (let i = i0; i < end; i++) {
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
      // Things that happen by chance, `often` a second (a number or a function of u): each calls what(time, u).
      many(at, seconds, often, what) {
        for (let t = 0; ;) { const u = t / seconds; t += -Math.log(1 - rnd() * .9999) / Math.max(.05, get(often, clamp(u, 0, 1))); if (t >= seconds) return; what(at + t, t / seconds); }
      },
      // Something dragged that sticks and slips: pulses, `often` a second and never even, that ring the body they are in.
      // body: [hz, loudness, t60] each.
      slip(at, seconds, often, amp, body, { uneven = .3, soft = 2 } = {}) {
        const i0 = from(at), len = Math.min(n - i0, Math.round(seconds * rate)), push = new Float32Array(len);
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
          const r = Math.exp(-6.91 / (t60 * rate)), w = TAU * hz / rate, b1 = 2 * r * Math.cos(w), b2 = -r * r, g = loud * Math.sin(w); let y1 = 0, y2 = 0;
          const tail = Math.min(n, i0 + push.length + Math.round(t60 * rate));
          for (let i = i0; i < tail; i++) { const j = i - i0, y = (j < push.length ? push[j] : 0) * g + b1 * y1 + b2 * y2; y2 = y1; y1 = y; out[i] += y; }
        }
      },
      // A knock: all the notes of a body at once, with the scrape of the blow.
      knock(at, amp, body, scrape = .3, bright = 2400) {
        for (const [hz, loud, t60] of body) if (hz < rate * .45) self.ring(at, hz, amp * loud, t60, { attack: .0008, phase: 0 });
        if (scrape) self.hiss(at, .018, u => amp * scrape * (1 - u) * (1 - u), bright, .8);
      },
      // A bubble closing: its note climbs as the water shuts over it.
      bubble(at, hz, amp, t60 = .012 + 26 / hz, climb = 1.5) { self.ring(at, hz, amp, t60, { attack: Math.min(.006, 1.2 / hz), bend: climb, over: t60, phase: 0 }); },
      // Over all of it.
      low(hz) { const k = 1 - Math.exp(-TAU * hz / rate); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (out[i] - a) * k; b += (a - b) * k; out[i] = b; } },
      high(hz) { const k = 1 - Math.exp(-TAU * hz / rate); let a = 0; for (let i = 0; i < n; i++) { a += (out[i] - a) * k; out[i] -= a; } },
      drive(k) { let top = 1e-6; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / top * k); },
      // Its loudness (the loudest moment is 1), and ends that do not click.
      done(fall = .02, rise = .0004) {
        let mean = 0; for (const v of out) mean += v / n; let top = 1e-6; const a = Math.max(1, rise * rate), b = Math.max(1, fall * rate);
        for (let i = 0; i < n; i++) { out[i] = (out[i] - mean) * Math.min(1, i / a) * Math.min(1, (n - 1 - i) / b); top = Math.max(top, Math.abs(out[i])); }
        for (let i = 0; i < n; i++) out[i] /= top; return out;
      },
      // Made to go round for ever: its end is laid over its beginning (a tone's straight, a noise's round, or it swells there).
      // All loops are equally loud.
      loop(over = 1, tone = false) {
        const m = Math.round(over * rate), l = n - m, ring = out.slice(0, l); let sum = 0;
        for (let i = 0; i < m; i++) { const k = i / m * Math.PI / 2; ring[i] = tone ? lerp(out[l + i], out[i], i / m) : out[i] * Math.sin(k) + out[l + i] * Math.cos(k); }
        for (const v of ring) sum += v * v; const k = .2 / Math.sqrt(sum / l + 1e-12); for (let i = 0; i < l; i++) ring[i] = clamp(ring[i] * k, -1, 1); return ring;
      }
    };
    return self;
  }
  // Pink noise: as much in every octave, which is what moving air is made of.
  function pink(b, amp = 1) {
    let a = 0, c = 0, d = 0; for (let i = 0; i < b.out.length; i++) { const w = b.rnd() * 2 - 1; a = .99765 * a + w * .099046; c = .963 * c + w * .2965164; d = .57 * d + w * 1.0526913; b.out[i] += (a + c + d + w * .1848) * .2 * amp; }
  }
  const hump = u => Math.sin(Math.PI * clamp(u, 0, 1)), dies = k => u => Math.exp(-u * k) * (1 - u);
  // A line through [u, value] points.
  const line = (...p) => u => { for (let i = 1; i < p.length; i++) if (u <= p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return lerp(x, y, (u - a) / (b - a || 1)); } return p[p.length - 1][1]; };
  const spread = (body, by, R) => body.map(([hz, loud, t60]) => [hz * by * R(.97, 1.03), loud * R(.7, 1.2), t60]);

  const IRON = [[310, .8, .16], [742, 1, .13], [1330, .7, .09], [2260, .5, .06], [3920, .25, .035]];
  const PLATE = [[94, 1, 1.5], [176, .8, 1.2], [263, .6, .95], [431, .5, .7], [702, .35, .5], [1190, .22, .3], [1870, .12, .16]];
  const LEAF = [[63, 1, .5], [97, .95, .42], [142, .8, .36], [205, .65, .3], [287, .5, .24], [398, .4, .2], [561, .3, .15], [792, .2, .1], [1240, .1, .06]];
  const ROCK = [[47, 1, .55], [71, .9, .45], [113, .7, .35], [167, .45, .28], [239, .25, .2], [371, .12, .12]];
  const WOOD = [[188, 1, .06], [334, .8, .05], [612, .6, .035], [1080, .35, .025], [1900, .2, .015]];
  const LINK = [[1, 1, 1.5], [2.71, .5, .8], [5.18, .25, .4], [8.1, .1, .2]];
  // A bell from its partials: [times the note, loudness, t60]; each is really two, a hair apart, which is why bells throb.
  function bell(b, note, partials, split, more) {
    for (const [r, loud, t60] of partials) { const hz = note * r; b.ring(0, hz, loud * .6, t60, { phase: 0, ...more }); b.ring(0, hz + split * b.R(.5, 1.4), loud * .4, t60 * .9, { phase: 0, ...more }); }
  }

  // name: [how many different ones, samples a second, seconds, how it is made]. The first are needed first.
  const VOICES = {
    // The Heart close by: a muscle as high as a church closing, and its doors, wet.
    lub: [1, 24000, 1.2, b => {
      b.ring(0, 64, 1, .5, { attack: .02, bend: .56, over: .34, phase: 0 }); b.ring(.006, 42, .85, .75, { attack: .035, bend: .8, phase: 0 }); b.ring(.004, 124, .42, .26, { attack: .014, bend: .66, over: .2, phase: 0 });
      b.hiss(0, .4, dies(5), u => 120 - 50 * u, 1.1); b.hiss(.012, .12, u => .6 * hump(u ** .5), u => 520 - 240 * u, 2.6); b.hiss(.05, .16, u => .3 * hump(u), u => 980 - 620 * u, 3.5); b.hiss(.14, .85, u => .16 * hump(u ** .7), u => 230 - 130 * u, .9);
      for (let i = 0; i < 5; i++) b.bubble(b.R(.02, .24), b.R(260, 720), b.R(.05, .14)); b.high(26); b.drive(1.5); return b.done(.2, .002);
    }],
    dub: [1, 24000, .95, b => {
      b.ring(0, 82, 1, .34, { attack: .012, bend: .6, over: .22, phase: 0 }); b.ring(.004, 50, .7, .55, { attack: .022, bend: .8, phase: 0 }); b.ring(0, 158, .4, .17, { attack: .008, bend: .7, over: .14, phase: 0 });
      b.hiss(0, .26, dies(6), u => 150 - 60 * u, 1.2); b.hiss(.004, .07, u => .7 * hump(u ** .4), u => 760 - 340 * u, 2.4); b.hiss(.06, .7, u => .13 * hump(u ** .6), u => 260 - 160 * u, .9);
      for (let i = 0; i < 4; i++) b.bubble(b.R(.02, .18), b.R(340, 900), b.R(.05, .12)); b.high(26); b.drive(1.4); return b.done(.2, .002);
    }],
    // The same beat come through a kilometre of rock.
    thud: [1, 8000, 2.4, b => {
      b.ring(0, 52, 1, 1.05, { attack: .045, bend: .66, over: .7, phase: 0 }); b.ring(.01, 78, .5, .5, { attack: .04, bend: .7, over: .4, phase: 0 }); b.ring(.02, 108, .4, .4, { attack: .035, bend: .8, phase: 0 }); b.ring(.02, 163, .16, .26, { attack: .03, bend: .8, phase: 0 });
      b.hiss(.05, 2.2, u => .28 * hump(u ** .35) * (1 - u), u => 74 - 26 * u, 1.4); b.drive(1.25); return b.done(.4, .004);
    }],
    // The pulse going by in an artery.
    surge: [1, 8000, 1.5, b => { b.hiss(0, 1.45, u => hump(u ** .55) ** 2, u => 210 - 130 * u, 1); b.ring(.12, 58, .7, .8, { attack: .16, bend: .7, phase: 0 }); b.hiss(.1, .9, u => .3 * hump(u), 420, 1.5); return b.done(.2, .02); }],
    wind: [1, 24000, 13, b => { pink(b); b.high(40); return b.loop(1.5); }],
    // Two leaves of bronze seven metres high on pins that have rusted for a thousand years: they stick, cry out, let go.
    door: [1, 24000, 9, b => {
      const often = line([0, 34], [.09, 71], [.19, 52], [.3, 96], [.4, 61], [.52, 118], [.66, 74], [.78, 104], [.92, 42], [1, 22]), loud = line([0, 0], [.03, .9], [.13, .3], [.17, .1], [.25, 1], [.36, .5], [.41, .12], [.5, .9], [.63, .5], [.68, .15], [.76, 1], [.9, .4], [1, 0]);
      b.knock(.05, .5, PLATE, .3, 1500); b.slip(.35, 7, often, u => 2.4 * loud(u), spread(LEAF, 1, b.R), { uneven: .07, soft: .7 }); b.slip(1.1, 5.9, u => often(u * .9) * .665, u => 1.6 * loud(Math.min(1, u + .12)), spread(LEAF, .86, b.R), { uneven: .1, soft: .8 });
      b.slip(.35, 7, 11, u => .8 * loud(u), LEAF, { uneven: .6, soft: 3 }); b.hiss(.3, 7.4, u => .05 * hump(u), 260, .7); b.hiss(.4, 6.5, u => .05 * loud(u), u => 900 + 500 * hump(u), 1.6);
      b.ring(7.4, 62, 1.6, 1.4, { attack: .012, bend: .66, over: .7 }); b.knock(7.4, .9, PLATE, .3, 700); b.hiss(7.4, 1.4, u => .8 * dies(4)(u), 130, .8); b.high(32); b.drive(1.4); return b.done(.3);
    }],
    clang: [2, 24000, 2, b => { b.knock(0, 1, spread(PLATE, b.R(.95, 1.12), b.R), .5, 1700); b.knock(b.R(.07, .12), .4, spread(IRON, .8, b.R), .3, 2200); b.ring(0, 68, .9, .5, { attack: .004, bend: .6, over: .3 }); return b.done(.3); }],
    pawl: [3, 32000, .42, b => { b.knock(0, .35, spread(IRON, 1.3, b.R), .4, 3600); b.knock(b.R(.028, .04), 1, spread(IRON, 1, b.R), .5, 2600); b.ring(.03, 118, .9, .12, { bend: .6, phase: 0 }); return b.done(.08); }],

    /* ---- the cave */
    // Water into water: the tick of the fall, then one bubble or two.
    drop: [6, 32000, .32, b => { const hz = b.R(780, 2300), at = b.R(.008, .02); b.hiss(0, .006, dies(3), 5200, .8); b.bubble(at, hz, 1, b.R(.05, .11), b.R(1.12, 1.5)); if (b.rnd() < .7) b.bubble(at + b.R(.035, .09), hz * b.R(1.2, 1.9), b.R(.2, .5), b.R(.03, .06), 1.4); return b.done(.04); }],
    // Rock that has carried a vault for a thousand years. The first grinds, the second is one long pull, the third settles.
    groan: [3, 12000, 8.5, (b, i) => {
      const body = spread(ROCK, [1, 1.12, .84][i], b.R);
      if (i === 0) b.slip(.2, 7.4, line([0, 9], [.3, 17], [.55, 12], [.8, 21], [1, 6]), u => hump(u) * (.5 + .5 * Math.sin(u * 19) ** 2), body, { uneven: .4, soft: 6 });
      if (i === 1) { b.slip(.2, 7, line([0, 31], [.35, 47], [.6, 39], [1, 23]), u => hump(u) ** 1.4, body, { uneven: .1, soft: 7 }); b.slip(1.4, 5.2, line([0, 46], [.5, 58], [1, 35]), u => .5 * hump(u) ** 2, body, { uneven: .14, soft: 7 }); }
      if (i === 2) { for (const [at, loud] of [[.1, .7], [1.9, .35], [2.6, 1], [4.7, .45]]) { b.ring(at, b.R(44, 60), loud, 1.8, { attack: .03, bend: .72, over: .9 }); b.slip(at, 1.3, u => 26 - 18 * u, u => .8 * loud * (1 - u), body, { uneven: .45, soft: 5 }); } }
      b.hiss(0, 8.4, u => .1 * hump(u), 85, .8); b.low(560); b.high(34); return b.done(.8, .05);
    }],
    // Nothing here says a word: air drawn slowly through a long dry throat, and the clicks of a mouth.
    whisper: [5, 24000, 2.7, b => {
      const swells = 3 + b.R(0, 3) | 0; let t = b.R(.02, .1);
      for (let i = 0; i < swells && t < 2.1; i++) { const l = b.R(.35, .8), hz = b.R(330, 620), to = hz * b.R(.7, 1.25), k = b.R(.5, 1); b.hiss(t, l, u => k * hump(u ** .7) ** 1.5, u => lerp(hz, to, u), 3); b.hiss(t, l, u => .5 * k * hump(u ** .8) ** 1.5, u => lerp(hz, to, u) * 2.55, 4); b.hiss(t, l, u => .16 * k * hump(u) ** 2, 2700, 1.6); t += l * b.R(.75, 1.15); }
      for (let i = 0; i < 3; i++) b.knock(b.R(.05, 2.4), b.R(.12, .4), [[b.R(1500, 2600), 1, .012], [b.R(3000, 4600), .5, .006]], .4, 3800); return b.done(.15, .02);
    }],
    // A closed mouth, a grown man's and lower, behind silk.
    murmur: [2, 12000, 3.2, b => { b.slip(.1, 2.8, u => 76 - 14 * u + 3 * Math.sin(u * 23), u => hump(u) * (.25 + .75 * Math.sin(u * Math.PI * 4.5) ** 2), [[118, 1, .03], [255, .7, .022], [540, .16, .014]], { uneven: .05, soft: 6 }); b.hiss(0, 3, u => .1 * hump(u), 420, 1.4); b.low(620); return b.done(.3, .05); }],
    tick: [6, 32000, .14, b => { const k = b.R(.8, 1.5); for (let i = 0, t = 0; i < 1 + b.rnd() * 3; i++, t += b.R(.018, .05)) b.knock(t, b.R(.4, 1), [[2150 * k, 1, .016], [3700 * k, .7, .01], [6100 * k, .35, .006]], .5, 5200); return b.done(.03); }],
    rustle: [3, 24000, 1.3, b => { b.many(.02, 1.15, u => 30 + 190 * hump(u), (t, u) => b.hiss(t, b.R(.006, .03), v => b.R(.2, 1) * hump(u) * hump(v), b.R(2300, 6400), 1.4)); b.hiss(0, 1.25, u => .12 * hump(u) ** 2, u => 3000 + 900 * Math.sin(u * 7), .9); return b.done(.1, .01); }],
    bubble: [6, 16000, .8, b => { for (let i = 0, t = .01; i < 1 + b.rnd() * 4 && t < .5; i++, t += b.R(.05, .16)) { const hz = b.R(95, 330); b.bubble(t, hz, b.R(.4, 1), b.R(.1, .2), b.R(1.5, 2.3)); b.hiss(t + .06, .03, u => .12 * hump(u), hz * 3.2, 1.6); } b.low(1500); return b.done(.1, .003); }],
    lap: [3, 16000, 2.8, b => { const m = b.R(.3, .45); b.hiss(0, 2.7, u => hump(u / m) * (u < m) + .6 * hump((u - m) / (1 - m)) * (u > m), u => 420 + 330 * hump(u * 1.6), .8); b.many(.2, 2, 7, t => b.bubble(t, b.R(260, 820), b.R(.08, .4))); b.low(1700); return b.done(.3, .05); }],
    creak: [3, 32000, 2.2, (b, i) => { const s = 1.9 - i * .3, k = b.R(.85, 1.2); b.slip(.02, s, line([0, 48 * k], [.3, 120 * k], [.5, 84 * k], [.8, 168 * k], [1, 55 * k]), u => hump(u ** .8) * (.45 + .55 * Math.sin(u * 9 + i) ** 2), spread([[412, 1, .06], [874, .9, .07], [1490, .7, .05], [2380, .4, .04], [3760, .18, .025]], k, b.R), { uneven: .16, soft: .8 }); return b.done(.2, .01); }],
    link: [4, 32000, 2.3, b => { for (let i = 0, t = 0; i < 2 + b.rnd() * 4 && t < .9; i++, t += b.R(.06, .3)) { const hz = b.R(560, 1650); b.knock(t, b.R(.35, 1), LINK.map(([r, l, s]) => [hz * r, l, s * 900 / hz]), .25, 4200); } return b.done(.3); }],
    crack: [4, 32000, 1.3, b => { const k = b.R(.75, 1.25); b.knock(0, 1, spread(WOOD, k, b.R), 1, 2600); b.many(.004, b.R(.2, .5), u => 95 * (1 - u) + 8, (t, u) => b.knock(t, b.R(.1, .7) * (1 - u), spread(WOOD, k * b.R(.8, 1.5), b.R), .8, 3000)); b.ring(0, 128 * k, .7, .16, { bend: .6 }); b.many(.4, .7, 9, t => b.knock(t, b.R(.02, .12), spread(WOOD, k * 1.6, b.R), .6, 3200)); return b.done(.1); }],
    strain: [2, 24000, 2.6, (b, i) => { b.slip(.02, 2.3, line([0, 13], [.4, 34 + 14 * i], [.7, 22], [1, 48]), u => hump(u) * (.5 + .5 * Math.sin(u * 11 + 2 * i) ** 2), spread(WOOD.map(([h, l, t]) => [h, l, t * 1.6]), 1 - .2 * i, b.R), { uneven: .3, soft: 1.6 }); return b.done(.2, .01); }],
    rattle: [3, 32000, 1, b => { b.many(0, .8, u => 26 * (1 - u) + 4, (t, u) => { const k = b.R(.7, 1.6); b.knock(t, b.R(.15, 1) * (1 - u * .7), [[940 * k, 1, .02], [1720 * k, .7, .014], [2950 * k, .4, .009]], .3, 3400); }); return b.done(.1); }],
    // Something that has not hatched, breathing: no throat in it, only a great wet bag of air.
    breath: [2, 12000, 6.8, (b, i) => {
      const k = 1 - .16 * i, flap = u => .72 + .28 * Math.sin(u * TAU * 21) * Math.sin(u * 5);
      b.hiss(.05, 2.6, u => hump(u ** 1.3) ** 1.3 * flap(u), u => (118 + 40 * u) * k, 1.3); b.hiss(.1, 2.5, u => .5 * hump(u ** 1.3) ** 1.5 * flap(u), u => (300 + 90 * u) * k, 1.5); b.hiss(3, 3.6, u => 1.1 * hump(u ** .55) ** 1.4 * flap(u), u => (132 - 50 * u) * k, 1.1); b.hiss(3, 3.4, u => .4 * hump(u ** .5) ** 1.6, u => (330 - 120 * u) * k, 1.3);
      b.many(3.2, 2.6, 5, t => b.bubble(t, b.R(110, 280), b.R(.05, .22))); b.low(900); return b.done(.5, .08);
    }],
    slide: [3, 24000, 1.9, b => { const hz = b.R(320, 520); b.hiss(0, 1.8, u => hump(u ** .8) * (.55 + .45 * Math.sin(u * 23) ** 2), u => hz * (1 + .6 * Math.sin(u * 5)), 1.3); b.many(.05, 1.6, u => 34 * hump(u), t => b.bubble(t, b.R(150, 620), b.R(.1, .6), b.R(.015, .05), b.R(1.3, 2))); b.low(1900); return b.done(.2, .02); }],
    // One pipe of the canyons, blown from beside it: a stopped tone with its breath. The others are this one, faster or slower.
    pipe: [1, 24000, 7.2, b => {
      const v = [1, .16, .34, .05, .13, .02, .05]; for (let h = 0; h < v.length; h++) { let ph = b.R(0, TAU), w = 0; for (let i = 0; i < b.out.length; i++) { w += (b.rnd() - .5 - w) * .0006; b.out[i] += Math.sin(ph) * v[h] * (1 + w * 9); ph += TAU * 110 * (h + 1) / b.rate * (1 + w * .05); } }
      b.hiss(0, 7.2, .3, 118, 4); b.hiss(0, 7.2, .16, 335, 5); b.hiss(0, 7.2, .06, 900, .8); return b.loop(1.2, true);
    }],
    // A thousand small flames that a draught leans on.
    flame: [1, 24000, 9, b => {
      let k = 0, to = 0, left = 0, g = .4; const lean = new Float32Array(b.out.length); for (let i = 0; i < lean.length; i++) { if (--left < 0) { left = b.rate * b.R(.03, .13); to = b.rnd() ** 2.2; } k += (to - k) * .0022; g += (b.rnd() - .5) * .004; g = clamp(g, .25, .8); lean[i] = .25 + k * g * 2; }
      pink(b, 1.3); b.high(170); b.low(760); for (let i = 0; i < lean.length; i++) b.out[i] *= lean[i]; b.many(0, 9, 3.5, t => b.knock(t, b.R(.01, .06), [[b.R(2200, 5200), 1, .004]], .8, 4300)); return b.loop(1);
    }],

    /* ---- four bells, no two of one founder */
    // Ash: iron, cracked. The crack slaps shut with every swing of its wall.
    bell0: [1, 24000, 9, b => {
      bell(b, 139, [[.51, .32, 9], [1, 1, 8], [1.041, .75, 7.4], [1.19, .75, 6.4], [1.31, .5, 5.2], [1.52, .35, 4], [2.05, .8, 4.6], [2.17, .62, 4], [2.74, .5, 2.9], [3.39, .42, 2.3], [4.22, .32, 1.7], [5.47, .24, 1.2], [6.8, .18, .8], [9.1, .12, .5]], .9);
      let ph = 0, a = 0, s = 0; for (let i = 0; i < b.out.length; i++) { ph += TAU * 139 / b.rate; if (ph > TAU) { ph -= TAU; a = 2.1 * Math.exp(-i / b.rate * 1.1); } a *= .982; s += (b.rnd() * 2 - 1 - s) * .4; b.out[i] += s * a; }
      b.hiss(0, .05, u => .7 * dies(3)(u), 2300, .7); b.ring(0, 92, .8, .2, { bend: .6 }); return b.done(1.6);
    }],
    // Chains: bronze, the great one: a hum below hearing's floor, the minor third every church bell has.
    bell1: [1, 12000, 18, b => { bell(b, 73.4, [[.5, .3, 34], [1, .9, 28], [1.189, .85, 22], [1.5, .36, 13], [2, 1, 17], [2.52, .5, 9], [3.01, .46, 7.5], [4.18, .42, 5.4], [5.44, .32, 3.8], [6.81, .22, 2.6], [8.24, .15, 1.8], [11.3, .09, 1.1]], .22, { attack: .003 }); b.hiss(0, .07, u => .5 * dies(3)(u), 900, .7); b.ring(0, 58, .5, .35, { bend: .7 }); return b.done(5); }],
    // Drowned: it has lain in blood so long that no two of its notes agree; they sink, and waver as through water.
    bell2: [1, 12000, 14, b => { bell(b, 101, [[.52, .45, 22], [.97, 1, 19], [1.11, .8, 17], [1.27, .6, 13], [1.63, .35, 9], [2.19, .55, 9], [2.62, .32, 6], [3.6, .22, 3.6], [4.9, .12, 2.2]], .6, { attack: .045, bend: .93, over: 10, wob: .006, slow: .8 }); b.many(.1, 2.6, u => 16 * (1 - u), t => b.bubble(t, b.R(130, 420), b.R(.05, .2))); b.low(1300); return b.done(4, .01); }],
    // Whispers: glass, blown thin.
    bell3: [1, 24000, 11, b => { bell(b, 466.2, [[.5, .34, 15], [1, .6, 17], [2.32, .85, 14], [2.36, .5, 13], [4.25, .42, 7.5], [6.63, .24, 4], [9.38, .11, 2]], .7, { attack: .004 }); b.hiss(0, .02, u => .3 * (1 - u), 6800, .8); return b.done(3); }],
    // An artery as thick as a house, let go: the pressure falls, the walls come together and tremble, and it lies down.
    artery: [1, 12000, 10.5, b => {
      const n = b.out.length, S = b.rate;
      for (const [at, hz, amp] of [[.1, 128, 1], [.75, 91, .8], [1.5, 171, .35]]) { let ph = 0, l1 = 0, l2 = 0; for (let i = Math.round(at * S); i < n; i++) { const u = (i / S - at) / (10 - at); if (u >= 1) break; const f = hz * Math.pow(.24, u ** .8) * (1 + .03 * Math.sin(u * 31) * u + .012 * Math.sin(u * 83)); ph = (ph + f / S) % 1; const k = 1 - Math.exp(-TAU * (620 * Math.pow(.17, u)) / S), saw = (1 - 2 * ph) * .7 + Math.sin(ph * TAU) * .5; l1 += (saw - l1) * k; l2 += (l1 - l2) * k; b.out[i] += l2 * amp * ease(0, .12, u) * (1 - u) ** .8 * (1 - .55 * u * (.5 + .5 * Math.sin(TAU * (11 - 6 * u) * u * 10))); } }
      b.slip(3.2, 6.4, u => 24 - 18 * u, u => .5 * hump(u), [[74, 1, .16], [118, .8, .12], [203, .5, .08], [340, .25, .05]], { uneven: .35, soft: 5 }); b.hiss(0, 5, u => .3 * hump(u ** .4) * (1 - u), u => 620 - 430 * u, .9);
      b.many(2, 7.4, u => 9 * hump(u), t => b.bubble(t, b.R(80, 300), b.R(.08, .4))); return b.done(.8, .03);
    }],

    /* ---- the machines */
    run: [1, 32000, 5.6, b => {
      for (let t = 0; t < 4.35;) { const u = t / 4.35; b.knock(t, b.R(.25, .7) * (.5 + .5 * hump(u)), spread(IRON, b.R(.75, 1.25), b.R), .45, 2700); t += 1 / (6 + 21 * hump(u ** 1.3)) * b.R(.8, 1.2); }
      b.hiss(0, 4.5, u => .22 * hump(u), 170, .8); b.knock(4.45, 1.3, PLATE, .6, 1500); b.ring(4.45, 62, 1.5, .8, { bend: .6, over: .4 }); b.knock(4.6, .4, IRON, .4); return b.done(.3);
    }],
    chime: [1, 32000, 4.2, b => { for (const [r, l, s] of [[1, 1, 3.8], [1.003, .5, 3.4], [2.756, .42, 1.7], [5.404, .2, .7], [8.93, .08, .28]]) b.ring(0, 440 * r, l, s, { attack: .0015, phase: 0 }); b.hiss(0, .012, u => .3 * (1 - u), 3600, .8); return b.done(.6); }],
    // Gas for .9 s, then the fire, for 1.4, as the vents of the level burn.
    vent: [2, 24000, 3.4, b => {
      b.hiss(0, .95, u => .6 * u ** 1.2, u => 2300 + 1900 * u, 1.3); b.hiss(0, .95, u => .2 * u, 700, .8); b.many(.1, .8, u => 26 * u, t => b.knock(t, .06, [[b.R(1700, 3900), 1, .005]], .8, 4200));
      const roar = u => Math.min(1, u * 14) * (u < .62 ? 1 : Math.exp(-(u - .62) * 10)) * (.8 + .2 * Math.sin(u * TAU * 38 + 2 * Math.sin(u * 31))); b.ring(.9, 74, 1.4, .7, { attack: .015, bend: .5, over: .4, phase: 0 }); b.hiss(.9, 2.3, u => 1.1 * roar(u), u => 330 + 160 * hump(u * 1.7), .55); b.hiss(.9, 2.3, u => .4 * roar(u), 1300, .7); b.hiss(.9, 2.3, u => .7 * roar(u), 95, 1); b.drive(1.6); return b.done(.3, .02);
    }],
    altar: [1, 24000, 3.6, b => { b.hiss(0, .4, u => .25 * u, 1500, .9); b.ring(.34, 92, 1, .5, { attack: .02, bend: .5, over: .35, phase: 0 }); b.hiss(.32, 3.1, u => ease(0, .05, u) * (.35 + .65 * Math.exp(-u * 5)) * (1 - u) * (.8 + .2 * Math.sin(u * 95 + 3 * Math.sin(u * 21))), u => 300 + 260 * Math.exp(-u * 6), .6); b.many(.4, 2.8, u => 26 * (1 - u), t => b.knock(t, b.R(.04, .3), [[b.R(900, 3800), 1, .007]], .8, 3000)); return b.done(.5, .02); }],
    puff: [1, 16000, 1.2, b => { b.hiss(0, .5, u => hump(u ** .35), u => 420 - 240 * u, .7); b.hiss(.12, 1, u => .35 * hump(u ** .5) * (1 - u), 2600, .9); return b.done(.2, .005); }],
    water: [1, 24000, 6.5, b => { pink(b, .9); b.high(60); b.low(1500); b.many(0, 6.5, 55, t => b.bubble(t, b.R(170, 900), b.R(.03, .22))); return b.loop(1); }],
    // The last of it goes down the hole.
    gurgle: [1, 24000, 5, b => { b.many(0, 3.6, u => 14 + 30 * u, (t, u) => b.bubble(t, b.R(120, 520) * (1 + .5 * u), b.R(.15, .8), b.R(.04, .1), b.R(1.4, 2.4))); b.hiss(1, 3, u => .3 * hump(u ** 2), u => 300 + 700 * u * u, 2.2); for (const [t, hz] of [[3.75, 150], [4.05, 190], [4.45, 128]]) { b.bubble(t, hz, 1, .2, 2.2); b.hiss(t + .05, .12, u => .25 * hump(u), 700, 1.5); } return b.done(.3, .03); }],

    /* ---- the end */
    // The tear: fibres going faster and faster, all of them at once, and then not one.
    tear: [1, 32000, 2.52, b => {
      const grip = u => .25 + .75 * u ** 1.5; b.many(0, 2.5, u => 16 + 300 * u ** 2.2, (t, u) => b.hiss(t, b.R(.008, .04), v => b.R(.5, 1.6) * grip(u) * hump(v ** .4), b.R(380, 1300) * (1 + 1.1 * u), 1.5)); b.hiss(1.1, 1.42, u => .9 * u * u, u => 700 + 1500 * u, .7);
      b.slip(0, 2.52, u => 18 + 95 * u * u, u => 1.1 * grip(u), [[96, .6, .09], [171, .8, .06], [312, .7, .04], [590, .5, .025], [1130, .3, .015]], { uneven: .4, soft: 1 });
      b.ring(1.6, 92, 1.5, 2.6, { attack: .5, bend: .36, over: .9, phase: 0 }); b.high(30); b.drive(2.4); return b.done(.012, .01);
    }],
    // What was in it, coming down on stone, thick.
    rain: [1, 24000, 7.5, b => { b.many(0, 7.5, 210, t => { const k = b.rnd() ** 4, hz = b.R(700, 2600); b.hiss(t, b.R(.006, .02), u => (.12 + k) * (1 - u) ** 2, hz, 1); if (k > .12) b.bubble(t + .003, b.R(180, 560), k * .8, .03, 1.3); }); b.low(3200); return b.loop(1); }],
    rumble: [1, 8000, 11, b => { b.hiss(0, 11, u => 1.1 + .3 * Math.sin(u * 47) + .2 * Math.sin(u * 131), u => 74 + 22 * Math.sin(u * 29), .7, 'low'); b.many(0, 11, 5, t => { const a = b.R(.15, 1) ** 2; b.ring(t, b.R(48, 92), a * 1.3, .5, { attack: .01, bend: .6, over: .3 }); b.slip(t, .5, 34, u => a * (1 - u), ROCK, { uneven: .5, soft: 4 }); }); b.hiss(0, 11, u => .22 + .12 * Math.sin(u * 83), 260, .8); b.high(24); return b.loop(1); }],
    // The vault cracking overhead.
    split: [4, 32000, 2.4, b => {
      const k = b.R(.8, 1.2); b.hiss(0, .05, dies(4), 3000 * k, .6); b.many(.002, .28, u => 120 * (1 - u) ** 2 + 6, (t, u) => b.hiss(t, .012, v => b.R(.2, 1) * (1 - u) * (1 - v), b.R(1000, 3600) * k, .9)); b.ring(0, 96 * k, 1, .6, { attack: .003, bend: .45, over: .4 }); b.hiss(.01, 1.8, u => .5 * dies(4)(u), u => 520 - 380 * u, .7);
      b.many(.5, 1.6, u => 22 * (1 - u), (t, u) => b.knock(t, b.R(.03, .2) * (1 - u), spread(WOOD, b.R(1.4, 2.6), b.R), .7, 2900)); return b.done(.3);
    }],
    fall: [3, 24000, 3, b => {
      b.ring(0, 72, 1.5, .9, { attack: .006, bend: .5, over: .5 }); b.hiss(0, 1.8, dies(4), u => 260 - 170 * u, .6); b.many(.01, 1.6, u => 46 * (1 - u) + 3, (t, u) => b.knock(t, b.R(.08, .5) * (1 - u), spread(ROCK.map(([h, l, s]) => [h * 4, l, s * .16]), b.R(.7, 2.2), b.R), .7, 1500)); b.many(1.2, 1.4, u => 16 * (1 - u), t => b.knock(t, b.R(.02, .1), spread(WOOD, 2, b.R), .5, 2600)); return b.done(.4);
    }],
    // White light: the first notes in all this country that agree. Whole tenths of a hertz, so the ten seconds close on themselves.
    day: [2, 24000, 10, (b, which) => {
      const notes = which ? [[734.2, .55], [1468.3, 1], [2202.5, .2]] : [[293.7, .3], [587.3, 1], [881, .8], [1174.7, .62], [1762, .42], [2349.3, .2], [2643, .12]];
      for (const [hz, amp] of notes) for (const d of [-.1, 0, .2]) {
        const p = b.R(0, TAU), w = TAU * Math.round((hz + d) * 10) / 10 / b.rate, q = b.R(0, TAU), v = TAU * (1 + (b.rnd() * 3 | 0)) / b.out.length, cw = 2 * Math.cos(w), cv = 2 * Math.cos(v);
        let y1 = Math.sin(p), y2 = Math.sin(p - w), z1 = Math.sin(q), z2 = Math.sin(q - v); for (let i = 0; i < b.out.length; i++) { b.out[i] += y1 * amp * (.7 + .3 * z1); const y = cw * y1 - y2, z = cv * z1 - z2; y2 = y1; y1 = y; z2 = z1; z1 = z; }
      }
      return b.loop(0);
    }]
  };
  // The cave's answer: walls far off (the first comes back late), then a dark that takes five seconds to forget. Its loudness is
  // that of what is sent into it, so nothing needs guessing at.
  function room(rate, seconds, seed) {
    const n = Math.round(rate * seconds), rnd = numbers(seed), first = Math.round(rate * .042), ears = [new Float32Array(n), new Float32Array(n)];
    ears.forEach((d, ear) => {
      let a = 0, b = 0, h = 0, sum = 0; const walls = Array.from({ length: 11 }, (_, i) => [Math.round(rate * (.055 + i * .034 + rnd() * .03)), (1.5 - i * .09) * (rnd() < .5 ? -1 : 1), Math.round(rate * .004)]);
      const hk = 1 - Math.exp(-TAU * 70 / rate);
      for (let i = first; i < n; i++) {
        const t = (i - first) / rate, k = 1 - Math.exp(-TAU * (260 + 3400 * Math.exp(-t * 2.1)) / rate); let x = rnd() * 2 - 1;
        x *= (1 - Math.exp(-t * 16)) * Math.exp(-6.91 * t / (seconds * 1.12)); for (const [at, amp, wide] of walls) { const j = i - at; if (j >= 0 && j < wide) x += amp * (rnd() * 2 - 1) * (1 - j / wide); }
        a += (x - a) * k; b += (a - b) * k; h += (b - h) * hk; d[i] = b - h;
      }
      for (let i = 0; i < n; i++) { d[i] *= Math.min(1, (n - i) / (rate * .4)); sum += d[i] * d[i]; }
      const k = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= k;
    });
    return ears;
  }
  // Works out one voice: its variants, one after another, each handed to give(name, index, rate, channels).
  function bake(name, seed, give) {
    const [count, rate, seconds, make] = VOICES[name]; let h = seed | 0; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    for (let i = 0; i < count; i++) give(name, i, rate, [make(bench(rate, seconds, h + i * 7919), i)]);
  }

  // This file as a worker.
  if (!P) {
    if (typeof importScripts === 'function' && typeof location !== 'undefined' && location.hash === '#baker') self.onmessage = ({ data: m }) => {
      const give = (name, i, rate, ch) => self.postMessage({ name, i, rate, ch }, ch.map(c => c.buffer));
      if (m.room) give('room', 0, m.room, room(m.room, m.seconds, m.seed));
      for (const name of m.names) bake(name, m.seed, give);
      self.postMessage({ done: true });
    };
    return null;
  }
  const HERE = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : null;

  /* ================================================================ what each land sounds like */
  // echo: how much of the cave answers. wind: two bands of the draught, [hz, narrowness] each, how loud, how much it gusts.
  // life: what is heard now and then: [voice, times a minute, loudness, metres off from, to, how it is played].
  const DEEP = { rate: [.55, .8] }, NEAR = { near: 6, dry: true }, LOW = { near: 6, dry: true, rate: [.7, .9] }, LANDS = Object.freeze({
    nave: { echo: 1, wind: [120, .8, 290, 1.4, .8, .3], life: [['drop', 18, .075, 5, 30], ['slide', 2, .03, 8, 24, DEEP], ['groan', 1.4, .1, 40, 120]] },
    skulls: { echo: .8, wind: [247, 5, 555, 9, .9, .6], life: [['rattle', 5, .035, 5, 22], ['drop', 9, .06, 6, 28], ['groan', 1, .08, 50, 120]] },
    wax: { echo: .55, wind: [170, .7, 390, .9, .4, .3], life: [['drop', 5, .022, 4, 16, DEEP], ['groan', .8, .07, 60, 140]] },
    chains: { echo: 1, wind: [310, 1.5, 830, 5, .9, .8], life: [['creak', 9, .045, 8, 36, { rate: [.6, 1] }], ['link', 15, .035, 6, 34], ['groan', 1, .08, 40, 120]] },
    marsh: { echo: .65, wind: [140, .7, 250, .9, .5, .2], life: [['bubble', 40, .06, 3, 18], ['lap', 13, .045, 4, 16], ['drop', 8, .04, 5, 24], ['groan', .8, .07, 60, 140]] },
    silk: { echo: .02, wind: [105, .6, 210, .8, .3, .1], life: [['tick', 34, .035, 2, 9, NEAR], ['rustle', 8, .03, 2, 8, NEAR], ['whisper', 5, .04, 1.5, 5, LOW], ['murmur', 1.6, .03, 3, 7, LOW]] },
    organ: { echo: 1.2, wind: [147, 7, 220, 9, .8, .8], life: [['drop', 6, .06, 8, 30], ['groan', 1, .08, 40, 120]] },
    teeth: { echo: .5, wind: [370, 1.8, 1130, 8, 1.7, 1], life: [] },
    roots: { echo: .6, wind: [125, .8, 330, 1.2, .6, .4], life: [['crack', 4, .07, 8, 40], ['strain', 6, .045, 6, 30, { rate: [.7, 1.1] }], ['drop', 15, .06, 5, 24], ['groan', .8, .07, 60, 140]] },
    churches: { echo: 1, wind: [196, 1.6, 466, 5, .8, .5], life: [['sag', 2, .07, 40, 160], ['strain', 3, .035, 8, 30, { rate: [.6, .9] }], ['drop', 10, .065, 6, 28], ['groan', 1, .08, 50, 120]] },
    broods: { echo: .4, wind: [95, .6, 170, .8, .4, .15], life: [['breath', 17, .085, 4, 18, { rate: [.8, 1.05] }], ['slide', 9, .05, 3, 14], ['bubble', 8, .03, 3, 14, DEEP]] }
  });
  const NAMES = Object.keys(LANDS), TABLE = NAMES.map(n => LANDS[n]), N = NAMES.length, ORGAN = NAMES.indexOf('organ'), WAX = NAMES.indexOf('wax');
  // The canyons' pipes, as shares of the one that was worked out (A, 110 a second), none quite in tune, and what they sound together.
  const PIPES = [.6641, .9965, 1.0708, 1.3288, 1.4186, 1.6042, 1.7731, 2.0067], CHORDS = [[0, 1, 3, 5], [0, 2, 3, 6], [2, 4, 6], [0, 1, 3, 7], [1, 4, 5, 7], [0, 1, 2]];
  const CHIMES = [2 / 3, 1, 1.5, 2.378];             // the four chimes: d, a, e and a high c: a deaf man could tell them apart
  const CONTROL = .05, PAWLS = 3.4, DUB = .3, PULSE = 178;   // seconds between two looks at the world; pawls a second; as core.js has them: when the
                                                             // second stroke falls, in shares of a beat, and the metres a second of a pulse in an artery
  const FAR = 1e4;

  /* ================================================================ playing them */
  function sound(audio, { random = Math.random, lite = false, calm = () => false } = {}) {
    const source = typeof audio === 'function' ? audio : () => audio, MOST = lite ? 16 : 30;
    const R = (a, b) => a + random() * (b - a), any = list => list[Math.min(list.length - 1, random() * list.length | 0)];
    const raw = new Map(), buffers = new Map();      // name -> what the worker sent, and the same once there is an audio context
    const workers = new Set(), own = { at: -1, n: 0 };
    let loading = null, settle = null, asking = false, hall = null, hallAt = null, g = null;
    const live = [], me = { x: P.START.x, z: P.START.z, yaw: 0 }, at = { d: 0, pan: 0, back: 0 };
    const share = new Float32Array(N), want = new Float32Array(N), mix = Object.fromEntries(NAMES.map(n => [n, 0]));
    const winches = [0, 1, 2, 3].map(() => ({ speed: 0, turn: 0, x: 0, z: 0 })), rung = [false, false, false, false];
    let last = -1, asked = -1, beat = NaN, gone = Infinity, rainAt = 0, dawn = 0, side = 1, chordAt = 0, chord = 0, gust = .5, gustTo = .5, gustAt = 0, inside = 0, stage = '', front = null, rate = 0, lamps = 0;

    // The arteries, as points every eight metres: x, z, metres from the Heart, which one.
    const veins = []; for (const a of P.ARTERIES) for (let s = a.from; s < a.to; s += 8) { const q = a.at(s); veins.push(q.x, q.z, s, a.index); }

    /* ---------------------------------------------------------------- the voices arrive */
    function take(name, i, hz, ch) {
      const a = source();
      if (name === 'room') { hall = { hz, ch }; if (a && a.ac) echo(a.ac); return; }
      const list = raw.get(name) || []; list[i] = { hz, ch }; raw.set(name, list); if (a && a.ac) adopt(a.ac, name);
    }
    function adopt(ac, name) {
      const list = raw.get(name), done = buffers.get(name) || [];
      for (const v of list) if (v) { const b = ac.createBuffer(1, v.ch[0].length, v.hz); b.getChannelData(0).set(v.ch[0]); done.push(b); }
      raw.delete(name); buffers.set(name, done);
    }
    // The worker, or without one the voices one at a time between the frames. hz: the rate the reverb is wanted at, 0: none yet.
    function work(names, hz, done) {
      const seed = random() * 1e9 | 0, seconds = lite ? 2.6 : 5;
      const here = () => {
        const left = names.filter(n => !buffers.has(n)), mine = loading; if (hz) left.unshift('room');
        const next = () => { if (loading !== mine) return; const n = left.shift(); if (!n) return done(); if (n === 'room') take(n, 0, hz, room(hz, seconds, seed)); else bake(n, seed, take); setTimeout(next, 25); }; next();
      };
      if (!HERE || typeof Worker !== 'function') return here();
      let w; try { w = new Worker(HERE.split('#')[0] + '#baker', { name: 'abyss-sound' }); } catch (e) { return here(); }
      const end = () => { w.terminate(); workers.delete(w); }; workers.add(w);
      w.onmessage = ({ data: m }) => { if (m.done) { end(); done(); } else take(m.name, m.i, m.rate, m.ch); };
      w.onerror = () => { end(); here(); };
      w.postMessage({ names, room: hz, seconds, seed });
    }
    function load() {
      if (loading) return loading;
      const a = source(), hz = a && a.ac ? a.ac.sampleRate : 0;
      const mine = loading = new Promise(done => { settle = done; }); setTimeout(() => { if (loading === mine) work(Object.keys(VOICES), hz, settle); }, 0); return mine;
    }
    // The cave's reverb outlives a pause: making one is the only thing here that costs a frame, so it is made as the level loads.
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

    function build(a) {
      const ac = a.ac, now = ac.currentTime, gain = v => make(ac, 'Gain', { gain: v });
      const out = gain(0), hush = gain(1), veil = make(ac, 'BiquadFilter', { type: 'lowpass', frequency: 18000, Q: .5 }), veiled = gain(1), send = gain(1), wet = gain(1);
      chain(veil, veiled, hush, out, a.out); chain(wet, veil);
      out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + 1.2);
      // The Heart: what comes through the air from (0, 0), and what comes through the ground from everywhere.
      const air = make(ac, 'BiquadFilter', { type: 'lowpass', frequency: 400, Q: .6 }), airPan = panner(ac), airEcho = gain(.25), earth = gain(.35);
      chain(air, airPan, veil); chain(air, airEcho, send); chain(earth, hush);
      const nodes = [veil, veiled, hush, out, wet, send, air, airEcho, earth]; if (airPan) nodes.push(airPan);
      g = { ac, nodes, out, hush, veil, veiled, send, wet, air, earth, hall: null, beds: new Map(), k: null };
      g.k = { veil: knob(veil.frequency, 18000), veiled: knob(veiled.gain, 1), wet: knob(wet.gain, 0), air: knob(air.frequency, 400), airPan: airPan && knob(airPan.pan, 0), earth: knob(earth.gain, .35) };
      for (const name of [...raw.keys()]) adopt(ac, name);
      echo(ac); if (!g.hall && !workers.size && !asking) { asking = true; work([], ac.sampleRate, () => { asking = false; }); }
      last = asked = own.at = -1; beat = NaN; share.fill(0); chordAt = 0;
    }
    // A bed: a loop that is there while it can be heard. Two of them side by side (pan) never sound like one going round.
    function bed(id, voice, level, { hz = 0, q = .7, type = 'lowpass', pan = 0, rate: r = 1, to = 'veil', tau = .7 } = {}) {
      let b = g.beds.get(id);
      if (!b) {
        const list = buffers.get(voice); if (level < .0008 || !list) return;
        const ac = g.ac, src = make(ac, 'BufferSource', { loop: true, playbackRate: r }), buffer = list[id === 'day3' ? list.length - 1 : 0]; src.buffer = buffer;
        const f = hz ? make(ac, 'BiquadFilter', { type, frequency: hz, Q: q }) : null, amp = make(ac, 'Gain', { gain: 0 }), p = pan ? panner(ac) : null; if (p) p.pan.value = pan;
        const nodes = chain(src, f, amp, p, g[to]); nodes.pop(); src.start(ac.currentTime, random() * buffer.duration * .98);
        g.beds.set(id, b = { src, nodes, amp: knob(amp.gain, 0), hz: f && knob(f.frequency, hz), q: f && knob(f.Q, q), quiet: 0 });
      }
      turn(b.amp, level, tau); if (b.hz) { turn(b.hz, hz, tau); turn(b.q, q, tau); }
      b.quiet = level < .0008 ? b.quiet + CONTROL : 0;
      if (b.quiet > tau * 7) { g.beds.delete(id); end(b, g.ac.currentTime); }
    }
    function end(b, when) {
      b.src.onended = () => { b.src.onended = null; for (const n of b.nodes) n.disconnect(); };
      try { b.src.stop(when); } catch (e) { /* Ended already. */ }
    }
    // Where a place lies from the survivor: metres, left or right, how far behind.
    function look(x, z) {
      const dx = x - me.x, dz = z - me.z, d = at.d = Math.hypot(dx, dz), c = Math.cos(me.yaw), s = Math.sin(me.yaw), k = d > .3 ? Math.min(1, d / 3) / d : 0;
      at.pan = clamp((dx * c - dz * s) * k * .85, -.85, .85); at.back = clamp((dx * s + dz * c) * k, 0, 1);
    }
    const heardAt = (d, near, carry) => Math.pow(1 + d / near, -carry), dull = (d, top, air, back) => Math.max(220, top / (1 + d / air) * (1 - .35 * back));

    // One voice, once. x, z: a place it stays at while the survivor turns and walks (without one it is all round). near: metres at
    // which it is still about half as loud, carry: how fast it dies beyond; top, air: its brightness, and metres of air that halve
    // that; send: how much the cave answers; wait: seconds; bend: where its pitch ends; to: 'veil' (outside), 'hush' (in here with
    // us) or 'out' (even the great silence does not stop it); which: this one of its variants; last: a loop, for so many seconds,
    // running dry; most: how many of it at once.
    function play(name, level, { x = NaN, z = 0, near = 12, carry = 1, top = 15000, air = 130, send = .5, wait = 0, rate: r = 1, bend = 1, last: lasts = 0, to = 'veil', which = -1, pan = 0, most = 8 } = {}) {
      if (!g || !(level > 0)) return null;
      const list = buffers.get(name); if (!list || !list.length) return null;
      const placed = x === x, ac = g.ac; let k = 1, hz = top; at.pan = pan; if (placed) { look(x, z); k = heardAt(at.d, near, carry); hz = dull(at.d, top, air, at.back); }
      if (level * k < .0009) return null;
      let same = 0, low = null, lowest = null; for (const v of live) { if (!lowest || v.level < lowest.level) lowest = v; if (v.name === name) { same++; if (!low || v.level < low.level) low = v; } }
      const gives = same >= most ? low : live.length >= MOST ? lowest : null; if (gives) { if (gives.level >= level * k) return null; drop(gives, .04); }
      const buffer = which < 0 ? any(list) : list[which % list.length], when = ac.currentTime + .012 + wait, long = lasts || buffer.duration / r;
      const src = make(ac, 'BufferSource', { playbackRate: r, loop: lasts > 0 }), f = make(ac, 'BiquadFilter', { type: 'lowpass', frequency: Math.min(hz, ac.sampleRate * .45), Q: .4 }), amp = make(ac, 'Gain', { gain: lasts ? 0 : level * k }), p = panner(ac); if (p) p.pan.value = at.pan;
      src.buffer = buffer; if (bend !== 1) { src.playbackRate.setValueAtTime(r, when); src.playbackRate.linearRampToValueAtTime(r * bend, when + long); }
      const nodes = chain(src, f, amp, p, g[to]); nodes.pop();
      let e = null; if (send > 0 && to !== 'out') { e = make(ac, 'Gain', { gain: send }); amp.connect(e); e.connect(g.send); nodes.push(e); }
      const v = { name, src, nodes, level: level * k, full: level, x: placed && long > .8 ? x : NaN, z, near, carry, top, air, born: when, lasts, amp: knob(amp.gain, lasts ? 0 : level * k), hz: knob(f.frequency, Math.min(hz, ac.sampleRate * .45)), pan: p && knob(p.pan, at.pan) };
      src.onended = () => { src.onended = null; for (const n of nodes) n.disconnect(); leave(v); };
      src.start(when); if (lasts) src.stop(when + lasts + .1); live.push(v); return v;
    }
    function leave(v) { const i = live.indexOf(v); if (i >= 0) { live[i] = live[live.length - 1]; live.pop(); } }
    function drop(v, over) { const n = g.ac.currentTime; v.amp.param.cancelScheduledValues(n); v.amp.param.setTargetAtTime(0, n, over / 4); leave(v); end(v, n + over * 1.5); }

    /* ---------------------------------------------------------------- the Heart */
    // It stumbles more with every bell: a stroke before its time, a second stroke that does not come, blows of uneven weight.
    function strike() {
      const n = rung[0] + rung[1] + rung[2] + rung[3], T = 60 / rate, weak = 1 - R(0, .06 + n * .07), hard = stage === 'rupture' ? 1.25 : 1;
      stroke('lub', .012, weak * hard);
      if (random() > n * .05) stroke('dub', T * DUB, .74 * weak * hard * (1 - R(0, n * .08)));
      if (random() < n * .085) { stroke('lub', T * R(.56, .66), .42 * hard); if (random() < .5) stroke('dub', T * R(.72, .78), .25 * hard); }
      // The pulse goes out along the arteries that still live.
      let best = 1e9, s = 0, x = 0, z = 0; for (let i = 0; i < veins.length; i += 4) if (!rung[veins[i + 3]]) { const d = (veins[i] - me.x) ** 2 + (veins[i + 1] - me.z) ** 2; if (d < best) { best = d; x = veins[i]; z = veins[i + 1]; s = veins[i + 2]; } }
      if (best < 3600) play('surge', .15 * weak, { x, z, near: 9, carry: 1.5, wait: s / PULSE, send: .15, rate: R(.94, 1.06) });
    }
    function stroke(name, wait, k) {
      const d = Math.hypot(me.x, me.z), close = 1 / (1 + (d / 46) ** 1.5), deep = .13 * (1 - .4 * close) * Math.pow(1 + d / 700, -.42), r = R(.97, 1.03);
      beatVoice(name, .44 * k * close, wait, r, g.air); beatVoice('thud', deep * k, wait + .01, name === 'dub' ? r * 1.22 : r, g.earth);
    }
    function beatVoice(name, level, wait, r, to) {
      const list = buffers.get(name); if (!list || level < .002) return;
      const ac = g.ac, src = make(ac, 'BufferSource', { playbackRate: r }), amp = make(ac, 'Gain', { gain: level }), v = { name, src, nodes: chain(src, amp, to), level, amp: knob(amp.gain, level), x: NaN }; v.nodes.pop(); src.buffer = list[0];
      src.onended = () => { src.onended = null; src.disconnect(); amp.disconnect(); leave(v); };
      src.start(ac.currentTime + wait); live.push(v);
    }

    /* ---------------------------------------------------------------- what goes on by itself */
    function utter(e, k) {
      const [name, , level, a, b, how] = e, turned = R(0, TAU), d = Math.sqrt(R(a * a, b * b)), x = me.x + Math.sin(turned) * d, z = me.z + Math.cos(turned) * d;
      if ((name === 'whisper' || name === 'murmur') && calm()) return;
      const o = { x, z, near: how && how.near || 14, send: how && how.dry ? .02 : .6, rate: how && how.rate ? R(how.rate[0], how.rate[1]) : R(.88, 1.12) }, loud = 2.4 * level * R(.5, 1) * Math.sqrt(k) * (name === 'groan' ? .7 : 1);
      if (name === 'groan') { o.near = 60; o.top = 900; o.send = .9; o.rate = R(.7, 1.05); }
      // A bell in a drowned church moves by itself, and its note goes down as it dies.
      if (name === 'sag') { play(random() < .5 ? 'bell0' : 'bell2', loud * 1.6, { ...o, near: 60, top: 1500, rate: R(.62, .9), bend: .9, send: .9 }); return; }
      // Where water has fallen it falls again, evenly, on the same note.
      if (name === 'drop' && random() < .55) { const every = R(.7, 2.1), w = random() * 9 | 0; for (let i = 0, n = R(2, 6) | 0; i < n; i++) play(name, loud * R(.7, 1), { ...o, wait: i * every * R(.985, 1.015), which: w }); return; }
      play(name, loud, o);
    }
    function lands(now, s) {
      if (s.land !== undefined && s.land !== null) { for (let i = 0; i < N; i++) want[i] = NAMES[i] === s.land ? 1 : 0; }
      else if (now - asked > .25 || asked < 0) { asked = now; P.landAt(me.x, me.z, mix); for (let i = 0; i < N; i++) want[i] = mix[NAMES[i]]; }
    }
    function tend(step, now, s) {
      const run = stage === 'escape'; let echoes = 0, f1 = 0, q1 = 0, f2 = 0, q2 = 0, blow = 0, gusty = 0, sum = 0;
      lands(now, s);
      const k = last < 0 ? 1 : 1 - Math.exp(-step / 1.3);
      for (let i = 0; i < N; i++) {
        const w = share[i] += (want[i] - share[i]) * k; if (w < .01) continue;
        const L = TABLE[i], v = L.wind; sum += w; echoes += w * L.echo; f1 += w * Math.log(v[0]); q1 += w * v[1]; f2 += w * Math.log(v[2]); q2 += w * v[3]; blow += w * v[4]; gusty += w * v[5];
        for (let j = 0; j < L.life.length; j++) if (random() < step * L.life[j][1] / 60 * w * (run ? .5 : 1) * (1 - .6 * inside)) utter(L.life[j], w);
      }
      if (sum < .01) return;
      // Within the Narthex the country is a murmur behind a metre of bronze, and the room answers for the cave.
      turn(g.k.veil, 18000 * Math.pow(.0085, inside), .25); turn(g.k.veiled, 1 - .3 * inside, .25); turn(g.k.earth, 1 - .65 * inside, .25); turn(g.k.wet, .75 * echoes / sum * (1 - .5 * inside), .9);
      if (inside > .5 && random() < step * .13) play('drop', .05 * R(.5, 1), { x: me.x + R(-7, 7), z: me.z + R(-9, 9), to: 'hush', send: .25, rate: R(.8, 1) });
      // The Heart is clearer when one faces it.
      look(0, 0); turn(g.k.air, Math.max(75, 2600 / (1 + (at.d / 30) ** 1.3) * (1 - .4 * at.back)), .3); if (g.k.airPan) turn(g.k.airPan, at.pan * .8, .12);
      // The draught.
      if (now >= gustAt) { gustTo = random() ** 1.4; gustAt = now + R(1.5, 6); } gust += (gustTo - gust) * (1 - Math.exp(-step / 1.6));
      const g1 = 1 - gusty / sum * (1 - gust), g2 = 1 - gusty / sum * gust * .8, force = .15 * blow / sum * (run ? 1.5 : 1);
      WIND1.hz = Math.exp(f1 / sum) * (.86 + .3 * gust); WIND1.q = q1 / sum; WIND2.hz = Math.exp(f2 / sum) * (1.14 - .26 * gust); WIND2.q = q2 / sum;
      bed('wind1', 'wind', force * g1 * Math.sqrt(q1 / sum), WIND1);
      bed('wind2', 'wind', force * .7 * g2 * Math.sqrt(q2 / sum), WIND2);
      // The canyons' pipes: a chord while the wind has the breath for it, then others.
      const pipes = share[ORGAN]; if (now >= chordAt) { chord = random() * CHORDS.length | 0; chordAt = now + R(11, 21); }
      if (pipes > .01 || g.beds.has('pipe0')) for (let i = 0; i < PIPES.length; i++) bed(PIPE[i], 'pipe', CHORDS[chord].includes(i) ? pipes * .085 * (.35 + .65 * gust) / (1 + i * .16) : 0, SOUNDING[i]);
      // Flames, in the wax lands without number.
      bed('flame', 'flame', .045 * (1 - Math.exp(-lamps / 6)) + .018 * share[WAX], FLAMES);
      // The vault coming down behind: nearer is louder and brighter; it cracks on the left, then on the right. (What falls is
      // told by whoever lets it fall: once.fall.)
      const behind = run && Number.isFinite(front) ? Math.max(0, front - me.z) : FAR, fear = behind < FAR ? 1 / (1 + (behind / 55) ** 1.2) : 0;
      RUMBLE1.hz = RUMBLE2.hz = 90 + 900 * fear; bed('rumble1', 'rumble', fear * .5, RUMBLE1); bed('rumble2', 'rumble', fear * .5, RUMBLE2);
      if (fear > .03 && random() < step * (.15 + 1.1 * fear)) { side = -side; const x = me.x + side * R(7, 34), z = front + R(-30, 12); once.split(x, z, R(.5, 1)); }
      // The way out.
      const light = run && now > dawn ? Math.pow(ease(760, 0, Math.hypot(me.x - P.STAIR.x, me.z - P.STAIR.z)), 1.6) : 0;
      bed('day1', 'day', .012 * (light > 0) + .1 * light, DAY1); bed('day2', 'day', .012 * (light > 0) + .1 * light, DAY2); bed('day3', 'day', .085 * light ** 3, DAY3);
      bed('rain', 'rain', rainAt && now > rainAt ? .26 * Math.exp(-(now - rainAt) / 5) : 0, RAIN);
      for (const w of winches) if (w.speed > 0) { w.turn += step * PAWLS * w.speed; if (w.turn >= 1) { w.turn %= 1; once.pawl(w.x, w.z); } }
      // What is still sounding stays where it is while the survivor turns.
      for (let i = 0; i < live.length; i++) {
        const v = live[i]; if (v.x !== v.x) continue; look(v.x, v.z);
        const u = v.lasts ? clamp((now - v.born) / v.lasts, 0, 1) : 0, left = v.lasts ? ease(0, .06, u) * (1 - .6 * u) * ease(1, .9, u) : 1;
        turn(v.amp, v.full * heardAt(at.d, v.near, v.carry) * left, .09); turn(v.hz, dull(at.d, v.top * (1 - .6 * u), v.air, at.back), .09); if (v.pan) turn(v.pan, at.pan, .07);
      }
    }
    const PIPE = PIPES.map((_, i) => 'pipe' + i), SOUNDING = PIPES.map((r, i) => ({ rate: r, pan: (i % 2 ? .6 : -.6) * (.4 + i / 12), tau: 1.7 })), FLAMES = { hz: 1100, tau: 1 };
    const WIND1 = { hz: 200, q: 1, type: 'bandpass', pan: -.6, tau: .9 }, WIND2 = { hz: 400, q: 1, type: 'bandpass', pan: .6, rate: .87, tau: 1.2 }, RUMBLE1 = { hz: 90, pan: -.5, tau: .5 }, RUMBLE2 = { hz: 90, pan: .5, rate: 1.13, tau: .5 };
    const DAY1 = { pan: -.7, tau: 2.5, to: 'hush' }, DAY2 = { pan: .7, tau: 2.5, to: 'hush' }, DAY3 = { tau: 3, to: 'hush' }, RAIN = { hz: 2600, tau: .6, to: 'hush' };

    /* ---------------------------------------------------------------- the story */
    const B = P.BELFRIES, A = P.ALTARS, D = P.DOOR;
    const once = {
      // Heard over the whole country, later the further off, and at the end of it only the hum. Then the artery answers.
      bell(i, answer = true) {
        const b = B[i]; if (!b) return; look(b.x, b.z); const wait = Math.min(4, at.d / 340);
        play('bell' + i, [.31, .36, .34, .3][i], { x: b.x, z: b.z, near: 70, carry: .4, top: 11000, air: 260, send: at.d > 300 ? .9 : .5, wait });
        if (answer) once.artery(i, 2.8);
      },
      // It goes dark from the belfry back to the Heart, and the groan goes with it.
      artery(i, wait = 0) {
        rung[i] = true; const a = P.ARTERIES[i], q = a.at(a.to - 20), h = a.at((a.from + a.to) / 2);
        const low = [1, .84, .92, 1.1][i], o = { near: 60, carry: .5, air: 300 };
        play('artery', .17, { ...o, x: q.x, z: q.z, top: 5000, wait, rate: low, send: .6 }); play('artery', .1, { ...o, x: h.x, z: h.z, top: 2400, wait: wait + 1.6, rate: low * .76, send: .7 });
      },
      pawl(x, z) { play('pawl', .3 * R(.8, 1), { x, z, near: 10, rate: R(.94, 1.06), send: .35 }); if (random() < .35) play('link', .07, { x, z, rate: R(.7, 1) }); },
      run(x = B[1].x, z = B[1].z) { play('run', .34, { x, z, near: 24, carry: .9 }); },
      clang(x, z, k = 1) { play('clang', .26 * k, { x, z, near: 18, rate: R(.92, 1.06) }); },
      // The iron gate, the lake going through it for sixteen seconds, and the hole drinking the last.
      sluice(x = B[2].x, z = B[2].z, seconds = 16) {
        play('clang', .26, { x, z, near: 18, rate: .8 }); play('creak', .2, { x, z, near: 20, rate: .5, wait: .25 }); play('creak', .15, { x, z, near: 20, rate: .42, wait: 1.5 });
        play('water', .5, { x, z, near: 26, wait: .7, last: seconds - .7, send: .3, top: 6000 });
        play('gurgle', .24, { x, z, near: 20, wait: seconds - 2.2 });
      },
      // The two bronze leaves: heard from this side of them, whatever is shut.
      door(x = D.x, z = D.z) { play('door', .42, { x, z, near: 20, to: 'hush', send: .7 }); },
      key(x = D.x, z = D.z) { play('pawl', .1, { x, z, to: 'hush', rate: 1.5, send: .2 }); play('pawl', .16, { x, z, to: 'hush', rate: .85, wait: .34, send: .25 }); play('clang', .1, { x, z, to: 'hush', rate: 1.3, wait: .62, send: .25 }); },
      locked(x = D.x, z = D.z) { play('clang', .15, { x, z, to: 'hush', rate: .82, send: .3 }); play('pawl', .1, { x, z, to: 'hush', rate: .8, wait: .16, send: .2 }); },
      chime(i, x, z) { play('chime', .22, { x, z, near: 22, rate: CHIMES[i & 3], send: .55 }); },
      // The four at once and none of them right; then they are held still, and something has heard.
      wrong(x, z) { for (let i = 0; i < 4; i++) play('chime', .11, { x: x + R(-3, 3), z: z + R(-3, 3), near: 22, rate: CHIMES[i] * [.94, 1.06, .95, .93][i], bend: .9, wait: i * .05, send: .4 }); play('link', .12, { x, z, rate: .6, wait: .1 }); play('breath', .1, { x, z, near: 20, rate: .8, wait: 1.1 }); },
      vent(x, z) { look(x, z); if (at.d < 45) play('vent', .32, { x, z, near: 8, carry: 1.2, send: .25, most: 5 }); },
      altar(i) { const a = A[i]; play('altar', .3, { x: a.x, z: a.z, near: 24, rate: R(.93, 1.05) }); },
      gutter(i) { const a = A[i]; play('puff', .2, { x: a.x, z: a.z, near: 24, rate: R(.9, 1.1) }); },
      // The Heart tears; then nothing at all, not even the cave; then what was in it comes down.
      burst() {
        if (!g) return; const n = g.ac.currentTime, h = g.hush.gain;
        look(0, 0); play('tear', .95 * heardAt(at.d, 120, .7), { to: 'out', which: 0, top: 12000 / (1 + at.d / 400), pan: at.pan * .6 });
        h.cancelScheduledValues(n); h.setValueAtTime(1, n); h.linearRampToValueAtTime(.6, n + 1.6); h.setValueAtTime(.6, n + 2.48); h.linearRampToValueAtTime(0, n + 2.54); h.setValueAtTime(0, n + 5.4); h.linearRampToValueAtTime(1, n + 9);
        gone = n + 2.4; rainAt = n + 5.2; dawn = n + 11;
      },
      split(x, z, k = 1) { play('split', .3 * k, { x, z, near: 22, rate: R(.75, 1.15), send: .7 }); },
      fall(x, z, k = 1) { play('fall', .32 * k, { x, z, near: 22, rate: R(.75, 1.1), send: .6 }); }
    };
    const set = {
      winch(i, speed, x = B[1].x, z = B[1].z) { const w = winches[i & 3]; if (speed > 0 && !w.speed) w.turn = .9; w.speed = Math.max(0, speed); w.x = x; w.z = z; }
    };

    /* ---------------------------------------------------------------- the frame */
    function start() { const a = source(); if (g || !a || !a.ac || !a.out) return !!g; load(); build(a); return true; }
    function update(s) {
      if (!g && !start()) return;
      if (g.ac.state === 'closed') return;
      const now = g.ac.currentTime; me.x = s.x; me.z = s.z; me.yaw = s.yaw || 0; inside = clamp(s.inside || 0, 0, 1); lamps = s.lamps || 0; front = s.front ?? null;
      if (s.stage !== stage) { if (s.stage === 'towers') { gone = Infinity; rainAt = dawn = 0; rung.fill(false); } stage = s.stage || ''; }
      if (s.rung) for (let i = 0; i < 4; i++) rung[i] = !!s.rung[i];
      rate = s.rate || 0;
      const step = last < 0 ? CONTROL : now - last;
      // A stroke when the Heart's count passes a whole number, or when its phase begins again.
      let count = s.beat; if (count === undefined) { if (own.at >= 0) own.n += Math.min(.5, now - own.at) * rate / 60; own.at = now; count = own.n; }
      if (rate > 0 && now < gone && beat === beat && (Math.floor(count) > Math.floor(beat) || count < beat - .5)) strike();
      beat = count;
      if (step < CONTROL) return;
      tend(Math.min(.5, step), now, s); last = now;
    }
    function stop() {
      if (!g) return;
      const was = g, n = was.ac.currentTime; was.out.gain.cancelScheduledValues(n); was.out.gain.setValueAtTime(was.out.gain.value, n); was.out.gain.linearRampToValueAtTime(0, n + .35);
      for (const v of live) end(v, n + .4); live.length = 0; for (const b of was.beds.values()) end(b, n + .4); was.beds.clear();
      const free = () => { if (was.hall) { try { was.hall.disconnect(was.wet); } catch (e) { /* Gone. */ } } for (const node of was.nodes) node.disconnect(); };
      const clock = make(was.ac, 'Oscillator'), none = make(was.ac, 'Gain', { gain: 0 }); chain(clock, none, was.out); clock.onended = () => { clock.onended = null; clock.disconnect(); none.disconnect(); free(); }; clock.start(n); clock.stop(n + .45);
      for (const w of winches) w.speed = 0; g = null;
    }
    function free() { stop(); for (const w of workers) w.terminate(); workers.clear(); raw.clear(); buffers.clear(); hall = hallAt = loading = null; if (settle) settle(); settle = null; asking = false; gone = Infinity; rainAt = dawn = 0; }
    // For the tests and for whoever wonders what is playing.
    const snapshot = () => ({ built: !!g, voices: live.length, beds: g ? [...g.beds.keys()] : [], ready: buffers.size, nodes: g ? g.nodes.length + live.reduce((n, v) => n + v.nodes.length, 0) + [...g.beds.values()].reduce((n, b) => n + b.nodes.length, 0) : 0, rung: rung.slice() });
    return Object.freeze({ load, start, stop, free, update, once: Object.freeze(once), set: Object.freeze(set), snapshot });
  }
  P.sound = Object.assign(sound, { VOICES: Object.freeze(Object.fromEntries(Object.entries(VOICES).map(([n, v]) => [n, v.slice(0, 3)]))), LANDS, bake, room });
  return P;
});
