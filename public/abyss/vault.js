// The Hollow: the vault over the country of The Hollow Heart, its glow-worms, and the light of the whole realm.
//
//   - One piece of ceiling a kilometre square, modelled and lit by scripts/abyss/vault.mjs, hung over all of the country at
//     its true height: a net of triangles that goes with the eye in whole steps and takes its shape from a picture. So the
//     ribs pass overhead as one walks, stand one behind the other, and come down onto the Climb where the country ends. A
//     backbone runs over the Processional (x = 0) from the south to the Stair: whoever looks up knows where north is.
//   - The glow-worms: every point is a round dot of about a pixel at any distance and on any screen, worked out in the
//     rock's own material; the nearest few thousand also hang out their threads (a second, small draw), and now and then
//     one lets go.
//   - The haze they stand in, thickest at the horizon: whatever is tall stands before it as an outline.
//   - recipe(night, state): how the game's lights, fog and exposure stand. Data only; the game applies it.
//
// P.vault(env) -> { group, load(), update(eye, dt, night, state), setQuality(q), free(), recipe(night, state), crack, red, dead, beat, mirror, stats }
//   crack   0..1  the vault tears open above the Stair and the morning comes in
//   red     0..1  the Heart's share of the light on the rock      beat   0..1 how strongly it beats at this moment
//   dead    0..1  the Heart has burst: the red goes, half the worms go out
//             each is a uniform (set its .value), or a number of the same name in `state`. The beat comes from `state`, else
//             from the Heart itself (env.heart, core.js), else the vault keeps a slow one of its own.
//   mirror(from, toward) -> a node: what of the vault one sees in standing water: from a place in the world along a direction.
// P.LIGHT: the realm's light in linear colours (scripts/abyss/peek.mjs draws by it). P.vaultAt(x, z): how high the vault hangs
// over a place, its relief apart (backbone and ribs hang 20 to 45 m lower).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, lerp = (a, b, k) => a + (b - a) * k;
  P.scenery = ['vault', 'floor', 'heart', 'air', 'glint'];

  /* ---------------------------------------------------------------- the light */
  // What arrives on a surface: from above and from below, and the vault's glow, which comes from high in the north, behind
  // the Heart: what one walks toward has a cold edge, and its shadow points at the survivor. There is no torch: the light
  // from above alone must show everything within 40 m.
  const LIGHT = P.LIGHT = {
    sky: [.18, .43, .47], ground: [.10, .20, .225], key: [.19, .43, .45], dir: [.22, .84, -.5],
    fog: [.021, .074, .083], density: .0058, exposure: 1.42, lamp: [3.2, 1.40, .41], corpse: [.5, 1.35, 1.25], heart: [5.5, .42, .3]
  };
  const THIN = .16;                                  // how much slower the haze closes over towers and the Climb
  const l = Math.hypot(...LIGHT.dir), DIR = Object.freeze(LIGHT.dir.map(v => v / l));
  const MORNING = { sky: [.22, .36, .385], key: [.42, .54, .53], fog: [.034, .078, .086] };   // with the vault open
  const CURVE = .8;                                  // peek.mjs draws on a darker curve than the engine's: the same picture asks for so much less exposure there
  // On phones nothing after the picture lifts it, and no shadow is cast: a little more light from all round.
  const LIFT = { high: 1, medium: 1.05, low: 1.16 };
  const out = { hemi: { sky: [0, 0, 0], ground: [0, 0, 0], intensity: 0 }, sun: { color: [0, 0, 0], intensity: 0, dir: DIR }, fog: { color: [0, 0, 0], density: 0, thin: THIN }, exposure: 1, body: [0, 0, 0], lamps: 0 };
  function recipe(night, state, quality = 'high') {
    const open = clamp01(state && state.crack || 0), dead = clamp01(state && state.dead || 0), k = open * .8, dim = 1 - .22 * dead * (1 - open), lift = LIFT[quality] || 1;
    let top = 0; for (let i = 0; i < 3; i++) { out.hemi.sky[i] = lerp(LIGHT.sky[i], MORNING.sky[i], k) * dim * lift; out.hemi.ground[i] = LIGHT.ground[i] * lift; top = Math.max(top, out.hemi.sky[i]); }
    for (let i = 0; i < 3; i++) { out.hemi.sky[i] /= top; out.hemi.ground[i] /= top; } out.hemi.intensity = top * Math.PI;      // (the engine spreads a light over half a sphere: pi)
    top = 0; for (let i = 0; i < 3; i++) { out.sun.color[i] = lerp(LIGHT.key[i], MORNING.key[i], k) * dim; top = Math.max(top, out.sun.color[i]); }
    for (let i = 0; i < 3; i++) out.sun.color[i] /= top; out.sun.intensity = top * Math.PI;
    for (let i = 0; i < 3; i++) out.fog.color[i] = lerp(LIGHT.fog[i], MORNING.fog[i], open * .6) * dim;
    out.fog.density = LIGHT.density; out.exposure = LIGHT.exposure * CURVE;
    for (let i = 0; i < 3; i++) out.body[i] = LIGHT.sky[i] * 1.7 * lift;                         // (for the living and the dead besides, or their dark clothes are holes in the picture)
    out.lamps = 44;                                                                             // the strength of all lamps (stream.js lamps.gain) that goes with the rest
    return out;
  }

  /* ---------------------------------------------------------------- its shape */
  const SIZE = 1024, LOW = -32, HIGH = 56, SEAM = 512, TURN = 352;                               // as vault.mjs made the piece
  const FOOT = 122, SPRING = 430, TOP = P.VAULT;                                                 // the vault comes down over the last SPRING metres to FOOT, onto the Climb
  const level = d => d > 0 ? FOOT + (TOP - FOOT) * Math.sqrt(1 - (1 - Math.min(d / SPRING, 1)) ** 2) : FOOT + d * 1.5;
  P.vaultAt = (x, z) => level(P.edge(x, z));
  // The tear above the Stair: from the Climb southward, metres.
  const TEAR = { from: P.STAIR.z - 14, long: 262, x: P.STAIR.x + 6 };

  // The net: four squares of cells, each ring twice as wide and twice as coarse as the one within, REACH metres to a side
  // in the middle. Cells are half as long north and south as across, as the ribs lie. `half`: cells from the middle to the
  // rim. Each corner knows its ring's reach (y) and how far off its neighbours are into which it melts before the next
  // ring begins (melt), so nothing jumps and no gap opens. Last comes a skirt that closes the horizon.
  const REACH = 320, RINGS = 4;
  function net(half) {
    const pos = [], melt = [], index = [], cx = REACH / half, cz = REACH / half / 2, nx = half * 2, nz = half * 4;
    for (let r = 0; r < RINGS; r++) {
      const k = 1 << r, ids = new Map(), inner = i => i > half / 2 && i < half * 1.5, within = j => j > half && j < half * 3;
      const id = (i, j) => { const key = j * 4096 + i; let v = ids.get(key); if (v === undefined) { ids.set(key, v = pos.length / 3); pos.push((i - half) * cx * k, REACH * k, (j - half * 2) * cz * k); melt.push(i & 1 ? cx * k : 0, j & 1 ? cz * k : 0); } return v; };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        if (r && inner(i + .5) && within(j + .5)) continue;
        const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1); index.push(a, b, c, a, c, d);     // (seen from below)
      }
      if (r < RINGS - 1) continue;
      const rim = []; for (let i = 0; i < nx; i++) rim.push([i, 0]); for (let j = 0; j < nz; j++) rim.push([nx, j]); for (let i = nx; i > 0; i--) rim.push([i, nz]); for (let j = nz; j > 0; j--) rim.push([0, j]);
      const low = pos.length / 3; for (const [i, j] of rim) { pos.push((i - half) * cx * k, -1, (j - half * 2) * cz * k); melt.push(0, 0); }
      rim.forEach(([i, j], q) => { const n = (q + 1) % rim.length, a = id(i, j), b = id(...rim[n]); index.push(b, a, low + q, b, low + q, low + n); });
    }
    return { position: Float32Array.from(pos), melt: Float32Array.from(melt), index: Uint32Array.from(index), step: cx * (1 << RINGS - 1), cells: half };
  }

  /* ---------------------------------------------------------------- the nodes */
  // U: the uniforms, maps: { rock, form, edge }. A plain function of TSL, so that a script can run it without a graphics card.
  function nodes(TSL, U, maps, { fine = true } = {}) {
    const { Fn, If, vec2, vec3, vec4, float, uint, int, mix, smoothstep, exp, dot, abs, max, min, pow, sqrt, length, fract, floor, sin, normalize, hash, step } = TSL;
    const bell = v => exp(v.mul(v).negate());
    // Where a place in the world lies on the piece: straight over the backbone, then to and fro between the seams. z: -1 where it is mirrored.
    const where = p => { const s = abs(p.x), t = s.sub(SEAM), q = fract(t.div(TURN * 2)).mul(TURN * 2), far = step(SEAM, s), u = mix(s, float(SEAM - TURN).add(abs(q.sub(TURN))), far); return vec3(u.mul(step(0, p.x).mul(2).sub(1)).div(SIZE).add(.5), p.y.div(SIZE), float(1).sub(far.mul(step(q, TURN)).mul(2))); };
    // The vault's level over a place (x, z in the world).
    const base = p => { const d = maps.edge(p.sub(vec2(P.MIN.x, P.MIN.z)).div(P.MAX.x - P.MIN.x)).level(0).r.toVar(), k = float(1).sub(d.div(SPRING).clamp(0, 1)); return mix(d.mul(1.5).add(FOOT), sqrt(float(1).sub(k.mul(k)).max(0)).mul(TOP - FOOT).add(FOOT), step(0, d)); };
    // The rock's height at a place: r metres from the eye, so much coarser.
    const high = (p, r) => base(p).sub(maps.form(where(p).xy).level(TSL.log2(max(r.div(REACH), 1)).add(U.coarse)).r.mul(HIGH - LOW).add(LOW));

    // A corner of the net, from the eye (y from the ground). at: position, melt: as net() gives them.
    const corner = Fn(([at, melt]) => {
      const rel = at.xz.add(U.off).toVar(), r = max(abs(rel.x), abs(rel.y)).toVar(), k = smoothstep(.55, .8, r.div(max(at.y, 1))).toVar(), w = rel.add(U.eye.xz).toVar();
      const y = high(w, r).toVar(), far = length(rel).toVar();
      If(k.greaterThan(0), () => { y.assign(mix(y, high(w.sub(melt), r).add(high(w.add(melt), r)).mul(.5), k)); });      // (only the outer part of a ring melts: the rest is read once)
      y.assign(mix(y, float(-60), step(at.y, 0)));
      return vec3(rel.x.mul(min(U.rim.div(far), 1)), y, rel.y.mul(min(U.rim.div(far), 1)));
    });
    // What changes over kilometres, for each corner: how many worms (x), how light the rock is (y), what is left of the Heart's light (z).
    const region = p => vec3(
      sin(p.x.mul(.0031).add(sin(p.y.mul(.0023)).mul(1.7))).mul(sin(p.y.mul(.0043).add(sin(p.x.mul(.0019).add(1)).mul(2)))).mul(.42).add(.86),
      sin(p.x.mul(.0052).add(2)).mul(sin(p.y.mul(.0067).add(sin(p.x.mul(.0037))))).mul(.18).add(1),
      float(1).div(dot(p, p).div(34000).add(1)));

    // How the vault itself slopes there, east and south (it comes down to the Climb).
    const lean = Fn(([p]) => {
      const v = vec2(0).toVar(), off = maps.edge(p.sub(vec2(P.MIN.x, P.MIN.z)).div(P.MAX.x - P.MIN.x)).level(0).r;
      If(off.lessThan(SPRING + 20), () => { v.assign(vec2(base(p.add(vec2(6, 0))).sub(base(p.sub(vec2(6, 0)))), base(p.add(vec2(0, 6))).sub(base(p.sub(vec2(0, 6))))).div(12).clamp(-3, 3)); });      // (farther in it is level)
      return v;
    });

    // The haze toward a direction: at the horizon the fog's own colour, a few degrees above it a band of light, dark above that.
    const haze = d => {
      const e = d.y.max(0), k = e.sub(.075).div(.085), round = sin(d.x.mul(2.1).add(d.z.mul(3.3)).add(1)).mul(.14).add(1);
      const c = U.fog.mul(bell(k).mul(1.1).add(1).sub(smoothstep(.12, .75, e).mul(.42)).mul(round));
      // the Heart low in it, and the morning
      const h = max(dot(d, U.toHeart.xyz), 0), m = max(dot(d, U.toTear.xyz), 0);
      const h2 = h.mul(h), h4 = h2.mul(h2), all = c.add(vec3(.085, .0065, .0045).mul(h4.mul(h4).mul(h4).mul(h2)).mul(U.toHeart.w)).toVar();
      If(U.toTear.w.greaterThan(0), () => { all.addAssign(vec3(.62, .70, .68).mul(pow(m, 9).mul(.10).add(pow(m, 60).mul(.32))).mul(U.toTear.w)); });
      return all;
    };
    const thick = t => max(float(1).sub(exp(pow(t.div(U.deep), 1.25).negate())), smoothstep(.66, .97, t.div(U.rim)));

    // Glow-worms on the rock round p (in the world, x and z; it slopes by `slope`), seen along d from t metres: round dots of about a pixel. They
    // sit on a grid whose cells keep a certain size on the screen: each scale melts into the next, coarser one. Every cell
    // has one worm or none.
    const worms = (p, slope, d, t, thickly, salt, cell, turn) => {
      const c = Math.cos(turn), s = Math.sin(turn), q = vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).toVar(), dot1 = t.mul(U.pixel).toVar(), size = max(TSL.log2(dot1.div(max(d.y, .05)).mul(6.6 / cell)), 0).toVar(), at = floor(fine ? size : size.add(.5)).toVar(), k = smoothstep(.1, .9, size.sub(at)).toVar();      // (phones draw one scale at a time)
      const one = j => {
        const wide = TSL.exp2(at.add(j)).mul(cell).toVar(), v = q.div(wide).toVar(), i = floor(v).toVar(), id = uint(int(i.x).add(16384)).add(uint(int(i.y).add(16384)).mul(uint(32768))).add(uint(at.add(j)).mul(uint(7919))).add(uint(salt)).toVar();
        const a = hash(id).toVar(), b = hash(id.add(uint(1299709))).toVar(), m = fract(a.mul(57.31)).toVar();
        const o = vec2(a, b).mul(.62).add(.19).sub(fract(v)).mul(wide).toVar(), x = o.x.mul(c).add(o.y.mul(s)), z = o.y.mul(c).sub(o.x.mul(s));
        const e = vec3(x, slope.x.mul(x).add(slope.y.mul(z)), z).toVar(), off = length(e.sub(d.mul(dot(e, d)))).div(max(dot1, .11)).toVar();
        const here = smoothstep(0, .06, thickly.sub(fract(b.mul(91.7)))), mag = pow(m, 7).mul(3.1).add(pow(m, 2).mul(.42)).add(.13);
        const live = sin(U.time.mul(m.mul(1.4).add(.5)).add(a.mul(50))).mul(.2).add(.8);
        const light = exp(off.mul(off).mul(-1.15)).add(exp(off.mul(-1.05)).mul(.075)).mul(here).mul(mag).mul(live);
        return mix(vec3(.05, .92, .62), vec3(.08, .76, 1), b).mul(light);
      };
      return fine ? one(0).mul(float(1).sub(k)).add(one(1).mul(k)) : one(0);
    };

    // The tear: metres from a place to its edge (less than nothing: within). It runs in jerks, and an arm of it goes east.
    const tri = v => abs(fract(v).sub(.5)).mul(4).sub(1);
    const tear = p => {
      const z = p.y, s = z.sub(TEAR.from).div(TEAR.long).toVar(), mid = tri(z.div(83).add(.2)).mul(9).add(tri(z.div(31.7).add(.3)).mul(4)).add(tri(z.div(11.3)).mul(1.7)), shut = U.crack.mul(1.25);
      const wide = pow(float(1).sub(s).clamp(0, 1), .7).mul(13).mul(tri(z.div(23).add(.1)).mul(.3).add(1)).mul(U.crack), a = abs(p.x.sub(TEAR.x).sub(mid)).sub(wide).add(max(s.sub(shut), 0).mul(TEAR.long));
      const u = p.x.sub(TEAR.x).sub(4), v = u.div(128), b = abs(z.sub(TEAR.from + 96).add(u.mul(.62)).sub(tri(u.div(37)).mul(5)).sub(tri(u.div(11.9)).mul(1.8))).mul(.85).sub(pow(float(1).sub(v).clamp(0, 1), .8).mul(4.6).mul(U.crack)).add(max(v.sub(shut), 0).mul(128)).add(max(u.negate(), 0));
      return min(a, b);
    };

    // The rock itself: rel, from the eye (y too); far: region() of the place, bend: lean() there.
    const paint = Fn(([rel, far, bend]) => {
      const t = length(rel).toVar(), d = rel.div(t).toVar(), p = rel.xz.add(U.eye.xz).toVar(), at = where(p).toVar();
      const light = maps.rock(at.xy).r.toVar(), form = maps.form(at.xy).toVar(); light.mulAssign(light);
      const nx = form.b.mul(2.008).sub(1.004).mul(at.z), nz = form.a.mul(2.008).sub(1.004), slope = vec2(nx, nz).div(sqrt(max(float(1).sub(nx.mul(nx)).sub(nz.mul(nz)), .06))).add(bend).toVar(), n = normalize(vec3(slope.x, -1, slope.y)).toVar();
      const alive = float(1).sub(U.dead.mul(.5)).toVar(), thickly = form.g.mul(far.x).mul(alive).toVar(), w = thick(t).toVar(), pale = smoothstep(.02, .42, light).toVar();
      // cold light: bluer in the depths than on what is bone or thick with worms
      const c = vec3(.027, .105, .13).mul(float(1).sub(pale)).add(vec3(.15, .385, .35)).mul(light).mul(far.y).mul(U.dead.mul(-.3).add(1)).mul(float(1).sub(far.z.mul(U.heart).mul(.6).min(.6))).toVar();
      c.addAssign(vec3(.018, .19, .165).mul(thickly).mul(thickly.mul(.85).add(.15)));                               // worms too small to tell apart
      const facing = dot(n, d).toVar(), r = d.sub(n.mul(facing.mul(2))), wet = pow(float(1).sub(abs(facing)).clamp(0, 1), 3).mul(exp(abs(r.y).mul(-5))).mul(float(1).sub(pale.mul(.6)));
      c.addAssign(U.fog.mul(wet).mul(2.2));                                                                    // wet: the horizon's glow lies on it
      // the Heart, from below
      const to = vec3(p.x.negate(), rel.y.add(U.eye.y).sub(30).negate(), p.y.negate()), lam = max(dot(n, normalize(to)), 0).mul(.85).add(.15);
      c.addAssign(vec3(.92, .058, .036).mul(U.heart).mul(far.z).mul(lam).mul(light.min(.3).add(.045)));
      // the glow of the worms themselves
      const breath = sin(p.x.mul(.013).add(p.y.mul(.009)).sub(U.time.mul(.31))).mul(.16).add(.94);
      // (none are counted where the haze has swallowed them; the second swarm, between the first, only as near as an eye can part the two)
      const dots = vec3(0).toVar(), clear = w.lessThan(.94).and(thickly.greaterThan(.02));
      If(clear, () => { dots.assign(worms(p, slope, d, t, thickly.mul(.9).add(.01), 11, 2.3, .35)); });
      if (fine) If(clear.and(t.lessThan(330)), () => { dots.addAssign(worms(p, slope, d, t, thickly.mul(.62), 40961, 3.7, 1.21).mul(1.25).mul(smoothstep(240, 330, t).oneMinus())); });
      c.addAssign(dots.mul(breath).mul(U.spark));
      c.assign(mix(c, haze(d), w));
      If(U.crack.greaterThan(.001).and(p.y.lessThan(-240)).and(abs(p.x).lessThan(420)), () => {
        // (its edge breaks along the rock's own grain)
        const e = tear(p).add(sqrt(light).sub(.38).mul(7)).toVar(), o = e.max(0), near = float(1).sub(w.mul(.7)), day = float(1).sub(smoothstep(-.9, .3, e)).mul(smoothstep(0, .1, U.crack)).mul(smoothstep(TEAR.from - 60, TEAR.from - 20, p.y));
        c.addAssign(vec3(.92, 1, .97).mul(exp(o.mul(-.13)).mul(.5).add(exp(o.mul(-.028)).mul(.26))).mul(light.mul(2.4).add(.03)).mul(U.crack).mul(near));
        c.assign(mix(c, vec3(3.6, 4.2, 4.3).mul(sin(p.y.mul(.11).add(p.x.mul(.19))).mul(.16).add(1)), day.mul(float(1).sub(w.mul(.5)))));
      });
      return vec4(c, 1);
    });

    // What standing water shows of it: from a place in the world along a direction (of length 1) that goes up.
    const mirror = Fn(([from, toward]) => {
      const up = max(toward.y, .06).toVar(), t = float(TOP).sub(from.y).div(up).toVar(), p = from.xz.add(toward.xz.mul(t)).toVar(), at = where(p), a = maps.rock(at.xy).r, g = maps.form(at.xy).g.mul(U.dead.mul(-.5).add(1)).toVar();
      const c = vec3(.10, .29, .28).mul(a.mul(a)).add(vec3(.018, .19, .165).mul(g.mul(g))).add(worms(p, vec2(0, 0), toward, t, g.mul(.9), 11, 2.3, .35).mul(U.spark)); return mix(c, haze(vec3(toward.x, up, toward.z)), thick(t));
    });
    return { where, base, high, corner, region, lean, haze, thick, paint, mirror };
  }
  P.vaultParts = { LIGHT, net, nodes, level, SIZE, REACH };

  /* ---------------------------------------------------------------- in the page */
  const TIERS = { high: { half: 28, threads: 3000, rock: 2048, form: 1024, sharp: 4 }, medium: { half: 24, threads: 2000, rock: 2048, form: 1024, sharp: 4 }, low: { half: 18, threads: 1100, rock: 1024, form: 512, sharp: 2 } };
  const AROUND = 1100;                               // the threads stand in a square of so many metres that goes with the eye
  P.vault = function vault(env) {
    const { THREE, TSL, renderer, scene, camera } = env, { uniform, vec2, vec3, vec4, float, attribute, varying, texture, mix, smoothstep, exp, fract, sin, abs, max, length, step, positionGeometry } = TSL;
    let quality = TIERS[env.quality] ? env.quality : 'high', tier = TIERS[quality];
    const group = new THREE.Group(); group.name = 'vault'; scene.add(group);
    const U = {
      eye: uniform(new THREE.Vector3()), off: uniform(new THREE.Vector2()), rim: uniform(2340), coarse: uniform(0), pixel: uniform(.0014), deep: uniform(760), time: uniform(0), spark: uniform(3.2),
      crack: uniform(0), red: uniform(1), dead: uniform(0), beat: uniform(0), heart: uniform(0), toHeart: uniform(new THREE.Vector4(0, 0, 1, 0)), toTear: uniform(new THREE.Vector4(0, 0, -1, 0)), fog: TSL.reference('color', 'color', scene.fog), view: uniform(new THREE.Vector2(1, 1)), wrap: uniform(new THREE.Vector2())
    };

    /* ---------- the pictures ---------- */
    const blank = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
    const setUp = t => { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = tier.sharp; t.needsUpdate = true; return t; };
    const EDGE = 256, metres = new Uint16Array(EDGE * EDGE), span = P.MAX.x - P.MIN.x;
    for (let j = 0; j < EDGE; j++) for (let i = 0; i < EDGE; i++) metres[j * EDGE + i] = THREE.DataUtils.toHalfFloat(Math.max(-150, Math.min(600, P.edge(P.MIN.x + (i + .5) / EDGE * span, P.MIN.z + (j + .5) / EDGE * span))));
    const edge = new THREE.DataTexture(metres, EDGE, EDGE, THREE.RedFormat, THREE.HalfFloatType); edge.magFilter = edge.minFilter = THREE.LinearFilter; edge.needsUpdate = true;
    const rockN = texture(blank(60, 60, 60, 255)), formN = texture(blank(83, 0, 128, 128));       // (until the pictures are there: level rock without worms)
    const N = Object.fromEntries([true, false].map(fine => [fine, nodes(TSL, U, { rock: uv => rockN.sample(uv), form: uv => formN.sample(uv), edge: uv => texture(edge, uv) }, { fine })])), bits = N.true;
    async function bitmap(name) {
      const url = stamped(new URL('../textures/abyss/vault/' + name + '.webp', SCRIPT || location.href).href), r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    }
    // The four grey pictures of the form become the four channels of one texture.
    async function form(n) {
      const picture = await bitmap('form-' + n), c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(n, n * 4) : Object.assign(document.createElement('canvas'), { width: n, height: n * 4 }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(picture, 0, 0); picture.close();
      const a = x.getImageData(0, 0, n, n * 4).data, data = new Uint8Array(n * n * 4); for (let k = 0; k < 4; k++) for (let i = 0, q = k * n * n * 4; i < n * n; i++, q += 4) data[i * 4 + k] = a[q];
      return setUp(new THREE.DataTexture(data, n, n));
    }
    const rock = async n => { const t = new THREE.Texture(await bitmap('rock-' + n)); t.format = THREE.RedFormat; return setUp(t); };
    const kept = new Map(), once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
    async function pictures() {
      const t = tier;
      try { const [a, b] = await Promise.all([once('rock' + t.rock, () => rock(t.rock)), once('form' + t.form, () => form(t.form))]); if (t !== tier) return; a.anisotropy = b.anisotropy = t.sharp; rockN.value = a; formN.value = b; }
      catch (e) { console.warn('[The Hollow] the vault is bare:', e.message); }
    }

    /* ---------- the rock ---------- */
    const mats = {}, mesh = new THREE.Mesh(); mesh.name = 'vault'; mesh.frustumCulled = false; mesh.renderOrder = 900;
    for (const fine of [true, false]) {
      const m = mats[fine] = new THREE.MeshBasicNodeMaterial({ fog: false }), at = N[fine].corner(positionGeometry, attribute('melt', 'vec2')); m.name = 'vault-' + (fine ? 'fine' : 'low');
      m.positionNode = at; const seen = varying(at, 'vRock'), rel = seen.sub(vec3(0, U.eye.y, 0));
      m.colorNode = N[fine].paint(rel, varying(N[fine].region(at.xz.add(U.eye.xz)), 'vRegion'), varying(N[fine].lean(at.xz.add(U.eye.xz)), 'vLean'));
    }
    let lattice = null;
    function hang() {
      const n = lattice = net(tier.half), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(n.position, 3)); g.setAttribute('melt', new THREE.BufferAttribute(n.melt, 2)); g.setIndex(new THREE.BufferAttribute(n.index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      if (mesh.geometry) mesh.geometry.dispose(); mesh.geometry = g; mesh.material = mats[quality !== 'low']; U.coarse.value = Math.log2(REACH / tier.half / 2 / (SIZE / tier.form)) + .55;
    }
    group.add(mesh);

    /* ---------- the threads ---------- */
    // The brightest worms near by, each with its snare: a line of beads that hangs under it. seat: where in the square it
    // sits, and two numbers of its own; the last of them have let go and fall.
    const threads = (() => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const n = TIERS.high.threads, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = P.hash(i, 5, 71) * AROUND; a[i * 4 + 1] = P.hash(i, 6, 71) * AROUND; a[i * 4 + 2] = P.hash(i, 7, 71); a[i * 4 + 3] = P.hash(i, 8, 71); } g.setAttribute('seat', new THREE.InstancedBufferAttribute(a, 4));
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); m.name = 'vault-threads';
      const seat = attribute('seat', 'vec4'), q = positionGeometry, raw = seat.xy.sub(U.wrap), rel = raw.sub(TSL.round(raw.div(AROUND)).mul(AROUND)), p = rel.add(U.eye.xz), r = length(rel);
      const thickly = formN.sample(bits.where(p).xy).level(1).g.mul(bits.region(p).x).mul(U.dead.mul(-.5).add(1)), falls = step(.988, seat.w), cycle = seat.z.mul(17).add(14), clock = fract(U.time.div(cycle).add(seat.z.mul(7))).mul(cycle), gone = clock.mul(clock).mul(3.4).mul(falls);
      const shown = mix(step(seat.z, thickly.mul(1.15)), step(clock, 5.2).mul(float(1).sub(smoothstep(2.2, 5.2, clock))), falls).mul(float(1).sub(smoothstep(AROUND * .36, AROUND * .48, r))).mul(step(FOOT + 6, bits.base(p)));
      const top = bits.high(p, max(abs(rel.x), abs(rel.y))).sub(.4).sub(gone), long = mix(seat.w.mul(seat.w).mul(12).add(2.4), clock.mul(-1.1).sub(.5), falls);
      const A = TSL.cameraProjectionMatrix.mul(TSL.modelViewMatrix.mul(vec4(rel.x, top, rel.y, 1))), B = TSL.cameraProjectionMatrix.mul(TSL.modelViewMatrix.mul(vec4(rel.x, top.sub(long), rel.y, 1)));
      const a0 = A.xy.div(max(A.w, .01)).mul(U.view), b0 = B.xy.div(max(B.w, .01)).mul(U.view), line = b0.sub(a0), size = length(line), dir = line.add(vec2(0, 1e-4)).div(size.add(1e-4)), HALF = 7;      // (in pixels from the middle of the screen)
      const along = mix(float(-HALF), size.add(HALF), q.y), on = a0.add(dir.mul(along)).add(vec2(dir.y.negate(), dir.x).mul(q.x.mul(HALF))), ok = step(1, A.w).mul(step(1, B.w)).mul(step(.001, shown));
      m.vertexNode = mix(vec4(2, 2, 2, 1), vec4(on.div(U.view).mul(A.w), A.z, A.w), ok);
      const vAt = varying(vec2(q.x.mul(HALF), along), 'vAt'), vLine = varying(vec4(size, shown.mul(float(1).sub(bits.thick(length(vec3(rel.x, top.sub(U.eye.y), rel.y))))), seat.w, falls), 'vLine');
      m.colorNode = TSL.Fn(() => {
        const o = vAt.toVar(), rr = o.dot(o).toVar(), k = o.y.div(vLine.x.max(1)).clamp(0, 1), in1 = step(0, o.y).mul(step(o.y, vLine.x)), twinkle = sin(U.time.mul(vLine.z.mul(2).add(.8)).add(vLine.z.mul(90))).mul(.22).add(.85);
        const head = exp(rr.mul(-.42)).mul(1.5).add(exp(length(o).mul(-.75)).mul(.22)), beads = sin(o.y.mul(1.5)).mul(.35).add(.65), silk = exp(o.x.mul(o.x).mul(-1.5)).mul(in1).mul(float(1).sub(k)).mul(float(1).sub(k)).mul(beads).mul(mix(float(.085), float(.5), vLine.w));
        return vec4(mix(vec3(.06, .94, .66), vec3(.09, .78, 1), vLine.z).mul(head.mul(twinkle).add(silk)).mul(vLine.y).mul(U.spark), 1);
      })();
      const o = new THREE.Mesh(g, m); o.name = 'vault-threads'; o.frustumCulled = false; o.renderOrder = 901; group.add(o); return o;
    })();
    hang(); threads.geometry.instanceCount = tier.threads;
    let clock = 0; const size = new THREE.Vector2(), given = {};
    const wrapped = v => ((v % AROUND) + AROUND) % AROUND;
    return {
      group, crack: U.crack, red: U.red, dead: U.dead, beat: U.beat, mirror: bits.mirror, dir: DIR,
      get stats() { return { draws: 2, triangles: lattice.index.length / 3, threads: threads.geometry.instanceCount }; },
      load: pictures,
      free() { group.removeFromParent(); mesh.geometry.dispose(); threads.geometry.dispose(); threads.material.dispose(); edge.dispose(); for (const k in mats) mats[k].dispose(); for (const p of kept.values()) p.then(t => t.dispose(), () => {}); kept.clear(); },
      setQuality(q) { if (q === quality || !TIERS[q]) return; quality = q; tier = TIERS[q]; hang(); threads.geometry.instanceCount = tier.threads; pictures(); },
      recipe(night, state) { given.crack = U.crack.value; given.dead = U.dead.value; return recipe(night, state || given, quality); },
      update(eye, dt, night, state) {
        clock += dt; U.time.value = clock % 7200;
        if (state) for (const k of ['crack', 'red', 'dead']) if (state[k] !== undefined) U[k].value = state[k];
        // how the Heart beats: as one is told, as core.js says, or a slow double stroke
        const t = clock % 1.35; U.beat.value = clamp01(state && state.beat !== undefined ? state.beat : env.heart ? env.heart.beat : Math.exp(-(((t - .16) / .09) ** 2)) + .6 * Math.exp(-(((t - .47) / .12) ** 2)));
        const s = lattice.step, live = U.red.value * (1 - U.dead.value) * (.42 + .58 * U.beat.value), hx = P.HEART.x - eye.x, hz = P.HEART.z - eye.z, hd = Math.hypot(hx, hz) || 1, tx = TEAR.x - eye.x, tz = TEAR.from + 60 - eye.z, ty = 130 - eye.y, td = Math.hypot(tx, ty, tz) || 1;
        U.eye.value.copy(eye); U.off.value.set(Math.round(eye.x / s) * s - eye.x, Math.round(eye.z / s) * s - eye.z); mesh.position.set(eye.x, 0, eye.z); threads.position.copy(mesh.position); U.wrap.value.set(wrapped(eye.x), wrapped(eye.z));
        U.heart.value = live; U.toHeart.value.set(hx / hd * .995, .1, hz / hd * .995, live * Math.exp(-hd / 520)); U.toTear.value.set(tx / td, ty / td, tz / td, U.crack.value * Math.exp(-td / 1500));
        U.rim.value = camera.far * .9; if (env.plain && env.plain.thin) env.plain.thin.value = THIN;
        // (a point is a pixel, but never smaller than one of a screen 1200 high)
        renderer.getDrawingBufferSize(size); const k = Math.min(1, 1200 / Math.max(1, size.y)); U.view.value.set(Math.max(1, size.x) / 2 * k, Math.max(1, size.y) / 2 * k); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y) / k;
      }
    };
  };
  P.recipe = recipe; P.vaultFiles = q => ['rock-' + (TIERS[q] || TIERS.high).rock, 'form-' + (TIERS[q] || TIERS.high).form];
  return P;
});
