'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/clarity.js');

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('every level is lifted to the same readable ambient floor, and thick fog is thinned', () => {
  for (const [hemi, fog] of [[0.12, 0.02], [0.16, 0.05], [0.75, 0.0045]]) {
    const L = C.lift({ hemi, fog });
    assert.ok(L.hemi >= C.LIFT.hemi && L.hemi >= hemi);
    assert.ok(L.fogDensity <= C.LIFT.fogMax && L.fogDensity <= fog);
    assert.ok(L.exposure > 1);
  }
});

test('blackouts wait well into a level, then cut to near black for a few hundred milliseconds', () => {
  const b = C.blackouts(seq([0.5]));
  let t = 0, dark = 0, first = -1;
  const dt = 1 / 60;
  while (t < 200) {
    const k = b.step(dt, true); t += dt;
    if (k > 0.9) { dark += dt; if (first < 0) first = t; }
    if (first > 0 && t > first + 2) break;
  }
  assert.ok(first >= C.BLACKOUT.first[0] && first <= C.BLACKOUT.first[1] + 0.1, `first at ${first}`);
  assert.ok(dark >= 0.1 && dark <= 0.45, `dark for ${dark}s`);
});

test('nothing counts down outside play, and a scare cue respects the cool-down', () => {
  const b = C.blackouts(seq([0.3, 0.9]));
  for (let i = 0; i < 6000; i++) assert.equal(b.step(1 / 60, false), 0);
  for (let i = 0; i < 60 * 10; i++) b.step(1 / 60, false); // ten quiet seconds: past the cool-down
  assert.equal(b.scare(), true);
  assert.ok(b.step(1 / 60, false) > 0.9);
  for (let i = 0; i < 60; i++) b.step(1 / 60, false);
  assert.equal(b.active, false);
  assert.equal(b.scare(), false, 'too soon after the last one');
});

test('a stuttering blackout flashes the light back once in the middle', () => {
  const b = C.blackouts(seq([0.0])); // rng 0: stutter always, shortest length
  b.force(0.3);
  const ks = []; for (let i = 0; i < 120; i++) ks.push(b.step(1 / 240, false));
  assert.ok(ks.some(k => k < 0.3) && ks.filter(k => k > 0.9).length > 20);
});
