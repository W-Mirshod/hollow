// The Folded Town: its wet ground: P.ground(env).
//
// Two things. The ground itself is the engine's floor (plain/floor.js): asphalt, setts, flags, cast concrete, ballast, mud,
// trodden grass, laid by the blocks' masks; what is man-made in it (courses of setts, joints and broken corners of flags,
// trench repairs, tar, worn paint) is drawn here by arithmetic along the nearest street, so it follows every kerb, never
// repeats and costs no texture. And the smears: every burning lamp lies in the wet as a long streak toward the eye. No
// light of the engine's does that: a streak is a strip of ground from the lamp to one's feet, one instance a lamp, and on
// it the lamp's own reflection is worked out on the same stones, joints and puddles the floor shows.
//
//   P.ground(env) -> what P.floor returns, and
//     smears    { mesh, gain (uniform: how strong they are), stats { lamps }, guests }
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
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '', stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;

  // The upper ones first. Colours are dirty and drained; what shines is their roughness, not their light.
  const ASPHALT = 0, COBBLE = 1, PAVE = 3, YARD = 4, MUD = 5, GRASS = 6;     // (2: ballast)
  const LAYERS = [
    { set: 'town/g_asphalt', stand: 'plain/g_asphalt', mask: 'asphalt', at: [.4, .6], sharp: true, tile: 4, turned: 5, mean: [.0175, .0160, .0145], pull: .95, bump: 1, rough: [.3, .76], lie: .16, soaks: .4 },
    { set: 'town/g_cobble', stand: 'plain/stone', mask: 'cobble', at: [.4, .6], sharp: true, tile: 1.8, turned: 2.2, mean: [.040, .041, .043], pull: .95, bump: .8, rough: [.26, .6], lie: .3 },
    { set: 'town/g_gravel', stand: 'plain/g_track', mask: 'gravel', at: [.3, .6], rag: .25, tile: 3.2, turned: 4, mean: [.036, .032, .028], pull: .85, bump: 1.6, rough: [.4, .9], lie: .8 },
    { set: 'town/g_pave', stand: 'pavers', mask: 'pave', at: [.27, .47], sharp: true, tile: 3, turned: 3.6, mean: [.040, .0385, .035], pull: .95, bump: .9, rough: [.34, .8], lie: .14, soaks: .6 },
    { set: 'town/g_yard', stand: 'plain/wall', mask: 'yard', at: [.3, .5], sharp: true, tile: 4, turned: 5, mean: [.027, .026, .0235], pull: .95, bump: 1, rough: [.32, .8], lie: .2, soaks: .5 },
    { set: 'town/g_mud', stand: 'plain/g_mud', mask: 'mud', at: [.35, .65], rag: .6, tile: 2.5, mean: [.020, .016, .012], pull: .8, bump: 1.3, rough: [.22, .8] },
    { set: 'town/g_grass', stand: 'plain/g_litter', mask: 'grass', at: [.34, .74], rag: .8, tile: 2.4, mean: [.026, .024, .011], pull: .9, bump: 1.4, rough: [.45, 1], soaks: .7 },
    { set: 'town/g_earth', stand: 'plain/g_soil', tile: 2.6, mean: [.019, .016, .0125], pull: .85, bump: 1.3, rough: [.35, .95] }
  ];
  // How much of the smears each quality can have: lamps drawn at once, lamps watched (many of them are behind houses), metres,
  // how far a facet may lean across and along the way to the eye and still be drawn.
  const SMEARS = { high: { lamps: 64, pool: 160, far: 230, wide: .3, long: .52 }, medium: { lamps: 44, pool: 120, far: 190, wide: .27, long: .47 }, low: { lamps: 18, pool: 56, far: 120, wide: .21, long: .42 } };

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
    const { vec2, vec3, float, fract, floor, dot, abs, max, min, length, smoothstep, select, clamp, step, sign, mix } = TSL, one = float(1);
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
        const D = .128, y = v.add(n.b.sub(.5).mul(.12)).div(D).toVar(), row = floor(y).toVar(), h = hash(vec2(row, 7)), L = h.x.mul(.05).add(.17).toVar(), x = u.add(20).div(L).add(h.y).toVar(), col = floor(x), g = hash(vec2(col, row));
        const f = vec2(fract(x).sub(.5).mul(L), fract(y).sub(.5).mul(D)).toVar(), s = stone(f, L.sub(g.z.mul(.016).add(.012)), D - .016, .03);
        const fine = one.sub(smoothstep(.3, .75, max(pv.div(D), pu.div(L)))).toVar(), px = across(s.out, pu, pv), gap = joint(s.e, .004, .008, .02, px).mul(fine).toVar(), round = smoothstep(-.036, .002, s.e).toVar();
        const lean = g.xy.sub(.5).mul(.2).mul(one.sub(gap)), far = one.sub(fine);
        return { tilt: s.out.mul(round.mul(round).mul(.75)).mul(one.sub(gap)).add(lean).mul(fine), tone: mix(mix(g.z.mul(.7).add(.65), float(.3), gap), float(.86), far), shine: mix(mix(g.x.mul(.16).add(.2).add(round.mul(.1)), float(.6), gap), float(.36), far), gap, one: g };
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
  // What a street of asphalt has been through: worn lanes, squares cut out and filled again, trenches dug across it that
  // have sunk since, cracks run with tar. n: the lie of the ground (its height gives the crooked lines).
  function mended(TSL, M, s, n, pu, pv) {
    const { vec2, float, floor, fract, abs, max, min, smoothstep, step, sign, length, clamp } = TSL, one = float(1), wide = max(pu, pv);
    const lane = abs(abs(s.u).sub(s.half.mul(.48))), worn = one.sub(smoothstep(.15, .55, abs(lane.sub(.75)))).toVar();
    // squares: one in four of the cells along each half
    const c = floor(vec2(s.v.div(9), s.u.add(20).div(3))).toVar(), h = M.hash(c), g = M.hash(c.add(77)), fx = abs(s.v.sub(c.x.add(.5).mul(9)).sub(h.x.sub(.5).mul(4))).sub(h.y.mul(1.4).add(.5)), fy = abs(s.u.add(20).sub(c.y.add(.5).mul(3)).sub(h.z.sub(.5))).sub(g.y.mul(.55).add(.35));
    const cut = max(fx, fy).add(n.b.sub(.5).mul(.06)).toVar(), there = step(.7, g.x), patch = one.sub(smoothstep(-.01, .02, cut)).mul(there).toVar(), seam = one.sub(smoothstep(.018, .034, abs(cut))).mul(there);
    // trenches, right across or to the middle
    const t = floor(s.v.div(21)).toVar(), k = M.hash(vec2(t, 41)), mid = s.v.sub(t.add(.5).mul(21)).sub(k.x.sub(.5).mul(12)).add(n.a.sub(.5).mul(.1)).toVar(), half = k.y.mul(.25).add(.24), goes = step(.45, k.z).mul(step(s.u.mul(sign(k.x.sub(.5))), k.y.mul(4).sub(.6))).toVar(), dug = one.sub(smoothstep(-.02, .02, abs(mid).sub(half))).mul(goes).toVar(), rim = one.sub(smoothstep(.02, .045, abs(abs(mid).sub(half)))).mul(goes);
    // cracks that ran along the way and across it, filled from a can: a crooked shining band two fingers wide
    const bend = n.b.sub(.5).mul(1.3).add(n.a.sub(.5).mul(.7)).toVar(), l = floor(s.v.div(17)).toVar(), q = M.hash(vec2(l, 91)), run = abs(s.u.sub(q.x.sub(.5).mul(s.half).mul(1.5)).add(bend)).sub(q.y.mul(.012).add(.014)), ends = smoothstep(.02, .12, fract(s.v.div(17)).sub(q.y.mul(.3))).mul(smoothstep(.02, .12, q.z.mul(.5).add(.5).sub(fract(s.v.div(17))))).mul(step(.4, q.z)), over = abs(s.v.sub(l.add(q.z).mul(17)).add(bend.mul(1.4))).sub(q.y.mul(.01).add(.012));
    const crack = one.sub(smoothstep(.002, .007, abs(s.u.sub(q.z.sub(.5).mul(s.half).mul(1.7)).sub(n.a.sub(.5).mul(1.9)).add(n.b.sub(.5).mul(.6))))).mul(smoothstep(.1, .3, fract(s.v.div(17).add(q.x)))).mul(one.sub(smoothstep(.6, .8, fract(s.v.div(17).add(q.x))))).mul(one.sub(max(patch, dug))).mul(one.sub(smoothstep(.006, .035, wide))).toVar(), snake = max(one.sub(smoothstep(0, .012, run)).mul(ends), one.sub(smoothstep(0, .012, over)).mul(step(q.x, .5)).mul(smoothstep(-.4, .1, s.u.mul(sign(q.y.sub(.5)))))).toVar(), fade = one.sub(smoothstep(.02, .14, wide)).toVar();
    const tar = max(max(seam, rim), snake).mul(fade).toVar();
    return { worn, patch: max(patch, dug.mul(.8)).toVar(), tar, crack: crack.mul(fade).toVar(), tilt: vec2(0, clamp(mid.div(half), -1, 1).mul(dug).mul(.09)) };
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
    let ripple = null, pond = null;                    // (the rings and the water of the pixel being drawn: what the floor mirrors is bent by them)
    const above = d => {
      const c = mix(vec3(.016, .020, .022), vec3(.012, .020, .030), smoothstep(0, .5, d.y)).mul(open).toVar();
      if (env.sky && env.sky.seen) If(pond.greaterThan(.01), () => {
        // Its lamps, a point each: a street every 128 m, a lamp every 32, half of them out or behind a cloud (which
        // of them exactly it is nobody can tell in a puddle).
        const up = max(d.y, .04), q = d.xz.div(up).mul(700).add(S.U.big).toVar(), r = max(float(3), float(1.1).div(up.mul(up))).toVar();
        const row = (a, b, salt) => { const i = floor(a.div(128).add(.5)), j = floor(b.div(32).add(.5)), h = M.hash(vec2(i.add(40), j.add(200 + salt))), x = a.sub(i.mul(128)).add(h.x.sub(.5).mul(26)), y = b.sub(j.mul(32)).add(h.y.sub(.5).mul(18)); return exp(x.mul(x).add(y.mul(y)).div(r.mul(r)).negate()).mul(smoothstep(.5, 1, h.z)); };
        const stars = row(q.x, q.y, 0).add(row(q.y, q.x, 90)).mul(float(9).div(r.mul(r))).mul(smoothstep(.14, .4, up)).mul(overhead);
        c.assign(mix(c, env.sky.seen(d).mul(smoothstep(0, .35, up).mul(.6).add(.12)).add(vec3(1, .46, .1).mul(stars).mul(4.5)), pond));      // (low down it is the dark houses across the street that lie in it)
      });
      return c.add(vec3(.030, .046, .036).mul(one.sub(open)));      // (in the tunnels it is their walls)
    };
    const def = {
      layers: LAYERS, lie: .3, swell: .1, stain: .26,
      water: { mask: 'wet', level: .17, hollows: .8, color: [.004, .005, .006], ripple: .35 },
      sky: seen => above(normalize(seen.add(vec3(ripple.x, 0, ripple.y).mul(2))).toVar()),
      dress({ col, rough, tilt, is, n, at, dist, water, low }) {
        const p = at.sub(S.U.big).toVar(), s = S.at(p), pu = abs(dFdx(p.x)).add(abs(dFdy(p.x))).toVar(), pv = abs(dFdx(p.y)).add(abs(dFdy(p.y))).toVar(), qu = select(s.ew, pv, pu).toVar(), qv = select(s.ew, pu, pv).toVar();
        const lay = t => select(s.ew, t.yx, t);        // (across and along, back to east and south)
        const put = (b, share) => { col.mulAssign(mix(one, b.tone, share)); tilt.addAssign(lay(b.tilt).mul(share)); };
        const tar = is(ASPHALT).toVar(), sett = is(COBBLE).toVar(), flag = is(PAVE).toVar(), yard = is(YARD).toVar(), soft = is(GRASS).add(is(MUD)).toVar();
        If(tar.greaterThan(.02), () => {
          const grain = clamp(dot(col, vec3(20)), 0, 2.5).toVar(), m = mended(TSL, M, s, n, qu, qv), road = tar.mul(step(.1, s.half));
          col.mulAssign(one.sub(m.patch.mul(.34).mul(road)).add(m.worn.mul(.18).mul(road))); rough.subAssign(m.worn.mul(.06).add(m.patch.mul(.05)).mul(road)); tilt.addAssign(lay(m.tilt).mul(road));
          col.mulAssign(one.sub(max(m.tar, m.crack).mul(.72).mul(road))); rough.assign(mix(rough, float(.24), m.tar.mul(road))); rough.assign(mix(rough, float(.8), m.crack.mul(road)));
          rough.assign(max(rough, tar.mul(.4)));      // (a film of rain, not varnish: the moon must not lie in it as a white patch)
          // Worn paint: dashes down the middle of a main street, two yellow lines along its kerbs, the line where a side street gives way,
          // the three lanes either way of the motorway.
          const band = (x, w, f) => one.sub(smoothstep(w, w.add(f), abs(x))).mul(min(1, w.mul(2).div(f.max(1e-4)))), main = step(4.9, s.half).mul(step(s.half, 6)), side = one.sub(main).mul(step(3, s.half)), clear = smoothstep(1, 1.4, s.other);
          const road2 = step(11, s.half), dash = band(s.u, float(.055), qu).mul(step(fract(s.v.div(6)), .36)).mul(main).mul(clear).add(road2.mul(band(abs(abs(s.u).sub(6.1)).sub(1.55), float(.05), qu).mul(step(fract(s.v.div(9)), .22)).add(band(abs(abs(s.u).sub(6.1)).sub(4.65), float(.07), qu)))), yellow = band(abs(s.u).sub(s.half.sub(.36)), float(.04), qu).add(band(abs(s.u).sub(s.half.sub(.52)), float(.04), qu)).mul(main).mul(clear), give = band(s.other.sub(.45), float(.07), qv).mul(step(fract(s.u.div(.9)), .62)).mul(side).mul(step(s.other, 3));
          const left = smoothstep(.3, .7, n.a.mul(.5).add(n.b.mul(.3)).add(grain.sub(1).mul(.3)).add(.1)).mul(.5).mul(tar).mul(s.near).toVar();
          col.assign(mix(col, vec3(.20, .195, .18), max(dash, give).mul(left))); col.assign(mix(col, vec3(.17, .105, .018), yellow.mul(left)));
        });
        If(sett.greaterThan(.02), () => { const b = M.setts(s.u, s.v, n, qu, qv); put(b, sett); rough.assign(mix(rough, rough.mul(.45).add(b.shine.mul(.62)), sett)); });
        If(flag.greaterThan(.02), () => { const b = M.flags(s.u, s.v, n, qu, qv); put(b, flag); rough.addAssign(b.shine.sub(.08).mul(flag)); });
        If(yard.greaterThan(.02), () => {
          const b = M.slabs(at, n, pu, pv), oil = smoothstep(.62, .78, n.a).mul(yard); put(b, yard); rough.addAssign(b.shine.mul(yard)); col.mulAssign(one.sub(oil.mul(.55))); rough.subAssign(oil.mul(.16));
        });
        // All of it is wet; the rougher, the less it shows.
        rough.assign(mix(rough, rough.mul(.86), soft)); pond = water; ripple = vec2(0).toVar(); if (!low) If(water.greaterThan(.01), () => { ripple.assign(rings(at, dist)); });
      }
    };
    const floorOf = P.floor(env, def), smears = smear(env, S, M, floorOf, rings);
    const { load, update, setQuality, free, group } = floorOf; group.add(smears.mesh);
    return Object.assign(floorOf, {
      smears, rain,
      load: () => Promise.all([load(), smears.load()]),
      use(world) { smears.use(world); },
      update(eye, dt, night) { const x = Math.round(eye.x / 4) * 4, z = Math.round(eye.z / 4) * 4; S.follow(eye, x, z); if (env.sky) { const u = env.sky.under || 0; open.value = 1 - .85 * u; overhead.value = (1 - u) * (1 - (env.sky.dark || 0)); } update(eye, dt, night); smears.update(eye, x, z, dt); },
      setQuality(q) { setQuality(q); smears.setQuality(q); },
      free() { smears.free(); free(); }
    });
  }

  /* ================================================================ the smears */
  // Where the ground would have to be tilted by r to throw a lamp into the eye (r = the half of the two ways, flattened), wet
  // asphalt does so the brighter the nearer r is to its own tilt. Seen low, r changes slowly along the line from the eye to
  // the lamp and fast across it: that is what draws a lamp out into a streak. Its two ends and its width follow from the
  // same sum (vertex shader), so the strip covers no more ground than it lights.
  function smear(env, S, M, floorOf, rings) {
    const { THREE, TSL, scene, plain } = env, { Fn, If, attribute, varying, vec2, vec3, vec4, float, mix, max, min, abs, dot, sqrt, exp, pow, tan, atan, length, normalize, smoothstep, step, select, texture, uniform, positionGeometry, dFdx, dFdy } = TSL, one = float(1);
    let quality = env.quality || 'high', tier = SMEARS[quality] || SMEARS.high, world = null; const live = P.live && P.live(TSL), N = SMEARS.high.lamps, POOL = SMEARS.high.pool, NOISE = P.groundwork.lie(THREE);
    const U = { eye: uniform(new THREE.Vector3()), long: uniform(tier.long), wide: uniform(tier.wide), gain: uniform(18) }, fogDensity = TSL.reference('density', 'float', scene.fog);
    // a strip of 14 pieces, equal steps as the eye sees them: x along it (0 at the eye's end), y across it
    const R = 14, pos = new Float32Array((R + 1) * 6), index = []; for (let i = 0; i <= R; i++) { pos.set([i / R, -1, 0, i / R, 1, 0], i * 6); if (i < R) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index);
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(N * 8), 8, 1); data.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(data, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(data, 4, 4)); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const grit = new THREE.Texture(); grit.wrapS = grit.wrapT = THREE.RepeatWrapping; grit.colorSpace = THREE.NoColorSpace; grit.minFilter = THREE.LinearMipmapLinearFilter; grit.anisotropy = 4;

    function material(low) {
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); m.name = 'town-smears' + (low ? '-low' : '');
      const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), e = U.eye.y.max(.2), H = iA.y;
      const vP = TSL.varyingProperty('vec2', 'vSmear'), vL = varying(iA, 'vSmearLamp').setInterpolation('flat'), vC = varying(live ? iB.xyz.mul(mix(one, live(TSL.modelWorldMatrix.mul(vec4(iA.xyz, 1)).xyz), iB.w)) : iB.xyz, 'vSmearLight').setInterpolation('flat');
      m.positionNode = Fn(() => {
        // The facet that throws the lamp into the eye leans by half the difference of two angles, the eye's and the lamp's
        // over that place, both from the upright. Where it leans by `long` this way and that the strip begins and ends (behind
        // one's heels, if the lamp is near).
        const to = iA.xz.sub(U.eye.xz).toVar(), D = max(length(to), .5).toVar(), dir = to.div(D).toVar(), turn = atan(U.long.mul(1.12)).mul(2).toVar();
        const a0 = atan(D.sub(tan(atan(D.div(H)).sub(turn).max(-1.3)).mul(e)).div(H)).sub(turn).max(-1.3).toVar(), a1 = atan(D.sub(tan(atan(D.div(e)).sub(turn).max(-1.3)).mul(H)).div(e)).min(1.569);
        const x = tan(mix(a0, a1, positionGeometry.x)).mul(e).toVar(), d1 = length(vec2(x, e)), d2 = length(vec2(D.sub(x), H)), half = U.wide.add(iA.w).mul(1.1).mul(e.mul(d2).add(H.mul(d1))).div(d1.add(d2));
        const at = U.eye.xz.add(dir.mul(x)).add(vec2(dir.y.negate(), dir.x).mul(half.mul(positionGeometry.y))).toVar();
        vP.assign(at); return vec3(at.x, .006, at.y);
      })();
      plain.precise(m);
      m.colorNode = Fn(() => {
        const p = vP.toVar(), dx = dFdx(p).toVar(), dy = dFdy(p).toVar(), lamp = vL.xyz, E = U.eye, out = vec4(0).toVar();
        const v = vec3(E.x.sub(p.x), E.y, E.z.sub(p.y)).toVar(), l = vec3(lamp.x.sub(p.x), lamp.y, lamp.z.sub(p.y)).toVar(), d1 = length(v).toVar(), d2 = length(l).toVar(), h = v.div(d1).add(l.div(d2)).toVar(), r = h.xz.div(h.y).toVar(), way = normalize(E.xz.sub(lamp.xz).add(1e-4)).toVar(), side = vec2(way.y.negate(), way.x).toVar();
        const edge = one.sub(smoothstep(.45, 1, abs(dot(r, way)).div(U.long))).mul(one.sub(smoothstep(.4, 1, abs(dot(r, side)).div(U.wide.add(vL.w))))).toVar();
        // What there could be to see, on the best of stones: most of a far lamp's strip, near one's feet, is too dim to be worth a picture read.
        const nv = E.y.div(d1).toVar(), nl = lamp.y.div(d2).toVar(), F = pow(one.sub(length(h).mul(.5)).max(0), 5).mul(.96).add(.04), mist = d1.add(d2).mul(fogDensity).mul(.8), shade = (a2, k = one.sub(a2)) => nl.mul(sqrt(nv.mul(nv).mul(k).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(k).add(a2))));
        const flux = F.mul(nl).mul(.5).div(d2.mul(d2).add(2)).mul(exp(mist.mul(mist).negate())).mul(U.gain).toVar(), bx = max(abs(dot(r, way)).sub(.1), 0).div(.17).toVar(), by = max(abs(dot(r, side)).sub(.1), 0).div(vL.w.add(.09)).toVar(), bf = bx.mul(bx).add(by.mul(by)).add(1).toVar();
        edge.mulAssign(smoothstep(.004, .016, flux.mul(20).div(bf.mul(bf)).div(shade(float(.03))).mul(max(vC.x, vC.y))));
        If(edge.greaterThan(.01), () => {
          const w = p.add(S.U.big).toVar(), a = texture(plain.masks.a, w.div(WINDOW)).grad(dx.div(WINDOW), dy.div(WINDOW)).toVar(), b = texture(plain.masks.b, w.div(WINDOW)).grad(dx.div(WINDOW), dy.div(WINDOW)).toVar(), n = texture(NOISE, p.add(S.U.small).div(SMALL)).grad(dx.div(SMALL), dy.div(SMALL)).toVar();
          const turned = vec2(w.x.mul(.6).sub(w.y.mul(.8)), w.x.mul(.8).add(w.y.mul(.6))).div(204.8), Nb = low ? n.a : texture(NOISE, turned).grad(dx.div(204.8), dy.div(204.8)).b;
          const pool = b.x.mul(1.7).sub(1.2).add(floorOf.level).sub(n.b.sub(.5).add(Nb.sub(.5).mul(.45)).mul(.8)), film = smoothstep(0, .025, pool).toVar(), soak = smoothstep(-.3, -.02, pool);
          const pu = abs(dx.x).add(abs(dy.x)), pv = abs(dx.y).add(abs(dy.y)), s = S.at(p), qu = select(s.ew, pv, pu).toVar(), qv = select(s.ew, pu, pv).toVar(), lay = t => select(s.ew, t.yx, t);
          // which ground it is, as the floor lays it: how well it carries a light, how far its facets lean, its own slope
          const tar = step(.5, a.x).toVar(), sett = step(.5, a.y).mul(one.sub(tar)).toVar(), flag = step(.37, a.z).mul(one.sub(tar)).mul(one.sub(sett)).toVar(), yard = step(.4, b.w).mul(one.sub(max(tar, max(sett, flag)))).toVar(), rest = one.sub(tar).sub(sett).sub(flag).sub(yard).toVar();
          const lies = n.xy.sub(.5).mul(.3), tilt = lies.mul(tar.mul(.16).add(sett.mul(.3)).add(flag.mul(.14)).add(yard.mul(.2)).add(rest)).toVar(), lean = tar.mul(.11).add(sett.mul(.085)).add(flag.mul(.13)).add(yard.mul(.13)).add(rest.mul(.3)).toVar(), carry = tar.add(sett.mul(.95)).add(flag.mul(.6)).add(yard.mul(.6)).add(rest.mul(.16)).toVar();
          If(sett.greaterThan(.5), () => { const q = M.setts(s.u, s.v, n, qu, qv); tilt.addAssign(lay(q.tilt)); carry.mulAssign(one.sub(q.gap.mul(.8))); });
          If(flag.greaterThan(.5), () => { const q = M.flags(s.u, s.v, n, qu, qv); tilt.addAssign(lay(q.tilt)); lean.addAssign(q.shine.mul(.3)); carry.mulAssign(one.sub(q.gap.mul(.8))); });
          If(yard.greaterThan(.5), () => { const q = M.slabs(w, n, pu, pv); tilt.addAssign(q.tilt); carry.mulAssign(one.sub(q.gap.mul(.8))); });
          if (!low) {
            If(tar.greaterThan(.5).and(d1.lessThan(32)), () => { const q = mended(TSL, M, s, n, qu, qv); tilt.addAssign(lay(q.tilt)); lean.subAssign(q.worn.mul(.02).add(q.patch.mul(.02))); lean.assign(mix(lean, float(.05), q.tar)); carry.mulAssign(one.sub(q.crack.mul(.7))); });
          }
          const fine = texture(grit, p.add(S.U.small).div(SMALL / 16)).grad(dx.div(SMALL / 16), dy.div(SMALL / 16)).xy.mul(2).sub(1); tilt.addAssign(fine.mul(vec2(1, -1)).mul(tar.mul(.32).add(sett.mul(.12)).add(.16)));
          const wet = film.toVar(), away = length(v.xz), wave = vec2(0).toVar(); if (!low) If(film.greaterThan(.01), () => { wave.assign(rings(w, away)); });
          tilt.assign(mix(tilt, lies.mul(.02).add(wave), wet)); lean.assign(mix(mix(lean, lean.mul(.75), soak), float(.022), wet)); carry.assign(mix(carry.mul(smoothstep(-.6, -.05, pool).mul(.7).add(.4)), one, wet));      // (where the road has begun to dry the streak is broken)
          const q = r.sub(tilt).toVar(), along = dot(q, way), over = dot(q, side), sl = lean.mul(1.55).add(vL.w.mul(.4)), sc = lean.mul(.8).add(vL.w), f = along.mul(along).div(sl.mul(sl)).add(over.mul(over).div(sc.mul(sc))).add(1).toVar();
          const D = one.div(f.mul(f).mul(sl).mul(sc).mul(Math.PI));
          const lit = D.mul(flux).div(shade(sl.mul(sl).toVar())).mul(carry).toVar();
          // A streak covers what is under it the more the brighter it is, up to its lamp's own colour. So ten lamps down one
          // street lie over each other without burning out to white; only still water shows them as bright as they are.
          const cap = mix(float(.8), float(2.4), film), top = max(vC.x, vC.y).toVar(), x = top.mul(lit).div(cap).toVar(), cover = x.div(x.add(1)).mul(edge).toVar();
          out.assign(vec4(vC.div(max(top, 1e-4)).mul(cap).mul(cover), cover));
        });
        return out;
      })();
      return m;
    }
    const mats = {}, wear = q => { const k = q === 'low' ? 'low' : 'full'; mesh.material = mats[k] || (mats[k] = material(k === 'low')); quality = q; tier = SMEARS[q] || SMEARS.high; U.long.value = tier.long; U.wide.value = tier.wide; };
    const mesh = new THREE.Mesh(g, null); mesh.name = 'town-smears'; mesh.frustumCulled = false; mesh.renderOrder = 2.5; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; wear(quality);

    // Its lamps: a seat each. A seat keeps its lamp while it burns near by; a light comes and goes softly, as walls and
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
      const a = data.array; let n = 0;
      for (let i = 0; i < POOL; i++) {
        const s = seats[i]; if (!s.lamp) continue; if (s.see < 0) { if (looks++ > 11) continue; s.see = clear(s, eye.x, eye.y, eye.z); }
        s.seen += ((s.wanted ? s.see : 0) - s.seen) * step; if (!s.wanted && s.seen < .01) { taken.delete(s.lamp); s.lamp = null; continue; }
        if (s.seen < .01 || n >= tier.lamps) continue; let k = s.seen * world.strength(s.lamp);
        if (s.lamp.house) { const yaw = s.lamp.house[2], dx = eye.x - s.x, dz = eye.z - s.z; k *= .5 * Math.max(0, (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / (Math.hypot(dx, dz) + .1)); if (k <= .003) continue; }
        const o = n++ * 8; a[o] = s.x - x; a[o + 1] = s.y; a[o + 2] = s.z - z; a[o + 3] = s.soft; a[o + 4] = s.r * k; a[o + 5] = s.g * k; a[o + 6] = s.b * k; a[o + 7] = +s.lamp.live || 0;
      }
      for (let i = 0; i < guests.length && n < N; i++) { const q = guests[i], o = n++ * 8; a[o] = q.x - x; a[o + 1] = Math.max(.1, q.y); a[o + 2] = q.z - z; a[o + 3] = q.soft || .01; a[o + 4] = q.r; a[o + 5] = q.g; a[o + 6] = q.b; a[o + 7] = 0; }
      stats.lamps = n; if (!n) { a.fill(0, 0, 8); a[1] = 1; }
      g.instanceCount = Math.max(1, n); const range = data.range || (data.range = { start: 0, count: 0 }); range.count = Math.max(1, n) * 8; data.updateRanges.length = 0; data.updateRanges.push(range); data.needsUpdate = true;
      U.eye.value.set(eye.x - x, eye.y, eye.z - z); mesh.position.set(x, 0, z); mesh.updateMatrix(); mesh.matrixWorldNeedsUpdate = true;
    }
    async function load() {
      for (const set of ['town/g_asphalt', 'plain/g_asphalt']) {
        try { const q = await fetch(stamped(new URL(`../textures/${set}/n-512.webp`, SCRIPT || location.href).href)); if (!q.ok) continue; const image = await createImageBitmap(await q.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); grit.image = image; grit.needsUpdate = true; return; } catch (e) { /* the next one, then */ }
      }
    }
    return {
      mesh, gain: U.gain, stats, guests, load, update,
      use(w) { world = w; taken.clear(); for (const s of seats) { s.lamp = null; s.seen = 0; } wait = 0; },
      setQuality(q) { if (q === quality) return; wear(q); for (let i = tier.pool; i < POOL; i++) if (seats[i].lamp) { taken.delete(seats[i].lamp); seats[i].lamp = null; } wait = 0; },
      free() { g.dispose(); for (const k in mats) mats[k].dispose(); grit.dispose(); NOISE.dispose(); if (mesh.parent) mesh.parent.remove(mesh); }
    };
  }
  return Object.assign(P, { ground });
});
