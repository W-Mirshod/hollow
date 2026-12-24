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
  assert.equal(L.resolve('heart', 0, out), out);
  assert.equal(out.lift, lift);
  L.resolve('bloodeclipse', 0.3, out);
  assert.equal(out.id, 'bloodeclipse');
  assert.equal(out.lift, lift);
});

// What the pipeline's grade (public/postfx.mjs) makes of a grey of v in display space, before lens, vignette and grain.
function graded(L, v) {
  const clamp = x => Math.max(0, Math.min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  let c = [0, 1, 2].map(i => Math.max(0, clamp(v * L.gain[i] + L.lift[i] * (1 - v)) ** (1 / L.gamma[i]))).map(x => Math.max(0, x - L.toe * (1 - x) ** 2));
  const k = smooth(L.balance + 0.06, L.balance + 0.78, luma(c));
  c = c.map((x, i) => x * (L.shadow[i] + (L.high[i] - L.shadow[i]) * k)).map(clamp);
  return c.map(x => x + (x * x * (3 - 2 * x) - x) * L.contrast);
}
test('the white city keeps what is carved into its shade, and its shade is bone grey, never red', () => {
  for (const k of [0, 0.5, 1]) {
    const w = L.resolve('bloodeclipse', k);
    assert.ok(Math.abs(w.exposure - 1) < 1e-9 && w.toe === 0 && w.contrast < 0.2 && w.vignette < 0.4, `k ${k}: out of the way`);
    assert.ok(w.shadow[0] < w.shadow[1] && w.shadow[1] < w.shadow[2] && w.lift[0] <= w.lift[2], `k ${k}: cool shadows`);
    assert.deepEqual(w.fog.map(v => +v.toFixed(6)), [1, 1, 1], 'the sky alone colours the air');
    let last = luma(graded(w, 0.04));
    for (let v = 0.06; v < 0.7; v += 0.02) {
      const c = graded(w, v), y = luma(c); assert.ok(y - last > 0.02 * 0.8, `k ${k}: relief at ${v.toFixed(2)} kept`); last = y;
      if (v < 0.3) { assert.ok(y > v * 0.92, `k ${k}: ${v.toFixed(2)} not darkened`); assert.ok(c[0] <= c[1] + 0.004, `k ${k}: no red in the shade`); }
    }
  }
});
