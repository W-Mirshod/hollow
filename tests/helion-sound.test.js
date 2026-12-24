'use strict';
// The sound of Helion (public/helion/sound.js) without a browser: that every voice is sound and not a click, and that what
// plays them keeps to its budget, follows the story, and leaves nothing behind. It is heard through scripts/helion/sound-ear.mjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const P = require('../public/helion/map.js'); require('../public/helion/sound.js');
const S = P.sound, LOOPS = ['wind', 'hum', 'flute', 'deep', 'sheet', 'sung', 'sun', 'day', 'chain', 'burning', 'grind', 'hinge', 'fall'];

const loud = (x, from, to) => { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return 10 * Math.log10(s / (to - from) + 1e-12); };
const numbers = seed => () => (seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296;
async function city({ lite = false, seed = 5 } = {}) {
  const { Ear } = await import('../scripts/helion/sound-ear.mjs'), ac = new Ear(16000), a = { ac, out: ac.destination };
  const sound = S({ audio: () => a, quality: () => lite ? 'low' : 'high', creepy: () => true }, { random: numbers(seed) }); await sound.load();
  const state = { k: 0, stage: 0, dawn: 0, mirrors: [0, 0, 0], burn: 0, up: {}, gate: 0, bell: 1e9 }, ear = { x: 0, y: 1.68, z: 300, yaw: 0 };
  // One stretch of play; most: how many voices at once, heard: all that were.
  const it = { ac, sound, state, ear, most: 0, heard: {}, last: new Set(), run(seconds, each) { return ac.render(seconds, t => { if (each) each(t); sound.update(1 / 60, state, ear); const q = sound.snapshot(); it.most = Math.max(it.most, q.voices.length + q.beds.length); for (const n of [...q.voices, ...q.beds]) it.heard[n] = Math.max(it.heard[n] || 0, q.voices.filter(v => v === n).length || 1); }); } };
  return it;
}

test('every voice is finite, as loud as it says, without a click at its ends or where it goes round, and all fit in memory', () => {
  for (const lite of [false, true]) {
    let bytes = 0;
    for (const name of Object.keys(S.VOICES)) S.bake(name, 7, lite, (n, i, rate, ch) => {
      assert.ok(ch.length <= (lite ? 1 : 2) && rate >= 8000, n);
      for (const x of ch) {
        bytes += x.length * 4; let top = 0, mean = 0, near = 0; const l = x.length; for (const v of x) { top = Math.max(top, Math.abs(v)); mean += v / l; }
        assert.ok(top > .2 && top <= 1.0001, `${n} ${i}: peak ${top}`); assert.ok(Math.abs(mean) < .004, `${n} ${i}: leans to one side by ${mean}`);
        if (LOOPS.includes(n)) { for (let k = 1; k < 400; k++) near = Math.max(near, Math.abs(x[k] - x[k - 1]), Math.abs(x[l - k] - x[l - k - 1])); assert.ok(Math.abs(x[0] - x[l - 1]) < near * 1.6, `${n} ${i}: a step where it goes round`); }
        else assert.ok(Math.abs(x[0]) < .02 && Math.abs(x[l - 1]) < .002, `${n} ${i}: does not begin and end in silence`);
      }
    });
    assert.ok(bytes < (lite ? 18.5e6 : 33e6), `${(bytes / 1e6).toFixed(1)} MB of voices`);
  }
});

test('the workshop needs nothing but its own text, which is all its worker is given', () => {
  const box = vm.createContext({}), W = vm.runInContext(`(${S.workshop})()`, box); let a, b; W.bake('tick', 3, false, (n, i, rate, ch) => { if (!i) a = ch[0]; }); S.bake('tick', 3, false, (n, i, rate, ch) => { if (!i) b = ch[0]; });
  assert.equal(a.length, b.length); assert.ok(b.every((v, i) => v === a[i])); assert.equal(W.room(8000, .5, 1).length, 2);
});

test('every land has a sound, and names only voices there are', () => {
  for (const [land, L] of Object.entries(S.LANDS)) { assert.equal(L.wind.length, 6, land); for (const [name] of L.life) assert.ok(S.VOICES[name], `${land}: ${name}`); }
  const met = new Set(); for (let x = -4500; x < 4500; x += 230) for (let z = 0; z < 8800; z += 230) { const m = {}; P.landAt(x, z, m); for (const n in m) if (m[n] > .5) met.add(n); }
  for (const n of met) assert.ok(S.LANDS[n], `no sound for ${n}`);
});

test('without audio it is silent and does not mind', async () => {
  const s = S({ audio: () => null, quality: () => 'low' }); s.update(.016, null, { x: 0, y: 1.7, z: 0, yaw: 0 }); s.on('bell', 0, 0, 0); s.setIndoors(1); s.stop(); s.free(); assert.equal(s.snapshot().built, false);
});

test('a loud minute keeps to its number of voices, says nothing it should not, and leaves no node behind', async () => {
  for (const lite of [false, true]) {
    const c = await city({ lite }); c.state.mirrors = [1, 1, 1]; c.state.stage = 2; c.state.burn = .3; c.ear.z = 20; let n = 0; const all = ['turn', 'catch', 'beam', 'hiccup', 'slab', 'bell', 'tear', 'mourner', 'shade-rise', 'shade-hiss', 'boss-come', 'boss-roar', 'boss-down', 'burn', 'freed', 'sea-fall', 'gate', 'step', 'crows', 'river', 'salt', 'stone', 'gold', 'toString', 'no such thing'];
    const [l, r] = c.run(8, t => { if (t * 6 > n) { c.sound.on(all[n % all.length], (n * 7 % 20) - 10, 1, 10 + n % 9, .5); n++; } }); assert.ok(c.most <= (lite ? 9 : 14), `${c.most} voices`); assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite));
    c.run(.4); assert.ok(c.sound.snapshot().heads >= (lite ? 0 : 7), 'a head was not given back');
    c.sound.stop(); c.ac.render(.7); assert.equal(c.ac.nodes, 0, 'nodes left hanging'); assert.equal(c.ac.started.size, 0, 'sources left running'); c.sound.free(); assert.equal(c.sound.snapshot().ready, 0);
  }
});

test('the story is heard from its numbers alone, and nothing twice when it is told as well', async () => {
  const c = await city(); Object.assign(c.ear, { x: P.MIRRORS[0].crank.x + 2, z: P.MIRRORS[0].crank.z + 2 }); c.run(1); assert.ok(!c.heard.chain);
  let pawls = 0, had = 0; c.run(3, t => { c.state.mirrors[0] = Math.min(.99, (t - 1) / 9); const q = c.sound.snapshot().voices.filter(v => v === 'pawl').length; if (q > had) pawls++; had = q; }); assert.ok(c.heard.chain && c.heard.pawl, 'the crank'); assert.ok(pawls >= 5, `${pawls} teeth`);
  c.run(1.5); assert.ok(!c.sound.snapshot().beds.includes('chain'), 'the chain stands when nobody turns');
  c.state.bell = 0; c.sound.on('bell', P.PLACES.bell.x, 4, P.PLACES.bell.z); c.run(.6, () => { c.state.bell += 1 / 60; }); assert.equal(c.sound.snapshot().voices.filter(v => v === 'bell').length, 2, 'the bell and its answer from the wave, once');
  c.state.mirrors[0] = 1; c.run(2); assert.ok(c.heard.sung0, 'the beam sings');
  Object.assign(c.ear, { x: 0, z: -400 }); c.run(4, t => { c.state.gate = Math.min(1, c.state.gate + 1 / 150); }); assert.ok(c.heard.hinge && c.heard.boom, 'the gate');
});

test('at totality the wind stops, the sea beats every nine seconds and between its strokes it is still; dawn brings water, then gulls', async () => {
  const c = await city(); c.state.stage = 2; const [before] = c.run(6); c.state.stage = 3; c.state.k = 1; c.run(8);
  let beats = 0, had = c.sound.snapshot().voices.includes('pulse'); const [still] = c.run(18, () => { const q = c.sound.snapshot().voices.includes('pulse'); if (q && !had) beats++; had = q; }); assert.equal(beats, 2); assert.ok(!c.sound.snapshot().beds.includes('wind1'), 'the wind');
  const quiet = Math.min(...Array.from({ length: 17 }, (_, i) => loud(still, i * 16000, i * 16000 + 16000))); assert.ok(quiet < loud(before, 32000, 96000) - 14, `${quiet.toFixed(0)} dB between the strokes`);
  c.state.stage = 4; c.sound.on('sea-fall'); c.heard = {}; c.run(14, () => { c.state.dawn = Math.min(1, c.state.dawn + 1 / 500); }); assert.ok(c.heard.fall && c.heard.collapse && c.heard.gull && c.heard.day);
});
