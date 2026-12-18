'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const HollowScore = require('../public/score');

// Minimal Web Audio fakes: enough to follow levels, automation order, starts/stops and the graph's lifetime.
class Param {
  constructor(value) { this.value = value; this.events = []; }
  log(kind, value, time) {
    assert.ok(Number.isFinite(value), `${kind}: finite value`);
    assert.ok(Number.isFinite(time) && time >= 0, `${kind}: finite time`);
    if (kind === 'exp') assert.ok(value > 0, 'exponential ramps cannot reach zero');
    this.events.push({ kind, value, time });
    return this;
  }
  setValueAtTime(v, t) { return this.log('set', v, t); }
  linearRampToValueAtTime(v, t) { this.value = v; return this.log('linear', v, t); }
  exponentialRampToValueAtTime(v, t) { this.value = v; return this.log('exp', v, t); }
  setTargetAtTime(v, t, c) { assert.ok(c > 0, 'positive time constant'); this.value = v; return this.log('target', v, t); }
  cancelScheduledValues(t) { this.events = this.events.filter(e => e.time < t); return this; }
}
class Node {
  constructor(ctx, kind) { this.context = ctx; this.kind = kind; this.out = new Set(); ctx.nodes.push(this); }
  connect(target) {
    assert.ok(target && (target.context === this.context || target instanceof Param), 'same-context connection');
    this.out.add(target); return target;
  }
  disconnect() { this.out.clear(); }
}
class Source extends Node {
  constructor(ctx, kind) {
    super(ctx, kind); this.started = null; this.stopped = null; this.onended = null;
    this.frequency = new Param(440); this.detune = new Param(0); this.playbackRate = new Param(1);
  }
  start(t = 0) { assert.equal(this.started, null, 'each source starts once'); this.started = t; }
  stop(t = 0) { assert.notEqual(this.started, null, 'only started sources stop'); this.stopped = t; }
}
class Context {
  constructor() { this.currentTime = 1; this.sampleRate = 8000; this.state = 'running'; this.nodes = []; }
  createGain() { const n = new Node(this, 'gain'); n.gain = new Param(1); return n; }
  createBiquadFilter() { const n = new Node(this, 'filter'); n.frequency = new Param(350); n.Q = new Param(1); return n; }
  createOscillator() { return new Source(this, 'osc'); }
  createBufferSource() { return new Source(this, 'buffer'); }
  createConvolver() { return new Node(this, 'convolver'); }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate, getChannelData: c => data[c] };
  }
  get sources() { return this.nodes.filter(n => n instanceof Source); }
  // Fire onended for everything whose stop time has passed.
  advance(seconds) {
    this.currentTime += seconds;
    for (const s of this.sources) if (s.stopped !== null && s.stopped <= this.currentTime && s.onended) s.onended();
  }
}
function seeded(seed = 3) {
  let s = seed;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}
function rig(options = {}) {
  const ctx = new Context(), output = ctx.createGain();
  const score = HollowScore.create({ context: ctx, output, random: seeded(), ...options });
  const run = (seconds, state) => {
    const frames = Math.round(seconds * 60);
    for (let i = 0; i < frames; i++) { ctx.advance(1 / 60); score.update(1 / 60, state); }
    return score.snapshot();
  };
  return { ctx, output, score, run };
}
const PLAY = { active: true, danger: 0, dread: 0, chase: false, effects: true };

test('loads as CommonJS with the public surface frozen', () => {
  assert.deepEqual(Object.keys(HollowScore).sort(), ['LEVEL', 'SWELLS', 'create']);
  assert.ok(Object.isFrozen(HollowScore));
  for (const kind of ['scare', 'reveal', 'chase', 'horde', 'omen', 'bloodmoon', 'follower', 'climax']) assert.ok(HollowScore.SWELLS.includes(kind));
  assert.throws(() => HollowScore.create({}), TypeError);
});

test('the bed is quiet: about 20% while playing, and nothing is built in the menu', () => {
  const { score, run, output } = rig();
  let snap = run(3, { active: false });
  assert.equal(snap.built, false, 'no graph in the menu');
  snap = run(6, PLAY);
  assert.equal(snap.built, true);
  assert.ok(Math.abs(snap.level - HollowScore.LEVEL.play) < .01, `bed level ${snap.level}`);
  assert.ok(snap.level <= .2, 'never above 20% at rest');
  assert.equal(output.gain.events.length, 0, 'the caller\'s gain is untouched');
  score.stop();
});

test('danger raises the bed a little, never past the danger ceiling', () => {
  const { run } = rig();
  const snap = run(8, { ...PLAY, danger: 1 });
  assert.ok(snap.level > HollowScore.LEVEL.play + .03 && snap.level <= HollowScore.LEVEL.danger + .001, `level ${snap.level}`);
});

test('a scare swells the score and bends every bed voice up for a few seconds, then it settles back', () => {
  const { score, run, ctx } = rig();
  run(5, PLAY);
  const before = ctx.sources.length;
  assert.notEqual(score.swell('scare'), null);
  let snap = run(1.2, PLAY);
  assert.ok(snap.level > .3, `swell level ${snap.level}`);
  assert.equal(snap.swell.kind, 'scare');
  assert.ok(ctx.sources.length > before, 'the string cluster and riser started');
  // The bend: detune ramps up toward +300 cents on the drone and the pad.
  const bend = ctx.sources.filter(s => s.detune.events.some(e => e.kind === 'linear' && e.value >= 250));
  assert.ok(bend.length >= 6, `bent voices ${bend.length}`);
  snap = run(8, PLAY);
  assert.equal(snap.swell, null, 'swell over');
  assert.ok(Math.abs(snap.level - HollowScore.LEVEL.play) < .02, `back to the bed ${snap.level}`);
  const layer = ctx.sources.slice(before);
  assert.ok(layer.every(s => s.stopped !== null), 'every swell source was stopped');
});

test('swells never stack: a second moment grows and extends the one already climbing', () => {
  const { score, run, ctx } = rig();
  run(4, PLAY);
  const a = score.swell('nearmiss');
  run(.3, PLAY);
  const count = ctx.sources.length;
  const b = score.swell('horde');
  assert.equal(a, b);
  assert.equal(ctx.sources.length, count, 'no second layer');
  assert.equal(score.snapshot().swell.kind, 'horde');
});

test('a win resolves to the major chord instead of rising', () => {
  const { score, run, ctx } = rig();
  run(4, PLAY);
  const riser = () => ctx.sources.filter(s => s.kind === 'buffer').length;
  score.swell('climax');
  run(.5, PLAY);
  assert.equal(riser(), 0, 'no horror layer (riser) on a win');
  const fsharp = 440 * Math.pow(2, (54 - 69) / 12);
  assert.ok(ctx.sources.some(s => s.frequency.events.some(e => Math.abs(e.value - fsharp) < .01)), 'pad glides to F#');
});

test('swells are ignored off play and when music is off; stop and idle free the whole graph', () => {
  const { score, run, ctx } = rig();
  assert.equal(score.swell('scare'), null, 'not while in the menu');
  run(4, PLAY);
  score.swell('scare');
  run(.5, PLAY);
  score.stop();
  assert.equal(score.snapshot().built, false);
  assert.ok(ctx.sources.every(s => s.stopped !== null), 'everything stopped');
  ctx.advance(5);
  assert.ok(ctx.nodes.slice(1).every(n => n.out.size === 0), 'everything disconnected');
  run(4, PLAY);
  assert.equal(score.snapshot().built, true, 'comes back while playing');
  run(12, { active: false });
  assert.equal(score.snapshot().built, false, 'idles away after the menu');
  score.setEnabled(false);
  const snap = run(3, PLAY);
  assert.equal(snap.built, false);
  assert.equal(score.swell('scare'), null);
});

test('chords change and bells ring over a minute of play', () => {
  const { run } = rig();
  const chords = new Set();
  for (let i = 0; i < 60; i++) chords.add(run(1, PLAY).chord);
  const snap = run(1, PLAY);
  assert.ok(chords.size >= 3, `chords ${chords.size}`);
  assert.ok(snap.bells >= 5, `bells ${snap.bells}`);
});

test('the bed never plays into a closed context and survives without a convolver', () => {
  const ctx = new Context(); ctx.createConvolver = undefined;
  const score = HollowScore.create({ context: ctx, output: ctx.createGain(), random: seeded() });
  for (let i = 0; i < 120; i++) { ctx.advance(1 / 60); score.update(1 / 60, PLAY); }
  assert.equal(score.snapshot().built, true);
  ctx.state = 'closed';
  const level = score.snapshot().level;
  for (let i = 0; i < 120; i++) { ctx.advance(1 / 60); score.update(1 / 60, PLAY); }
  assert.equal(score.snapshot().level, level);
});

test('a swell is fully written on the audio clock, so stalled frames never leave it stuck at the peak', () => {
  const { score, run, ctx } = rig();
  run(4, PLAY);
  score.swell('scare');
  // No more frames: everything must already be scheduled to come back down.
  const boost = ctx.nodes.find(n => n.kind === 'gain' && n.gain.events.some(e => e.kind === 'linear' && e.value > 2));
  assert.ok(boost, 'a boost stage ramps up');
  const last = boost.gain.events[boost.gain.events.length - 1];
  assert.equal(last.value, 1, 'and is scheduled back to unity');
  assert.ok(last.time < ctx.currentTime + 8, 'within a few seconds');
  const bent = ctx.sources.filter(s => s.detune.events.some(e => e.value >= 250));
  assert.ok(bent.length >= 6);
  for (const s of bent.filter(s => s.kind === 'osc' && s.stopped === null)) assert.equal(s.detune.events[s.detune.events.length - 1].value, 0);
  const layer = ctx.sources.filter(s => s.kind === 'buffer');
  assert.ok(layer.length === 1 && layer[0].stopped !== null && layer[0].stopped < ctx.currentTime + 8, 'riser stop scheduled');
});
