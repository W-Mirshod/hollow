'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RIG = require('../public/gunrig');
const RULES = require('../public/systems');

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
// Applies a 4x4 column-major matrix to a point.
const apply = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
// Rotates v by quaternion q = [x, y, z, w].
function rotate(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

test('every rig belongs to a real gun, has its file, and the clips the game plays', () => {
  const ids = RULES.WEAPONS.map(w => w.id);
  for (const kind of RIG.KINDS) {
    assert.ok(ids.includes(kind), kind + ' is a weapon');
    const R = RIG.RIGS[kind];
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'models', 'guns', 'fp', kind + '.glb')), kind + '.glb exists');
    assert.ok(R.clips.draw && R.clips.idle && R.clips.melee, kind + ' draws, idles and bashes');
    assert.ok(R.clips.reload || R.clips.insert || R.clips.empty, kind + ' reloads');
    for (const [name, [a, b]] of Object.entries(R.clips)) assert.ok(b > a && a >= 0, `${kind}.${name} is a forward range`);
    assert.ok(/^[0-9a-f]{32}$/.test(R.uid) && R.author && R.title, kind + ' is credited');
    assert.ok(R.ref >= R.clips.idle[0] - 1e-9 && R.ref <= R.clips.idle[1] + .5, kind + ' reference pose is in its idle');
  }
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'models', 'guns', 'fp', 'arms.glb')), 'shared arms');
});

test('the credits page names every rig with its licence', () => {
  const credits = fs.readFileSync(path.join(__dirname, '..', 'public', 'models', 'eclipse', 'CREDITS.html'), 'utf8');
  for (const kind of RIG.KINDS) assert.ok(credits.includes(RIG.RIGS[kind].uid), kind + ' credited');
  assert.ok(/CC BY 4\.0|CC-BY 4\.0|Attribution 4\.0/.test(credits));
  // A gun held by another rig's arms credits both: the donor (its animation) and the gun model.
  for (const kind of RIG.KINDS.filter(k => RIG.RIGS[k].gun)) {
    const g = RIG.RIGS[kind].gun;
    assert.ok(credits.includes(g.uid) && credits.includes(g.author) && credits.includes(g.title), kind + ' gun credited');
    assert.match(g.licence, /^CC (BY 4\.0|0)/, kind + ' licence');
  }
  // Every gun in the game has a rig now.
  for (const w of require('../public/systems.js').WEAPONS) assert.ok(RIG.RIGS[w.id], w.id);
});

test('the view transform puts the eye at the origin, looking down -Z, in metres', () => {
  for (const kind of RIG.KINDS) {
    const R = RIG.RIGS[kind], m = RIG.viewMatrix(kind);
    const eye = apply(m, R.eye);
    assert.ok(eye.every(v => close(v, 0, 1e-9)), kind + ' eye at origin');
    const v = RIG.toView(kind, R.muzzle), w = apply(m, R.muzzle);
    for (let i = 0; i < 3; i++) assert.ok(close(v[i], w[i], 1e-9), kind + ' toView matches the baked matrix');
    // The muzzle is ahead of the eye, low and right of it, at a believable distance.
    assert.ok(v[2] < -.4 && v[2] > -2.2, `${kind} muzzle ahead (${v[2].toFixed(2)} m)`);
    assert.ok(v[1] < 0 && v[0] > 0, kind + ' muzzle low and right');
  }
});

test('aimed down the sights, the sight line runs straight down the middle of the screen', () => {
  for (const kind of RIG.KINDS) {
    const R = RIG.RIGS[kind], pose = RIG.adsPose(kind);
    if (!R.ads) { assert.equal(pose, null); continue; }
    const q = pose.quaternion, t = pose.position;
    const at = RIG.toView(kind, R.ads.at), dir = RIG.dirToView(kind, R.ads.dir);
    const p = rotate(q, at).map((v, i) => v + t[i]);
    assert.ok(close(p[0], 0, 1e-6) && close(p[1], 0, 1e-6), kind + ' rear sight on the axis');
    assert.ok(close(p[2], -R.ads.relief * R.unit, 1e-6), kind + ' at its eye relief');
    const d = rotate(q, dir);
    assert.ok(close(d[0], 0, 1e-6) && close(d[1], 0, 1e-6) && close(d[2], -1, 1e-6), kind + ' sight line along -Z');
    // Upright: the gun's up stays up.
    assert.ok(rotate(q, [0, 1, 0])[1] > .99, kind + ' not canted');
    assert.ok(Math.hypot(...q) > .999 && Math.hypot(...q) < 1.001);
  }
});

test('reload plans: magazines swap once, the shotgun loads shells, the bolt-action works its bolt', () => {
  assert.deepEqual(RIG.reloadSteps('rifle', false), [{ clip: 'reload', reps: 1 }]);
  assert.deepEqual(RIG.reloadSteps('rifle', true), [{ clip: 'empty', reps: 1 }]);
  assert.deepEqual(RIG.reloadSteps('shotgun', true).map(s => s.clip), ['insert', 'reloadEnd']);
  assert.deepEqual(RIG.reloadSteps('marksman', false).map(s => s.clip), ['reload', 'bolt']);
  assert.deepEqual(RIG.reloadSteps('magnum', true), [{ clip: 'reload', reps: 1 }]);
  assert.deepEqual(RIG.fireSteps('shotgun').map(s => s.clip), ['fire', 'pump']);
  assert.deepEqual(RIG.fireSteps('marksman').map(s => s.clip), ['fire', 'bolt']);
  assert.deepEqual(RIG.fireSteps('flamer'), []);
  assert.deepEqual(RIG.reloadSteps('nope'), []);
});

test('every reload fits the game reload time at a believable speed', () => {
  for (const w of RULES.WEAPONS) {
    if (!RIG.RIGS[w.id]) continue;
    for (const empty of [false, true]) {
      const steps = RIG.reloadSteps(w.id, empty), len = RIG.stepsLength(w.id, steps);
      const rate = RIG.fitRate(len, w.reload, .5, 2.4);
      assert.ok(rate >= .5 && rate <= 2.4, `${w.id} rate ${rate}`);
      // Within the clamp the animation ends with the reload; clamped, it ends no more than 1.7 s early.
      assert.ok(len / rate <= w.reload + 1e-9 || rate === .5, `${w.id} does not outlast the reload`);
      assert.ok(w.reload - len / rate < 1.71, `${w.id} not done long before the rounds are in (${(len / rate).toFixed(2)} of ${w.reload})`);
    }
    // The shot's own animation (with the pump or the bolt) fits between shots, sped up if need be.
    const fire = RIG.stepsLength(w.id, RIG.fireSteps(w.id));
    if (fire > 0) assert.ok(fire / Math.max(1, RIG.fitRate(fire, w.interval * .96, 1, 3)) <= Math.max(w.interval, .4) + 1e-9, w.id + ' cycles in time');
  }
});

test('rates are clamped and safe', () => {
  assert.equal(RIG.fitRate(2, 1), 2);
  assert.equal(RIG.fitRate(1, 10), .5);
  assert.equal(RIG.fitRate(10, 1), 2.4);
  assert.equal(RIG.fitRate(0, 1), 1);
  assert.equal(RIG.fitRate(1, 0), 1);
  assert.equal(RIG.fitRate(NaN, 1), 1);
});

test('the viewmodel keeps its own field of view; scopes zoom', () => {
  assert.ok(close(RIG.squash(RIG.VIEW_FOV), 1));
  assert.ok(RIG.squash(72) > 1.15 && RIG.squash(72) < 1.25);
  assert.equal(RIG.adsFov('pistol', 55), RIG.RIGS.pistol.ads.zoom);
  assert.equal(RIG.adsFov('minigun', 55), 55);
  assert.equal(RIG.adsFov('nope', 55), 55);
  assert.ok(RIG.scoped('marksman') && RIG.scoped('barrett') && !RIG.scoped('rifle'));
  assert.ok(RIG.adsFov('barrett', 55) < RIG.adsFov('marksman', 55));
});

test('phones keep fewer rigs loaded', () => {
  assert.ok(RIG.KEEP.low < RIG.KEEP.medium && RIG.KEEP.medium < RIG.KEEP.high);
  assert.ok(RIG.KEEP.low >= 2);
});
