// A small Web Audio in plain numbers: as much of an OfflineAudioContext as public/helion/sound.js uses, so that its mix can be
// heard (sound.mjs) and tested (tests/helion-sound.test.js) in node, without a browser. Not a clone: a Panner places its sound
// between two ears by loudness alone, where Chrome puts a head there.
//
//   const ac = new Ear(48000); ... build a graph on it as on any context ...; ac.render(seconds, (t) => { a frame of the game })
//   -> [left, right]. ac.sources: how many are sounding; ac.nodes: how many hang together; ac.click(): what ended is told.
const BLOCK = 128, TAU = Math.PI * 2;

class Param {
  constructor(ac, v) { this.ac = ac; this.base = v; this.v = v; this.list = []; this.from = null; }
  get value() { return this.v; }
  set value(v) { this.v = v; this.list.length = 0; this.from = null; }
  add(e) { let i = this.list.length; while (i && this.list[i - 1].t > e.t) i--; this.list.splice(i, 0, e); return this; }
  setValueAtTime(v, t) { return this.add({ kind: 0, v, t }); }
  linearRampToValueAtTime(v, t) { return this.add({ kind: 1, v, t }); }
  setTargetAtTime(v, t, tau) { return this.add({ kind: 2, v, t, tau }); }
  cancelScheduledValues(t) { this.list = this.list.filter(e => e.t < t); if (this.from && this.from.t >= t) this.from = null; return this; }
  // Its value a block on. (Once a block is how often Chrome's own filters look; gains are drawn straight between.)
  step(t) {
    for (;;) {
      const e = this.list[0]; if (!e) break;
      if (e.kind === 1) { if (!this.from) this.from = { v: this.v, t: Math.min(t, e.at ?? (e.at = t)) }; if (t < e.t) { this.v = this.from.v + (e.v - this.from.v) * Math.max(0, (t - this.from.t) / (e.t - this.from.t)); return this.v; } this.v = e.v; this.from = { v: e.v, t: e.t }; this.list.shift(); this.target = null; continue; }
      if (t < e.t) break;
      if (e.kind === 0) { this.v = e.v; this.target = null; this.from = { v: e.v, t: e.t }; } else { this.target = e; this.from = null; } this.list.shift();
    }
    if (this.target) this.v += (this.target.v - this.v) * (1 - Math.exp(-BLOCK / this.ac.sampleRate / this.target.tau)); return this.v;
  }
}
class Node {
  constructor(ac) { this.ac = ac; this.context = ac; this.ins = new Set(); this.outs = new Set(); this.seen = -1; this.l = new Float32Array(BLOCK); this.r = new Float32Array(BLOCK); }
  connect(n) { this.outs.add(n); n.ins.add(this); return n; }
  disconnect(n) { for (const o of n ? [n] : [...this.outs]) { this.outs.delete(o); o.ins.delete(this); } }
  // Fills l and r for this block, after what feeds it. true: there is something in them.
  pull(k) {
    if (this.seen === k) return this.full; this.seen = k; this.l.fill(0); this.r.fill(0); let any = false;
    for (const i of this.ins) if (i.pull(k)) { any = true; for (let j = 0; j < BLOCK; j++) { this.l[j] += i.l[j]; this.r[j] += i.r[j]; } }
    return this.full = this.work(any, k / this.ac.sampleRate * BLOCK) !== false && (any || this.own === true);
  }
  work() {}
}
class Gain extends Node {
  constructor(ac) { super(ac); this.gain = new Param(ac, 1); }
  work(any, t) { let a = this.gain.v; const b = this.gain.step(t), d = (b - a) / BLOCK; for (let j = 0; j < BLOCK; j++) { a += d; this.l[j] *= a; this.r[j] *= a; } }
}
class Biquad extends Node {
  constructor(ac) { super(ac); this.type = 'lowpass'; this.frequency = new Param(ac, 350); this.Q = new Param(ac, 1); this.s = new Float64Array(8); }
  work(any, t) {
    const w = TAU * Math.min(this.frequency.step(t), this.ac.sampleRate * .499) / this.ac.sampleRate, q = this.Q.step(t), c = Math.cos(w), al = this.type === 'lowpass' ? Math.sin(w) / (2 * Math.pow(10, q / 20)) : Math.sin(w) / (2 * q), a0 = 1 + al;
    const [b0, b1, b2] = this.type === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [al, 0, -al], a1 = -2 * c, a2 = 1 - al, s = this.s;
    for (const [x, o] of [[this.l, 0], [this.r, 4]]) { let [x1, x2, y1, y2] = [s[o], s[o + 1], s[o + 2], s[o + 3]]; for (let j = 0; j < BLOCK; j++) { const v = x[j], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[j] = y; } s[o] = x1; s[o + 1] = x2; s[o + 2] = y1; s[o + 3] = y2; }
  }
}
class Stereo extends Node {
  constructor(ac) { super(ac); this.pan = new Param(ac, 0); }
  // (what comes in with two ears is weighed between them, as the standard has it)
  work(any, t) { const p = this.pan.step(t); if (p <= 0) { const x = (p + 1) * Math.PI / 2, a = Math.cos(x), b = Math.sin(x); for (let j = 0; j < BLOCK; j++) { const l = this.l[j], r = this.r[j]; this.l[j] = l + r * a; this.r[j] = r * b; } } else { const x = p * Math.PI / 2, a = Math.cos(x), b = Math.sin(x); for (let j = 0; j < BLOCK; j++) { const l = this.l[j], r = this.r[j]; this.l[j] = l * a; this.r[j] = r + l * b; } } }
}
class Panner extends Node {
  constructor(ac) { super(ac); for (const k of ['X', 'Y', 'Z']) this['position' + k] = new Param(ac, 0); }
  work() { const L = this.ac.listener, dx = this.positionX.v - L.positionX.v, dz = this.positionZ.v - L.positionZ.v, d = Math.hypot(dx, dz, this.positionY.v - L.positionY.v) || 1, fx = L.forwardX.v, fz = L.forwardZ.v, p = (dx * -fz + dz * fx) / d, a = Math.cos((p + 1) * Math.PI / 4), b = Math.sin((p + 1) * Math.PI / 4); for (let j = 0; j < BLOCK; j++) { const m = (this.l[j] + this.r[j]) * .5 * Math.SQRT2; this.l[j] = m * a; this.r[j] = m * b; } }
}
class Source extends Node {
  constructor(ac) { super(ac); this.buffer = null; this.loop = false; this.playbackRate = new Param(ac, 1); this.t0 = Infinity; this.t1 = Infinity; this.at = 0; this.onended = null; this.own = true; }
  start(when = 0, offset = 0) { this.t0 = Math.max(when, this.ac.currentTime); this.at = offset; this.ac.started.add(this); }
  stop(when = 0) { if (this.t0 === Infinity) throw new Error('never started'); this.t1 = Math.max(when, this.ac.currentTime); }
  work(any, t) {
    if (this.ended || !this.buffer) return false; const S = this.ac.sampleRate, r = this.playbackRate.step(t), c = this.buffer.ch, a = c[0], b = c[c.length - 1], n = a.length, step = r * this.buffer.sampleRate / S; let x = this.at * this.buffer.sampleRate, some = false;
    for (let j = 0; j < BLOCK; j++) {
      const now = t + j / S; if (now < this.t0) continue; if (now >= this.t1) { this.ended = true; break; }
      if (x >= n) { if (!this.loop) { this.ended = true; break; } x %= n; } const i = x | 0, k = x - i, i2 = i + 1 < n ? i + 1 : this.loop ? 0 : i; this.l[j] = a[i] + (a[i2] - a[i]) * k; this.r[j] = b[i] + (b[i2] - b[i]) * k; x += step; some = true;
    }
    this.at = x / this.buffer.sampleRate; if (some) this.ac.loud++; return some;
  }
}
class Osc extends Node { constructor(ac) { super(ac); this.frequency = new Param(ac, 440); this.t0 = this.t1 = Infinity; this.own = true; } start(t = 0) { this.t0 = t; this.ac.started.add(this); } stop(t = 0) { this.t1 = t; } work(any, t) { if (t >= this.t1) this.ended = true; return false; } }
// The echo, a block of 2048 at a time (so it is that much late, 43 ms: no matter here).
class Convolver extends Node {
  constructor(ac) { super(ac); this.buffer = null; this.normalize = true; this.n = 2048; this.fill = 0; this.x = [0, 1].map(() => new Float64Array(this.n)); this.y = [0, 1].map(() => new Float64Array(this.n)); this.past = [[], []]; this.over = [0, 1].map(() => new Float64Array(this.n)); this.own = true; }
  ready() { const n = this.n; this.parts = this.buffer.ch.map(c => { const l = []; for (let i = 0; i < c.length; i += n) { const re = new Float64Array(2 * n), im = new Float64Array(2 * n); re.set(c.subarray(i, i + n)); fft(re, im); l.push([re, im]); } return l; }); }
  work() {
    if (!this.buffer) return false; if (!this.parts) this.ready(); const f = this.fill; for (const [i, x] of [this.l, this.r].entries()) for (let j = 0; j < BLOCK; j++) { const v = x[j]; x[j] = this.y[i][f + j]; this.x[i][f + j] = v; } this.fill += BLOCK;
    if (this.fill === this.n) { this.fill = 0; for (let i = 0; i < 2; i++) this.y[i] = this.turn(i); }
  }
  turn(i) {
    const n = this.n, re = new Float64Array(2 * n), im = new Float64Array(2 * n), past = this.past[i], H = this.parts[i % this.parts.length]; re.set(this.x[i]); fft(re, im); past.unshift([re, im]); if (past.length > H.length) past.pop();
    const yr = new Float64Array(2 * n), yi = new Float64Array(2 * n); for (let p = 0; p < past.length; p++) { const [a, b] = past[p], [c, d] = H[p]; for (let k = 0; k < 2 * n; k++) { yr[k] += a[k] * c[k] - b[k] * d[k]; yi[k] += a[k] * d[k] + b[k] * c[k]; } }
    for (let k = 0; k < 2 * n; k++) yi[k] = -yi[k]; fft(yr, yi); const out = new Float64Array(n); for (let k = 0; k < n; k++) { out[k] = yr[k] / (2 * n) + this.over[i][k]; this.over[i][k] = yr[n + k] / (2 * n); } return out;
  }
}
const wheels = new Map();
export function fft(re, im) {
  const n = re.length; let w = wheels.get(n); if (!w) { w = [new Float64Array(n / 2), new Float64Array(n / 2)]; for (let k = 0; k < n / 2; k++) { w[0][k] = Math.cos(TAU * k / n); w[1][k] = -Math.sin(TAU * k / n); } wheels.set(n, w); }
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let l = 2; l <= n; l <<= 1) { const h = l >> 1, s = n / l; for (let i = 0; i < n; i += l) for (let k = 0; k < h; k++) { const c = w[0][k * s], d = w[1][k * s], p = i + k, q = p + h, x = re[q] * c - im[q] * d, y = re[q] * d + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
}

export class Ear {
  constructor(rate = 48000) {
    this.sampleRate = rate; this.currentTime = 0; this.state = 'running'; this.started = new Set(); this.destination = new Node(this); this.loud = 0; this.k = 0; this.made = 0;
    this.listener = Object.fromEntries(['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ'].map(k => [k, new Param(this, k === 'forwardZ' ? -1 : 0)]));
  }
  keep(n) { this.made++; return n; }
  createGain() { return this.keep(new Gain(this)); } createBiquadFilter() { return this.keep(new Biquad(this)); } createStereoPanner() { return this.keep(new Stereo(this)); } createPanner() { return this.keep(new Panner(this)); }
  createBufferSource() { return this.keep(new Source(this)); } createConvolver() { return this.keep(new Convolver(this)); } createOscillator() { return this.keep(new Osc(this)); }
  createBuffer(ears, length, sampleRate) { const ch = Array.from({ length: ears }, () => new Float32Array(length)); return { ch, length, sampleRate, numberOfChannels: ears, duration: length / sampleRate, getChannelData: i => ch[i] }; }
  // How many nodes hang on the way out.
  get nodes() { const seen = new Set(), go = n => { if (seen.has(n)) return; seen.add(n); n.ins.forEach(go); }; go(this.destination); return seen.size - 1; }
  render(seconds, frame = null, every = 1 / 60) {
    const n = Math.round(seconds * this.sampleRate / BLOCK), out = [new Float32Array(n * BLOCK), new Float32Array(n * BLOCK)]; let next = this.currentTime;
    for (let i = 0; i < n; i++, this.k++) {
      this.currentTime = this.k * BLOCK / this.sampleRate; if (frame && this.currentTime >= next - 1e-9) { next += every; frame(this.currentTime); }
      this.loud = 0; this.destination.pull(this.k); this.sources = this.loud; out[0].set(this.destination.l, i * BLOCK); out[1].set(this.destination.r, i * BLOCK);
      for (const s of this.started) if (s.ended) { this.started.delete(s); if (s.onended) s.onended(); }
    }
    this.currentTime = this.k * BLOCK / this.sampleRate; return out;
  }
}
