'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const AI = require('../public/creature-ai.js');
const RULES = require('../public/systems.js');

const KINDS = Object.keys(RULES.MONSTERS);

function run(kind, path, want, opts = {}) {
  const motor = AI.createMotor(kind, RULES.MONSTERS[kind]), body = { x: 0, z: 0, yaw: opts.yaw || 0 };
  const p = path.map(q => q.slice()), dt = opts.dt || 1 / 60, corner = [0, 0], speeds = [];
  let t = 0;
  while (p.length && t < 60) {
    const o = { corner: AI.cornerAhead(body.x, body.z, p, corner), arrive: !!opts.arrive && p.length === 1 };
    motor.step(body, p[0][0], p[0][1], want, dt, o);
    if (Math.hypot(body.x - p[0][0], body.z - p[0][1]) < .035) p.shift();
    speeds.push(motor.state.speed); t += dt;
  }
  return { body, t, speeds, left: p.length, motor };
}

test('every kind has a body and the motor reaches a straight target exactly', () => {
  for (const kind of KINDS) {
    assert.ok(AI.BODIES[kind], kind);
    const r = run(kind, [[0, 12]], RULES.MONSTERS[kind].chase);
    assert.equal(r.left, 0, `${kind} arrives`);
    assert.ok(Math.hypot(r.body.x, r.body.z - 12) < .035);
  }
});

test('speed builds up and is capped at the asked speed', () => {
  const s = RULES.MONSTERS.stalker, r = run('stalker', [[0, 30]], s.chase);
  assert.ok(r.speeds[0] < s.chase * .1, 'it does not start at full speed');
  assert.ok(Math.max(...r.speeds) <= s.chase + 1e-9, 'never faster than asked');
  const reach = r.speeds.findIndex(v => v >= s.chase - 1e-9) / 60;
  assert.ok(reach > .3 && reach < .8, `a Stalker reaches its chase speed in ${reach.toFixed(2)} s`);
  const w = run('warden', [[0, 30]], RULES.MONSTERS.warden.chase);
  const wReach = w.speeds.findIndex(v => v >= RULES.MONSTERS.warden.chase - 1e-9) / 60;
  assert.ok(wReach > reach, 'the Warden is heavier to get going than a Stalker');
});

test('a lunge leaves at full speed', () => {
  const m = AI.createMotor('stalker', RULES.MONSTERS.stalker), b = { x: 0, z: 0, yaw: 0 };
  m.step(b, 0, 5, 8.25, 1 / 60, { burst: true });
  assert.equal(m.state.speed, 8.25);
});

test('a runner slows for a sharp corner and still follows the path without orbiting', () => {
  for (const kind of KINDS) {
    const st = RULES.MONSTERS[kind];
    const r = run(kind, [[0, 12], [9, 12], [9, 0], [0, 0]], st.chase, { arrive: true });
    assert.equal(r.left, 0, `${kind} finished the path`);
    assert.ok(r.t < 40, `${kind} took ${r.t.toFixed(1)} s`);
    // Around the first corner it is well below chase speed.
    const atCorner = run(kind, [[0, 12], [9, 12]], st.chase).speeds;
    const idx = Math.round((12 / st.chase) * 60);
    assert.ok(Math.min(...atCorner.slice(0, idx + 120)) < st.chase * .85, `${kind} brakes into the corner`);
  }
});

test('turning: a body facing away turns before it runs, and turns slower when fast', () => {
  const st = RULES.MONSTERS.stalker, m = AI.createMotor('stalker', st), b = { x: 0, z: 0, yaw: Math.PI };
  m.step(b, 0, 10, st.chase, .1, null);
  assert.ok(Math.abs(b.yaw - Math.PI) <= AI.BODIES.stalker.turn * .1 + 1e-9, 'turn rate limited');
  assert.ok(m.state.speed < st.chase * .3, 'barely moving while facing the wrong way');
});

test('walking pace keeps full speed on a straight line (the stalk speed tests rely on it)', () => {
  const r = run('stalker', [[0, 20]], 1.7);
  assert.ok(Math.abs(r.speeds[Math.round(.5 * 60)] - 1.7) < 1e-9);
});

test('arrive brakes to a gentle stop at the end of a walk', () => {
  const st = RULES.MONSTERS.warden, r = run('warden', [[0, 10]], st.search, { arrive: true });
  assert.ok(r.speeds.at(-1) < st.search * .5, `last step at ${r.speeds.at(-1).toFixed(2)} m/s`);
  const tail = r.speeds.slice(-15);
  for (let i = 1; i < tail.length; i++) assert.ok(tail[i] <= tail[i - 1] + 1e-9, 'slowing all the way in');
});

test('the same inputs give the same motion at 30, 60 and 144 fps (within a few cm)', () => {
  const ends = [30, 60, 144].map(f => {
    const m = AI.createMotor('crawler', RULES.MONSTERS.crawler), b = { x: 0, z: 0, yaw: 0 };
    for (let i = 0; i < f; i++) m.step(b, 10, 10, 6, 1 / f, null);
    return b;
  });
  for (const e of ends) assert.ok(Math.hypot(e.x - ends[1].x, e.z - ends[1].z) < .15);
});

test('hearing: a sprint carries furthest, a crouch hardly at all, a listener hears further', () => {
  const s = RULES.MONSTERS.stalker;
  const run_ = AI.hearRange(s, { moving: true, running: true }), walk = AI.hearRange(s, { moving: true });
  const crouch = AI.hearRange(s, { moving: true, crouching: true });
  assert.equal(run_, s.hearing);
  assert.ok(walk < run_ * .5 && walk > crouch);
  assert.ok(crouch <= 1.5);
  assert.equal(AI.hearRange(s, { moving: false }), 0);
  assert.equal(AI.hearRange(s, { moving: true, running: true, hidden: true }), 0);
  assert.ok(AI.hearRange(s, { moving: true }, true) > walk);
});

test('a search starts where they vanished and works along their heading, with listening pauses', () => {
  const plan = AI.searchPlan({ x: 0, z: 0, lx: 10, lz: 0, dirX: 1, dirZ: 0, seed: 7, kind: 'stalker' });
  assert.ok(plan.length >= 5);
  assert.deepEqual([plan[0].x, plan[0].z], [10, 0]);
  assert.ok(plan[1].x > 13 && Math.abs(plan[1].z) < 1e-9, 'the second stop is on along their heading');
  for (const q of plan) { assert.ok(q.listen > .5 && q.listen < 2.5); assert.ok(Number.isFinite(q.x) && Number.isFinite(q.z)); }
  assert.deepEqual(AI.searchPlan({ x: 0, z: 0, lx: 10, lz: 0, seed: 7 }), AI.searchPlan({ x: 0, z: 0, lx: 10, lz: 0, seed: 7 }));
  const guess = AI.searchPlan({ x: 0, z: 0, lx: 0, lz: 10, seed: 3 });
  assert.ok(guess[1].z > 10, 'with no heading it guesses they carried on away from it');
});

test('pack: the closest runs straight, the others cut across to either side', () => {
  assert.equal(AI.flankPoint(0, 0, 0, 0, 20, 0, 0, 1), null);
  assert.equal(AI.flankPoint(1, 0, 0, 0, 4, 0, 0, 1), null, 'close in, straight');
  const a = AI.flankPoint(1, 0, 0, 0, 20, 0, 0, 1), b = AI.flankPoint(2, 0, 0, 0, 20, 0, 0, 1);
  assert.ok(Math.sign(a[0]) === -Math.sign(b[0]) && Math.abs(a[0]) > 1);
  const lead = AI.flankPoint(1, 0, 0, 0, 20, 5, 0, 1);
  assert.ok(lead[0] > a[0], 'it leads a moving target');
});

test('a Crawler dodges side to side in the beam, but not at the last moment', () => {
  const offs = [];
  for (let t = 0; t < 4; t += .1) offs.push(AI.dodge(t, 3, 9));
  assert.ok(offs.some(o => o > .5) && offs.some(o => o < -.5));
  assert.equal(AI.dodge(1, 3, 2.5), 0);
  assert.equal(AI.dodge(1, 3, 20), 0);
});
