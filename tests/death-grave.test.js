// A player who dies gets a plain grave: no cross, no RIP or other inscription.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

test('the co-op grave of a fallen survivor is a plain stone and a mound, with no cross', () => {
  const src = read('game.js'), start = src.indexOf('function makeGrave('), body = src.slice(start, src.indexOf('\n}\n', start));
  assert.ok(start > 0, 'makeGrave exists');
  assert.match(body, /GRAVE_MAT\.soil/, 'a dirt mound');
  assert.match(body, /GRAVE_MAT\.stone/, 'a plain stone');
  assert.doesNotMatch(body, /\bpost\b|\bbar\b|cross/i, 'no cross post or bar');
});

test('the Gravekeeper\'s coffin lid, seen in its kill, carries no cross', () => {
  const src = read('visuals.js'), at = src.indexOf('// The coffin lid'), lid = src.slice(at, at + 1600);
  assert.ok(at > 0, 'coffin lid found');
  assert.doesNotMatch(lid, /cross/i);
});

test('nothing shown on death says RIP or rest in peace', () => {
  for (const f of ['index.html', 'game.js', 'killcam.js', 'killfx.js', 'hudfx.js'])
    assert.doesNotMatch(read(f), /\bR\.?I\.?P\b|rest in peace/i, f);
});
