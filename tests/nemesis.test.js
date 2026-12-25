'use strict';
// The Follower (public/nemesis.js): the creature that follows the survivors from level to level and learns their habits.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../public/nemesis.js');

// A flat open world: nothing blocks, sight is a 60-degree cone out to 25 m, the torch beam a 20-degree cone to 14 m.
function world(targets, over = {}) {
  const look = (t, x, z, half, far) => { const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d > far) return false; if (d < .01) return true;
    return (-Math.sin(t.yaw) * dx - Math.cos(t.yaw) * dz) / d > Math.cos(half); };
  return {
    targets,
    seen: (x, z) => targets.some(t => look(t, x, z, .55, 25)),
    lit: (x, z) => targets.some(t => t.torch && look(t, x, z, .18, 14)),
    place: (kind, t) => kind === 'shadow' ? { x: t.x - Math.sin(t.yaw) * 20, z: t.z - Math.cos(t.yaw) * 20 } : { x: t.x + Math.sin(t.yaw) * 16, z: t.z + Math.cos(t.yaw) * 16 },
    move: (p, x, z, speed, dt) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 1e-6) return 0; const s = Math.min(d, speed * dt); p.x += dx / d * s; p.z += dz / d * s; return d - s; },
    rnd: () => .5,
    ...over
  };
}
const survivor = (over = {}) => ({ id: 'local', x: 0, z: 0, yaw: 0, torch: false, running: false, crouching: false, hidden: false, vx: 0, vz: 0, ...over });
function run(brain, W, seconds, each) { const out = []; for (let t = 0; t < seconds; t += .05) { brain.update(.05, W); for (const e of brain.state.events) out.push(e); if (each && each(brain.state, out)) break; } return out; }

test('memory learns where a survivor hides and how they move, and keeps it through a save', () => {
  const mem = N.createMemory();
  const hideAt = survivor({ x: 10, z: 12, crouching: true });
  for (let i = 0; i < 400; i++) mem.observe('b1', [hideAt], .05);           // 20 s crouched in one place
  const spots = mem.spots('b1');
  assert.equal(spots.length, 1);
  assert.ok(Math.hypot(spots[0].x - 10, spots[0].z - 12) < .5, 'the spot is where they hid');
  assert.ok(mem.learned('b1', 10.5, 12), 'twenty seconds crouched there makes it a learned hiding place');
  assert.equal(mem.learned('b1', 30, 30), null);
  assert.ok(mem.heat('b1', 10, 12) > 15, 'the route heat map counts time spent');
  const back = N.createMemory(JSON.parse(JSON.stringify(mem.save())));
  assert.deepEqual(back.spots('b1'), mem.spots('b1'));
  assert.equal(back.heat('b1', 10, 12), mem.heat('b1', 10, 12));
});

test('a few seconds of standing still with the torch on is not hiding; hidden counts double', () => {
  const mem = N.createMemory();
  for (let i = 0; i < 60; i++) mem.observe('b1', [survivor({ torch: true })], .05);   // 3 s, lit, standing
  assert.equal(mem.spots('b1').length, 0);
  const m2 = N.createMemory();
  for (let i = 0; i < 100; i++) m2.observe('b1', [survivor({ hidden: true })], .05);
  for (let i = 0; i < 100; i++) m2.observe('b1', [survivor({ x: 40, crouching: true })], .05);
  const [a, b] = m2.spots('b1');
  assert.ok(a.w > b.w * 1.5 && Math.abs(a.x) < 1, 'a locker counts for more than crouching in a corner');
});

test('old habits fade on each new visit, so new ones can take over', () => {
  const mem = N.createMemory();
  for (let i = 0; i < 400; i++) mem.observe('b1', [survivor({ hidden: true })], .05);
  const w0 = mem.spots('b1')[0].w;
  mem.enter('b1');
  assert.ok(mem.spots('b1')[0].w < w0 * .8);
  for (let i = 0; i < 12; i++) mem.enter('b1');
  assert.equal(mem.spots('b1').length, 0, 'a place not used for many visits is forgotten');
});

test('each tactic that works twice unlocks its counter, once', () => {
  const mem = N.createMemory();
  assert.deepEqual(mem.adaptations(), []);
  assert.equal(mem.escaped('light'), null);
  const a = mem.escaped('light');
  assert.equal(a.id, 'shade');
  assert.ok(mem.has('shade'));
  assert.equal(mem.escaped('light'), null, 'not announced twice');
  assert.equal(mem.escaped('nonsense'), null);
  mem.escaped('hide'); mem.escaped('hide'); mem.escaped('gun'); mem.escaped('gun'); mem.escaped('run'); mem.escaped('run');
  assert.deepEqual(mem.adaptations().sort(), ['cutoff', 'shade', 'sniff', 'wary']);
});

test('a forged or foreign save is cleaned, not trusted', () => {
  const mem = N.createMemory({ v: 1, levels: { b1: { heat: { '1,1': 5, 'x': 9, '2,2': -3 }, spots: [{ x: 'a', z: 0 }, { x: 4, z: 4, w: 1e9, n: 3 }] }, '../evil': {} },
    tactics: { hide: 1e6, light: -5 }, style: { light: 9 } });
  assert.equal(mem.heat('b1', 4, 4), 5);
  assert.equal(mem.spots('b1').length, 1);
  assert.equal(mem.spots('b1')[0].w, 1e4);
  assert.equal(mem.tactics().hide, 99);
  assert.equal(mem.tactics().light, 0);
  assert.equal(mem.style().light, 1);
  assert.deepEqual(N.createMemory({ v: 99, tactics: { hide: 5 } }).tactics().hide, 0, 'another version starts afresh');
  assert.deepEqual(N.createMemory('nope').adaptations(), []);
});

test('route prediction picks the most-walked cell ahead of a runner', () => {
  const mem = N.createMemory();
  for (let i = 0; i < 200; i++) mem.observe('b1', [survivor({ x: 14, z: 2 })], .05);
  for (let i = 0; i < 40; i++) mem.observe('b1', [survivor({ x: -14, z: 2 })], .05);
  const a = mem.ahead('b1', 0, 2, 5, 0);
  assert.ok(a && a.x > 10, 'east, where they go, not west behind them');
  assert.equal(mem.ahead('b1', 0, 2, 0, 0), null, 'standing still predicts nothing');
});

test('it stays away at first, then shows itself at a distance and slips away when looked at', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), me = survivor({ yaw: 0 }), W = world([me]);
  brain.enterLevel('b1', true);
  const early = run(brain, W, N.TUNE.graceFirst - 1);
  assert.equal(early.length, 0 + early.filter(e => e.type === 'cue').length, 'nothing happens in the grace period');
  assert.equal(brain.state.visible, false);
  const ev = run(brain, W, 3);
  assert.ok(ev.some(e => e.type === 'appear' && e.first), 'it shows itself');
  // The shadow spot is 20 m ahead (in view): looking at it makes it slip away.
  const seen = ev.concat(run(brain, W, 2));
  assert.ok(seen.some(e => e.type === 'glimpsed'));
  assert.ok(['slip', 'stalk'].includes(brain.state.phase));
});

test('stalking: unseen it closes fast, then a loud wind-up before the strike, which lands at arm\'s length', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), me = survivor({ yaw: Math.PI }), W = world([me]);
  brain.enterLevel('b1', false); brain.state.timer = 0;
  // Facing away from where it appears: it stalks up from behind.
  const ev = run(brain, W, 30, (s, out) => out.some(e => e.type === 'strike'));
  const wind = ev.findIndex(e => e.type === 'windup'), strike = ev.findIndex(e => e.type === 'strike');
  assert.ok(wind >= 0 && strike > wind, 'the wind-up always comes first');
  assert.ok(ev.some(e => e.type === 'cue' && e.cue === 'scream'), 'the wind-up is loud');
  assert.equal(ev[strike].home, true);
  assert.ok(N.strikeLands(brain.state.pos.x, brain.state.pos.z, me.x, me.z));
  assert.ok(N.TUNE.damage < 50, 'a strike never takes more than half of full health');
  run(brain, W, 15);
  assert.equal(brain.state.phase, 'gone', 'after striking it goes away for a while');
});

test('the wind-up can be stepped out of; that teaches it about running', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), me = survivor({ yaw: Math.PI }), W = world([me]);
  brain.enterLevel('b1', false); brain.state.timer = 0;
  run(brain, W, 30, s => s.phase === 'windup');
  me.z += 6;   // sprinted away during the wind-up
  const ev = run(brain, W, 2, (s, out) => out.some(e => e.type === 'strike'));
  assert.equal(ev.find(e => e.type === 'strike').home, false);
  run(brain, W, 1);
  assert.equal(mem.tactics().run, 1);
});

test('a torch held on it drives it off; it learns to stand the light longer', () => {
  const mem = N.createMemory(), me = survivor({ yaw: Math.PI, torch: true });
  let time = 0;
  for (let round = 0; round < 3; round++) {
    const brain = N.createBrain(mem), W = world([me]);
    brain.enterLevel('b1', false); brain.state.timer = 0;
    run(brain, W, 30, s => s.phase === 'stalk' && Math.hypot(s.pos.x - me.x, s.pos.z - me.z) < 11);
    me.yaw = Math.atan2(-(brain.state.pos.x - me.x), -(brain.state.pos.z - me.z)); // turn the beam on it
    const before = brain.state.phase;
    let t = 0; run(brain, W, 6, s => { t += .05; return s.phase === 'flee'; });
    assert.equal(before, 'stalk');
    assert.equal(brain.state.phase, 'flee');
    if (round === 2) assert.ok(t > time + .5, 'with the counter learned it takes longer to drive off');
    time = t; me.yaw = Math.PI;
  }
  assert.ok(mem.has('shade'));
});

test('enough damage drives it off; shooting it in the shadow makes it slip away', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), me = survivor(), W = world([me]);
  brain.enterLevel('b1', false); brain.state.timer = 0; brain.update(.05, W);
  assert.equal(brain.state.phase, 'shadow');
  assert.equal(brain.hit(10, W), false);
  assert.equal(brain.state.phase, 'slip');
  assert.equal(brain.hit(N.TUNE.hp, W), true);
  assert.equal(brain.state.phase, 'flee');
  assert.equal(mem.tactics().gun, 1);
  assert.equal(brain.hit(10, W), false, 'a fleeing body takes no more');
});

test('an unlearned hiding place hides you; a learned one does not, but it claws at it first', () => {
  const mem = N.createMemory(), me = survivor({ yaw: Math.PI, hidden: true, x: 5, z: 5 });
  // First time: it searches and gives up.
  let brain = N.createBrain(mem), W = world([me]);
  brain.enterLevel('b1', false); brain.state.timer = 0;
  let ev = run(brain, W, 70, s => s.phase === 'gone');
  assert.ok(!ev.some(e => e.type === 'strike'));
  assert.ok(ev.some(e => e.type === 'driven' && e.tactic === 'hide'));
  // Hide in the same place again and again: it learns.
  for (let i = 0; i < 600; i++) mem.observe('b1', [me], .05);
  mem.escaped('hide');
  assert.ok(mem.has('sniff') && mem.learned('b1', 5, 5));
  brain = N.createBrain(mem); W = world([me]);
  brain.enterLevel('b1', false); brain.state.timer = 0;
  ev = run(brain, W, 70, (s, out) => out.some(e => e.type === 'strike'));
  const scratch = ev.findIndex(e => e.type === 'scratch'), strike = ev.findIndex(e => e.type === 'strike');
  assert.ok(scratch >= 0 && strike > scratch, 'it claws at the hiding place before it strikes');
  assert.ok(ev.slice(scratch, strike).filter(e => e.type === 'cue' && e.cue === 'chatter').length >= 3, 'loudly, for seconds');
});

test('in co-op it goes for the straggler', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem);
  const a = survivor({ id: 'a', x: 0, z: 0, torch: true }), b = survivor({ id: 'b', x: 2, z: 0, torch: true }), c = survivor({ id: 'c', x: 40, z: 30 });
  const W = world([a, b, c]);
  brain.enterLevel('b1', false); brain.state.timer = 0; brain.update(.05, W);
  assert.equal(brain.state.victim, 'c');
});

test('the network frame round-trips and rejects junk', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), W = world([survivor()]);
  brain.enterLevel('b1', false); brain.state.timer = 0; brain.update(.05, W);
  const f = N.readFrame(brain.frame(2));
  assert.equal(f.phase, 'shadow'); assert.equal(f.visible, true); assert.equal(f.victim, 2);
  assert.ok(Math.abs(f.x - brain.state.pos.x) < .06 && Math.abs(f.z - brain.state.pos.z) < .06);
  assert.equal(N.readFrame([1, 2]), null);
  assert.equal(N.readFrame([0, 0, 0, 99, 1, 0, 0, 0, 0]), null);
  assert.equal(N.readFrame([0, 0, 0, 1, 1, 0, 0, NaN, 0]), null);
});

test('the memory stays small on a long run', () => {
  const mem = N.createMemory();
  for (let i = 0; i < 20000; i++) mem.observe('b1', [survivor({ x: (i * 7.3) % 400, z: (i * 3.1) % 400, crouching: i % 50 < 30 })], .3);
  const size = JSON.stringify(mem.save()).length;
  assert.ok(size < 16000, `saved memory is ${size} bytes`);
  assert.ok(mem.spots('b1').length <= 10);
});

test('with nowhere in view to show itself, it comes from behind instead', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), me = survivor({ yaw: Math.PI }), W = world([me], { place: (kind, t) => kind === 'shadow' ? null : { x: t.x, z: t.z - 14 } });
  brain.enterLevel('b1', false); brain.state.timer = 0;
  const ev = run(brain, W, 6, s => s.visible);
  assert.equal(brain.state.phase, 'stalk');
  assert.ok(ev.some(e => e.type === 'appear'));
});

test('ten shots to the head kill it, whatever it is doing, and nothing else does', () => {
  const mem = N.createMemory(), brain = N.createBrain(mem), me = survivor(), W = world([me]), B = brain.state;
  assert.equal(N.TUNE.heads, 10);
  brain.enterLevel('b1', false); B.timer = 0; brain.update(.05, W);
  // Any amount of anything else only drives it off.
  for (let i = 0; i < 200; i++) { B.phase = 'stalk'; brain.hit(400, W); assert.equal(B.phase, 'flee'); }
  assert.equal(B.heads, 0);
  // Every phase in which it can be seen takes a shot to the head, one count a shot however hard it was.
  const phases = ['stalk', 'windup', 'strike', 'flee', 'scratch', 'slip', 'shadow', 'stalk', 'flee'];
  phases.forEach((phase, i) => {
    B.phase = phase;
    assert.equal(brain.hit(400, W, true), false);
    assert.equal(B.heads, i + 1);
    assert.deepEqual(B.events.filter(e => e.type === 'head'), [{ type: 'head', heads: i + 1 }]);
    assert.equal(B.phase, phase === 'shadow' ? 'slip' : phase, 'a shot to the head does not drive it off');
  });
  assert.equal(brain.hit(.1, W, true), true, 'the tenth');
  assert.ok(B.events.some(e => e.type === 'died'));
  assert.equal(B.phase, 'dead'); assert.equal(B.visible, true, 'its body lies there');
  assert.equal(brain.hit(400, W, true), false); assert.equal(B.heads, 10);
  const at = { ...B.pos }; run(brain, W, 300);
  assert.equal(B.phase, 'dead'); assert.deepEqual({ ...B.pos }, at, 'and stays');
  const f = N.readFrame(brain.frame());
  assert.equal(f.phase, 'dead'); assert.equal(f.visible, true);
});

test('a shot to the head stops it for a moment, even in the middle of a wind-up', () => {
  const brain = N.createBrain(N.createMemory()), me = survivor({ yaw: Math.PI }), W = world([me]), B = brain.state;
  brain.enterLevel('b1', false); B.timer = 0;
  run(brain, W, 30, s => s.phase === 'windup');
  const left = B.timer; brain.hit(1, W, true);
  run(brain, W, N.TUNE.reel - .1);
  assert.equal(B.phase, 'windup'); assert.equal(B.timer, left, 'the blow waits');
  run(brain, W, 2, s => s.phase === 'strike');
  assert.equal(B.phase, 'strike', 'and then it comes');
});

test('the head count stays when it gets away and on the next levels; a dead one never comes back on this run', () => {
  const brain = N.createBrain(N.createMemory()), W = world([survivor()]), B = brain.state;
  brain.enterLevel('b1', true); B.timer = 0; brain.update(.05, W);
  for (let i = 0; i < 4; i++) brain.hit(1, W, true);
  B.phase = 'stalk'; brain.hit(400, W); run(brain, W, 30, s => s.phase === 'gone');
  assert.equal(B.heads, 4);
  assert.equal(brain.hit(1, W, true), false); assert.equal(B.heads, 4, 'out of sight it cannot be shot');
  assert.equal(brain.hit(1, W, false, true), false); assert.equal(B.heads, 4, 'a late body shot is nothing');
  brain.enterLevel('l3', false); B.timer = 0; run(brain, W, 1, s => s.visible);
  assert.equal(B.heads, 4);
  for (let i = 0; i < 6; i++) brain.hit(1, W, true);
  assert.equal(B.phase, 'dead');
  brain.enterLevel('l5', false); run(brain, W, 300);
  assert.equal(B.phase, 'dead'); assert.equal(B.visible, false);
  assert.equal(brain.summon(W), false); brain.banish(1); assert.equal(B.phase, 'dead');
  // A new run starts from none; a save or the host's frames bring the count back, and junk is not trusted.
  brain.setHeads(0); assert.equal(B.phase, 'dormant'); assert.equal(brain.summon(W), true);
  brain.setHeads(7); assert.equal(B.heads, 7); assert.equal(B.visible, true, 'a count alone does not send it away');
  brain.setHeads(99); assert.equal(B.heads, 10); assert.equal(B.phase, 'dead');
  brain.setHeads(NaN); assert.equal(B.heads, 0);
});

test('a partner\'s head shot that arrives late counts, out of sight too, and the last one leaves the body to be seen', () => {
  const brain = N.createBrain(N.createMemory()), W = world([survivor()]), B = brain.state;
  brain.enterLevel('b1', true); brain.setHeads(8); brain.banish(60);
  assert.equal(brain.hit(1, W, true, true), false); assert.equal(B.heads, 9);
  assert.equal(B.phase, 'gone'); assert.equal(B.visible, false, 'it stays away');
  assert.equal(brain.hit(1, W, true, true), true);
  assert.equal(B.phase, 'dead'); assert.equal(B.visible, true);
  assert.equal(brain.hit(1, W, true, true), false); assert.equal(B.heads, 10, 'the dead take no more');
});
