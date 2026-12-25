'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Dial, Swipe, look } = require('../public/gunpicker');

const dial = (n, current = 0) => { const d = new Dial(); d.sync(Array.from({ length: n }, (_, i) => i * 2), current * 2); settle(d); return d; };
// Runs the dial to rest at 60 frames a second; the gun a flick clicks in on, and how long it all took.
function settle(d) {
  let taken = -1, t = 0;
  while (d.mode !== 'rest') { const g = d.advance(1 / 60); if (g >= 0) { assert.equal(taken, -1, 'a gun is asked for once'); taken = g; } t += 1 / 60; assert.ok(t < 5, 'it comes to rest'); }
  return { taken, t };
}
const swipe = (d, guns, speed) => { d.grab(); d.drag(guns); return d.drop(speed); };

test('a wheel notch, Q or a number key: the dial rolls after the gun in hand, the short way round, and quickly', () => {
  const d = dial(7);
  d.sync(d.guns, 2); assert.equal(d.goal, 1);
  assert.ok(settle(d).t < .6); assert.equal(d.middle, 2);
  d.sync(d.guns, 12); assert.equal(d.goal, -1, 'the last of seven is two steps back, not five on'); settle(d); assert.equal(d.middle, 12);
  for (const gun of [0, 2, 4]) d.sync(d.guns, gun);   // three notches before a frame is drawn
  settle(d); assert.equal(d.middle, 4);
});

test('a single step is in place within a quarter second and never swings past the gun', () => {
  const d = dial(5); d.sync(d.guns, 2);
  let t = 0; while (Math.abs(d.pos - 1) > .05) { d.advance(1 / 60); t += 1 / 60; assert.ok(d.pos <= 1 + 1e-9); }
  assert.ok(t <= .25, t + ' s');
});

test('a short swipe moves one gun, and it is taken the moment the finger lifts', () => {
  for (const [moved, speed] of [[.28, 0], [.3, 2.3], [.65, 6], [.75, 7], [-.65, -6]]) {
    const d = dial(7, 3), way = Math.sign(moved);
    assert.equal(swipe(d, moved, speed), (3 + way) * 2, moved + ' guns at ' + speed); assert.equal(d.mode, 'spring');
  }
  const d = dial(7, 3); assert.equal(swipe(d, .1, 0), 6, 'a nudge let go goes home');
});

test('a flick rolls through many, further the harder it is, and takes the gun it stops on', () => {
  let last = 1;
  for (const speed of [16, 25, 46, 60]) {
    const d = dial(17), now = swipe(d, 1, speed), far = d.goal;
    assert.equal(now, -1, 'nothing is taken while it rolls'); assert.equal(d.byHand, true);
    assert.ok(far > last, `${speed} guns/s goes ${far}`); last = far;
    const { taken, t } = settle(d); assert.equal(taken, d.guns[far % 17]); assert.equal(d.middle, taken); assert.ok(t < 2.2, t + ' s');
  }
  const d = dial(17); swipe(d, 1, 900); assert.ok(d.goal <= 18, 'a wild flick has an end');
});

test('a tap takes the gun on that side, and stops a rolling dial', () => {
  const d = dial(5); d.grab(); assert.equal(d.tap(1), 2); settle(d);
  d.sync(d.guns, 2); d.grab(); assert.equal(d.tap(-1), 0); settle(d); d.sync(d.guns, 0);
  swipe(d, 1, 40); for (let i = 0; i < 12; i++) d.advance(1 / 60);
  const here = Math.round(d.pos); d.grab(); assert.equal(d.tap(1), d.at(here)); assert.equal(d.goal, here);
});

test('one gun stays put, two make a row with ends, three a ring', () => {
  const one = dial(1); assert.equal(swipe(one, 2, 20), 0); settle(one); assert.equal(one.pos, 0);
  const two = dial(2); assert.equal(two.at(-1), undefined); assert.equal(two.at(2), undefined);
  assert.equal(swipe(two, -1, -30), 0, 'nothing before the first'); settle(two);
  assert.equal(swipe(two, .6, 20), 2); settle(two); two.sync(two.guns, 2);
  two.grab(); two.drag(1); assert.ok(two.pos > 1 && two.pos < 1.4, 'it gives a little past the end'); two.drop(0); settle(two); assert.equal(two.middle, 2);
  const three = dial(3); assert.equal(three.at(-1), 4); assert.equal(three.at(3), 0);
});

test('a gun the game refuses (down, carrying) rolls back', () => {
  const d = dial(4); assert.equal(swipe(d, .7, 6), 2);
  d.sync(d.guns, 0); settle(d); assert.equal(d.middle, 0);
});

test('the game changing the gun, or a pause, takes the dial out of the hand', () => {
  const d = dial(6); d.grab(); d.drag(.8); d.sync(d.guns, 0); assert.equal(d.mode, 'held', 'the same gun: the finger keeps it');
  d.sync(d.guns, 8); assert.equal(d.mode, 'spring'); assert.equal(d.drop(30), -1, 'letting go then does nothing'); settle(d); assert.equal(d.middle, 8);
  d.grab(); d.drag(1.4); d.cancel(); settle(d); assert.equal(d.middle, 8);
});

test('finding and dropping guns lays the row out round the gun that stood in the middle', () => {
  const d = dial(3, 1);                       // 0 [2] 4
  d.sync([0, 1, 2, 4], 1); assert.equal(d.mode, 'spring'); settle(d); assert.equal(d.middle, 1);
  d.sync([0, 2, 4], 2); settle(d); assert.equal(d.middle, 2);
  d.sync([], 2); assert.equal(d.middle, -1); d.grab(); assert.equal(d.drop(20), -1);
});

test('the finger: travel in guns, its speed over the last moments, and none after it has stopped', () => {
  const s = new Swipe(200, 0, 125); let moved = 0;
  for (let i = 1; i <= 10; i++) moved = s.move(200 - 7 * i, 10 * i);
  assert.ok(Math.abs(moved - .56) < 1e-9); assert.ok(Math.abs(s.speed(104) - 5.6) < .01); assert.equal(s.speed(250), 0); assert.equal(s.still, false);
  // The same quick swipe of a thumb is one gun on the smallest phone too, where the guns stand closer.
  const small = new Swipe(200, 0, 83); for (let i = 1; i <= 6; i++) moved = small.move(200 - 70 * i / 6, 110 * i / 6);
  const d = dial(7); assert.equal(swipe(d, moved, small.speed(114)), 2);
  const t = new Swipe(200, 0, 100); t.move(203, 20); assert.equal(t.still, true);
});

test('the gun in the middle is drawn largest and squarely; the third on a side is out of sight', () => {
  assert.deepEqual(look(0, .72), { x: 0, scale: 1, turn: -0, opacity: 1 });
  const side = look(1, 1), far = look(1.6, 1); assert.equal(side.x, 1); assert.ok(side.scale < .8 && side.opacity > .7); assert.ok(far.opacity < side.opacity && far.scale < side.scale);
  assert.equal(look(2, 1).opacity, 0); assert.ok(look(1, .72).opacity < side.opacity, 'at rest the side guns stand back');
});
