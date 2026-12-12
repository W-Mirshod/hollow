const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../public/looks.js');

const luma = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('every routed look exists and every look keeps the house rules', () => {
  for (const [id, route] of Object.entries(L.ROUTES)) for (const name of route) assert.ok(L.LOOKS[name], `${id} -> ${name}`);
  for (const [name, look] of Object.entries(L.LOOKS)) {
    // shadows run colder (less red) than highlights; midtones drained; reds spared
    assert.ok(look.shadow[0] < look.high[0], `${name}: shadows colder than highlights`);
    assert.ok(look.saturation <= 0.85, `${name}: saturation drained`);
    assert.ok(look.keepReds >= 0.6, `${name}: reds kept`);
    assert.ok(look.toe >= 0 && look.toe < 0.15, `${name}: toe in range`);
    assert.ok(look.exposure > 0.5 && look.exposure < 1.5, `${name}: exposure sane`);
    for (const k of ['lift', 'gamma', 'gain', 'shadow', 'high', 'fog']) assert.equal(look[k].length, 3);
    assert.ok(Math.abs(luma(look.gain) - 1) < 0.12, `${name}: gain keeps overall brightness`);
  }
});

test('resolve blends towards the deep look and clamps k', () => {
  const a = L.resolve('eclipse', 0), b = L.resolve('eclipse', 1), m = L.resolve('eclipse', 0.5);
  assert.equal(a.id, 'eclipse');
  assert.equal(a.saturation, L.LOOKS.eclipse.saturation);
  assert.equal(b.saturation, L.LOOKS.eclipseDeep.saturation);
  assert.ok(Math.abs(m.contrast - (a.contrast + b.contrast) / 2) < 1e-9);
  assert.deepEqual(L.resolve('eclipse', 7).toe, b.toe);
  assert.deepEqual(L.resolve('eclipse', -3).toe, a.toe);
});

test('levels without a deep look ignore k; unknown levels get the house look', () => {
  assert.equal(L.resolve('heart', 1).contrast, L.LOOKS.heart.contrast);
  assert.equal(L.resolve('nowhere', 0).id, 'hell');
  assert.equal(L.resolve(undefined, 0).id, 'hell');
});

test('resolve reuses the output object (no per-frame allocation)', () => {
  const out = L.blank(), lift = out.lift;
  assert.equal(L.resolve('train', 0, out), out);
  assert.equal(out.lift, lift);
  L.resolve('bloodeclipse', 0.3, out);
  assert.equal(out.id, 'bloodeclipse');
  assert.equal(out.lift, lift);
});
