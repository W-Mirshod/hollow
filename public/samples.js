/* The recorded sounds: guns, handling, footsteps, monsters' throats, the danger hits and the dread that carries from far
   away (audio/fx/, built from public-domain recordings by scripts/audio/; see CREDITS.html there).
   A pack is one mp3 of many takes. create({context, output}) then load('guns', ...); until a pack is there, and wherever
   the browser cannot decode it, take() answers null and the caller keeps its synthesized sound.
   play() and at() are ready-made one-shots, flat and placed. space() is the air of the place: one shared reverb that
   the far sounds lean on. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.HollowSamples = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_VOICES = 20, LEAD = .004, STEAL = .02, LOUDNESS_HZ = 50;
  // Which recorded throat a monster speaks with, and how fast it is played (lower and slower for the big ones).
  const THROATS = Object.freeze({
    zombie: ['dead', 1], burnt: ['dead', .9], ashen: ['dead', 1.05], ringer: ['dead', .84],
    ghoul: ['wet', .92], drowned: ['wet', 1], mimic: ['wet', 1.08], maw: ['wet', .8],
    crawler: ['hound', 1.06], hound: ['hound', .96],
    colossus: ['giant', .9], eclipsed: ['giant', .86], mother: ['giant', .96], brute: ['giant', 1.08], butcher: ['giant', 1.02],
    shade: ['shade', .96], grinner: ['shade', .88], lurker: ['shade', 1.06], wraith: ['shade', .82],
    fiend: ['wing', .94], skull: ['wing', 1.1], stonewing: ['wing', .86], mourner: ['wing', .9],
    follower: ['stalk', 1]
  });
  // The game's cues, in the five things a throat was recorded doing.
  const MOODS = Object.freeze({
    idle: 'idle', breath: 'idle', moan: 'idle', whisper: 'idle', chatter: 'idle', laugh: 'idle', cry: 'idle',
    spot: 'alert', notice: 'alert', wake: 'alert', howl: 'alert', scream: 'alert', alert: 'alert',
    attack: 'attack', snarl: 'attack', chase: 'attack', growl: 'attack', pain: 'pain', death: 'death'
  });
  // [length s, how fast it dies, tone Hz, first echo s, echoes, level]: a plain answers late and thin, a cave at once.
  const SPACES = Object.freeze({
    plain: [2.2, 2.6, 1500, .19, 3, .5], city: [1.9, 1.9, 2300, .06, 7, .62], cave: [2.8, 2.7, 1900, .025, 9, .8], hall: [1.4, 1.3, 2600, .012, 8, .6]
  });
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const number = (value, fallback) => Number.isFinite(value) ? value : fallback;

  function create({ context, output, random = Math.random, rate = 32000, space: roomy = true, voices: most = MAX_VOICES } = {}) {
    if (!context || typeof context.createGain !== 'function' || typeof context.createBufferSource !== 'function' || !output) {
      throw new TypeError('HollowSamples needs an AudioContext and a node to play into');
    }
    const packs = new Map(), loading = new Map(), last = new Map(), voices = new Set(), airs = new Map(), wanted = new Set();
    let index = null, asking = null, base = '', stamp = url => url, air = null, steals = 0;
    const chance = () => clamp(number(random(), .5), 0, .999999), rand = (a, b) => a + chance() * (b - a);
    const asleep = () => context.state === 'closed' || context.state === 'interrupted' ||
      (context.state === 'suspended' && typeof context.startRendering !== 'function');

    /* ---------- the packs ---------- */
    function from(url, stamped) { base = url; if (typeof stamped === 'function') stamp = stamped; return api; }
    async function get(file) {
      const response = await fetch(stamp(base + file));
      if (!response.ok) throw new Error(file + ': HTTP ' + response.status);
      return response;
    }
    function catalogue() {
      return asking || (asking = get('index.json').then(r => r.json()).then(found => (index = found))
        .catch(error => { asking = null; throw error; }));
    }
    // mp3 decoders disagree on how much silence they leave at the front; every pack opens with one click to measure from.
    function sync(buffer) {
      const data = buffer.getChannelData(0), end = Math.min(data.length, Math.floor(buffer.sampleRate * .2));
      for (let i = 0; i < end; i++) if (Math.abs(data[i]) > .3) return i / buffer.sampleRate;
      return index && index.mark || 0;
    }
    function adopt(name, buffer, takes, mark = sync(buffer)) {
      const sounds = {};
      for (const [key, list] of Object.entries(takes)) sounds[key] = list.map(([at, length]) => ({ buffer, at: at + mark, length, rate: 1, loudness: null }));
      packs.set(name, sounds);
      return sounds;
    }
    function one(name) {
      if (packs.has(name)) return Promise.resolve(true);
      if (loading.has(name)) return loading.get(name);
      const job = (async () => {
        try {
          const takes = (index || await catalogue()).packs[name];
          if (!takes) return false;
          const bytes = await (await get(name + '.mp3')).arrayBuffer();
          // Decoded at the recordings' own rate, not the speakers': a third less memory.
          const Offline = typeof OfflineAudioContext === 'function' ? OfflineAudioContext : null, decoder = Offline ? new Offline(1, 1, rate) : context;
          const buffer = await new Promise((resolve, reject) => decoder.decodeAudioData(bytes, resolve, reject));
          if (loading.has(name)) adopt(name, buffer, takes);
          return packs.has(name);
        } catch (error) {
          if (typeof console !== 'undefined') console.warn('[The Hollow] recorded sounds skipped:', name, error);
          return false;
        } finally { loading.delete(name); }
      })();
      loading.set(name, job);
      return job;
    }
    // One after the other, in the order asked: the first ones matter most, and a phone decodes one file at a time.
    async function load(...names) {
      let done = 0;
      for (const name of names) wanted.add(name);
      for (const name of names) if (wanted.has(name) && await one(name)) done++;
      return done;
    }
    // Lets a level's monsters go when the next level has others.
    function drop(...names) { for (const name of names) { packs.delete(name); loading.delete(name); wanted.delete(name); } }
    const has = name => packs.has(name);
    const throats = kinds => [...new Set(kinds.map(kind => THROATS[kind] && THROATS[kind][0]).filter(Boolean))];

    /* ---------- takes ---------- */
    // One take of a sound, never the same one twice running; null while its pack is not there.
    function take(pack, name, nth) {
      const list = packs.has(pack) ? packs.get(pack)[name] : null;
      if (!list || !list.length) return null;
      const key = pack + ':' + name;
      let i = Number.isInteger(nth) ? nth % list.length : Math.floor(chance() * list.length);
      if (nth === undefined && list.length > 1 && i === last.get(key)) i = (i + 1 + Math.floor(chance() * (list.length - 1))) % list.length;
      last.set(key, i);
      return list[i];
    }
    // How loud a take is, 50 times a second, so a mouth can move with the voice coming out of it. Measured once.
    function heard(t) {
      if (t.loudness) return t.loudness;
      const data = t.buffer.getChannelData(0), sr = t.buffer.sampleRate, hop = Math.max(1, Math.floor(sr / LOUDNESS_HZ));
      const first = Math.floor(t.at * sr), curve = new Float32Array(Math.max(1, Math.floor(t.length * LOUDNESS_HZ)));
      let top = 1e-6;
      for (let i = 0; i < curve.length; i++) {
        let sum = 0;
        for (let j = first + i * hop, end = Math.min(data.length, j + hop); j < end; j += 2) sum += data[j] * data[j];
        curve[i] = Math.sqrt(sum * 2 / hop);
        if (curve[i] > top) top = curve[i];
      }
      for (let i = 0; i < curve.length; i++) curve[i] /= top;
      return (t.loudness = curve);
    }
    // A monster's voice (audio.js asks): its own throat at its own size.
    function voice(species, cue) {
      const throat = typeof species === 'string' && THROATS[species], mood = MOODS[cue];
      if (!throat || !mood) return null;
      const t = take(throat[0], mood);
      return t ? { buffer: t.buffer, at: t.at, length: t.length, rate: throat[1], loudness: heard(t), recorded: true } : null;
    }

    /* ---------- the air of the place ---------- */
    function impulse(kind) {
      if (airs.has(kind)) return airs.get(kind);
      const [length, rt, tone, first, echoes] = SPACES[kind], sr = context.sampleRate, n = Math.floor(sr * length);
      const buffer = context.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let low = 0, energy = 0, s = 0x2f6e2b1 + ch * 7919;
        const white = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 2147483648 - 1; };
        for (let i = 0; i < n; i++) {
          const t = i / sr, pole = 1 - Math.exp(-2 * Math.PI * tone * Math.exp(-t / rt) / sr);
          low += pole * (white() - low);
          data[i] = low * Math.exp(-6.9 * t / rt) * Math.min(1, t / (first * 2)) * Math.min(1, (length - t) / .1);
        }
        // Single walls and hills answering before the rest blurs together.
        for (let e = 0, t = first; e < echoes; e++, t *= 1.55) {
          const at = Math.floor((t + (ch ? .003 : 0) + (white() + 1) * .004) * sr), span = Math.floor(sr * .006);
          for (let i = 0; i < span && at + i < n; i++) data[at + i] += white() * (1 - i / span) * .5 * Math.pow(.72, e) * (tone / 2600);
        }
        for (let i = 0; i < n; i++) energy += data[i] * data[i];
        const k = 1 / Math.sqrt(energy);
        for (let i = 0; i < n; i++) data[i] *= k;
      }
      airs.set(kind, buffer);
      return buffer;
    }
    // Sends go into space().input. The convolver is only there while a place is set; a phone may do without (roomy: false).
    function space(kind) {
      if (kind === undefined) return air;
      if (air && air.kind === kind) return air;
      if (air) { const old = air; air = null; try { old.input.disconnect(); old.wet.gain.setTargetAtTime(0, context.currentTime, .1); } catch (error) { /* Gone. */ }
        setTimeout(() => { try { old.verb.disconnect(); old.wet.disconnect(); } catch (error) { /* Gone. */ } }, 900); }
      if (!roomy || !SPACES[kind] || typeof context.createConvolver !== 'function') return null;
      const input = context.createGain(), verb = context.createConvolver(), wet = context.createGain();
      verb.normalize = false; verb.buffer = impulse(kind); wet.gain.value = SPACES[kind][5];
      input.connect(verb); verb.connect(wet); wet.connect(output);
      return (air = { kind, input, verb, wet });
    }
    // Air takes the highs and leaves the echo: how much of a sound at `d` metres comes back off the place.
    const wetness = d => clamp(.12 + d / 45, .12, .95);

    /* ---------- ready-made one-shots ---------- */
    function end(v) {
      if (v.closed) return;
      v.closed = true; voices.delete(v);
      for (const node of v.nodes) { try { node.disconnect(); } catch (error) { /* Gone. */ } }
    }
    function room(priority) {
      const now = context.currentTime;
      for (const v of voices) if (v.end + .3 < now) end(v);
      if (voices.size < most) return true;
      let victim = null;
      for (const v of voices) if (!victim || v.priority < victim.priority) victim = v;
      if (victim.priority > priority) return false;
      steals++; fade(victim, STEAL);
      return true;
    }
    function fade(v, seconds = .08) {
      if (!v || v.closed) return;
      const now = context.currentTime, g = v.gain.gain;
      if (g.cancelScheduledValues) g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + seconds);
      try { v.source.stop(now + seconds + .01); } catch (error) { /* Already over. */ }
      voices.delete(v); v.end = now + seconds;
    }
    // t: a take. options: gain, rate, delay, length (cut short), fade, lowpass, wet (send into the air), priority, to.
    function sound(t, options, place) {
      if (!t || asleep()) return null;
      const o = options || {}, gain = number(o.gain, 1), priority = number(o.priority, 1);
      if (!(gain > .0005) || !room(priority)) return null;
      const speed = clamp(number(o.rate, 1) * t.rate, .25, 4), at = context.currentTime + LEAD + Math.max(0, number(o.delay, 0));
      const length = Math.min(t.length, number(o.length, Infinity) * speed), source = context.createBufferSource(), level = context.createGain();
      const v = { nodes: [source, level], source, gain: level, priority, end: at + length / speed, closed: false, name: o.name || '' };
      source.buffer = t.buffer; source.playbackRate.value = speed; level.gain.value = gain;
      source.connect(level);
      let tail = level;
      if (o.lowpass) {
        const f = context.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = clamp(o.lowpass, 60, context.sampleRate * .45); f.Q.value = .5;
        tail.connect(f); v.nodes.push(f); tail = f;
      }
      if (place) {
        const p = context.createPanner(); p.panningModel = o.hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'exponential';
        p.refDistance = number(o.ref, 2.2); p.rolloffFactor = number(o.rolloff, 1.2); p.maxDistance = 90;
        if (p.positionX) { p.positionX.value = place.x; p.positionY.value = place.y; p.positionZ.value = place.z; } else p.setPosition(place.x, place.y, place.z);
        tail.connect(p); v.nodes.push(p); tail = p; v.panner = p;
      } else if (o.pan && context.createStereoPanner) {
        const p = context.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); tail.connect(p); v.nodes.push(p); tail = p;
      }
      tail.connect(o.to || output);
      if (o.wet > .01 && air) { const s = context.createGain(); s.gain.value = o.wet; tail.connect(s); s.connect(air.input); v.nodes.push(s); }
      if (o.length < t.length) { level.gain.setValueAtTime(gain, Math.max(at, v.end - .08)); level.gain.linearRampToValueAtTime(0, v.end); }
      source.onended = () => end(v);
      source.start(at, t.at, length);
      voices.add(v);
      return v;
    }
    const play = (pack, name, options) => sound(take(pack, name, options && options.nth), options, null);
    function at(pack, name, x, y, z, options) {
      if (![x, y, z].every(Number.isFinite)) return null;
      return sound(take(pack, name, options && options.nth), options, { x, y, z });
    }
    // A seamless bed: the take holds `period` seconds of loop and a little over. The caller moves its gain.
    function loop(pack, name, period, to = output) {
      const t = take(pack, name);
      if (!t || asleep()) return null;
      const source = context.createBufferSource(), gain = context.createGain(), begin = t.at + .1;
      source.buffer = t.buffer; source.loop = true; source.loopStart = begin; source.loopEnd = begin + period; gain.gain.value = 0;
      source.connect(gain); gain.connect(to); source.start(context.currentTime + LEAD, begin);
      const stop = (seconds = 1) => { const now = context.currentTime; gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0, now + seconds);
        try { source.stop(now + seconds + .02); } catch (error) { /* Already over. */ } source.onended = () => { source.disconnect(); gain.disconnect(); }; };
      return { gain, source, stop };
    }
    function stop() { for (const v of [...voices]) fade(v, .05); }
    function snapshot() {
      let seconds = 0;
      const seen = new Set();
      for (const sounds of packs.values()) for (const list of Object.values(sounds)) for (const t of list) if (!seen.has(t.buffer)) { seen.add(t.buffer); seconds += t.buffer.duration || 0; }
      return { packs: [...packs.keys()], loading: [...loading.keys()], voices: voices.size, maxVoices: most, steals, space: air ? air.kind : null,
        megabytes: Math.round(seconds * rate * 4 / 1048576 * 10) / 10 };
    }
    const api = Object.freeze({ from, load, drop, has, adopt, throats, take, voice, heard, space, wetness, play, at, sound, loop, fade, stop, snapshot, rand });
    return api;
  }
  return Object.freeze({ create, THROATS, MOODS, SPACES: Object.freeze(Object.keys(SPACES)) });
});
