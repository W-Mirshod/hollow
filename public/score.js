/* The background score: a quiet, dark, ever-moving bed under the whole run, and short rising swells when a horror starts
   (a hunter sees you, something wakes, the horde comes, the moon turns).
   The bed sits about 20% under the rest of the mix: a sub drone, a slow minor/Phrygian pad that changes chord every
   12-20 s, and a rare music-box bell in a long reverb. A swell lifts the bed for a few seconds while everything bends
   up in pitch, a tremolo string cluster climbs over it and a noise riser opens; then it all sinks back.
   Everything is synthesised (no files to load) and the graph only exists while it can be heard.
   Reusable by any mode: create({context, output}), then update(dt, input) each frame and swell(kind) on a moment.
   The caller owns the context, its master gain and the frame clock. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.HollowScore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Bus levels (linear, before the master volume): 0.18 is the "about 20%" bed the owner asked for.
  const LEVEL = Object.freeze({ play: .18, danger: .24, pause: .07, peak: .55, soft: .7 });
  const CONTROL = 1 / 20, IDLE = 3, LOOK = .08;
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // D minor, leaning Phrygian: i, bVI, iv, bII, dim, V. Three voices each, kept close so the pad glides, never jumps.
  const CHORDS = Object.freeze([
    [50, 53, 57], [50, 53, 58], [50, 55, 58], [51, 55, 58], [50, 53, 56], [49, 52, 57]
  ].map(Object.freeze));
  // Bell notes: D minor with the flat second, high and sparse.
  const BELL = Object.freeze([74, 75, 77, 79, 81, 82, 86, 87]);
  // [strength 0..1, rise s, hold s, fall s, cents of bend]. 'release' resolves to the major chord instead of rising.
  const SWELLS = Object.freeze({
    scare: [1, .35, 2.4, 2.2, 300], reveal: [.9, .3, 2.6, 2.4, 300], chase: [.85, .5, 3.2, 2.6, 240],
    nearmiss: [.55, .2, 1.4, 1.8, 180], adrenaline: [.8, .4, 2.6, 2.6, 260], down: [.7, .3, 3, 3, -200],
    wake: [.9, .4, 2.6, 2.4, 280], horde: [1, 1.2, 3.6, 3.2, 360], omen: [.6, 2.2, 3, 3.5, 200],
    bloodmoon: [1, .8, 3.4, 3.4, 360], follower: [1, .6, 3.2, 3, 320], boss: [1, .6, 3.6, 3, 340],
    climax: [.7, .4, 2.6, 3.4, 0], wave: [.5, .4, 2, 3, 0]
  });
  const RELEASE = new Set(['climax', 'wave']);
  const CLUSTER = [74, 75, 81, 82];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const unit = (value, fallback) => Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
  const follow = (value, target, step, tau) => value + (target - value) * (1 - Math.exp(-step / tau));

  function create({ context, output, random, reverb = true } = {}) {
    const methods = ['createGain', 'createOscillator', 'createBiquadFilter', 'createBufferSource', 'createBuffer'];
    if (!context || methods.some(method => typeof context[method] !== 'function') ||
        !Number.isFinite(context.currentTime) || !Number.isFinite(context.sampleRate) || context.sampleRate <= 0 ||
        !output || typeof output.connect !== 'function' || (output.context && output.context !== context) ||
        (random !== undefined && typeof random !== 'function')) {
      throw new TypeError('HollowScore needs an AudioContext and a node to play into');
    }
    const draw = random || Math.random;
    const chance = () => { const v = Number(draw()); return Number.isFinite(v) ? clamp(v, 0, .999999) : .5; };
    const rand = (min, max) => min + chance() * (max - min);

    const input = { active: false, paused: false, danger: 0, dread: 0, chase: false, effects: true };
    const mix = { level: 0, target: 0, tone: 0, last: -1, idle: 0, chord: 0, nextChord: 0, nextBell: 0, bells: 0, swells: 0,
      enabled: true };
    let g = null, swell = null, noise = null;

    /* ---------- building and tearing down the graph ---------- */
    function param(p, value, now, tau) {
      if (!p) return;
      if (typeof p.cancelScheduledValues === 'function') p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.setTargetAtTime(value, now, tau);
    }
    function noiseBuffer() {
      if (noise) return noise;
      const length = Math.floor(context.sampleRate * 2), buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = chance() * 2 - 1;
      return (noise = buffer);
    }
    // A dark hall: stereo noise under a fast-then-slow decay, the top rolled off as it fades.
    function impulse(seconds) {
      const rate = context.sampleRate, length = Math.floor(rate * seconds), buffer = context.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let low = 0;
        for (let i = 0; i < length; i++) {
          const t = i / length, k = .1 + .85 * t;
          low += ((chance() * 2 - 1) - low) * (1 - k);
          data[i] = low * Math.pow(1 - t, 2.6) * (i < rate * .012 ? i / (rate * .012) : 1);
        }
      }
      return buffer;
    }
    function osc(type, frequency, detune) {
      const o = context.createOscillator();
      o.type = type; o.frequency.value = frequency;
      if (detune && o.detune) o.detune.value = detune;
      return o;
    }
    function build() {
      const now = context.currentTime, nodes = [], sources = [], bends = [];
      const keep = node => { nodes.push(node); return node; };
      const start = source => { sources.push(source); nodes.push(source); source.start(now + .01); return source; };
      const boost = keep(context.createGain()); boost.gain.value = 1; boost.connect(output);
      const out = keep(context.createGain()); out.gain.value = 0; out.connect(boost);
      const tone = keep(context.createBiquadFilter()); tone.type = 'lowpass'; tone.frequency.value = 700; tone.Q.value = .4;
      tone.connect(out);
      const dry = keep(context.createGain()); dry.gain.value = .8; dry.connect(tone);
      let wet = null;
      if (reverb && typeof context.createConvolver === 'function') {
        try {
          const conv = keep(context.createConvolver()); conv.buffer = impulse(3.4);
          wet = keep(context.createGain()); wet.gain.value = .55; wet.connect(conv); conv.connect(out);
        } catch (error) { wet = null; }
      }
      const send = (node, dryAmount, wetAmount) => {
        const d = keep(context.createGain()); d.gain.value = dryAmount; node.connect(d); d.connect(dry);
        if (wet && wetAmount) { const w = keep(context.createGain()); w.gain.value = wetAmount; node.connect(w); w.connect(wet); }
      };

      // Sub drone: D1 and A1 a hair apart, breathing on a slow LFO.
      const drone = keep(context.createGain()); drone.gain.value = .55; send(drone, 1, .15);
      const breath = start(osc('sine', .055)), depth = keep(context.createGain()); depth.gain.value = .22;
      breath.connect(depth); depth.connect(drone.gain);
      for (const [type, note, cents, amount] of [['sine', 26, 0, .6], ['triangle', 33, 6, .32], ['sine', 38, -4, .4]]) {
        const o = start(osc(type, midi(note), cents)), a = keep(context.createGain()); a.gain.value = amount;
        o.connect(a); a.connect(drone); bends.push(o);
      }

      // Pad: three chord voices, two detuned saws each, through a dark low-pass that drifts.
      const pad = keep(context.createGain()); pad.gain.value = .5;
      const padTone = keep(context.createBiquadFilter()); padTone.type = 'lowpass'; padTone.frequency.value = 520; padTone.Q.value = .7;
      pad.connect(padTone); send(padTone, .7, .6);
      const drift = start(osc('sine', .031)), driftDepth = keep(context.createGain()); driftDepth.gain.value = 180;
      drift.connect(driftDepth); driftDepth.connect(padTone.frequency);
      const voices = CHORDS[mix.chord].map(note => {
        const pair = [-7, 7].map(cents => {
          const o = start(osc('sawtooth', midi(note), cents)), a = keep(context.createGain()); a.gain.value = .045;
          o.connect(a); a.connect(pad); bends.push(o); return o;
        });
        return pair;
      });

      const bells = keep(context.createGain()); bells.gain.value = .9; send(bells, .35, 1);
      g = { now, nodes, sources, bends, out, boost, tone, dry, wet, pad, padTone, voices, bells };
      mix.nextChord = now + rand(12, 20); mix.nextBell = now + rand(3, 7);
      return g;
    }
    function teardown() {
      if (!g) return;
      const end = context.currentTime + .05;
      for (const source of g.sources) { try { source.stop(end); } catch (error) { /* Already stopped. */ } }
      const nodes = g.nodes; g = null;
      // The bus is already silent here (idle) or fading in 50 ms (stop), so the graph can be let go at once.
      if (swell) endSwell(true);
      for (const node of nodes) { try { node.disconnect(); } catch (error) { /* Gone. */ } }
      mix.level = 0;
    }

    /* ---------- the moving parts ---------- */
    function nextChord(now) {
      let next = mix.chord;
      while (next === mix.chord) next = Math.floor(chance() * CHORDS.length);
      mix.chord = next;
      if (!swell || !swell.release) glideTo(CHORDS[next], now, 2.4);
      mix.nextChord = now + rand(12, 20);
    }
    function glideTo(notes, now, tau) {
      if (!g) return;
      g.voices.forEach((pair, i) => pair.forEach(o => param(o.frequency, midi(notes[i]), now, tau)));
    }
    // A music-box bell: a sine and an inharmonic partial, struck and left to ring into the reverb.
    function bell(now) {
      if (!g) return;
      const at = now + LOOK, note = BELL[Math.floor(chance() * BELL.length)], f = midi(note);
      const a = context.createGain(), b = context.createOscillator(), p = context.createOscillator();
      b.type = 'sine'; b.frequency.value = f; p.type = 'sine'; p.frequency.value = f * 2.76;
      const pa = context.createGain(); pa.gain.value = .25;
      const loud = rand(.06, .1) * (input.effects ? 1 : .6);
      a.gain.value = 0;
      a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(loud, at + .006);
      a.gain.setTargetAtTime(0, at + .01, .7);
      b.connect(a); p.connect(pa); pa.connect(a); a.connect(g.bells);
      const end = at + 4.5;
      b.start(at); p.start(at); b.stop(end); p.stop(end);
      b.onended = () => { b.onended = null; for (const n of [b, p, pa, a]) { try { n.disconnect(); } catch (e) { /* Gone. */ } } };
      mix.bells++;
      mix.nextBell = now + rand(4, 9) * (input.danger > .4 ? .7 : 1);
    }

    /* ---------- swells: the moment something starts ---------- */
    function swellOf(kind, strength) {
      const shape = SWELLS[kind] || SWELLS.scare;
      const k = clamp(Number.isFinite(strength) ? strength : 1, 0, 1) * shape[0] * (input.effects ? 1 : LEVEL.soft);
      return { k, rise: shape[1], hold: shape[2], fall: shape[3], cents: shape[4] };
    }
    // The whole swell is written onto the audio clock when it starts (boost, bend, layer, stops), so a stalled frame
    // loop (a hidden tab, a long hitch) can never leave the score stuck at its peak.
    function ramp(p, now, points) {
      if (!p) return;
      if (typeof p.cancelScheduledValues === 'function') p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      for (const [value, at] of points) p.linearRampToValueAtTime(value, Math.max(now + .005, at));
    }
    function shape(w, now) {
      const boost = 1 + (LEVEL.peak / LEVEL.play - 1) * w.k, rise = Math.max(now + .02, w.riseEnd);
      ramp(g.boost.gain, now, [[boost, rise], [boost, w.peakEnd], [1, w.end]]);
      if (!w.release) for (const o of g.bends) ramp(o.detune, now, [[w.bend * .35, rise], [w.bend, w.peakEnd], [0, w.end]]);
      if (w.top) {
        ramp(w.top.gain, now, [[.55 * w.k, rise], [.7 * w.k, w.peakEnd], [0, w.end]]);
        for (const o of w.sources) o.stop(w.end + .05);
      }
    }
    function startSwell(kind, strength) {
      if (!mix.enabled || !input.active) return null;
      if (!g) build();
      const now = context.currentTime, s = swellOf(kind, strength), release = RELEASE.has(kind);
      // A swell still climbing or holding just grows and lasts longer; it is never stacked.
      if (swell && now < swell.peakEnd) {
        const w = swell;
        w.k = Math.max(w.k, s.k); w.kind = kind; w.bend = Math.abs(s.cents * w.k) > Math.abs(w.bend) ? s.cents * w.k : w.bend;
        w.riseEnd = Math.max(w.riseEnd, now + s.rise * .5);
        w.peakEnd = Math.max(w.peakEnd, now + s.rise + s.hold); w.end = w.peakEnd + Math.max(w.fall, s.fall);
        shape(w, now);
        return w.id;
      }
      if (swell) endSwell(true);
      const peakEnd = now + s.rise + s.hold;
      const w = swell = { id: ++mix.swells, kind, k: s.k, release, at: now, riseEnd: now + s.rise, peakEnd,
        end: peakEnd + s.fall, fall: s.fall, bend: s.cents * s.k, nodes: [], sources: [], top: null, resolved: false };
      // Up for a horror, down when you go down, home to the major chord on a win.
      if (release) glideTo([50, 54, 57], now, .5);
      param(g.tone.frequency, release ? 2200 : 900 + 2600 * s.k, now, s.rise / 2);
      if (!release) layer(now, w);
      shape(w, now);
      return w.id;
    }
    // Over the bed: a tremolo string cluster (minor seconds) that climbs, and a noise riser that opens.
    function layer(now, w) {
      const keep = n => { w.nodes.push(n); return n; }, run = o => { w.sources.push(o); keep(o); return o; };
      const top = keep(context.createGain()); top.gain.value = 0; top.connect(g.dry);
      if (g.wet) { const w2 = keep(context.createGain()); w2.gain.value = .7; top.connect(w2); w2.connect(g.wet); }
      const trem = run(osc('sine', 7.5)), tremDepth = keep(context.createGain()); tremDepth.gain.value = .5;
      const strings = keep(context.createGain()); strings.gain.value = .5;
      trem.connect(tremDepth); tremDepth.connect(strings.gain);
      const band = keep(context.createBiquadFilter()); band.type = 'bandpass'; band.frequency.value = 1400; band.Q.value = .8;
      strings.connect(band); band.connect(top);
      for (const note of CLUSTER) {
        const cents = rand(-9, 9), o = run(osc('sawtooth', midi(note) / (w.k > .7 ? 1 : 2), cents));
        const a = keep(context.createGain());
        a.gain.value = .065;
        o.detune.setValueAtTime(cents - 200, now);
        o.detune.linearRampToValueAtTime(cents + Math.max(200, w.bend), w.peakEnd);
        o.connect(a); a.connect(strings);
      }
      const hiss = run(context.createBufferSource()); hiss.buffer = noiseBuffer(); hiss.loop = true;
      const hp = keep(context.createBiquadFilter()); hp.type = 'bandpass'; hp.Q.value = 1.6;
      hp.frequency.setValueAtTime(380, now); hp.frequency.exponentialRampToValueAtTime(3800, w.peakEnd);
      const ha = keep(context.createGain()); ha.gain.value = 0;
      ha.gain.setValueAtTime(0, now); ha.gain.linearRampToValueAtTime(.1 * w.k, w.peakEnd);
      hiss.connect(hp); hp.connect(ha); ha.connect(top);
      w.top = top;
      for (const o of w.sources) o.start(now);
      // Let go of the layer once its last sound has stopped.
      const last = w.sources[0], nodes = w.nodes;
      last.onended = () => { last.onended = null; for (const n of nodes) { try { n.disconnect(); } catch (e) { /* Gone. */ } } };
    }
    // cut: a new swell, stop() or teardown takes over; the old one fades in 80 ms instead of clicking.
    function endSwell(cut) {
      const w = swell; if (!w) return;
      swell = null;
      const now = context.currentTime;
      if (!cut) return;
      if (g) {
        ramp(g.boost.gain, now, [[1, now + .08]]);
        if (!w.release) for (const o of g.bends) ramp(o.detune, now, [[0, now + .3]]);
        if (w.top) ramp(w.top.gain, now, [[0, now + .08]]);
      }
      for (const o of w.sources) { try { o.stop(now + .1); } catch (error) { /* Already stopped. */ } }
      if (!g) for (const n of w.nodes) { try { n.disconnect(); } catch (e) { /* Gone. */ } }
    }
    function swellLevel(now) {
      const w = swell;
      if (!w || now < w.at) return 0;
      if (now < w.riseEnd) return w.k * (now - w.at) / Math.max(.02, w.riseEnd - w.at);
      if (now < w.peakEnd) return w.k;
      if (now < w.end) return w.k * (w.end - now) / Math.max(.05, w.end - w.peakEnd);
      return 0;
    }

    /* ---------- the frame ---------- */
    function update(dt, state) {
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, .25) : 0;
      if (state) {
        input.active = !!state.active; input.paused = !!state.paused; input.chase = !!state.chase;
        input.danger = unit(state.danger, 0); input.dread = unit(state.dread, 0);
        input.effects = state.effects !== false;
      }
      // Levels move on the audio clock, not the frame's (clamped) step, so a slow frame rate never drags a swell.
      const now = context.currentTime;
      if (context.state === 'closed') return;
      if (!(mix.last >= 0) || now < mix.last) mix.last = now - step;
      if (now - mix.last < CONTROL) return;
      const span = Math.min(.5, now - mix.last); mix.last = now;
      const threat = Math.max(input.danger, input.dread);
      const base = !mix.enabled ? 0 : input.active ? LEVEL.play + (LEVEL.danger - LEVEL.play) * threat : input.paused ? LEVEL.pause : 0;
      // Under the chase bed the pad steps back so the two never fight. Swells ride on top (the boost stage).
      mix.target = base * (input.chase ? .75 : 1) * (input.effects ? 1 : .85);
      if (!g) {
        // A suspended live context (autoplay) waits; an offline one is always 'suspended' between renders.
        if (mix.target > .001 && (context.state !== 'suspended' || typeof context.startRendering === 'function')) build();
        else return;
      }
      if (swell && swell.release && !swell.resolved && now >= swell.peakEnd) { swell.resolved = true; glideTo(CHORDS[mix.chord], now, 1.6); }
      if (swell && now >= swell.end) { endSwell(false); mix.tone = -1; }
      mix.level = follow(mix.level, mix.target, span, mix.target > mix.level ? .25 : input.active ? .8 : 1.4);
      g.out.gain.setTargetAtTime(mix.level, now, .06);
      const tone = 650 + 650 * threat;
      if (!swell && Math.abs(tone - mix.tone) > 40) { mix.tone = tone; param(g.tone.frequency, tone, now, 1.2); }
      if (input.active) {
        if (now >= mix.nextChord) nextChord(now);
        if (now >= mix.nextBell) bell(now);
      }
      if (!swell && mix.target < .002 && mix.level < .003) {
        mix.idle += span;
        if (mix.idle > IDLE) teardown();
      } else mix.idle = 0;
    }
    function stop() {
      if (swell) endSwell(true);
      if (g) {
        const now = context.currentTime;
        param(g.out.gain, 0, now, .05);
        teardown();
      }
      mix.level = mix.target = 0; mix.idle = 0;
    }
    function setEnabled(on) { mix.enabled = on !== false; if (!mix.enabled) stop(); return mix.enabled; }
    function snapshot() {
      const now = context.currentTime, lift = swellLevel(now), boost = 1 + (LEVEL.peak / LEVEL.play - 1) * lift;
      // level: what the bus plays at now (bed x swell boost); bed: the bed alone.
      return {
        built: !!g, enabled: mix.enabled, level: mix.level * boost, bed: mix.level, target: mix.target, chord: mix.chord,
        bells: mix.bells, swells: mix.swells, nodes: g ? g.nodes.length : 0,
        swell: swell ? { id: swell.id, kind: swell.kind, k: swell.k, lift,
          left: Math.max(0, swell.end - now) } : null,
        bend: g && g.bends[0] && g.bends[0].detune ? g.bends[0].detune.value : 0
      };
    }
    return Object.freeze({ update, swell: startSwell, stop, setEnabled, snapshot });
  }

  return Object.freeze({ create, LEVEL, SWELLS: Object.keys(SWELLS) });
});
