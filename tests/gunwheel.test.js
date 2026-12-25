const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const GW = require('../public/gunwheel.js');

const ev = (o = {}) => ({ deltaX: 0, deltaY: 0, deltaMode: 0, wheelDelta: 0, shiftKey: false, ...o });
const mouse = (way = 1, o) => ev({ deltaY: 120 * way, wheelDelta: -120 * way, ...o });
// Guns moved by `events`, `gap` ms apart.
const spin = (events, gap) => { const step = GW.create(); return events.reduce((n, e, i) => n + step(e, 1000 + i * gap), 0); };
const times = (n, e) => Array.from({ length: n }, () => e);

test('one notch is one gun, down for the next and up for the one before', () => {
  assert.equal(spin([mouse(1)], 0), 1);
  assert.equal(spin([mouse(-1)], 0), -1);
  assert.equal(spin([ev({ deltaY: 100, wheelDelta: -120 })], 0), 1, 'Windows');
  assert.equal(spin([ev({ deltaY: 1, deltaMode: 1 })], 0), 1, 'one line in Firefox');
});

test('sprinting (Shift held) switches too: a Mac turns that wheel into a sideways scroll', () => {
  assert.equal(spin([ev({ deltaX: 120, wheelDelta: -120, shiftKey: true })], 0), 1);
  assert.equal(spin([ev({ deltaX: -120, wheelDelta: 120, shiftKey: true })], 0), -1);
  assert.equal(spin([ev({ deltaX: 4.000244140625, wheelDelta: -12, shiftKey: true })], 0), 1);
  assert.equal(spin(times(5, ev({ deltaX: 120, wheelDelta: -120 })), 50), 0, 'a sideways swipe without Shift is no switch');
});

test('a slow notch on a Mac is only about 4 px, and still one gun', () => {
  assert.equal(spin(times(3, ev({ deltaY: 4.000244140625, wheelDelta: -12 })), 90), 3);
  assert.equal(spin([ev({ deltaY: -28.001708984375, wheelDelta: 84 })], 0), -1, 'turned faster');
});

test('a quick flick loses no guns', () => {
  for (const gap of [35, 40, 60, 80, 200]) assert.equal(spin(times(5, mouse(1)), gap), 5, `${gap} ms apart`);
  assert.equal(spin([mouse(1), mouse(1), mouse(-1)], 60), 1, 'turning back works at once');
});

test('a free-spinning wheel and a trackpad fling are held to a pace you can follow', () => {
  assert.ok(spin(times(100, mouse(1)), 5) <= 17, 'half a second of free spin');
  const pad = ev({ deltaY: 30, wheelDelta: -90 });
  assert.equal(spin([pad], 0), 0); assert.equal(spin([pad, pad], 16), 1);
  assert.ok(spin(times(60, ev({ deltaY: 73, wheelDelta: -219 })), 16) <= 9, 'a second of trackpad fling');
});

test('the page loads it', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert.match(html, /<link rel="preload" href="gunwheel\.js" as="script">/);
  const boot = fs.readFileSync(path.join(__dirname, '../public/boot.mjs'), 'utf8');
  assert.ok(boot.includes("'gunwheel.js'") && boot.indexOf("'gunwheel.js'") < boot.indexOf("'game.js'"), 'started before the game');
});
