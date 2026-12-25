'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BM = require('../public/bloodmoon.js');

const T = BM.TIMING;
const at = (seed, clock) => BM.phase(seed, clock);

test('the first moon comes a few minutes into a level, and the moons keep coming with calm between', () => {
  for (const seed of [1, 42, 4242, 987654321, -7]) {
    const s = BM.starts(seed);
    assert.ok(s[0] >= T.first[0] && s[0] <= T.first[1], `first at ${s[0]}`);
    for (let i = 1; i < s.length; i++) {
      const calm = s[i] - s[i - 1] - BM.LENGTH;
      assert.ok(calm >= T.gap[0] && calm <= T.gap[1], `calm of ${calm}s before moon ${i}`);
    }
  }
  // Same seed, same nights (co-op players share the seed); another seed, other nights.
  assert.deepEqual(BM.starts(4242), BM.starts(4242));
  assert.notDeepEqual(BM.starts(4242), BM.starts(4243));
});

test('a moon runs calm, omen, rise, peak, wane, calm, with k and omen moving smoothly', () => {
  const seed = 31337, s = BM.startOf(seed, 0);
  assert.equal(at(seed, 0).phase, 'calm');
  assert.equal(at(seed, s - .1).phase, 'calm');
  assert.ok(Math.abs(at(seed, s - 10).left - 10) < 1e-9);
  const order = [];
  let prev = at(seed, s - 1), maxStepK = 0, maxStepOmen = 0;
  for (let c = s - 1; c < s + BM.LENGTH + 1; c += 1 / 60) {
    const p = at(seed, c);
    if (order[order.length - 1] !== p.phase) order.push(p.phase);
    assert.ok(p.k >= 0 && p.k <= 1 && p.omen >= 0 && p.omen <= 1);
    maxStepK = Math.max(maxStepK, Math.abs(p.k - prev.k)); maxStepOmen = Math.max(maxStepOmen, Math.abs(p.omen - prev.omen));
    prev = p;
  }
  assert.deepEqual(order, ['calm', 'omen', 'rise', 'peak', 'wane', 'calm']);
  // No pops at 60 fps: the red never jumps more than a few percent in a frame, even across the phase edges.
  assert.ok(maxStepK < .04, `k jumped ${maxStepK}`);
  assert.ok(maxStepOmen < .02, `omen jumped ${maxStepOmen}`);
  // The omen warns with no gameplay change; the peak is (nearly) full; the moon is gone after its wane.
  assert.equal(at(seed, s + T.omen / 2).k, 0);
  assert.ok(at(seed, s + T.omen / 2).omen > .3);
  const peak = at(seed, BM.clockAt(seed, 0, 'peak') + 20);
  assert.equal(peak.phase, 'peak'); assert.ok(peak.k > .9);
  assert.equal(at(seed, s + BM.LENGTH + .01).k, 0);
  assert.equal(at(seed, s + BM.LENGTH + .01).index, 1);
});

test('clockAt lands on the start of each phase of each moon', () => {
  const seed = 99;
  for (const index of [0, 1, 3]) for (const phase of ['omen', 'rise', 'peak', 'wane']) {
    const p = at(seed, BM.clockAt(seed, index, phase) + .001);
    assert.equal(p.phase, phase); assert.equal(p.index, index);
  }
  assert.equal(at(seed, BM.clockAt(seed, 0, 'peak') + .001).k > .99, true);
});

test('the creatures are faster and hear further only while the moon is up', () => {
  assert.equal(BM.pace(0), 1); assert.equal(BM.hearing(0), 1);
  assert.ok(Math.abs(BM.pace(1) - (1 + BM.FRENZY.speed)) < 1e-9);
  assert.ok(BM.pace(1) > 1.2 && BM.pace(1) < 1.4, 'a third faster at most, still fair');
  assert.ok(BM.hearing(1) > 1.3 && BM.hearing(1) < 1.7);
  assert.equal(BM.pace(5), BM.pace(1)); assert.equal(BM.pace(-1), 1);
});

test('the grade is neutral when the moon is down and red, darker and thicker at its peak', () => {
  const none = BM.grade(0, 0);
  assert.equal(none.fogMix, 0); assert.equal(none.fogDensity, 1); assert.equal(none.hemiMix, 0); assert.equal(none.skyMix, 0);
  assert.equal(none.discMix, 0); assert.equal(none.saturation, 1); assert.equal(none.exposure, 1); assert.equal(none.tint, 0);
  const omen = BM.grade(0, 1);
  assert.ok(omen.discMix > .2 && omen.discMix < .5, 'the moon blushes first');
  assert.ok(omen.fogDensity > 1 && omen.fogDensity < 1.2, 'the fog only starts to gather');
  const full = BM.grade(1, 1);
  assert.ok(full.fogDensity > 1.6 && full.fogDensity < 2, 'thick but still playable fog');
  assert.ok(full.fogMix > .6 && full.hemiMix > .4 && full.skyMix > .8 && full.discMix === 1);
  assert.ok(full.exposure < 1 && full.exposure > .9, 'darker, not blacked out');
  assert.ok(full.saturation < 1 && full.vignette > 0 && full.contrast > 0);
  for (const k of [0, .25, .5, .75, 1]) { const g = BM.grade(k, 1); assert.ok(g.fogDensity >= 1 && g.fogDensity <= 2); }
});

test('the sound director builds nothing without an audio context, and plays through a moon on a fake one', () => {
  assert.equal(BM.create(null), null);
  assert.equal(BM.create({}), null);
  const made = [], node = () => {
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
    const n = { frequency: param(), gain: param(), Q: param(), connect() {}, disconnect() {}, start() {}, stop() {}, type: '', buffer: null, loop: false };
    made.push(n); return n;
  };
  const ac = { currentTime: 0, createOscillator: node, createGain: node, createBiquadFilter: node, createBufferSource: node };
  const audio = BM.create({ ac, out: node(), noise: {} });
  const seed = 5, s = BM.startOf(seed, 0);
  for (let c = s - 1; c < s + BM.LENGTH + 2; c += .05) { ac.currentTime = c - s + 1; audio.update(.05, BM.phase(seed, c)); }
  assert.ok(made.length > 20, 'bells, drone, swell and heartbeats were made');
  assert.equal(audio.snapshot().drone, false, 'the drone is released once the moon has set');
  audio.stop();
});

test('the game boots bloodmoon.js before game.js, preloads and checks it, and wires every level to its pace', () => {
  const root = path.join(__dirname, '..');
  const boot = fs.readFileSync(path.join(root, 'public/boot.mjs'), 'utf8');
  assert.ok(boot.indexOf("'bloodmoon.js'") > 0 && boot.indexOf("'bloodmoon.js'") < boot.indexOf("'game.js'"));
  assert.ok(fs.readFileSync(path.join(root, 'public/index.html'), 'utf8').includes('href="bloodmoon.js"'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.check, 'node scripts/check.mjs');   // it finds every script by itself
  const game = fs.readFileSync(path.join(root, 'public/game.js'), 'utf8');
  assert.equal((game.match(/pace:bloodPace\*tier\(\)\.speed,tier:tier\(\)\}\)/g) || []).length, 4, 'each level world is given the pace (L3, L5, B2, the town)');
  assert.ok(/function moveToward\(m,x,z,sp,dt,o\)\{\n  sp\*=bloodPace;/.test(game));
  assert.ok(game.includes("NET.g.on('bm',onBloodMoon)"));
  for (const file of ['eclipse.js', 'bloodeclipse.js', 'heart.js']) {
    const src = fs.readFileSync(path.join(root, 'public', file), 'utf8');
    assert.ok(src.includes('ctx.pace'), `${file} ignores the pace`);
    assert.ok(/\* rush|rush \*|\*= rush/.test(src), `${file} never applies it`);
  }
});
