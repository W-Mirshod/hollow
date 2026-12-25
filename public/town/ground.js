// The Folded Town: its wet ground: P.ground(env).
//
// Two things. The ground itself is the engine's floor (plain/floor.js): asphalt, setts, flags, cast concrete, ballast, mud,
// trodden grass, laid by the blocks' masks; what is man-made in it (courses of setts, joints and broken corners of flags,
// trench repairs, tar, worn paint) is drawn here by arithmetic along the nearest street, so it follows every kerb, never
// repeats and costs no texture. And the smears: every burning lamp lies in the wet as a long streak toward the eye. No
// light of the engine's does that. The ground's own shader ends with a short row of the strongest lamps there are to see from
// here and works out for each how brightly this stone, joint or puddle throws it into the eye: some eighty sums a lamp and
// not one picture read, for all that the ground knows of itself it has already read.
//
//   P.ground(env) -> what P.floor returns, and
//     smears    { gain (.value: how strong they are), stats { lamps }, guests }
//               guests: a list for lights that are no lamps of the world (flares, a car's, the helicopter's): push
//               { x, y, z, r, g, b (a street lamp is 25, 9, 2), soft (.01: a point, .06: a window) }, move it, take it out again
//     rain      uniform 0..1: how thick the drops fall that ring the puddles
//   env.sky (if it was made before): sky.seen(direction, up: a node vec3) -> what black water mirrors there, the town
//   overhead and its lamps; one picture read, on water only.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK } = P, WINDOW = 1024, SMALL = 64, wrap = (v, n) => ((v % n) + n) % n;

  // The upper ones first. Colours are dirty and drained; what shines is their roughness, not their light. Turf and turned earth
  // hardly shine at all: smooth, they throw the moon back over a whole field, and it lies there like snow.
  const ASPHALT = 0, COBBLE = 1, PAVE = 3, YARD = 4, MUD = 5, GRASS = 6;     // (2: ballast)
  const LAYERS = [
    { set: 'town/g_asphalt', stand: 'plain/g_asphalt', mask: 'asphalt', at: [.4, .6], sharp: true, tile: 4, turned: 5, mean: [.0175, .0160, .0145], pull: .95, bump: 1, rough: [.3, .76], lie: .16, soaks: .4 },
    { set: 'town/g_cobble', stand: 'plain/stone', mask: 'cobble', at: [.4, .6], sharp: true, tile: 1.8, turned: 2.2, mean: [.040, .041, .043], pull: .95, bump: .8, rough: [.26, .6], lie: .3 },
    { set: 'town/g_gravel', stand: 'plain/g_track', mask: 'gravel', at: [.3, .6], rag: .25, tile: 3.2, turned: 4, mean: [.036, .032, .028], pull: .85, bump: 1.6, rough: [.4, .9], lie: .8 },
    { set: 'town/g_pave', stand: 'pavers', mask: 'pave', at: [.27, .47], sharp: true, tile: 3, turned: 3.6, mean: [.036, .0347, .0315], pull: .95, bump: .9, rough: [.34, .8], lie: .14, soaks: .6 },
    { set: 'town/g_yard', stand: 'plain/wall', mask: 'yard', at: [.3, .5], sharp: true, tile: 4, turned: 5, mean: [.025, .0242, .0222], pull: .95, bump: 1, rough: [.56, .9], lie: .2, soaks: .45 },
    { set: 'town/g_mud', stand: 'plain/g_mud', mask: 'mud', at: [.35, .65], rag: .6, tile: 2.5, mean: [.018, .0145, .011], pull: .8, bump: 1.3, rough: [.6, .95], soaks: .8 },
    { set: 'town/g_grass', stand: 'plain/g_litter', mask: 'grass', at: [.34, .74], rag: .8, tile: 2.4, mean: [.022, .0225, .0095], pull: .92, bump: 1.5, rough: [.8, 1], soaks: .25 },
    { set: 'town/g_earth', stand: 'plain/g_soil', tile: 2.6, mean: [.018, .0152, .0118], pull: .85, bump: 1.3, rough: [.55, .98], soaks: .7 }
  ];
  // How much of the smears each quality can have: lamps worked out for a pixel, lamps watched (many of them are behind
  // houses), metres. LONG, WIDE: how far a facet may lean along and across the way to the eye and still be drawn.
  const SMEARS = { high: { lamps: 22, pool: 160, far: 230 }, medium: { lamps: 15, pool: 120, far: 190 }, low: { lamps: 8, pool: 56, far: 150 } }, LONG = .52, WIDE = .3;

  /* ================================================================ what is drawn by arithmetic */
  // The nearest street each way as the shader knows it: its middle as a curve round the corner everything is measured from,
  // half its width in the stretch one stands in and the two next to it.
  function streets({ THREE, TSL }) {
    const { uniform, vec2, float, select, abs, smoothstep } = TSL, V4 = () => uniform(new THREE.Vector4());
    const U = { big: uniform(new THREE.Vector2()), small: uniform(new THREE.Vector2()), z: V4(), zHalf: V4(), x: V4(), xHalf: V4() };
    const one = (axis, eye, x, z, mid, half) => {
      const across = axis === 'z' ? eye.x : eye.z, along = axis === 'z' ? eye.z : eye.x, u0 = axis === 'z' ? x : z, t0 = axis === 'z' ? z : x, k = Math.round(across / BLOCK), m = Math.floor(along / BLOCK), c = P.line(axis, k);
      const a = c(t0 - 40), b = c(t0), d = c(t0 + 40), h = q => { const s = P.street(axis, k, q); return s ? s.half : 0; };
      mid.value.set(b - u0, (d - a) / 80, (a + d - 2 * b) / 3200, 1 - P.ease((Math.abs(b - across) - 42) / 20)); half.value.set(m * BLOCK - t0, h(m - 1), h(m), h(m + 1));
    };
    return {
      U,
      follow(eye, x, z) { U.big.value.set(wrap(x, WINDOW), wrap(z, WINDOW)); U.small.value.set(wrap(x, SMALL), wrap(z, SMALL)); one('z', eye, x, z, U.z, U.zHalf); one('x', eye, x, z, U.x, U.xHalf); },
      // p: metres from the corner -> { u: across the street's middle, v: along it (a place in 1024 m), half (0: no street), other: metres past the kerb of the street that crosses, near, ew }
      at(p) {
        const across = (u, t, l) => u.sub(l.x).sub(t.mul(l.y)).sub(t.mul(t).mul(l.z)), wide = (t, h) => select(t.lessThan(h.x), h.y, select(t.lessThan(h.x.add(BLOCK)), h.z, h.w));
        const uz = across(p.x, p.y, U.z).toVar(), ux = across(p.y, p.x, U.x).toVar(), hz = wide(p.y, U.zHalf).toVar(), hx = wide(p.x, U.xHalf).toVar(), ez = abs(uz).sub(hz).toVar(), ex = abs(ux).sub(hx).toVar(), ew = ex.lessThan(ez).toVar();
        const w = p.add(U.big);
        return { u: select(ew, ux, uz).toVar(), v: select(ew, w.x, w.y).toVar(), half: select(ew, hx, hz).toVar(), other: select(ew, select(hz.greaterThan(.1), ez, float(99)), select(hx.greaterThan(.1), ex, float(99))).toVar(), near: select(ew, U.x.w, U.z.w).toVar(), ew };
      }
    };
  }
  function masonry(TSL) {
    const { vec2, vec3, float, fract, floor, dot, abs, max, min, length, smoothstep, select, clamp, step, sign, mix, If } = TSL, one = float(1);
    const hash = c => { const q = fract(vec3(c.x, c.y, c.x).mul(vec3(.1031, .1030, .0973))).toVar(); q.addAssign(dot(q, q.yxz.add(33.33))); return fract(q.xxy.add(q.yzz).mul(q.zyx)).toVar(); };
    // A stone of w x d metres about (0, 0) with round corners: how far f is from its edge (inside: below 0), and which way out.
    const stone = (f, w, d, r) => {
      const q = abs(f).sub(vec2(w, d).mul(.5).sub(r)).toVar(), m = max(q, 0), l = length(m).toVar(), out = select(l.greaterThan(1e-4), m.div(max(l, 1e-4)), select(q.x.greaterThan(q.y), vec2(1, 0), vec2(0, 1)));
      return { e: l.add(min(max(q.x, q.y), 0)).sub(r).toVar(), out: out.mul(sign(f)).toVar() };
    };
    // A joint `wide` metres wide at an edge e, as a pixel of px metres sees it: blurred, never dotted.
    const across = (out, pu, pv) => abs(out.x).mul(pu).add(abs(out.y).mul(pv)), joint = (e, a, b, wide, px) => smoothstep(px.add(a).negate(), px.mul(.5).add(b), e).mul(float(wide * 1.6).div(px.add(wide * 1.6)));
    // u across the street, v along it; pu, pv: how much of either a pixel covers. Each gives back
    //   tilt (its slope across and along), tone (x its colour), shine (its roughness), gap (0..1: a joint)
    return {
      hash,
      // Granite setts, a hand wide and two long, in courses across the way, worn round; each lies a little its own way.
      setts(u, v, n, pu, pv) {
        const out = { tilt: vec2(0).toVar(), tone: float(.86).toVar(), shine: float(.72).toVar(), gap: float(0).toVar(), far: one.toVar() };
        If(max(pv.div(.128), pu.div(.17)).lessThan(.96), () => {     // (.75 of a sett and more to a pixel: only their mean is left)
          const D = .128, y = v.add(n.b.sub(.5).mul(.12)).div(D).toVar(), row = floor(y).toVar(), h = hash(vec2(row, 7)), L = h.x.mul(.05).add(.17).toVar(), x = u.add(20).div(L).add(h.y).toVar(), col = floor(x), g = hash(vec2(col, row));
          const f = vec2(fract(x).sub(.5).mul(L), fract(y).sub(.5).mul(D)).toVar(), s = stone(f, L.sub(g.z.mul(.016).add(.012)), D - .016, .03);
          const fine = one.sub(smoothstep(.3, .75, max(pv.div(D), pu.div(L)))).toVar(), px = across(s.out, pu, pv), gap = joint(s.e, .004, .008, .02, px).mul(fine).toVar(), round = smoothstep(-.036, .002, s.e).toVar();
          const lean = g.xy.sub(.5).mul(.2).mul(one.sub(gap)), far = one.sub(fine);
          out.tilt.assign(s.out.mul(round.mul(round).mul(.75)).mul(one.sub(gap)).add(lean).mul(fine)); out.tone.assign(mix(mix(g.z.mul(.7).add(.65), float(.3), gap), float(.86), far)); out.shine.assign(mix(mix(g.x.mul(.16).add(.2).add(round.mul(.1)), float(.6), gap), float(.72), far)); out.gap.assign(gap); out.far.assign(far);      // (from too far off to see their round heads they are a rough floor, not a smooth one)
        });
        return out;
      },
      // Concrete flags, two feet by three, in courses from the kerb; sunken joints, some rocked, some with a corner broken off.
      flags(u, v, n, pu, pv) {
        const D = .61, y = v.div(D).toVar(), row = floor(y).toVar(), h = hash(vec2(row, 3)), L = select(h.z.greaterThan(.72), float(.61), float(.915)).toVar(), x = u.add(20).div(L).add(h.x.mul(.3).add(row.mul(.5))).toVar(), col = floor(x), g = hash(vec2(col, row.add(500))), g2 = hash(vec2(col.add(300), row));
        const f = vec2(fract(x).sub(.5).mul(L), fract(y).sub(.5).mul(D)).toVar(), s = stone(f, L.sub(.012), D - .012, .012), fine = one.sub(smoothstep(.2, .6, max(pv, pu).div(D))).toVar(), px = across(s.out, pu, pv).toVar();
        const gap = joint(s.e, .006, .002, .014, px).mul(fine).toVar(), lip = smoothstep(-.03, 0, s.e).mul(one.sub(gap)).mul(one.sub(smoothstep(.01, .05, px)));
        // the broken corner: a crooked line across it, what lies beyond has sunk
        const c = select(g2.xy.greaterThan(.5), vec2(1, 1), vec2(-1, -1)), cut = dot(f, c).mul(.707).sub(g2.z.mul(.16).add(.2)).add(n.a.sub(.5).mul(.1)).toVar(), there = step(.8, g.z), crack = one.sub(smoothstep(.004, .012, abs(cut).sub(pu.mul(.4)))).mul(there).mul(fine).toVar(), off = step(0, cut).mul(there);
        return { tilt: s.out.mul(lip.mul(.3)).add(g.xy.sub(.5).mul(.05)).add(c.mul(off.mul(-.05))).mul(fine), tone: g.x.mul(.34).add(.83).sub(off.mul(.12)).mul(one.sub(max(gap, crack.mul(.8)).mul(.62))), shine: g.y.mul(.16).add(gap.mul(.25)), gap: max(gap, crack).toVar(), one: g };
      },
      // Concrete cast in bays of four metres, the joints run with tar, cracked across here and there.
      slabs(w, n, pu, pv) {
        const D = 4, q = w.div(D).toVar(), c = floor(q), g = hash(c), f = fract(q).sub(.5).mul(D).toVar(), e = max(abs(f.x), abs(f.y)).sub(D / 2).toVar(), wide = max(pu, pv);
        const gap = smoothstep(-.02, -.008, e.add(n.a.sub(.5).mul(.01))).mul(one.sub(smoothstep(.02, .3, wide)).mul(.8).add(.2)).toVar();
        const crack = one.sub(smoothstep(.003, .02, abs(f.x.mul(g.x.sub(.5)).add(f.y.mul(g.y.sub(.5))).mul(1.6).add(n.b.sub(.5).mul(.9))))).mul(step(.45, g.z)).mul(one.sub(smoothstep(.01, .06, wide))).toVar();
        return { tilt: g.xy.sub(.5).mul(.03), tone: g.z.mul(.24).add(.88).mul(one.sub(max(gap, crack.mul(.7)).mul(.65))), shine: g.x.mul(.1), gap: max(gap, crack.mul(.6)).toVar() };
      }
    };
  }
  // All of it at once and a good deal simpler, for the slowest machines, which work through every kind of ground for every pixel
  // whichever it is: one grid of courses, its measures those of the ground this pixel shows. Asphalt has its mended squares in it.
  function coarse(TSL, M, { u, v, w, n, pu, pv, tar, sett, flag, yard }) {
    const { vec2, float, fract, floor, abs, max, min, smoothstep, select, step, sign } = TSL, one = float(1);
    const D = tar.mul(9).add(sett.mul(.128)).add(flag.mul(.61)).add(yard.mul(4)).max(.1).toVar(), c = select(yard.greaterThan(.5), w, vec2(u.add(20), v)).toVar(), y = c.y.div(D).toVar(), row = floor(y).toVar(), h = fract(sin1(TSL, row)).toVar();
    const L = tar.mul(3).add(sett.mul(h.mul(.05).add(.17))).add(flag.mul(step(h, .72).mul(.305).add(.61))).add(yard.mul(4)).max(.1).toVar(), x = c.x.div(L).add(h.mul(one.sub(yard).sub(tar))).toVar(), g = M.hash(vec2(floor(x), row));
    const f = vec2(fract(x).sub(.5).mul(L), fract(y).sub(.5).mul(D)).toVar(), e = vec2(L, D).mul(.5).sub(abs(f)).toVar(), side = step(e.x, e.y).toVar(), edge = min(e.x, e.y).toVar(), px = TSL.mix(pv, pu, side).toVar(), wide = sett.mul(.006).add(.005);
    const fine = one.sub(smoothstep(.3, .75, max(pv.div(D), pu.div(L)))).toVar(), gap = one.sub(smoothstep(wide, wide.add(px).add(.006), edge)).mul(wide.mul(2.6).div(px.add(wide.mul(2.6)))).mul(fine).mul(one.sub(tar)).toVar();
    const round = one.sub(smoothstep(0, .036, edge)).mul(sett).toVar(), lean = g.xy.sub(.5).mul(sett.mul(.2).add(flag.mul(.05)).add(yard.mul(.03)));
    const cut = edge.sub(g.y.mul(.8).add(.25)).add(n.b.sub(.5).mul(.06)).toVar(), there = step(.7, g.x).mul(tar).toVar(), patch = smoothstep(0, .03, cut).mul(there).toVar(), seam = one.sub(smoothstep(.02, .035, abs(cut))).mul(there).mul(one.sub(smoothstep(.02, .14, px)));
    return { tilt: vec2(sign(f.x).mul(side), sign(f.y).mul(one.sub(side))).mul(round.mul(round).mul(.75)).add(lean).mul(one.sub(gap)).mul(fine), tone: TSL.mix(one, TSL.mix(float(.86), g.z.mul(.5).add(.72), fine), one.sub(tar)).mul(one.sub(gap.mul(.65))), gap, fine, g, patch, seam };
  }
  const sin1 = (TSL, v) => TSL.sin(v.mul(12.9898).add(4.1)).mul(43.7585);
  // What a street of asphalt has been through: worn lanes, squares cut out and filled again, trenches dug across it that
  // have sunk since, cracks run with tar. n: the lie of the ground (its height gives the crooked lines).
  function mended(TSL, M, s, n, pu, pv) {
    const { vec2, float, floor, fract, abs, max, min, smoothstep, step, sign, length, clamp, If } = TSL, one = float(1), wide = max(pu, pv).toVar();
    const lane = abs(abs(s.u).sub(s.half.mul(.48))), worn = one.sub(smoothstep(.15, .55, abs(lane.sub(.75)))).toVar();
    // squares: one in four of the cells along each half
    const c = floor(vec2(s.v.div(9), s.u.add(20).div(3))).toVar(), h = M.hash(c), g = M.hash(c.add(77)), fx = abs(s.v.sub(c.x.add(.5).mul(9)).sub(h.x.sub(.5).mul(4))).sub(h.y.mul(1.4).add(.5)), fy = abs(s.u.add(20).sub(c.y.add(.5).mul(3)).sub(h.z.sub(.5))).sub(g.y.mul(.55).add(.35));
    const cut = max(fx, fy).add(n.b.sub(.5).mul(.06)).toVar(), there = step(.7, g.x), patch = one.sub(smoothstep(-.01, .02, cut)).mul(there).toVar(), seam = one.sub(smoothstep(.018, .034, abs(cut))).mul(there);
    // trenches, right across or to the middle
    const t = floor(s.v.div(21)).toVar(), k = M.hash(vec2(t, 41)), mid = s.v.sub(t.add(.5).mul(21)).sub(k.x.sub(.5).mul(12)).add(n.a.sub(.5).mul(.1)).toVar(), half = k.y.mul(.25).add(.24), goes = step(.45, k.z).mul(step(s.u.mul(sign(k.x.sub(.5))), k.y.mul(4).sub(.6))).toVar(), dug = one.sub(smoothstep(-.02, .02, abs(mid).sub(half))).mul(goes).toVar(), rim = one.sub(smoothstep(.02, .045, abs(abs(mid).sub(half)))).mul(goes);
    // cracks that ran along the way and across it, filled from a can: a crooked shining band two fingers wide
    const tar = float(0).toVar(), broken = float(0).toVar(); If(wide.lessThan(.14), () => {      // (from farther off a pixel is too wide for any of it)
      const bend = n.b.sub(.5).mul(1.3).add(n.a.sub(.5).mul(.7)).toVar(), l = floor(s.v.div(17)).toVar(), q = M.hash(vec2(l, 91)), run = abs(s.u.sub(q.x.sub(.5).mul(s.half).mul(1.5)).add(bend)).sub(q.y.mul(.012).add(.014)), ends = smoothstep(.02, .12, fract(s.v.div(17)).sub(q.y.mul(.3))).mul(smoothstep(.02, .12, q.z.mul(.5).add(.5).sub(fract(s.v.div(17))))).mul(step(.4, q.z)), over = abs(s.v.sub(l.add(q.z).mul(17)).add(bend.mul(1.4))).sub(q.y.mul(.01).add(.012));
      const crack = one.sub(smoothstep(.002, .007, abs(s.u.sub(q.z.sub(.5).mul(s.half).mul(1.7)).sub(n.a.sub(.5).mul(1.9)).add(n.b.sub(.5).mul(.6))))).mul(smoothstep(.1, .3, fract(s.v.div(17).add(q.x)))).mul(one.sub(smoothstep(.6, .8, fract(s.v.div(17).add(q.x))))).mul(one.sub(max(patch, dug))).mul(one.sub(smoothstep(.006, .035, wide))).toVar(), snake = max(one.sub(smoothstep(0, .012, run)).mul(ends), one.sub(smoothstep(0, .012, over)).mul(step(q.x, .5)).mul(smoothstep(-.4, .1, s.u.mul(sign(q.y.sub(.5)))))).toVar(), fade = one.sub(smoothstep(.02, .14, wide)).toVar();
      tar.assign(max(max(seam, rim), snake).mul(fade)); broken.assign(crack.mul(fade));
    });
    return { worn, patch: max(patch, dug.mul(.8)).toVar(), tar, crack: broken, tilt: vec2(0, clamp(mid.div(half), -1, 1).mul(dug).mul(.09)) };
  }

  /* ================================================================ the ground */
  function ground(env) {
    const { THREE, TSL } = env, { vec2, vec3, float, mix, max, min, abs, dot, fract, floor, sin, exp, length, normalize, smoothstep, step, select, clamp, uniform, time, If, dFdx, dFdy } = TSL, one = float(1);
    const S = streets(env), M = masonry(TSL), rain = uniform(.55), overhead = uniform(1), open = uniform(1);
    // Drops into standing water: a ring each, from cells of half a metre.
    const rings = (w, dist) => {
      const out = vec2(0).toVar();
      If(dist.lessThan(20), () => {
        for (const [size, salt, pace] of [[.5, 11, .9], [.34, 57, 1.15]]) {
          const q = w.div(size).add(salt * .137), c = floor(q), h = M.hash(c.add(salt)), t = fract(time.mul(pace).add(h.z)).toVar(), go = step(M.hash(c.add(floor(time.mul(pace).add(h.z)).mul(7).mod(97)).add(salt)).x, rain), d = fract(q).sub(.5).sub(h.xy.sub(.5).mul(.4)).mul(size).toVar(), r = max(length(d), 1e-4), x = r.sub(t.mul(size * .42)).toVar();
          out.addAssign(d.div(r).mul(sin(x.mul(110)).mul(exp(x.mul(x).mul(-1500))).mul(one.sub(t)).mul(one.sub(t)).mul(go).mul(.1)));
        }
        out.mulAssign(one.sub(smoothstep(9, 20, dist)));
      });
      return out;
    };
    // What the smears must know of the ground: its slope there, how far its facets lean, how well it carries a light.
    const wet = { tilt: TSL.property('vec2', 'townTilt'), lean: TSL.property('float', 'townLean'), carry: TSL.property('float', 'townCarry'), at: TSL.property('vec2', 'townAt') };
    let ripple = null, pond = null;                    // (the rings and the water of the pixel being drawn: what the floor mirrors is bent by them)
    const above = (d, bare) => {
      const c = mix(vec3(.016, .020, .022), vec3(.012, .020, .030), smoothstep(0, .5, d.y)).mul(open).toVar();
      if (bare && env.sky && env.sky.seen) c.assign(mix(c, env.sky.seen(d).mul(smoothstep(0, .35, d.y).mul(.6).add(.12)), pond));
      else if (env.sky && env.sky.seen) If(pond.greaterThan(.01), () => {
        // Its lamps, a point each: a street every 128 m, a lamp every 32, half of them out or behind a cloud (which
        // of them exactly it is nobody can tell in a puddle).
        const up = max(d.y, .04), q = d.xz.div(up).mul(700).add(S.U.big).toVar(), r = max(float(3), float(1.1).div(up.mul(up))).toVar();
        const row = (a, b, salt) => { const i = floor(a.div(128).add(.5)), j = floor(b.div(32).add(.5)), h = M.hash(vec2(i.add(40), j.add(200 + salt))), x = a.sub(i.mul(128)).add(h.x.sub(.5).mul(26)), y = b.sub(j.mul(32)).add(h.y.sub(.5).mul(18)); return exp(x.mul(x).add(y.mul(y)).div(r.mul(r)).negate()).mul(smoothstep(.5, 1, h.z)); };
        const stars = row(q.x, q.y, 0).add(row(q.y, q.x, 90)).mul(float(9).div(r.mul(r))).mul(smoothstep(.14, .4, up)).mul(overhead);
        c.assign(mix(c, env.sky.seen(d).mul(smoothstep(0, .35, up).mul(.6).add(.12)).add(vec3(1, .46, .1).mul(stars).mul(4.5)), pond));      // (low down it is the dark houses across the street that lie in it)
      });
      return c.add(vec3(.030, .046, .036).mul(one.sub(open)));      // (in the tunnels it is their walls)
    };
    // The dress for the slowest machines: streets, one grid of stones, the paint, and what the smears must know.
    const plainly = ({ col, rough, tilt, mask, is, n, N, at, water }) => {
      const p = at.sub(S.U.big).toVar(), s = S.at(p), pu = abs(dFdx(p.x)).add(abs(dFdy(p.x))).toVar(), pv = abs(dFdx(p.y)).add(abs(dFdy(p.y))).toVar(), qu = select(s.ew, pv, pu).toVar(), qv = select(s.ew, pu, pv).toVar();
      const tar = is(ASPHALT).toVar(), sett = is(COBBLE).toVar(), flag = is(PAVE).toVar(), yard = is(YARD).toVar(), rest = max(one.sub(tar).sub(sett).sub(flag).sub(yard), 0).toVar(), road = tar.mul(step(.1, s.half)).toVar();
      const b = coarse(TSL, M, { u: s.u, v: s.v, w: at, n, pu: qu, pv: qv, tar, sett, flag, yard }), slope = select(s.ew, b.tilt.yx, b.tilt).toVar(), grain = clamp(dot(col, vec3(20)), 0, 2.5).toVar();
      const lane = abs(abs(s.u).sub(s.half.mul(.48))), worn = one.sub(smoothstep(.15, .55, abs(lane.sub(.75)))).mul(road).toVar(), patch = b.patch.mul(road), seam = b.seam.mul(road).toVar();
      tilt.addAssign(slope); col.mulAssign(b.tone.mul(one.sub(patch.mul(.34).add(worn.mul(.18)))).mul(one.sub(seam.mul(.72))));
      rough.assign(rough.sub(worn.mul(.06)).max(tar.mul(.4))); rough.assign(mix(rough, float(.5).add(b.gap.mul(.3)), sett)); rough.assign(max(rough, rest.mul(.72).add(yard.mul(.62))));
      const band = (x, w, f) => one.sub(smoothstep(w, w.add(f), abs(x))).mul(min(1, w.mul(2).div(f.max(1e-4)))), main = step(4.9, s.half).mul(step(s.half, 6)).toVar(), side = one.sub(main).mul(step(3, s.half)), clear = smoothstep(1, 1.4, s.other).mul(main).toVar(), far = abs(s.u).toVar();
      const dash = band(s.u, float(.055), qu).mul(step(fract(s.v.div(6)), .36)).mul(clear).add(step(11, s.half).mul(band(abs(far.sub(6.1)).sub(1.55), float(.05), qu).mul(step(fract(s.v.div(9)), .22)).add(band(abs(far.sub(6.1)).sub(4.65), float(.07), qu)))), yellow = band(abs(far.sub(s.half).add(.44)).sub(.08), float(.04), qu).mul(clear), give = band(s.other.sub(.45), float(.07), qv).mul(step(fract(s.u.div(.9)), .62)).mul(side).mul(step(s.other, 3));
      const left = smoothstep(.3, .7, n.a.mul(.5).add(n.b.mul(.3)).add(grain.sub(1).mul(.3)).add(.1)).mul(.5).mul(road).mul(s.near).toVar(); col.assign(mix(col, vec3(.20, .195, .18), max(dash, give).mul(left))); col.assign(mix(col, vec3(.17, .105, .018), yellow.mul(left)));
      const pool = mask('wet').mul(1.7).sub(1.2).add(floorOf.level).sub(n.b.sub(.5).add(N.b.sub(.5).mul(.45)).mul(.8)).toVar(), lies = n.xy.sub(.5).mul(.3).toVar();
      pond = water; ripple = null; wet.at.assign(p); wet.tilt.assign(mix(lies.mul(tar.mul(.16).add(sett.mul(.3)).add(flag.add(yard).mul(.17)).add(rest)).add(slope), lies.mul(.02), water));
      wet.lean.assign(mix(tar.mul(.11).sub(worn.mul(.02)).add(sett.mul(.085)).add(flag.add(yard).mul(.13)).add(rest.mul(.3)), float(.022), water)); wet.carry.assign(mix(tar.add(sett.mul(.95)).add(flag.add(yard).mul(.6)).add(rest.mul(.16)).mul(one.sub(b.gap.mul(.8))).mul(smoothstep(-.6, -.05, pool).mul(.7).add(.4)), one, water));
    };
    const def = {
      layers: LAYERS, frugal: true, lie: .3, swell: .1, stain: .26, aniso: 3,
      water: { mask: 'wet', level: .17, hollows: .8, color: [.004, .005, .006], ripple: .35 },
      sky: (seen, bare) => above(bare ? seen : normalize(seen.add(vec3(ripple.x, 0, ripple.y).mul(2))).toVar(), bare),
      dress(ground) {
        if (ground.bare) { plainly(ground); return; }
        const { col, rough, tilt, mask, is, n, N, at, dist, eye, water, low } = ground;
        const relief = tilt.toVar();
        const p = at.sub(S.U.big).toVar(), s = S.at(p), pu = abs(dFdx(p.x)).add(abs(dFdy(p.x))).toVar(), pv = abs(dFdx(p.y)).add(abs(dFdy(p.y))).toVar(), qu = select(s.ew, pv, pu).toVar(), qv = select(s.ew, pu, pv).toVar();
        const lay = t => select(s.ew, t.yx, t);        // (across and along, back to east and south)
        const put = (b, share) => { col.mulAssign(mix(one, b.tone, share)); tilt.addAssign(lay(b.tilt).mul(share)); laid.addAssign(lay(b.tilt).mul(share)); carry.mulAssign(one.sub(b.gap.mul(.8).mul(share))); };
        const tar = is(ASPHALT).toVar(), sett = is(COBBLE).toVar(), flag = is(PAVE).toVar(), yard = is(YARD).toVar(), soft = is(GRASS).add(is(MUD)).toVar();
        // (as the floor has it: how much of the land's unevenness each shows; the rest of the slope is the surface's own)
        const rest = max(one.sub(tar).sub(sett).sub(flag).sub(yard), 0).toVar(), lies = n.xy.sub(.5).mul(.3).toVar(), uneven = lies.mul(tar.mul(.16).add(sett.mul(.3)).add(flag.mul(.14)).add(yard.mul(.2)).add(rest)).toVar();
        const lean = tar.mul(.11).add(sett.mul(.085)).add(flag.mul(.13)).add(yard.mul(.13)).add(rest.mul(.3)).toVar(), carry = tar.add(sett.mul(.95)).add(flag.mul(.6)).add(yard.mul(.6)).add(rest.mul(.16)).toVar(), laid = uneven.add(relief.sub(uneven).mul(tar.mul(.32).add(sett.mul(.12)).add(.16))).toVar();
        If(tar.greaterThan(.02), () => {
          const grain = clamp(dot(col, vec3(20)), 0, 2.5).toVar(), m = mended(TSL, M, s, n, qu, qv), road = tar.mul(step(.1, s.half));
          col.mulAssign(one.sub(m.patch.mul(.34).mul(road)).add(m.worn.mul(.18).mul(road))); rough.subAssign(m.worn.mul(.06).add(m.patch.mul(.05)).mul(road)); tilt.addAssign(lay(m.tilt).mul(road));
          laid.addAssign(lay(m.tilt).mul(road)); lean.subAssign(m.worn.add(m.patch).mul(.02).mul(road)); lean.assign(mix(lean, float(.05), m.tar.mul(road))); carry.mulAssign(one.sub(m.crack.mul(.7).mul(road)));
          col.mulAssign(one.sub(max(m.tar, m.crack).mul(.72).mul(road))); rough.assign(mix(rough, float(.24), m.tar.mul(road))); rough.assign(mix(rough, float(.8), m.crack.mul(road)));
          rough.assign(max(rough, tar.mul(.4)));      // (a film of rain, not varnish: the moon must not lie in it as a white patch)
          // Worn paint: dashes down the middle of a main street, two yellow lines along its kerbs, the line where a side street gives way,
          // the three lanes either way of the motorway.
          const band = (x, w, f) => one.sub(smoothstep(w, w.add(f), abs(x))).mul(min(1, w.mul(2).div(f.max(1e-4)))), main = step(4.9, s.half).mul(step(s.half, 6)), side = one.sub(main).mul(step(3, s.half)), clear = smoothstep(1, 1.4, s.other);
          const road2 = step(11, s.half), dash = band(s.u, float(.055), qu).mul(step(fract(s.v.div(6)), .36)).mul(main).mul(clear).add(road2.mul(band(abs(abs(s.u).sub(6.1)).sub(1.55), float(.05), qu).mul(step(fract(s.v.div(9)), .22)).add(band(abs(abs(s.u).sub(6.1)).sub(4.65), float(.07), qu)))), yellow = band(abs(s.u).sub(s.half.sub(.36)), float(.04), qu).add(band(abs(s.u).sub(s.half.sub(.52)), float(.04), qu)).mul(main).mul(clear), give = band(s.other.sub(.45), float(.07), qv).mul(step(fract(s.u.div(.9)), .62)).mul(side).mul(step(s.other, 3));
          const left = smoothstep(.3, .7, n.a.mul(.5).add(n.b.mul(.3)).add(grain.sub(1).mul(.3)).add(.1)).mul(.5).mul(tar).mul(s.near).toVar();
          col.assign(mix(col, vec3(.20, .195, .18), max(dash, give).mul(left))); col.assign(mix(col, vec3(.17, .105, .018), yellow.mul(left)));
        });
        If(sett.greaterThan(.02), () => { const b = M.setts(s.u, s.v, n, qu, qv); put(b, sett); rough.assign(mix(rough, rough.mul(.45).add(b.shine.mul(.62)), sett));
          // Along a street one sees their wet heads; looking down on a yard of them the black joints as well, and no moon lies in that.
          const down = b.far.mul(sett).mul(smoothstep(.2, .6, eye.y.div(length(vec2(dist, eye.y))))).toVar(); col.mulAssign(one.sub(down.mul(.32))); rough.assign(mix(rough, float(.96), down));
        });
        If(flag.greaterThan(.02), () => { const b = M.flags(s.u, s.v, n, qu, qv); put(b, flag); lean.addAssign(b.shine.mul(.3).mul(flag)); rough.addAssign(b.shine.sub(.08).mul(flag)); });
        If(yard.greaterThan(.02), () => {
          const b = M.slabs(at, n, pu, pv), oil = smoothstep(.62, .78, n.a).mul(yard); put(b, yard); rough.addAssign(b.shine.mul(yard)); col.mulAssign(one.sub(oil.mul(.55))); rough.subAssign(oil.mul(.16));
        });
        // All of it is wet; the rougher, the less it shows.
        rough.assign(max(mix(rough, rough.mul(.86), is(MUD)), soft.mul(.72).add(yard.mul(.62)).add(is(GRASS).mul(.14)))); pond = water; ripple = vec2(0).toVar(); if (!low) If(water.greaterThan(.01), () => { ripple.assign(rings(at, dist)); });
        // Standing water lies flat and carries everything; where the road has begun to dry the streak is broken.
        const pool = mask('wet').mul(1.7).sub(1.2).add(floorOf.level).sub(n.b.sub(.5).add(N.b.sub(.5).mul(.45)).mul(.8)).toVar(), soaked = smoothstep(-.3, -.02, pool);
        wet.tilt.assign(mix(laid, lies.mul(.02).add(ripple), water)); wet.lean.assign(mix(mix(lean, lean.mul(.75), soaked), float(.022), water)); wet.carry.assign(mix(carry.mul(smoothstep(-.6, -.05, pool).mul(.7).add(.4)), one, water)); wet.at.assign(p);
      }
    };
    const floorOf = P.floor(env, def), smears = smear(env, wet), { load, update, setQuality, free, mesh } = floorOf;
    const wear = () => { if (mesh.material && !mesh.material.outputNode) mesh.material.outputNode = smears.over(); };      // (each quality has a material of its own)
    return Object.assign(floorOf, {
      smears, rain,
      load: () => load().then(wear),
      use(world) { smears.use(world); },
      update(eye, dt, night) { const x = Math.round(eye.x / 4) * 4, z = Math.round(eye.z / 4) * 4; S.follow(eye, x, z); if (env.sky) { const u = env.sky.under || 0; open.value = 1 - .85 * u; overhead.value = (1 - u) * (1 - (env.sky.dark || 0)); } update(eye, dt, night); smears.update(eye, x, z, dt); },
      setQuality(q) { setQuality(q); smears.setQuality(q); wear(); },
      free
    });
  }

  /* ================================================================ the smears */
  // Where the ground would have to be tilted by r to throw a lamp into the eye (r = the half of the two ways, flattened), wet
  // asphalt does so the brighter the nearer r is to its own tilt. Seen low, r changes slowly along the line from the eye to
  // the lamp and fast across it: that is what draws a lamp out into a streak.
  function smear(env, wet) {
    const { TSL, THREE, scene, plain } = env, { Fn, If, Loop, select, vec2, vec3, vec4, float, int, mix, max, abs, dot, sqrt, normalize, smoothstep, inverseSqrt, uniform } = TSL, one = float(1);
    let quality = env.quality || 'high', tier = SMEARS[quality] || SMEARS.high, world = null; const ROWS = 3, N = SMEARS.high.lamps, POOL = SMEARS.high.pool, GAIN = 15.5;
    // three rows of four numbers a lamp: the way from it to the eye (east, south); x, height, z, soft; its colour and how bright it is
    // (what the air leaves of it, all counted in)
    const data = Array.from({ length: N * ROWS }, () => new THREE.Vector4()), rows = TSL.uniformArray(data), U = { eye: uniform(new THREE.Vector3()), many: uniform(0, 'int') }, gain = { value: GAIN };
    // And where its streak lies, four lamps to a row, six rows for them: that way again (two rows), half its width under the eye,
    // how much wider with every metre towards the lamp, its middle along the way, half its length.
    const FOURS = Math.ceil(N / 4), lies = Array.from({ length: FOURS * 6 }, () => new THREE.Vector4()), sieve = TSL.uniformArray(lies);
    // (those that falter do so by the clock the lamps themselves go by, once a picture and not for every pixel)
    rows.onRenderUpdate(({ time }) => { for (let i = 0; i < U.many.value; i++) data[i * ROWS + 2].w = power[i] * (beats[i] > 0 ? 1 + (falter(best[i].x, best[i].z, time) - 1) * beats[i] : 1); });

    // Which streaks a pixel lies in at all, a bit for each lamp: seven in ten of them lie elsewhere, and what is dear is only
    // worked out for the rest, the dimmest first. v: from the pixel to the eye; fours: how many rows of four lamps there can be.
    const lying = (v, fours) => {
      const sum = float(0).toVar();
      for (let g = 0; g < fours; g++) {
        const look = () => { const [cx, cz, A, B, M, H] = [0, 1, 2, 3, 4, 5].map(k => sieve.element(int(g * 6 + k))), t = cx.mul(v.x).add(cz.mul(v.z)).toVar(), s = cx.mul(v.z).sub(cz.mul(v.x)); sum.addAssign(dot(TSL.step(abs(s), t.mul(B).add(A)).mul(TSL.step(abs(t.sub(M)), H)), vec4(1, 2, 4, 8).mul(16 ** g))); };
        if (g) If(U.many.greaterThan(g * 4), look); else look();
      }
      return int(sum);
    };
    const first = mine => int(TSL.log2(float(mine.bitAnd(mine.negate()))).add(.5)).mul(ROWS);

    // Laid over the finished ground, one lamp after the other: a streak covers what is under it the more the brighter it is, up
    // to its lamp's own colour. So ten lamps down one street lie over each other without burning out to white; only still
    // water shows them as bright as they are.
    const over = () => Fn(() => {
      const c = TSL.output.toVar(), p = wet.at, v = vec3(U.eye.x.sub(p.x), U.eye.y, U.eye.z.sub(p.y)).toVar(), d1 = inverseSqrt(dot(v, v)).toVar(), nv = v.y.mul(d1).toVar(), nv2 = nv.mul(nv).toVar(), cap = mix(float(2.4), float(.8), smoothstep(.022, .05, wet.lean)).toVar(), sl0 = wet.lean.mul(1.55).toVar(), sc0 = wet.lean.mul(.8).toVar();
      const mine = lying(v, FOURS).toVar(), along = C => v.x.mul(C.x).add(v.z.mul(C.y)), aside = C => v.z.mul(C.x).sub(v.x.mul(C.y));
      Loop(mine.notEqual(0), () => {
        const i = first(mine).toVar(), C = rows.element(i).toVar(), A = rows.element(i.add(1)).toVar(), B = rows.element(i.add(2)).toVar();
        // (the eye, the lamp and C lie in one upright plane, so both ways lie equally far beside it; ra, rs: how far a facet must lean, along and across)
        const l = vec3(A.x.sub(p.x), A.y, A.z.sub(p.y)).toVar(), near = dot(l, l).toVar(), d2 = inverseSqrt(near).toVar(), nl = A.y.mul(d2).toVar(), hy = nv.add(nl).toVar(), one_hy = one.div(hy).toVar();
        const rs = aside(C).mul(d1.add(d2)).mul(one_hy).toVar(), ra = along(C).mul(d1).add(l.x.mul(C.x).add(l.z.mul(C.y)).mul(d2)).mul(one_hy).toVar();
        const edge = one.sub(smoothstep(.45 * LONG, LONG, abs(ra))).mul(one.sub(smoothstep(.4, 1, abs(rs).div(A.w.add(WIDE)))));
        const sl = sl0.add(A.w.mul(.4)).toVar(), sc = sc0.add(A.w).toVar(), qa = ra.sub(dot(wet.tilt, C.xy)).div(sl).toVar(), qs = rs.sub(wet.tilt.y.mul(C.x).sub(wet.tilt.x.mul(C.y))).div(sc).toVar(), f = qa.mul(qa).add(qs.mul(qs)).add(1).toVar();
        const k = one.sub(hy.mul(sqrt(ra.mul(ra).add(rs.mul(rs)).add(1))).mul(.5)).max(0).toVar(), k2 = k.mul(k).toVar(), fres = k2.mul(k2).mul(k).mul(.96).add(.04), a2 = sl.mul(sl).toVar(), dull = one.sub(a2).toVar(), shade = nl.mul(sqrt(nv2.mul(dull).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(dull).add(a2))));
        const lit = fres.mul(nl).mul(wet.carry).mul(B.w).toVar();      // (over what follows it is how bright the lamp lies here, against the most the ground shows of it: x / (x + 1))
        c.rgb.assign(mix(c.rgb, B.rgb.mul(cap), lit.div(lit.add(near.add(2).mul(f).mul(f).mul(sl).mul(sc).mul(shade).mul(cap).mul(Math.PI))).mul(edge))); mine.assign(mine.bitAnd(mine.sub(1)));
      });
      return c;
    })();

    // The same for the slowest machines: fewer lamps, each with a third of the sums (two of the lengths are the same for all).
    const few = () => Fn(() => {
      const c = TSL.output.toVar(), p = wet.at, v = vec3(U.eye.x.sub(p.x), U.eye.y, U.eye.z.sub(p.y)).toVar(), d1 = inverseSqrt(dot(v, v)).toVar(), nv = v.y.mul(d1).toVar(), cap = mix(float(2.4), float(.8), smoothstep(.022, .05, wet.lean)).toVar(), sl0 = wet.lean.mul(1.55).toVar(), sc0 = wet.lean.mul(.8).toVar(), mine = lying(v, Math.ceil(SMEARS.low.lamps / 4)).toVar();
      Loop(mine.notEqual(0), () => {
        const i = first(mine).toVar(), C = rows.element(i).toVar(), A = rows.element(i.add(1)).toVar(), B = rows.element(i.add(2)).toVar(), l = vec3(A.x.sub(p.x), A.y, A.z.sub(p.y)).toVar(), near = dot(l, l).toVar(), d2 = inverseSqrt(near).toVar(), nl = A.y.mul(d2).toVar(), hy = nv.add(nl).toVar();
        const rs = v.z.mul(C.x).sub(v.x.mul(C.y)).mul(d1.add(d2)).div(hy).toVar(), ra = v.x.mul(C.x).add(v.z.mul(C.y)).mul(d1).add(l.x.mul(C.x).add(l.z.mul(C.y)).mul(d2)).div(hy).toVar();
        const sl = sl0.add(A.w.mul(.4)).toVar(), sc = sc0.add(A.w).toVar(), qa = ra.sub(dot(wet.tilt, C.xy)).div(sl).toVar(), qs = rs.sub(wet.tilt.y.mul(C.x).sub(wet.tilt.x.mul(C.y))).div(sc).toVar(), f = qa.mul(qa).add(qs.mul(qs)).add(1).toVar();
        const edge = one.sub(ra.mul(ra).mul(1 / (LONG * LONG))).max(0).mul(one.sub(rs.mul(rs).mul(1 / (WIDE * WIDE))).max(0)), k = one.sub(hy.mul(.5)).toVar(), k2 = k.mul(k), fres = k2.mul(k2).mul(k).mul(.96).add(.04), shade = mix(nl.mul(nv).mul(2), hy, sl), lit = fres.mul(nl).mul(wet.carry).mul(B.w).toVar();
        c.rgb.assign(mix(c.rgb, B.rgb.mul(cap), lit.div(lit.add(near.add(2).mul(f).mul(f).mul(sl).mul(sc).mul(shade).mul(cap).mul(Math.PI))).mul(edge))); mine.assign(mine.bitAnd(mine.sub(1)));
      });
      return c;
    })();

    // The lamps: a seat each. A seat keeps its lamp while it burns near by; a light comes and goes softly, as walls and
    // corners pass between it and the eye (three looks a frame, seat after seat).
    const seats = Array.from({ length: POOL }, () => ({ lamp: null, wanted: false, seen: 0, see: 0, x: 0, y: 0, z: 0, soft: 0, r: 0, g: 0, b: 0 })), rings0 = new Uint16Array(34), taken = new Set(), stats = { lamps: 0 }, guests = []; let look = 0, wait = 0, lastX = 1e9, lastZ = 1e9;
    // Can the lamp be seen from the eye's own place in the mirror? (walls stop it, and cars, as low as the way goes)
    function clear(s, ex, ey, ez) {
      const dx = s.x - ex, dz = s.z - ez, d = Math.hypot(dx, dz), n = Math.max(2, Math.ceil(d / .9)), H = s.y + ey;
      for (let i = 1; i < n - 1; i++) { const t = i / n; if (world.blocks(ex + dx * t, Math.max(.35, Math.abs(H * t - ey)), ez + dz * t)) return 0; }
      return 1;
    }
    function choose(ex, ez) {
      const act = plain.active, far = tier.far; rings0.fill(0);
      // (street lamps first: a window counts as twice as far off, a lamp in a back room not at all)
      const ring = l => { if (l.group === 'house' && !l.house) return 33; const dx = l.x - ex, dz = l.z - ez; return Math.min(33, Math.sqrt(dx * dx + dz * dz) * (l.house ? 2 : 1) / far * 33 | 0); };
      for (let i = 0; i < act.length; i++) { const b = act[i]; if (!b) continue; for (let k = 0; k < b.lamps.length; k++) if (world.strength(b.lamps[k]) > 0) rings0[ring(b.lamps[k])]++; }
      let limit = 0; for (let sum = 0; limit < 33 && (sum += rings0[limit]) <= tier.pool; limit++);
      for (let i = 0; i < POOL; i++) { const s = seats[i]; s.wanted = !!s.lamp && ring(s.lamp) < limit && world.strength(s.lamp) > 0; }
      for (let i = 0; i < act.length; i++) {
        const b = act[i]; if (!b) continue;
        for (let k = 0; k < b.lamps.length; k++) { const l = b.lamps[k]; if (taken.has(l) || ring(l) >= limit || world.strength(l) <= 0) continue; const s = free(); if (!s) return; sit(s, l); }
      }
    }
    function free() { for (let i = 0; i < tier.pool; i++) if (!seats[i].lamp) return seats[i]; return null; }
    function sit(s, l) {
      const c = P.lampColor(l.color), k = (l.power ?? 1) ** .6 * 9; s.lamp = l; taken.add(l); s.wanted = true; s.seen = 0; s.see = -1; s.x = l.x; s.y = l.y; s.z = l.z; s.soft = .008; s.r = c[0] * k; s.g = c[1] ** 1.2 * k; s.b = c[2] ** 1.2 * k;     // (a little deeper than the lamp: film and eye both bleach what is bright)
      // a lamp in a house shines through its front window
      if (l.house) { const [x, z, yaw, , hz] = l.house, fx = Math.sin(yaw), fz = Math.cos(yaw), d = hz + .1 - ((l.x - x) * fx + (l.z - z) * fz); s.x += fx * d; s.z += fz * d; s.y = 1.5; s.soft = .05; }
    }
    function update(eye, x, z, dt) {
      if (!world) return; let step = Math.min(1, dt * 5), looks = 0; wait -= dt;
      // (carried off to another place: no soft coming and going, all seats anew and looked at in this frame)
      if (Math.abs(eye.x - lastX) + Math.abs(eye.z - lastZ) > 24) { for (let i = 0; i < POOL; i++) seats[i].lamp = null; taken.clear(); step = 1; looks = -POOL; }
      if (wait <= 0 || Math.abs(eye.x - lastX) + Math.abs(eye.z - lastZ) > 3) { choose(eye.x, eye.z); wait = .3; lastX = eye.x; lastZ = eye.z; }
      for (let i = 0; i < 3; i++) { look = (look + 1) % tier.pool; const s = seats[look]; if (s.lamp) s.see = clear(s, eye.x, eye.y, eye.z); }
      let n = 0; aim();
      for (let i = 0; i < POOL; i++) {
        const s = seats[i]; if (!s.lamp) continue; if (s.see < 0) { if (looks++ > 11) continue; s.see = clear(s, eye.x, eye.y, eye.z); }
        s.seen += ((s.wanted ? s.see : 0) - s.seen) * step; if (!s.wanted && s.seen < .01) { taken.delete(s.lamp); s.lamp = null; continue; }
        if (s.seen < .01) continue; let k = s.seen * world.strength(s.lamp);
        if (s.lamp.house) { const yaw = s.lamp.house[2], dx = eye.x - s.x, dz = eye.z - s.z; k *= .5 * Math.max(0, (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / (Math.hypot(dx, dz) + .1)); if (k <= .003) continue; }
        n = offer(n, eye, s, k, +s.lamp.live || 0);
      }
      for (let i = 0; i < guests.length; i++) n = offer(n, eye, guests[i], 1, 0);
      stats.lamps = U.many.value = n; const thick = (scene.fog ? scene.fog.density : 0) * .8;
      for (let i = 0; i < n; i++) {
        const s = best[i], k = much[i], y = Math.max(.1, s.y), dx = eye.x - s.x, dz = eye.z - s.z, d = Math.sqrt(dx * dx + dz * dz) || 1, m = Math.sqrt(d * d + (y + eye.y) * (y + eye.y)) * thick, top = Math.max(s.r, s.g, s.b, 1e-4);
        const soft = Math.min(.9, s.soft || .01), C = data[i * ROWS], lo = ends(-LONG * 1.04, eye.y, y, d), hi = ends(LONG * 1.04, eye.y, y, d);
        C.set(dx / d, dz / d, 0, 0); streak(C, tier === SMEARS.low ? WIDE : soft + WIDE, lo, hi, eye.y, y, d);
        for (let k = 0, o = (i >> 2) * 6; k < 6; k++) lies[o + k].setComponent(i & 3, k === 0 ? C.x : k === 1 ? C.y : k === 2 ? C.z : k === 3 ? C.w : k === 4 ? (lo + hi) / 2 : (hi - lo) / 2);
        data[i * ROWS + 1].set(s.x - x, y, s.z - z, soft); data[i * ROWS + 2].set(s.r / top, s.g / top, s.b / top, power[i] = top * k * gain.value * .5 * Math.exp(-m * m));
      }
      for (let i = n; i < FOURS * 4; i++) lies[(i >> 2) * 6 + 5].setComponent(i & 3, -1);      // (nobody's)
      U.eye.value.set(eye.x - x, eye.y, eye.z - z);
    }
    // How wide a streak is, as a straight line from under the eye to its lamp (C.z + C.w a metre): the facets there may lean by `most`
    // across the way. Nearly straight it is in truth; laid along its ends and lifted until none of it stands out.
    function streak(C, most, lo, hi, e, y, d) {
      const wide = t => { let w = 0; for (let k = 0; k < 2; k++) { const u = Math.sqrt(t * t + e * e + w * w), v = Math.sqrt((d - t) * (d - t) + y * y + w * w); w = most * (e * v + y * u) / (u + v); } return w; };
      const a = wide(lo), b = (wide(hi) - a) / (hi - lo); let up = 0; for (let i = 1; i < 8; i++) { const t = lo + (hi - lo) * i / 8; up = Math.max(up, wide(t) - a - b * (t - lo)); }
      C.z = a - b * lo + up * 1.1 + .02; C.w = b;
    }
    // A lamp that falters, as life.js has it for the lamps themselves (P.live), in numbers.
    const ramp = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
    function falter(x, z, clock) {
      const t = clock + x * .013 + z * .019, buzz = Math.sin(t * 41) + Math.sin(t * 27.3), bad = ramp(1.15, 1.45, Math.sin(t * .41) + Math.sin(t * .93 + 1.3) + Math.sin(t * .17) * .6);
      return (1 - Math.abs(buzz) * .045) * (1 - bad) + (buzz >= .15 ? .9 : .1) * bad;
    }
    // How far from the eye (e high) towards a lamp (y high, d off) the ground must lean by r to throw it here.
    function ends(r, e, y, d) {
      let a = -40, b = d + 40; for (let i = 0; i < 13; i++) { const t = (a + b) / 2, u = 1 / Math.sqrt(t * t + e * e), v = 1 / Math.sqrt((d - t) * (d - t) + y * y); if ((t * u - (d - t) * v) / (e * u + y * v) < r) a = t; else b = t; }
      return (a + b) / 2;
    }
    // The strongest of them, brightest last: how bright each is where the ground mirrors it, on the best of wet stones. What
    // is dimmer there than the ground itself is let go.
    // (A streak runs from the lamp's foot towards the eye: what stands beside or behind the picture leaves none in it, and
    // must not take a seat from what does. Close by, or looking down at one's feet, every lamp counts.)
    const cone = { x: 0, z: 0, cos: -2 };
    function aim() {
      const c = env.camera; cone.cos = -2; if (!c) return;
      const m = c.matrixWorld.elements, x = -m[8], z = -m[10], flat = Math.hypot(x, z), half = Math.atan(1 / c.projectionMatrix.elements[0]) + .22; if (flat < .8 || half > 1.5) return;
      cone.x = x / flat; cone.z = z / flat; cone.cos = Math.cos(half);
    }
    const best = new Array(N).fill(null), much = new Float32Array(N), rank = new Float32Array(N), beats = new Float32Array(N), power = new Float32Array(N);
    function offer(n, eye, s, k, beat) {
      const H = Math.max(.1, s.y), e = Math.max(.2, eye.y), dx = s.x - eye.x, dz = s.z - eye.z, D2 = dx * dx + dz * dz, way = Math.sqrt(D2 + (H + e) * (H + e)), up = (H + e) / way, far = way * H / (H + e), m = way * (scene.fog ? scene.fog.density : 0) * .8, w = 1 - up, w2 = w * w; if (D2 > 16 && dx * cone.x + dz * cone.z < Math.sqrt(D2) * cone.cos) return n;
      const v = (w2 * w2 * w * .96 + .04) * GAIN * 5 / ((far * far + 2) * Math.sqrt(up * up * .97 + .03)) * Math.exp(-m * m) * Math.max(s.r, s.g, s.b) * k; if (v < .006) return n;
      const room = tier.lamps; let i = n; if (n === room) { if (v <= rank[0]) return n; for (i = 1; i < room && rank[i] < v; i++) { best[i - 1] = best[i]; much[i - 1] = much[i]; rank[i - 1] = rank[i]; beats[i - 1] = beats[i]; } i--; }
      else { for (; i > 0 && rank[i - 1] > v; i--) { best[i] = best[i - 1]; much[i] = much[i - 1]; rank[i] = rank[i - 1]; beats[i] = beats[i - 1]; } n++; }
      best[i] = s; much[i] = k; rank[i] = v; beats[i] = beat; return n;
    }
    return {
      over: () => tier === SMEARS.low ? few() : over(), gain, many: U.many, stats, guests, update,
      use(w) { world = w; taken.clear(); for (const s of seats) { s.lamp = null; s.seen = 0; } wait = 0; },
      setQuality(q) { if (q === quality) return; quality = q; tier = SMEARS[q] || SMEARS.high; for (let i = tier.pool; i < POOL; i++) if (seats[i].lamp) { taken.delete(seats[i].lamp); seats[i].lamp = null; } wait = 0; }
    };
  }
  return Object.assign(P, { ground });
});
