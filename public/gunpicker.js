/* The gun picker: three guns on the HUD, the one in hand in the middle with a neighbour on each side, turned like the
   time wheel of a phone's clock. Pictures: textures/hud/guns.webp (scripts/hud/), four cells to a row in RULES.WEAPONS order.

   Dial is the pure part: where the row stands (`pos`, in guns), how it is held, thrown and comes to rest. From three
   guns up the row is a ring and `pos` runs on without end; one or two guns make a short row with ends.
   - A step (mouse wheel, Q, a number key) has already changed the gun in game.js: the dial only rolls after it.
   - A swipe that ends on the next gun takes it the moment the finger lifts. A flick rolls on through many, and takes
     the gun it lands on as it clicks in.
   game.js owns the gun in hand. sync() tells the dial which it is, so a refused pick (down, carrying) rolls back.

   create() is the drawing: a few reused elements moved by transform only, and nothing at all while the dial rests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowGunPicker = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mod = (a, n) => (a % n + n) % n;
  const SPRING = 21;        // rad/s, critically damped: home in about a quarter second, never past the gun
  const GLIDE = .25;        // s, how a flick slows down
  const FREE = 5;           // guns/s: below this a swipe moves one gun, above it the row rolls on
  const FAR = 16;           // guns, the longest flick
  const THUMB = 104;        // px: a flick is measured against guns at least this far apart, so it goes as far on a small phone
  const REACH = 88;         // px: the least a finger travels for one gun, however small the picker is drawn
  const POOL = 7;           // elements drawn with; at most five are ever in sight
  const REST = 1.5;         // s after the last movement until the side guns dim

  class Dial {
    constructor() {
      this.guns = []; this.pos = 0; this.vel = 0; this.goal = 0;
      this.mode = 'rest';   // rest | spring | glide | held
      this.current = -1;    // the gun in hand, as game.js last said
      this.from = 0; this.start = 0; this.wasGliding = false;
    }
    get ring() { return this.guns.length > 2; }
    at(v) { return this.ring ? this.guns[mod(v, this.guns.length)] : this.guns[v]; }
    inRow(v) { return this.ring ? v : clamp(v, 0, Math.max(0, this.guns.length - 1)); }
    // The gun in the middle.
    get middle() { const g = this.at(this.inRow(Math.round(this.pos))); return g === undefined ? -1 : g; }
    get byHand() { return this.mode === 'held' || this.mode === 'glide'; }
    // guns: the guns carried, by index; current: the one in hand. True when anything has to be drawn again.
    sync(guns, current) {
      let changed = false;
      if (guns.length !== this.guns.length || guns.some((g, i) => g !== this.guns[i])) {
        // The row is laid out anew round the gun that stood in the middle.
        const stood = this.middle; this.guns = guns.slice();
        let i = this.guns.indexOf(stood); if (i < 0) i = Math.max(0, this.guns.indexOf(current));
        this.pos = this.goal = i; this.vel = 0; this.mode = 'rest'; changed = true;
      }
      const outside = current !== this.current; this.current = current;
      if (this.byHand && !outside) return changed;
      if (this.guns.length && (this.byHand || this.at(this.goal) !== current)) { this.turnTo(current); changed = true; }
      return changed;
    }
    // Rolls to a gun, round the ring the short way.
    turnTo(gun) {
      const i = this.guns.indexOf(gun), n = this.guns.length;
      if (i < 0) { this.goal = this.inRow(Math.round(this.pos)); }
      else if (!this.ring) this.goal = i;
      else { const base = Math.round(this.byHand ? this.pos : this.goal); let d = mod(i - base, n); if (d > n / 2) d -= n; this.goal = base + d; }
      this.mode = 'spring';
    }
    grab() { this.wasGliding = this.mode === 'glide'; this.from = this.pos; this.start = Math.round(this.pos); this.mode = 'held'; this.vel = 0; }
    // moved: guns the finger has moved the row by since grab(). Past the ends of a short row it gives a little.
    drag(moved) {
      if (this.mode !== 'held') return;
      let p = this.from + moved; const q = this.inRow(p); if (q !== p) p = q + (p - q) * .3;
      this.pos = p;
    }
    // Let go at v guns a second. Returns the gun to take now, or -1 when it is not settled yet (a flick).
    drop(v) {
      if (this.mode !== 'held') return -1;
      const throwBy = Math.sign(v) * Math.min(FAR, Math.max(0, Math.abs(v) - FREE) * GLIDE);
      let g = Math.round(this.pos + throwBy);
      const way = Math.sign(v) || Math.sign(this.pos - this.start);
      if (g === this.start && (Math.abs(v) > 1.2 || Math.abs(this.pos - this.start) > .25)) g = this.start + way;
      return this.land(this.inRow(g), v);
    }
    // A tap: `side` guns from the middle (0 stops a rolling row where it is).
    tap(side) {
      if (this.mode !== 'held') return -1;
      return this.land(this.inRow(Math.round(this.pos) + (this.wasGliding ? 0 : side)), 0);
    }
    land(goal, v) {
      this.goal = goal;
      if (Math.abs(goal - this.pos) > 1.05) { this.mode = 'glide'; this.vel = v; return -1; }
      this.mode = 'spring'; this.vel = clamp(v, -9, 9);
      const g = this.at(goal); return g === undefined ? -1 : g;
    }
    // The finger was taken away (a pause, a call): home to the gun in hand.
    cancel() { if (this.byHand) this.turnTo(this.current); }
    // Returns the gun a flick has just clicked in on, else -1.
    advance(dt, quick) {
      if (this.mode === 'glide') {
        const left = (this.goal - this.pos) * Math.exp(-dt / GLIDE), was = this.pos;
        this.pos = this.goal - left; this.vel = dt > 0 ? (this.pos - was) / dt : 0;
        if (Math.abs(left) < .5) { this.mode = 'spring'; const g = this.at(this.goal); return g === undefined ? -1 : g; }
      } else if (this.mode === 'spring') {
        const w = quick ? 90 : SPRING, x = this.pos - this.goal, e = Math.exp(-w * dt), t = (this.vel + w * x) * dt;
        this.pos = this.goal + (x + t) * e; this.vel = (this.vel - w * t) * e;
        if (Math.abs(this.pos - this.goal) < .002 && Math.abs(this.vel) < .02) {
          // At rest the count starts over (by whole turns of ring and pool, so no picture changes its element).
          this.pos = this.goal = this.ring ? mod(this.goal, this.guns.length * POOL) : this.goal; this.vel = 0; this.mode = 'rest';
        }
      }
      return -1;
    }
  }

  // Finger or thumb travel (px, ms) into guns: positions while held, the speed over the last 90 ms at the end.
  class Swipe {
    constructor(x, t, pitch) { this.x = x; this.pitch = pitch; this.far = 0; this.trail = [[t, x]]; }
    move(x, t) {
      this.far = Math.max(this.far, Math.abs(x - this.x));
      this.trail.push([t, x]); while (this.trail.length > 2 && t - this.trail[0][0] > 90) this.trail.shift();
      return (this.x - x) / this.pitch;
    }
    speed(t) {
      const a = this.trail[0], b = this.trail[this.trail.length - 1];
      return t - b[0] > 70 || b[0] <= a[0] ? 0 : (a[1] - b[1]) / Math.max(THUMB, this.pitch) / (b[0] - a[0]) * 1000;
    }
    get still() { return this.far < 6; }
  }

  // How a gun `d` places from the middle is drawn: offset (in pitches), size, turn (deg), opacity. dim: the side guns' share.
  function look(d, dim) {
    const a = Math.abs(d), s = Math.sign(d);
    return {
      x: s * (a < 1 ? a : 1 + (a - 1) * .62), scale: a < 1 ? 1 - .27 * a : .73 - .18 * (a - 1), turn: -clamp(d, -1.6, 1.6) * 26,
      opacity: a >= 1.95 ? 0 : (a < 1 ? 1 - .2 * a : .8 * (1 - (a - 1) / .95)) * (dim + (1 - dim) * clamp(1.5 - a * 2 + .5, 0, 1))
    };
  }

  // el: the dial's element (its CSS width sets every size); ticks: the row of marks under it. onPick(gun) asks the game
  // for a gun; onPass() is called as each gun goes by the middle; keys: the label under each gun ('' for none).
  function create(o) {
    const el = o.el, ticks = o.ticks, doc = el.ownerDocument, dial = new Dial(), keys = o.keys || [];
    const onPick = o.onPick || function () {}, onPass = o.onPass || function () {};
    const slots = Array.from({ length: POOL }, () => {
      const e = doc.createElement('div'), k = doc.createElement('kbd'); e.className = 'dial-gun'; e.style.opacity = '0'; e.appendChild(k); el.appendChild(e);
      return { e, k, gun: -1, on: false, dry: false, key: true };
    });
    let width = 0, swipe = null, middle = -2, idle = REST, dim = .72, dirty = true, dry = [], live = false;
    const measure = w => { if (w > 0 && w !== width) { width = w; dirty = true; } };
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(list => measure(list[0].contentRect.width)).observe(el);
    const pitch = () => (width || el.clientWidth || 300) * .35;
    function draw() {
      const mid = Math.round(dial.pos), p = pitch(), n = dial.guns.length;
      for (let v = mid - 3; v <= mid + 3; v++) {
        const h = slots[mod(v, POOL)], g = n ? dial.at(v) : undefined, d = v - dial.pos;
        if (g === undefined || Math.abs(d) >= 1.95) { if (h.on) { h.on = false; h.e.style.opacity = '0'; } continue; }
        if (h.gun !== g) { h.gun = g; h.e.style.backgroundPosition = (g % 4) * 100 / 3 + '% ' + (g >> 2) * 25 + '%'; h.k.textContent = keys[g] || ''; }
        const isDry = !!dry[g]; if (h.dry !== isDry) { h.dry = isDry; h.e.classList.toggle('dry', isDry); }
        const key = Math.abs(d) >= .45; if (h.key !== key) { h.key = key; h.k.style.opacity = key ? '1' : '0'; }
        const L = look(d, dim);
        h.e.style.transform = 'perspective(600px) translate3d(' + (L.x * p).toFixed(2) + 'px,0,0) rotateY(' + L.turn.toFixed(1) + 'deg) scale(' + L.scale.toFixed(3) + ')';
        h.e.style.opacity = L.opacity.toFixed(3); h.on = true;
      }
    }
    function mark() {
      const n = dial.guns.length, want = n > 1 ? n : 0;
      while (ticks.children.length > want) ticks.removeChild(ticks.lastChild);
      while (ticks.children.length < want) ticks.appendChild(doc.createElement('i'));
      const i = dial.guns.indexOf(dial.middle); [...ticks.children].forEach((t, k) => t.classList.toggle('on', k === i));
      el.dataset.guns = String(n);
    }
    function pick(gun) { if (gun >= 0) onPick(gun); }
    const api = {
      dial,
      // The gun whose name and rounds to show: the one passing the middle while it is turned by hand, else the one in hand.
      get reading() { return dial.byHand && dial.middle >= 0 ? dial.middle : dial.current; },
      // At the HUD's pace: the guns carried, the one in hand, and which have no rounds left at all.
      sync(guns, current, empty) {
        const before = dial.guns.length;
        if (empty && empty.some((v, i) => !!v !== !!dry[i])) { dry = empty.slice(); dirty = true; }
        if (dial.sync(guns, current)) { dirty = true; idle = 0; }
        if (before !== dial.guns.length) mark();
      },
      // Every frame. Costs nothing at rest. True while the name and the rounds may have to change.
      frame(dt, quick) {
        const moving = dial.mode !== 'rest';
        if (!moving && !dirty && idle >= REST && dim === .72) return false;
        pick(dial.advance(Math.min(dt, .25), quick));
        idle = moving ? 0 : idle + dt;
        const rest = idle >= REST, to = rest ? .72 : 1; dim += (to - dim) * (1 - Math.exp(-dt * (rest ? 5 : 20))); if (Math.abs(dim - to) < .01) dim = to;
        if (live === rest) { live = !rest; el.parentNode.classList.toggle('dial-live', live); }
        draw(); dirty = false;
        const m = dial.middle; if (m === middle) return false;
        const first = middle === -2; middle = m; mark(); if (!first) onPass(dial.byHand);
        return true;
      },
      // A finger on the dial (controls.js): x in px, t in ms; `side`: px from the dial's middle.
      hand(phase, x, t, side) {
        if (phase === 'grab') { if (dial.guns.length) { swipe = new Swipe(x, t, Math.max(REACH, pitch())); dial.grab(); } return; }
        if (!swipe) return;
        if (phase === 'move') { dial.drag(swipe.move(x, t)); return; }
        const s = swipe; swipe = null;
        if (phase !== 'drop') { dial.cancel(); return; }
        const off = (side || 0) / pitch();
        pick(s.still ? dial.tap(Math.abs(off) > .5 ? Math.sign(off) : 0) : dial.drop(s.speed(t)));
      },
      snapshot: () => ({ guns: dial.guns.slice(), pos: dial.pos, goal: dial.goal, mode: dial.mode, middle: dial.middle, current: dial.current, live })
    };
    return api;
  }

  return { create, Dial, Swipe, look, SPRING, GLIDE, FREE, FAR, POOL };
});
