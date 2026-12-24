'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Drama = require('../public/drama');

const T = Drama.TUNING;
const BASE = Object.freeze({ play: true, health: 100, down: false, coop: false, motion: true, effects: true, bpm: 70, since: -1 });
const inp = over => Object.assign({}, BASE, over);
// Steps `seconds` at `fps` with input `i` (or a function of time); onFrame(pose, t).
function run(d, seconds, fps, i, onFrame) {
  const frames = Math.round(seconds * fps);
  for (let n = 0; n < frames; n++) {
    const pose = d.update(1 / fps, typeof i === 'function' ? i(n / fps) : i);
    if (onFrame) onFrame(pose, (n + 1) / fps);
  }
}
const EYE = { x: 10, y: 1.6, z: 20 };
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b} (±${eps})`);

test('the establishing shot starts behind and above the eyes, ends exactly in them, under bars and a title', () => {
  const d = Drama.create(7);
  d.update(0, inp());
  assert.equal(d.startIntro({ code: 'B2', name: 'THE ECLIPSE', sub: 'Open sky.', eye: EYE, yaw: 0, outdoor: true, motion: true, side: 1 }), true);
  d.update(1 / 60, inp());
  let c = d.cinema(EYE.x, EYE.y, EYE.z, 0, 0);
  assert.equal(c.weight, 1, 'the shot has the camera');
  assert.ok(c.y > EYE.y + 6, 'outdoors it starts high: ' + c.y);
  assert.ok(c.z > EYE.z + 5 && Math.hypot(c.x - EYE.x, c.z - EYE.z) > 8, 'and well behind (yaw 0 looks toward -z): ' + c.z);
  assert.ok(c.pitch < -.2, 'looking down at the ground ahead');
  assert.equal(d.pose.locked, true, 'the survivor cannot move while it plays');
  // Halfway: well down, bars full, the title up.
  run(d, T.intro.outdoor / 2, 60, inp());
  c = d.cinema(EYE.x, EYE.y, EYE.z, 0, 0);
  assert.ok(c.y < EYE.y + 6 && c.y > EYE.y, 'coming down: ' + c.y);
  assert.ok(d.pose.bars > .95, 'letterbox bars in');
  assert.equal(d.pose.title, true, 'title shown');
  // Near the end it is at the eyes and looks where the survivor looks.
  run(d, T.intro.outdoor / 2 - .1, 60, inp());
  c = d.cinema(EYE.x, EYE.y, EYE.z, .4, .1);
  near(c.x, EYE.x, .02, 'x at the eye'); near(c.y, EYE.y, .02, 'y at the eye'); near(c.z, EYE.z, .02, 'z at the eye');
  near(c.yaw, .4, .02, 'yaw is the live yaw'); near(c.pitch, .1, .02, 'pitch is the live pitch');
  assert.equal(d.pose.locked, false, 'control is back before the last frame');
  run(d, .3, 60, inp());
  assert.equal(d.snapshot().intro.on, false, 'over');
  assert.equal(d.pose.bars, 0); assert.equal(d.pose.title, false); assert.equal(d.cinema(0, 0, 0, 0, 0).weight, 0);
});

test('indoors the camera stays inside the clearance it was given', () => {
  const d = Drama.create(1);
  d.startIntro({ eye: EYE, yaw: Math.PI / 2, outdoor: false, motion: true, back: 1.1, up: .4, side: -1 });
  d.update(1 / 60, inp());
  const c = d.cinema(EYE.x, EYE.y, EYE.z, Math.PI / 2, 0);
  const dist = Math.hypot(c.x - EYE.x, c.z - EYE.z);
  assert.ok(dist <= 1.1 + .6 + 1e-6, 'within the clear distance behind (plus the side offset scaled down): ' + dist);
  assert.ok(c.y <= EYE.y + .4 + 1e-6, 'under the ceiling clearance');
  assert.equal(d.snapshot().intro.back, 1.1);
});

test('a skipped shot rushes into the eyes in under half a second, and swallows the press that skipped it', () => {
  const d = Drama.create(2);
  d.startIntro({ eye: EYE, yaw: 0, outdoor: false, motion: true });
  run(d, 1, 60, inp());
  assert.equal(d.skipIntro(), true, 'the press is taken');
  const at = d.progress();
  run(d, .2, 60, inp());
  assert.ok(d.progress() > at, 'it hurries on');
  run(d, T.intro.skip, 60, inp());
  assert.equal(d.snapshot().intro.on, false, 'gone by ' + (1 + .2 + T.intro.skip) + ' s');
  assert.equal(d.skipIntro(), false, 'nothing to skip any more: the press goes through');
});

test('reduced motion: no camera move, no lock, no bars, just the title for a moment', () => {
  const d = Drama.create(3);
  d.startIntro({ eye: EYE, yaw: 0, outdoor: true, motion: false });
  d.update(1 / 60, inp({ motion: false }));
  assert.equal(d.cinema(EYE.x, EYE.y, EYE.z, 0, 0).weight, 0);
  assert.equal(d.pose.locked, false); assert.equal(d.pose.bars, 0); assert.equal(d.pose.title, true);
  assert.equal(d.skipIntro(), false, 'a press is never swallowed');
  run(d, T.intro.reduced + .1, 60, inp({ motion: false }));
  assert.equal(d.snapshot().intro.on, false);
});

test('going down tips the view to the floor, hits it once, drains the colour, and getting up eases it all back', () => {
  const d = Drama.create(4);
  assert.equal(d.knockdown(1), true);
  assert.equal(d.knockdown(1), false, 'already down');
  const events = [];
  let maxRoll = 0;
  run(d, 2, 60, inp({ down: true, health: 1 }), p => { events.push(...p.events); maxRoll = Math.max(maxRoll, p.view.roll); });
  assert.deepEqual(events.filter(e => e === 'impact'), ['impact'], 'one impact as the body lands');
  near(maxRoll, T.knock.roll, .06, 'tips over to the side');
  assert.ok(d.pose.view.roll > .05 && d.pose.view.roll < .2, 'rests on its side: ' + d.pose.view.roll);
  assert.ok(d.pose.post.saturation < .5, 'colour drained');
  assert.ok(d.pose.post.vignette > .3, 'edges closed');
  assert.ok(d.pose.view.fov < -3, 'the view narrows');
  assert.ok(d.pose.muffle > .5, 'the world goes dull');
  assert.equal(d.getUp(), true);
  run(d, T.knock.rise + .05, 60, inp({ health: 40 }));
  assert.equal(d.snapshot().knock.on, false);
  near(d.pose.view.roll, 0, 1e-9, 'level again'); near(d.pose.post.saturation, 1, 1e-9, 'colour back'); assert.equal(d.pose.muffle, 0);
});

test('the downed and critical looks pulse with the heartbeat they are given', () => {
  const d = Drama.create(5);
  d.update(1 / 60, inp({ health: 10, since: 0 }));
  const onBeat = d.pose.post.pulse;
  d.update(1 / 60, inp({ health: 10, since: .15 }));
  const between = d.pose.post.pulse;
  assert.ok(onBeat > .4, 'bright on the beat: ' + onBeat);
  assert.ok(between < onBeat * .3, 'dark between: ' + between);
  // The tunnel blur pulls in on the beat and lets go between beats (no blur taps paid for there).
  d.update(1 / 60, inp({ health: 10, since: 0 }));
  assert.ok(d.pose.post.tunnel > .15, 'tunnel on the beat: ' + d.pose.post.tunnel);
  d.update(1 / 60, inp({ health: 10, since: .15 }));
  assert.ok(d.pose.post.tunnel < .004, 'none between: ' + d.pose.post.tunnel);
  d.update(1 / 60, inp({ health: 10, since: .25 }));
  assert.ok(d.pose.post.pulse > between, 'the softer second beat');
  // Healthy: nothing.
  d.update(1 / 60, inp({ health: 80, since: 0 }));
  assert.equal(d.pose.post.pulse, 0); assert.equal(d.pose.post.saturation, 1); assert.equal(d.pose.post.vignette, 0);
  assert.equal(Drama.beatShape(-1, .25), 0);
});

test('adrenaline: the blow that takes a solo survivor under a quarter health slows time once, then cools down', () => {
  const d = Drama.create(6);
  d.update(1 / 60, inp({ health: 60 }));
  assert.equal(d.hurt(40), false, 'still above the line');
  d.update(1 / 60, inp({ health: 40 }));
  assert.equal(d.hurt(18), true, 'crossing it');
  let lowest = 1, t = 0;
  run(d, 1, 60, inp({ health: 18 }), (p, at) => { if (p.timeScale < lowest) { lowest = p.timeScale; t = at; } });
  near(lowest, T.adrenaline.scale, .02, 'slowed to the adrenaline scale');
  assert.ok(t < .3, 'at once');
  assert.equal(d.pose.timeScale, 1, 'over within a second');
  d.update(1 / 60, inp({ health: 30 }));
  assert.equal(d.hurt(10), false, 'cooling down');
  // Co-op never scales time; effects off neither.
  const c = Drama.create(6);
  c.update(1 / 60, inp({ health: 40, coop: true }));
  assert.equal(c.hurt(10), false);
  c.update(1 / 60, inp({ health: 40, coop: true }));
  assert.equal(c.pose.timeScale, 1);
  const e = Drama.create(6);
  e.update(1 / 60, inp({ health: 40, effects: false }));
  assert.equal(e.hurt(10), false);
});

test('a rush that comes close and leaves without a blow is a near miss; one that lands, or stays far, is not', () => {
  const d = Drama.create(8);
  d.update(1 / 60, inp());
  const reach = 1.2;
  // In close, out again: a near miss, flinching toward the side it came from.
  let fired = false;
  const path = [3, 2, 1.6, 1.3, 1.25, 1.4, 2, 2.6, 3.2];
  for (const dist of path) { d.update(1 / 30, inp()); fired = d.watch(1, dist, reach, true, -.6) || fired; }
  assert.equal(fired, true);
  assert.equal(d.snapshot().last.miss.x, -.6);
  assert.ok(d.pose.timeScale < 1 || d.snapshot().slow.kind === 'miss', 'a moment of slow motion');
  // Cooling down: another straight after is quiet.
  let again = false;
  for (const dist of path) { d.update(1 / 30, inp()); again = d.watch(2, dist, reach, true, .5) || again; }
  assert.equal(again, false, 'cooldown');
  // A hit in the window cancels it.
  const h = Drama.create(8);
  h.update(1 / 60, inp());
  let landed = false;
  for (const dist of path) { h.update(1 / 30, inp()); if (dist === 1.25) h.hurt(70); landed = h.watch(1, dist, reach, true, 0) || landed; }
  assert.equal(landed, false, 'it hit');
  // Never closer than the slack: not a near miss.
  const f = Drama.create(8);
  f.update(1 / 60, inp());
  let far = false;
  for (const dist of [4, 3, 2.3, 2.2, 2.3, 3, 4]) { f.update(1 / 30, inp()); far = f.watch(1, dist, reach, true, 0) || far; }
  assert.equal(far, false, 'never close enough');
  // The Follower's dodged strike calls nearMiss directly.
  const n = Drama.create(9);
  n.update(1 / 60, inp());
  assert.equal(n.nearMiss(.3, 'follower'), true);
  assert.equal(n.snapshot().last.miss.kind, 'follower');
});

test('first sight of a hunter close up is a reveal once per encounter, cuts the dread, and is forgotten later', () => {
  const d = Drama.create(10);
  d.update(1 / 60, inp());
  d.setDread(.9);
  run(d, 3, 60, inp());
  assert.ok(d.pose.dread > .7, 'dread swells: ' + d.pose.dread);
  assert.equal(d.sight(3, 20, true, true, .1), false, 'too far for a reveal');
  assert.equal(d.sight(3, 9, true, true, .1), true, 'the reveal');
  d.update(1 / 60, inp());
  run(d, .3, 60, inp());
  assert.ok(d.pose.dread < .05, 'the dread cuts out: ' + d.pose.dread);
  assert.equal(d.sight(3, 6, true, true, .1), false, 'once per encounter');
  assert.equal(d.sight(4, 6, true, true, .1), false, 'another hunter right after: cooldown');
  // Out of sight long enough, and the cooldown over: it can be revealed again.
  for (let i = 0; i < 100; i++) d.sight(3, 30, false, true, .1);
  run(d, T.reveal.cooldown, 30, inp());
  assert.equal(d.sight(3, 8, true, true, .1), true, 'a new encounter');
  run(d, T.reveal.cut + 2, 60, inp());
  assert.ok(d.pose.dread > .5, 'dread comes back after the cut');
  // Not hunting (wandering, asleep): never a reveal.
  const q = Drama.create(11);
  q.update(1 / 60, inp());
  assert.equal(q.sight(1, 5, true, false, .1), false);
});

test('a boss falling lands in deep slow motion under bars; a wave in a lighter one; co-op keeps real time', () => {
  const d = Drama.create(12);
  d.update(1 / 60, inp());
  d.climax('boss');
  let lowest = 1, bars = 0, fov = 0;
  run(d, 3, 60, inp(), p => { lowest = Math.min(lowest, p.timeScale); bars = Math.max(bars, p.bars); fov = Math.min(fov, p.view.fov); });
  near(lowest, T.climax.boss.scale, .02, 'boss slow motion');
  near(bars, T.climax.boss.bars, .05, 'bars');
  assert.ok(fov < -5, 'the view settles in: ' + fov);
  assert.equal(d.pose.timeScale, 1); assert.equal(d.pose.bars, 0);
  const w = Drama.create(12);
  w.update(1 / 60, inp());
  w.climax('wave');
  lowest = 1; bars = 0;
  run(w, 2, 60, inp(), p => { lowest = Math.min(lowest, p.timeScale); bars = Math.max(bars, p.bars); });
  near(lowest, T.climax.wave.scale, .02, 'wave slow motion');
  assert.equal(bars, 0, 'no bars mid-fight: the HUD stays');
  const c = Drama.create(12);
  c.update(1 / 60, inp({ coop: true }));
  c.climax('boss');
  lowest = 1; bars = 0;
  run(c, 2, 60, inp({ coop: true }), p => { lowest = Math.min(lowest, p.timeScale); bars = Math.max(bars, p.bars); });
  assert.equal(lowest, 1, 'co-op: no time scaling');
  assert.ok(bars > .5, 'but the bars still come');
});

test('reduced motion keeps every camera offset at zero', () => {
  const d = Drama.create(13);
  d.knockdown(-1);
  d.climax('boss');
  run(d, 1, 60, inp({ motion: false, down: true, health: 1 }), p => {
    assert.equal(p.view.roll, 0); assert.equal(p.view.pitch, 0); assert.equal(p.view.fov, 0);
  });
  assert.ok(d.pose.post.saturation < 1, 'the picture still tells you');
});

test('effects off: no pulse, blur, muffle or slow motion; the downed and critical looks stay, at half strength', () => {
  const d = Drama.create(12);
  d.update(1 / 60, inp({ effects: false }));
  d.knockdown(1);
  let pulse = 0, tunnel = 0, muffle = 0;
  run(d, 1.5, 60, at => inp({ down: true, effects: false, since: at % .8 }), p => {
    pulse = Math.max(pulse, p.post.pulse); tunnel = Math.max(tunnel, p.post.tunnel); muffle = Math.max(muffle, p.muffle);
  });
  assert.equal(pulse, 0); assert.equal(tunnel, 0); assert.equal(muffle, 0);
  near(d.pose.post.saturation, 1 - T.knock.drain / 2, .02, 'half the drain');
  near(d.pose.post.vignette, T.knock.vignette / 2, .02, 'half the dark edge');
  assert.ok(d.pose.view.roll !== 0, 'the camera still falls: that is motion, not effects');
  const c = Drama.create(13);
  run(c, 1, 60, inp({ health: 12, effects: false, since: 0 }));
  assert.ok(c.pose.post.saturation < 1 && c.pose.post.saturation > .7);
  assert.equal(c.pose.post.pulse, 0);
  c.climax('boss');
  run(c, .5, 60, inp({ health: 12, effects: false }));
  assert.equal(c.pose.timeScale, 1, 'no slow motion with effects off');
});

test('one pose object, no allocation per frame, stable under junk input', () => {
  const d = Drama.create(14);
  const pose = d.pose, view = pose.view, post = pose.post, cine = pose.cine;
  for (let i = 0; i < 200; i++) {
    const p = d.update(i % 7 ? 1 / 60 : NaN, i % 5 ? inp({ health: i % 100 }) : null);
    assert.equal(p, pose); assert.equal(p.view, view); assert.equal(p.post, post);
    assert.equal(d.cinema(NaN, undefined, 0, 'x', null), cine);
    for (const k of ['timeScale', 'bars', 'muffle', 'dread', 'beat']) assert.ok(Number.isFinite(p[k]), k);
    for (const k of Object.keys(view)) assert.ok(Number.isFinite(view[k]), 'view.' + k);
    for (const k of Object.keys(post)) assert.ok(Number.isFinite(post[k]), 'post.' + k);
  }
  assert.equal(Drama.slowCurve(10, 1, .3), 1);
  near(Drama.slowCurve(.5, 1, .3), .3, 1e-9, 'held at the scale');
});

test('the game loads drama.js before game.js and checks it', () => {
  const root = path.join(__dirname, '..');
  const boot = fs.readFileSync(path.join(root, 'public/boot.mjs'), 'utf8');
  const order = JSON.parse(boot.match(/BOOT_ORDER = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  assert.ok(order.includes('drama.js'), 'in the boot order');
  assert.ok(order.indexOf('drama.js') < order.indexOf('game.js'), 'before the game');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.check, 'node scripts/check.mjs');   // it finds every script by itself
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  for (const id of ['dramaTitle', 'dramaPulse']) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /<link rel="preload" href="drama\.js" as="script">/, 'preloaded');
});
