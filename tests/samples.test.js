'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, statSync } = require('node:fs');
const path = require('node:path');
const HollowSamples = require('../public/samples');

const FX = path.join(__dirname, '../public/audio/fx'), index = JSON.parse(readFileSync(path.join(FX, 'index.json'), 'utf8'));

const param = value => ({ value, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
function fake() {
  const started = [], context = { currentTime: 1, sampleRate: 48000, state: 'running' };
  const node = extra => Object.assign({ context, connect(to) { return to; }, disconnect() {} }, extra);
  context.createGain = () => node({ gain: param(1) });
  context.createBiquadFilter = () => node({ frequency: param(0), Q: param(0) });
  context.createPanner = () => node({ positionX: param(0), positionY: param(0), positionZ: param(0) });
  context.createStereoPanner = () => node({ pan: param(0) });
  context.createBufferSource = () => { const s = node({ playbackRate: param(1), start(at, from, length) { started.push({ source: s, at, from, length }); }, stop() {} }); return s; };
  return { context, output: node({ gain: param(1) }), started };
}
const buffer = (seconds, rate = 1000) => { const data = new Float32Array(seconds * rate); return { data, sampleRate: rate, duration: seconds, getChannelData: () => data }; };

test('every pack in the index exists, stays small, and its takes lie one after the other', () => {
  assert.ok(index.mark > 0);
  let total = 0;
  for (const [name, sounds] of Object.entries(index.packs)) {
    const file = path.join(FX, name + '.mp3');
    assert.ok(existsSync(file), name);
    total += statSync(file).size;
    const takes = Object.values(sounds).flat().sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < takes.length; i++) assert.ok(takes[i][0] >= takes[i - 1][0] + takes[i - 1][1] - .001, `${name}: takes overlap at ${takes[i][0]}`);
  }
  assert.ok(total < 4e6, `${total} bytes`);
});

test('every weapon has its recorded shot, and every monster a throat with all five moods', () => {
  const { WEAPONS } = require('../public/systems');
  for (const weapon of WEAPONS) assert.ok(index.packs.guns[weapon.id], weapon.id);
  for (const [species, [throat, rate]] of Object.entries(HollowSamples.THROATS)) {
    assert.ok(rate > .7 && rate < 1.2, species);
    for (const mood of new Set(Object.values(HollowSamples.MOODS))) assert.ok(index.packs[throat][mood]?.length, `${species}: ${mood}`);
  }
  for (const [file, name] of [['eclipse', 'KINDS'], ['heart', 'KINDS'], ['bloodeclipse', 'KINDS'], ['city', 'KINDS']]) {
    const kinds = Object.keys(require('../public/' + file)[name] || {});
    for (const kind of kinds) assert.ok(HollowSamples.THROATS[kind], `${file}: ${kind} has no voice`);
  }
});

test('takes are measured from the sync click, never repeat, and are null while a pack is missing', () => {
  const { context, output, started } = fake(), samples = HollowSamples.create({ context, output });
  assert.equal(samples.take('guns', 'rifle'), null);
  assert.equal(samples.play('guns', 'rifle'), null);
  const b = buffer(10); b.data[70] = 1;                         // the click came 70 ms in
  samples.adopt('guns', b, { rifle: [[1, .5], [2, .5], [3, .5]] });
  let was = null;
  for (let i = 0; i < 40; i++) { const t = samples.take('guns', 'rifle'); assert.notEqual(t, was); was = t; }
  samples.play('guns', 'rifle', { nth: 1, gain: .5 });
  assert.ok(Math.abs(started[0].from - 2.07) < 1e-9);
  assert.equal(started[0].length, .5);
  samples.drop('guns');
  assert.equal(samples.has('guns'), false);
});

test('a monster speaks with its own throat at its own size, and its mouth has a loudness to follow', () => {
  const { context, output } = fake(), samples = HollowSamples.create({ context, output }), b = buffer(10);
  b.data[50] = 1; for (let i = 1050; i < 2050; i++) b.data[i] = .5 * Math.sin(i) * (i < 1500 ? 1 : .2);
  samples.adopt('giant', b, { idle: [[1, 1]], alert: [[1, 1]], attack: [[1, 1]], pain: [[1, 1]], death: [[1, 1]] });
  const take = samples.voice('mother', 'chase');
  assert.equal(take.rate, HollowSamples.THROATS.mother[1]);
  assert.equal(take.loudness.length, 50);
  assert.ok(take.loudness[5] > .7 && take.loudness[40] < .4);
  assert.equal(samples.voice('mother', 'step'), null);
  assert.equal(samples.voice('zombie', 'idle'), null, 'its pack is not there');
  assert.equal(samples.voice(undefined, 'idle'), null);
});

test('one-shots are capped, and a louder matter takes the place of a lesser one', () => {
  const { context, output } = fake(), samples = HollowSamples.create({ context, output }), b = buffer(10); b.data[50] = 1;
  samples.adopt('steps', b, { stone: [[1, 2]] });
  for (let i = 0; i < 40; i++) samples.at('steps', 'stone', i, 0, 0, { priority: 1 });
  assert.equal(samples.snapshot().voices, samples.snapshot().maxVoices);
  assert.equal(samples.at('steps', 'stone', 0, 0, 0, { priority: 0 }), null);
  assert.ok(samples.at('steps', 'stone', 0, 0, 0, { priority: 5 }));
  assert.equal(samples.snapshot().voices, samples.snapshot().maxVoices);
  assert.equal(samples.at('steps', 'stone', NaN, 0, 0), null);
});

test('a phone is given fewer voices at once', () => {
  const { context, output } = fake(), samples = HollowSamples.create({ context, output, voices: 12 }), b = buffer(10); b.data[50] = 1;
  samples.adopt('steps', b, { stone: [[1, 2]] });
  for (let i = 0; i < 30; i++) samples.at('steps', 'stone', i, 0, 0, { priority: 1 });
  assert.equal(samples.snapshot().voices, 12);
});
