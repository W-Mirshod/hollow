'use strict';
// The Folded Town's sounds (public/town/sound.js): what is worked out, and how it is played, on a pretended AudioContext that
// watches: no number that is none, no source left running, nothing before the first gesture and nothing after the end.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../public/town/all.js');

const shop = P.sound.workshop(), LOOPS = Object.keys(shop.TABLE).filter(n => shop.TABLE[n][4]);

test('every voice is a sound: finite, level, without a click at its ends or at its seam', () => {
  let bytes = 0;
  for (const name in shop.TABLE) shop.bake(name, 7, false, (n, i, rate, d) => {
    let top = 0, sum = 0; for (const v of d) { assert.ok(v === v && Math.abs(v) <= 1.0001, `${name}${i}: ${v}`); top = Math.max(top, Math.abs(v)); sum += v * v; } bytes += d.length * 4; const loud = Math.sqrt(sum / d.length);
    if (shop.TABLE[name][4]) {
      if (!/clock|phone/.test(name)) assert.ok(loud > .17 && loud < .21, `${name}: ${loud}`);
      // (over the seam it jumps no further than it does elsewhere)
      let step = 0; for (let k = 1; k < d.length; k++) step = Math.max(step, Math.abs(d[k] - d[k - 1])); assert.ok(Math.abs(d[0] - d[d.length - 1]) <= step + 1e-6, `${name}: a seam`);
    } else { assert.ok(top > .98 && loud > .02, `${name}${i}: ${loud}`); assert.ok(Math.abs(d[0]) < .02 && Math.abs(d[d.length - 1]) < .02, `${name}${i} begins or ends with a click`); }
  });
  assert.ok(bytes < 12e6, `${(bytes / 1e6).toFixed(1)} MB`);
  for (const kind of ['street', 'under']) for (const ear of shop.room(kind, 24000, 1.5, 3)) { let e = 0; for (const v of ear) { assert.ok(v === v); e += v * v; } assert.ok(Math.abs(e - 1) < 1e-3); }
});

test('the workshop stands on its own, as the worker needs it', () => {
  const alone = new Function('return (' + P.sound.workshop.toString() + ')();')(); let n = 0; alone.bake('tick', 1, true, () => n++); assert.equal(n, 2); assert.deepEqual(Object.keys(alone.TABLE), Object.keys(shop.TABLE));
});

/* ---------- a pretended AudioContext ---------- */
function stage({ state = 'running', rate = 48000 } = {}) {
  const ac = { currentTime: 0, sampleRate: rate, state, running: new Set(), most: 0, made: 0, starts: [], joined: new Set() };
  const number = (v, what) => { assert.ok(Number.isFinite(v), `${what} is ${v}`); return v; };
  const param = (v, name) => { let value = v; return { get value() { return value; }, set value(x) { value = number(x, name); }, last: 0,
    setValueAtTime(x, t) { number(t, name + ' time'); value = number(x, name); }, linearRampToValueAtTime(x, t) { number(t, name + ' time'); value = number(x, name); }, exponentialRampToValueAtTime(x, t) { number(t, name); assert.ok(x > 0); value = x; },
    setTargetAtTime(x, t, tau) { number(t, name + ' time'); assert.ok(number(tau, name + ' tau') > 0); assert.ok(t >= ac.currentTime - 1e-9); value = number(x, name); }, cancelScheduledValues(t) { number(t, name); } }; };
  const node = (kind, more) => { ac.made++; const n = { kind, outs: new Set(), connect(to) { assert.ok(to, kind + ' joined to nothing'); n.outs.add(to); ac.joined.add(n); return to; }, disconnect(to) { if (to) n.outs.delete(to); else n.outs.clear(); if (!n.outs.size) ac.joined.delete(n); }, ...more }; return n; };
  Object.assign(ac, {
    createGain: () => node('gain', { gain: param(1, 'gain') }), createStereoPanner: () => node('pan', { pan: param(0, 'pan') }), createConvolver: () => node('hall', { buffer: null, context: ac }),
    createBiquadFilter: () => node('filter', { type: 'lowpass', frequency: param(350, 'frequency'), Q: param(1, 'Q') }),
    createPanner: () => node('panner', { positionX: param(0, 'x'), positionY: param(0, 'y'), positionZ: param(0, 'z') }),
    createBuffer: (c, n, r) => { const d = Array.from({ length: c }, () => new Float32Array(n)); return { duration: n / r, length: n, sampleRate: r, numberOfChannels: c, getChannelData: k => d[k] }; },
    createBufferSource: () => { const s = node('source', { buffer: null, loop: false, playbackRate: param(1, 'rate'), onended: null, from: null, to: Infinity,
      start(t = 0, at = 0) { assert.equal(s.from, null, 'started twice'); assert.ok(s.buffer, 'a source without a sound'); number(at, 'offset'); s.from = Math.max(number(t, 'start'), ac.currentTime); if (!s.loop) s.to = s.from + s.buffer.duration / s.playbackRate.value; ac.running.add(s); ac.starts.push(s); }, stop(t = 0) { s.to = Math.min(s.to, Math.max(number(t, 'stop'), ac.currentTime)); } }); return s; },
    // Time goes on: what is over says so, as the audio thread does.
    pass(dt) { ac.currentTime += dt; let n = 0; for (const s of [...ac.running]) { if (s.to <= ac.currentTime) { ac.running.delete(s); if (s.onended) s.onended.call(s); } else if (s.from <= ac.currentTime) n++; } ac.most = Math.max(ac.most, n); }
  });
  const out = node('master', { gain: param(1, 'master') }), b = ac.createBuffer(1, rate * 2, rate);
  return { ac, out, noise: b };
}
const world = P.world(7); for (let i = -3; i < 4; i++) for (let j = -4; j < 4; j++) world.masks(world.block(i, j)); for (let i = -2; i < 3; i++) for (let j = 43; j < 47; j++) world.masks(world.block(i, j));
// Walks for a while: from a to b, a frame at a time.
function walk(s, a, from, to, seconds, state = {}, dt = 1 / 60) { const eye = { x: 0, z: 0 }; for (let t = 0; t < seconds; t += dt) { const k = t / seconds; eye.x = from[0] + (to[0] - from[0]) * k; eye.z = from[1] + (to[1] - from[1]) * k; s.update(eye, dt, state); a.ac.pass(dt); } }
async function town(quality = 'high') { const a = stage(), it = { a, on: true, s: null }; it.s = P.sound({ quality, audio: () => it.on ? a : null }); it.s.use(world); await it.s.load(); return it; }

test('nothing sounds before the first gesture, or while the context sleeps; a street does after it', async () => {
  const it = await town(), { a, s } = it; it.on = false; a.ac.made = 0; walk(s, a, [0, 178], [0, 170], 1); assert.equal(a.ac.made, 0, 'something was made without a context');
  it.on = true; a.ac.state = 'suspended'; walk(s, a, [0, 178], [0, 170], 1); assert.equal(a.ac.starts.length, 0); assert.equal(s.play('knock', 0, 1, 170), false);
  a.ac.state = 'running'; walk(s, a, [0, 178], [0, 120], 6); assert.ok(s.stats.playing.includes('drone')); assert.ok(s.stats.playing.includes('lamp'), s.stats.playing.join()); s.free();
});

test('every event plays, wherever one stands; a wrong one says no', async () => {
  const { a, s } = await town(); walk(s, a, [0, 178], [0, 176], 1);
  for (const name of P.sound.EVENTS) for (const at of [[3, undefined, 170], [undefined, undefined, undefined], [40, 2, 120]]) { const n = a.ac.starts.length; assert.equal(s.play(name, ...at), true, name); walk(s, a, [0, 176], [0, 176], 1); if (at[0] === 3 && !/doors|train/.test(name)) assert.ok(a.ac.starts.length > n, `${name} was not heard`); }
  assert.equal(s.play('choir', 0, 0, 0), false); assert.equal(s.play('knock', NaN, 0, 0), false); assert.equal(s.play('toString', 0, 0, 0), false); s.free();
});

test('a whole night of it stays within its seats, and lets go of every one', async () => {
  for (const [quality, most] of [['high', 24], ['low', 12]]) {
    const { a, s } = await town(quality), st = { roll: 0, dip: 0, call: 0, mast: null, flares: [{ x: 14, z: 5 }, { x: 22, z: 14 }, { x: 10, z: 18 }], lit: [0, 0, 0], heli: null };
    walk(s, a, [0, 178], [-190, 60], 30, st); assert.ok(!s.stats.playing.includes('siren'));
    s.play('siren', undefined, undefined, undefined, { seconds: 32 }); st.roll = 32; for (let i = 0; i < 16; i++) { walk(s, a, [-190, 60], [-186, 62], 1, st); st.roll -= 1; } assert.ok(s.stats.siren > .7 && s.stats.playing.includes('siren'));
    for (let i = 0; i < 16; i++) { walk(s, a, [-190, 60], [-186, 62], 1, st); st.roll -= 1; } assert.ok(s.stats.siren < .3, `the siren still calls when the time is up: ${s.stats.siren}`); st.roll = 0; walk(s, a, [-186, 62], [-150, 60], 8, st); assert.ok(!s.stats.playing.includes('siren'));
    s.play('power', 330, 1.2, -64); walk(s, a, [326, -64], [300, -40], 8, st); assert.ok(a.ac.starts.some(x => x.buffer && x.buffer.duration === shop.TABLE.wake[2]), 'no lamp woke');
    walk(s, a, [0, 5764], [60, 5790], 20, st); assert.equal(s.stats.under, true); walk(s, a, [-24, -18], [0, 0], 1, st);
    st.mast = { x: -24, z: -22 }; for (let i = 0; i <= 20; i++) { st.call = i / 20; walk(s, a, [-20, -10], [10, 10], 1, st); if (i % 3 === 0) { s.play('tread', 4, 0, -30 + i * 2); s.play('doorBang', 8, 1, 4); } } assert.ok(s.stats.playing.includes('rows') && s.stats.playing.includes('rotor'), s.stats.playing.join());
    st.mast = null; st.call = 0; st.lit = [1, 1, 1]; for (let i = 0; i <= 20; i++) { st.heli = { x: 16, y: 450 - i * 22, z: 12 }; walk(s, a, [10, 10], [12, 8], .5, st); } assert.ok(s.stats.playing.includes('turbine') && s.stats.playing.includes('flare'));
    assert.ok(a.ac.most <= most, `${a.ac.most} sources at once on ${quality}`); assert.ok(s.stats.ms < .15, `${s.stats.ms.toFixed(3)} ms a frame`); console.log(`# ${quality}: at most ${a.ac.most} sources, ${s.stats.nodes} nodes, ${s.stats.ms.toFixed(4)} ms a frame (worst ${s.stats.worst.toFixed(2)}), ${(s.stats.bytes / 1e6).toFixed(1)} MB`);
    s.stop(); a.ac.pass(1); assert.equal(a.ac.running.size, 0, 'something sounds on after stop()'); assert.equal([...a.ac.joined].length, 0, 'nodes left joined'); walk(s, a, [10, 10], [12, 8], 1, st); assert.ok(a.ac.running.size > 0, 'it does not come back');
    s.free(); a.ac.pass(1); assert.equal(a.ac.running.size, 0); const made = a.ac.made; walk(s, a, [10, 10], [12, 8], 1, st); assert.equal(a.ac.made, made, 'it sounds after free()');
  }
});

test('a telephone rings down the street and stops when one comes near', async () => {
  const { a, s } = await town(); let box = null; for (let i = -3; i < 4; i++) for (let j = -4; j < 4; j++) for (const it of world.block(i, j).items) if (it.part.name === 'phone_box') for (let k = 0; k < it.data.length; k += 8) { const x = i * 128 + it.data[k], z = j * 128 + it.data[k + 2]; if (P.hash(Math.round(x * 10), Math.round(z * 10), 77, 7) < .55) box = box || [x, z]; }
  assert.ok(box, 'no telephone rings in this town'); walk(s, a, [box[0] + 30, box[1]], [box[0] + 24, box[1]], 40, {}, 1 / 30); assert.ok(s.stats.playing.includes('phone')); walk(s, a, [box[0] + 24, box[1]], [box[0] + 2, box[1]], 6, {}, 1 / 30); walk(s, a, [box[0] + 2, box[1]], [box[0] + 2, box[1]], 2, {}, 1 / 30); assert.ok(!s.stats.playing.includes('phone')); s.free();
});

test('what a step sounds like', () => {
  assert.equal(P.footing(world, 0, 170), 'concrete'); assert.equal(P.footing(world, 0, 5764), 'concrete'); const seen = {}; for (let x = -380; x < 380; x += 3) for (let z = -380; z < 380; z += 3) { const k = P.footing(world, x, z); seen[k] = (seen[k] || 0) + 1; }
  assert.deepEqual(Object.keys(seen).sort(), ['carpet', 'concrete', 'grass', 'wood']); assert.ok(seen.concrete > seen.grass);
});
