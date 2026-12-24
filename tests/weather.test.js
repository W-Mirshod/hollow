'use strict';

// weather.mjs: the weather's schedule is seeded (host and guests agree), lightning flashes stay inside photosensitivity
// limits, thunder lands as late as the distance says, every level on the route has a profile, the co-op frame round-
// trips, and the drawn layer composes with the game's look hook without compounding or allocating per frame.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = async () => (await import(pathToFileURL(path.join(__dirname, '..', 'public', 'weather.mjs')).href)).default;
const three = async () => [await import('three/webgpu'), await import('three/tsl')];
const run = (director, seconds, step = .05, anchor = { x: 0, z: 0 }) => {
  const strikes = [], phases = new Set();
  for (let t = 0; t < seconds; t += step) { const s = director.step(step, anchor); if (s) strikes.push(s); phases.add(director.state.phase); }
  return { strikes, phases };
};

test('the same seed gives the same weather; another seed gives other weather', async () => {
  const W = await load();
  const a = run(W.createDirector({ seed: 42, profile: W.PROFILES.outdoor }), 900), b = run(W.createDirector({ seed: 42, profile: W.PROFILES.outdoor }), 900);
  assert.deepEqual(a.strikes, b.strikes);
  assert.ok(a.strikes.length > 5, 'a quarter of an hour outside brings lightning');
  const c = run(W.createDirector({ seed: 43, profile: W.PROFILES.outdoor }), 900);
  assert.notDeepEqual(a.strikes.map(s => s.seed), c.strikes.map(s => s.seed));
  // over a long night the weather passes through every phase
  assert.deepEqual([...run(W.createDirector({ seed: 7 }), 3600).phases].sort(), [...W.PHASES].sort());
});

test('strikes follow the phase: none in calm, rare in drizzle, every few seconds in a storm', async () => {
  const W = await load();
  const calm = W.createDirector({ seed: 3, start: 'calm' }); calm.freeze(false);
  let n = 0; for (let t = 0; t < 40; t += .05) if (calm.step(.05, { x: 0, z: 0 })) n++;
  assert.equal(n, 0);
  const storm = W.createDirector({ seed: 3, start: 'storm' }); storm.freeze(true); storm.setPhase('storm');
  // frozen: no schedule at all
  assert.equal(run(storm, 60).strikes.length, 0);
  storm.freeze(false);
  const gaps = [], strikes = [];
  for (let t = 0; t < 30; t += .05) { const s = storm.step(.05, { x: 0, z: 0 }); if (s) strikes.push(s); if (storm.state.phase !== 'storm') storm.setPhase('storm'); }
  for (let i = 1; i < strikes.length; i++) gaps.push(strikes[i].at - strikes[i - 1].at);
  assert.ok(strikes.length >= 2, `a storm strikes (${strikes.length})`);
  for (const g of gaps) assert.ok(g >= W.PHASE.storm.gap[0] - .06 && g <= W.PHASE.storm.gap[1] + .06, `gap ${g}`);
  for (const s of strikes) { const d = Math.hypot(s.x, s.z); assert.ok(d >= 45 - 1e-6 && d <= 700 + 1e-6, `strike at ${d} m`); }
});

test('flashes: one to three strokes inside a second, one soft stroke without effects, dark after the strike', async () => {
  const W = await load();
  for (let seed = 1; seed < 300; seed++) {
    const p = W.strikePulses(seed, true);
    assert.ok(p.length >= 1 && p.length <= 3);
    assert.ok(p[p.length - 1].at < 1, 'every stroke lands inside a second');
    assert.ok(p.every((q, i) => i === 0 || q.at - p[i - 1].at >= .09), 'strokes are distinct flashes');
    const soft = W.strikePulses(seed, false);
    assert.equal(soft.length, 1); assert.ok(soft[0].peak <= .35);
    let peak = 0; for (let t = 0; t < 1.3; t += .002) peak = Math.max(peak, W.flashAt(soft, t));
    assert.ok(peak <= .5, `soft flash peaks at ${peak}`);
  }
  const p = W.strikePulses(9);
  assert.ok(W.flashAt(p, .012) > .9, 'the first stroke is near full');
  assert.equal(W.flashAt(p, 2), 0); assert.equal(W.flashAt(p, -1), 0);
  assert.ok(W.strikeGain(60) > W.strikeGain(600));
});

test('thunder arrives at the speed of sound', async () => {
  const W = await load();
  assert.equal(W.thunderDelay(343), 1);
  assert.ok(Math.abs(W.thunderDelay(1029) - 3) < 1e-9);
  assert.equal(W.thunderDelay(-5), 0);
});

test('every level on the route has a profile, and each one takes the weather its own way', async () => {
  const W = await load();
  for (const id of ['b1', 'hollow', 'bloodeclipse', 'heart', 'garden', 'graveyard']) assert.ok(W.PROFILES[id], id);
  assert.equal(W.profileFor('nowhere'), W.PROFILES.b1, 'an unknown level is treated as indoors');
  const storm = { rain: 1, cloud: 1, fog: 1.3 };
  const out = W.lookFor(storm, 0, W.PROFILES.outdoor), lit = W.lookFor(storm, 1, W.PROFILES.outdoor);
  assert.ok(out.fog > 1, 'rain thickens the fog');
  assert.ok(lit.fog < out.fog * .5, 'a flash throws the fog back');
  assert.ok(lit.moonAdd > 0 && lit.hemiAdd > 0 && lit.exposure > 1);
  const indoors = W.lookFor(storm, 1, W.PROFILES.b1);
  assert.equal(indoors.moonAdd, 0); assert.ok(indoors.hemiAdd < lit.hemiAdd); assert.equal(W.lookFor(storm, 0, W.PROFILES.b1).fog, 1, 'no rain fog indoors');
  const deep = W.lookFor(storm, 1, W.PROFILES.heart);
  assert.equal(deep.hemiAdd, 0); assert.equal(deep.exposure, 1); assert.equal(deep.fog, 1);
  assert.equal(W.PROFILES.heart.rain, false); assert.equal(W.PROFILES.bloodeclipse.rain, true);
});

test('co-op: the host frame carries phase and strike; a guest flashes each strike once and ignores stale ones', async () => {
  const W = await load();
  const host = W.createDirector({ seed: 11, start: 'rain' }), guest = W.createDirector({ seed: 11, start: 'calm' });
  host.setPhase('storm');
  const s = host.strike({ x: 100, z: 50 }, { dist: 200, angle: 1 });
  host.step(.15, { x: 100, z: 50 }); host.step(.15, { x: 100, z: 50 });
  const frame = host.frame();
  assert.ok(JSON.stringify(frame).length < 80, 'a small frame');
  const got = guest.apply(frame);
  assert.equal(guest.state.phase, 'storm');
  assert.equal(got.id, s.id); assert.equal(got.seed, s.seed);
  assert.ok(Math.abs(got.x - s.x) < .06 && Math.abs(got.z - s.z) < .06);
  assert.ok(Math.abs(guest.time - got.at - .3) < .01, 'the guest knows how old the strike is');
  assert.equal(guest.apply(frame), null, 'the same strike flashes once');
  // a late frame for an old strike (joined long after it) is skipped
  const late = host.frame(); late[2] += 1; late[6] = 9000;
  assert.equal(guest.apply(late), null);
  assert.equal(guest.apply(null), null); assert.equal(guest.apply([1, 2]), null);
});

test('bolts are seeded, branch, reach the ground and stay inside their vertex budget', async () => {
  const W = await load();
  for (let seed = 1; seed < 60; seed++) {
    const a = W.boltSegments(seed, 200, 150);
    assert.deepEqual(a, W.boltSegments(seed, 200, 150));
    assert.ok(a.length > 6 && a.length <= 150);
    assert.equal(Math.min(...a.map(s => s.b[1])), 0, 'the channel comes down to the ground');
    assert.ok(a.every(s => s.a[1] <= 200.001 && s.b[1] >= 0));
  }
  assert.ok(Array.from({ length: 40 }, (_, i) => W.boltSegments(i + 1)).some(segs => segs.some(s => s.w < 1)), 'some bolts fork');
});

test('drawn layer: four draws at most, quality-scaled pools, dry boxes, and a look that never compounds', async () => {
  const W = await load(), [THREE, TSL] = await three();
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x101418, .02);
  const camera = new THREE.PerspectiveCamera(70, 1.5, .04, 700); scene.add(camera);
  const before = scene.children.length;
  const strikes = [];
  const w = W.create({ THREE, TSL, scene, camera, quality: 'low', onStrike: s => strikes.push(s) });
  assert.ok(scene.children.length - before <= 4);
  w.setLevel('bloodeclipse', 5, { dry: [{ x0: 50, z0: 0, x1: 55, z1: 100, roof: 2.8 }] });
  w.force('storm');
  for (let i = 0; i < 40; i++) w.update(.05, { anchor: { x: 0, z: 0 }, authoritative: false });
  let snap = w.snapshot();
  assert.equal(snap.level, 'bloodeclipse'); assert.equal(snap.phase, 'storm');
  assert.ok(snap.drops > 0 && snap.drops <= W.QUALITY.low.drops); assert.equal(snap.splashes, 0, 'no splashes on low');
  w.setQuality('high'); w.update(.05, { authoritative: false });
  assert.ok(w.snapshot().drops > W.QUALITY.low.drops); assert.equal(w.snapshot().splashes, W.QUALITY.high.splashes);
  // full cover (a roof overhead) stops the rain
  for (let i = 0; i < 60; i++) w.update(.05, { authoritative: false, cover: 0 });
  assert.equal(w.snapshot().drops, 0);

  // the look hook: a frame's changes are multiplicative on the base the game restores, so nothing creeps
  const hemi = new THREE.HemisphereLight(); hemi.userData.level = .2;
  const setLight = (l, v) => { l.userData.level = v; };
  const look = () => ({ fog: scene.fog, hemi, moon: null, sky: null, setLight, exposure: 1, state: 'play' });
  const st = w.strike({ dist: 120, angle: 0 }); w.hold(.012); w.update(.016, { authoritative: false });
  assert.equal(strikes.length, 1); assert.ok(Math.abs(strikes[0].dist - 120) < 1e-6);
  assert.equal(w.snapshot().bolt, true, 'a close strike draws its bolt');
  for (let frame = 0; frame < 3; frame++) {
    scene.fog.density = .02; hemi.userData.level = .2;   // the game's restore
    const L = look(); w.modifier.apply(L);
    assert.ok(scene.fog.density < .02, 'the flash thins the fog');
    assert.ok(hemi.userData.level > .2 && L.exposure > 1);
    assert.ok(Math.abs(scene.fog.density - .02 * w.snapshot().look.fog) < 1e-9);
  }
  w.hold(null); for (let i = 0; i < 40; i++) w.update(.05, { authoritative: false });
  assert.equal(w.snapshot().flash, 0); assert.equal(w.snapshot().bolt, false);
  assert.ok(st.id > 0);
  // far strikes light only the cloud
  w.strike({ dist: 600 }); w.update(.01, { authoritative: false }); assert.equal(w.snapshot().bolt, false);
  // an indoor level draws no rain or cloud but still flashes a little
  w.setLevel('b1', 5); w.force('storm'); for (let i = 0; i < 40; i++) w.update(.05, { authoritative: false });
  snap = w.snapshot(); assert.equal(snap.drops, 0); assert.equal(snap.clouds, false);
  // a level may say itself how it takes the weather
  w.setLevel('city', 5, { profile: { start: 'drizzle', thunder: .5 } }); w.force('storm'); for (let i = 0; i < 40; i++) w.update(.05, { authoritative: false });
  assert.ok(w.snapshot().drops > 0); assert.equal(w.shelter, 0);
  w.dispose(); assert.equal(scene.children.length, before);
});

test('a frame of weather costs next to nothing on the CPU', async () => {
  const W = await load(), [THREE, TSL] = await three();
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x101418, .02);
  const camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const w = W.create({ THREE, TSL, scene, camera, quality: 'high' });
  w.setLevel('bloodeclipse', 9); w.force('storm');
  const input = { anchor: { x: 0, z: 0 }, torch: { on: true, position: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, -1) } };
  for (let i = 0; i < 2000; i++) w.update(.016, input);
  const t0 = process.hrtime.bigint(), N = 20000;
  for (let i = 0; i < N; i++) w.update(.016, input);
  const us = Number(process.hrtime.bigint() - t0) / 1000 / N;
  assert.ok(us < 25, `update takes ${us.toFixed(2)} µs`);
  w.dispose();
});
