// The Hollow: the Heart and the four arteries, and the beat that goes out from them over the whole country.
//
// The Heart (scripts/abyss/core.mjs makes its shape and its skin) hangs over (0, 0) and beats: the squeeze runs from its tip
// upward and wrings it a little, twice a beat, the great vessels swell after it, and the light inside shows through where its
// wall is thin. Every beat runs on along the arteries as a swelling and a light, 1.6 seconds from the Heart to a belfry.
// All of it is worked out in the vertex and pixel shaders from a few numbers, so a frame costs the CPU next to nothing, and
// no state it can come into (sides gone grey, dead arteries, the Heart torn open) needs another material or light.
//
//   P.heart(env) -> { group, load(), update(eye, dt, night), free(), stats,
//     rate           beats a minute, 45 .. 140; may be set at any time, the beat never jumps
//     alive          [ash, chains, drowned, whispers]: 1 beats .. 0 dead; on the way down it goes dark from the belfry inward
//     wound          0 .. 4: how many sides of the Heart have gone grey (when left alone, as many as arteries have died)
//     burst          0 .. 1: it swells and tears open from below, its light flares and dies, it hangs like a torn sail
//     beat           now: 0 between two strokes .. 1 at the stroke; for the camera, the sound, the screen
//     beatAt(x, z)   the same as it arrives at a place
//     onBeat         set it to fn(stroke): 0 the first and heavy one, 1 the second }
//   P.live(TSL) -> place in the world (a node) -> node: how bright what lives with the Heart is there: .35 at rest, about
//     1.6 at the stroke, 0 where its artery is dead. stream.js gives it to the lamps and parts that are `live`.
//
// The arteries are solid where they lie in the ground and free to pass where they rise in arches. Red light is made here and
// nowhere else: lamps along the arteries (groups 'artery0' .. 'artery3') and round the Heart ('heart').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const { ARTERIES, HEART } = P, RED = [1, .05, .03];

  /* ================================================================ what stops one, and the red light */
  // The solids have no shape of their own (what one sees is the artery itself): parts too small ever to be drawn. The lying
  // ones begin 1.25 m up: that stops whoever walks, and casts no shadow (light.js), so the lamps within the artery shine out
  // to both sides of it as they should.
  const unseen = (name, solid) => P.part(name, { size: [.02, .02, .02], far: .01, shadow: false, keep: .1, solid });
  unseen('artery_low', { hx: 1, hz: .82, h: .8 });
  unseen('artery_over', { hx: 1, hz: .82, h: 1.95 });            // an arch overhead: stops a bullet, not a survivor
  unseen('artery_leg', { r: 1, h: 5 });
  const CLEAR = 2.75, FOOT = 1.25;                               // where its underside is higher than CLEAR one walks and drives beneath it
  P.fixed(f => {
    for (const A of ARTERIES) {
      for (let s = A.from - 3.4; s < A.to;) {
        const q = A.at(Math.max(s, A.from)), n = A.at(Math.max(s, A.from) + .5), yaw = Math.atan2(n.x - q.x, n.z - q.z), back = Math.min(0, s - A.from), under = q.y - q.r, r = q.r * 1.08;
        f.add(under > CLEAR ? 'artery_over' : 'artery_low', q.x + Math.sin(yaw) * back, q.z + Math.cos(yaw) * back, yaw, r, Math.max(FOOT, under)); s += r * 1.3;
      }
      // the legs under both ends of every arch
      for (const a of A.arches) for (const e of [-1, 1]) for (const side of [-1, 1]) { const q = A.at(a + e * 8.6), n = A.at(a + e * 8.6 + .5), l = Math.hypot(n.x - q.x, n.z - q.z); f.add('artery_leg', q.x + (n.z - q.z) / l * 3.5 * side, q.z - (n.x - q.x) / l * 3.5 * side, 0, .85); }
    }
  });
  for (const A of ARTERIES) {
    const o = A.at(A.from);
    P.landmark({ id: 'artery' + A.index, quiet: true, x: o.x, z: o.z, r: 1, build(b) { for (let s = A.from + 1; s < A.to; s += 13) { const q = A.at(s); b.lamp(q.x - o.x, Math.min(q.y + 1.9, 6.5), q.z - o.z, RED, 5, { reach: 18, power: 2.8, group: 'artery' + A.index, live: true }); } } });
  }
  P.landmark({ id: 'heart', quiet: true, x: HEART.x, z: HEART.z, r: 6, build(b) { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + .3; b.lamp(Math.sin(a) * 14, 9, Math.cos(a) * 14, RED, .01, { reach: 42, power: 7.5, group: 'heart', live: true }); } } });

  /* ================================================================ the beat */
  const SPEED = 285 / 1.6, NEAR = 14, REACH = 330;   // metres a second the beat travels; where it leaves the Heart; farther than any artery is long
  const DUB = .3;                                    // when the second stroke comes, in shares of a beat
  // The light and the thud of it at a moment x (0..1) of a beat.
  const thud = x => ease(0, .05, x) * Math.exp(-x * 8) * 1.42 + ease(0, .045, x - DUB) * Math.exp(-Math.max(0, x - DUB) * 10) * .85;
  // What every shader reads: beat: x the moment (0..1), y shares of a beat that pass on the way over a metre, z how much the
  // Heart still gives of light, w of movement. alive: the four arteries.
  let U = null;
  const numbers = TSL => U || (U = { beat: TSL.uniform('vec4'), alive: TSL.uniform('vec4') }, U.beat.value.set(0, .004, 1, 1), U.alive.value.set(1, 1, 1, 1), U);
  // The same as thud(), for the graphics card.
  const thudNode = (T, x) => { const y = x.sub(DUB); return T.smoothstep(0, .05, x).mul(T.exp(x.mul(-8))).mul(1.42).add(T.smoothstep(0, .045, y).mul(T.exp(y.max(0).mul(-10))).mul(.85)); };
  // Is an artery (on: how much of it lives) still lit `s` metres along? It dies from its far end.
  const reached = (T, on, s) => T.float(1).sub(T.smoothstep(on.mul(REACH).sub(18), on.mul(REACH), s));
  P.live = TSL => {
    const { beat, alive } = numbers(TSL), { mix, step, length, smoothstep, fract } = TSL;
    return p => {
      const d = length(p.xz), x = fract(beat.x.sub(d.sub(NEAR).max(0).mul(beat.y)).add(64)), e = step(0, p.x), s = step(0, p.z);
      // (each belfry has a quarter of the country to itself)
      const on = mix(mix(alive.x, alive.y, e), mix(alive.w, alive.z, e), s), mine = reached(TSL, on, d), far = smoothstep(REACH, REACH + 60, d);
      // (a lamp's light is baked a metre up and fades above it; the Heart hangs as high as a church: round it all that rises is lit to the top)
      const tall = smoothstep(1.5, 15, p.y).mul(smoothstep(44, 58, d).oneMinus()).mul(7).add(1);
      return thudNode(TSL, x).mul(1.3).add(.35).mul(beat.z).mul(mix(1, mix(mine, 1, far), smoothstep(26, 44, d))).mul(tall);
    };
  };

  /* ================================================================ the Heart */
  // Its flaps, as core.mjs cut them: the angle at which each one's middle looks out, and how high its hinge is.
  const TEARS = [.17, 1.45, 2.62, 3.75, 4.86], HINGES = [34, 37, 34.5, 36, 33];
  const FLAPS = TEARS.map((a, i) => { const b = i < 4 ? TEARS[i + 1] : TEARS[0] + Math.PI * 2, m = (a + b) / 2, h = Math.min(HINGES[i], HINGES[(i + 1) % 5]); return { x: Math.sin(m), z: Math.cos(m), cx: 3 + Math.sin(m) * 9.6, cz: .6 + Math.cos(m) * 9, y: h }; });
  // How far each opens: at its height (radians at the tip), and as it hangs in the end; when it begins, and how it curls.
  const OPEN = [[1.5, .5, .1, .5], [1.2, .34, .16, -.3], [1.62, .62, .08, .6], [1.05, .26, .2, .2], [1.4, .46, .13, -.45]];
  const SIDES = P.BELFRIES.map(b => { const l = Math.hypot(b.x, b.z); return [b.x / l, b.z / l]; });
  const TIERS = { high: ['heart.glb', '', 2048, 1024, true], medium: ['heart.glb', '', 1024, 1024, true], low: ['heart_lo.glb', 'lo-', 1024, 512, false] };   // its shapes; its skin and how fine; the arteries' wall; whether fine grain is laid over it

  function heart(env) {
    const { THREE, TSL, scene } = env, T = TSL, { attribute, uniform, uniformArray, uv, vec2, vec3, vec4, float, int, mix, smoothstep, fract, sin, cos, exp, abs, dot, length, normalize, texture, varying, positionGeometry, normalGeometry } = TSL;
    const quality = TIERS[env.quality] ? env.quality : 'high', [FILE, OWN, SKIN, WALL, GRAIN] = TIERS[quality], { beat, alive } = numbers(TSL);
    const group = new THREE.Group(); group.name = 'heart'; scene.add(group);
    const V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
    const more = uniform(V4()), grey = uniform(V4()), tear = uniform(V4());                    // more: seconds, how the squeeze is felt by the atria, a kick, how strong the light is; tear: burst, its flare, black blood, how far that has run
    const flaps = Array.from({ length: 6 }, () => V4()), hinges = Array.from({ length: 6 }, (_, i) => FLAPS[i] ? V4(FLAPS[i].cx, FLAPS[i].y, FLAPS[i].cz) : V4()), lands = ARTERIES.map(A => { const q = A.at(A.from); return V4(q.x, q.y, q.z); });
    for (let i = 0; i < 5; i++) { flaps[i].z = FLAPS[i].x; flaps[i].w = FLAPS[i].z; }
    const uFlap = uniformArray(flaps, 'vec4'), uHinge = uniformArray(hinges, 'vec4'), uLand = uniformArray(lands, 'vec4');   // (flap: angle, curl, the way it looks)
    const highp = TSL.highpModelViewMatrix || TSL.modelViewMatrix, precise = m => { m.setupPositionView = () => highp.mul(TSL.positionLocal).xyz; return m; };
    const fogColor = TSL.reference('color', 'color', scene.fog), fogDensity = TSL.reference('density', 'float', scene.fog), THIN = env.plain && env.plain.thin || uniform(.34);
    const seen = d => { const k = d.mul(fogDensity).mul(THIN); return exp(k.mul(k).negate()); }, not = v => float(1).sub(v);
    // The towers' thin fog, and high up the dark, into which the great vessels and the chains go. `glow`: what shines comes farther.
    // (its light is held to what still reads as red: the brighter it is the more it is held, by a curve that keeps every vessel, or the film would turn it orange, yellow, then white. Flames may: `fire`)
    const held = (c, fire) => { const k = c.r.sub(.55).max(0).toVar(), to = TSL.min(c.r, TSL.log2(k.add(1)).mul(.36).add(.55)); return mix(c.mul(to.div(c.r.max(.001))).mul(vec3(1, smoothstep(0, 1.6, k).mul(-.45).add(1), 1)), c, fire); };
    const air = (m, high, fire = float(0)) => { m.setupFog = (builder, out) => { TSL.output.assign(vec4(held(out.rgb, fire), out.a)); const c = TSL.output, clear = seen(length(TSL.positionView)).mul(high); return vec4(mix(fogColor, c.rgb, clear.max(.035)), c.a); }; return m; };

    /* ---------- how it moves ---------- */
    // The squeeze at a moment of the beat: quickly drawn in, held, let go; a small second jerk as the valves fall shut.
    const squeeze = x => smoothstep(0, .09, x).mul(not(smoothstep(.17, .42, x))).add(smoothstep(.29, .33, x).mul(not(smoothstep(.35, .5, x))).mul(.3));
    const moment = lag => fract(beat.x.sub(lag).add(4));
    const side = p => { const d = normalize(p.xz.sub(vec2(1, 0)).add(.001)), k = i => smoothstep(.3, .82, dot(d, vec2(SIDES[i][0], SIDES[i][1]))); return k(0).mul(grey.x).add(k(1).mul(grey.y)).add(k(2).mul(grey.z)).add(k(3).mul(grey.w)).min(1); };
    // p: a place on it at rest; atr: how much it belongs to an atrium. Where the beat takes it.
    function beaten(p, atr) {
      const up = p.y.sub(10).div(34).clamp(0, 1), low = not(smoothstep(34, 47, p.y)), c = squeeze(moment(up.mul(.09))).mul(beat.w).mul(not(side(p).mul(.55))).mul(low), t = p.y.sub(10).div(27).clamp(0, 1);
      const ax = vec2(mix(float(5.4), float(3), t), mix(float(-.2), float(.6), t)), r = p.xz.sub(ax).mul(not(c.mul(.095))), a = c.mul(not(up)).mul(.11), cs = cos(a), sn = sin(a);
      const x = ax.x.add(r.x.mul(cs)).add(r.y.mul(sn)), z = ax.y.add(r.y.mul(cs)).sub(r.x.mul(sn)), y = p.y.add(c.mul(not(up)).mul(1.7)).sub(not(smoothstep(46, 82, p.y)).mul(more.z));
      const mid = vec3(mix(float(-12), float(5), smoothstep(-6, 2, p.x)), 44, -3), hang = not(smoothstep(30, 90, p.y));
      const swayX = sin(more.x.mul(.43)).mul(.34).mul(hang), swayZ = sin(more.x.mul(.31).add(1)).mul(.26).mul(hang);
      return vec3(x, y, z).add(mid.sub(p).mul(atr).mul(more.y)).add(vec3(swayX, 0, swayZ));
    }
    // Turns v as a flap does: `out` the way it looks, a the angle.
    const folded = (v, out, a) => { const o = dot(v.xz, out), c = cos(a), s = sin(a), n = o.mul(c).sub(v.y.mul(s)); return vec3(v.x.add(out.x.mul(n.sub(o))), v.y.mul(c).add(o.mul(s)), v.z.add(out.y.mul(n.sub(o)))); };

    /* ---------- what it is made of ---------- */
    const DEEP = vec3(.55, .006, .004), HOT = vec3(1, .05, .012);
    const lit = (thin, l) => mix(DEEP, HOT, thin.mul(l).mul(1.15).clamp(0, 1));                  // the light's colour through a wall so thin
    const ashen = c => { const l = dot(c, vec3(.45, .35, .2)); return vec3(l.mul(.95), l, l.mul(1.02)).mul(.92).add(.012); };
    function flesh(maps) {
      const m = precise(new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide })); m.name = 'heart';
      const A = attribute('_a', 'vec4'), B = attribute('_b', 'vec4'), p = positionGeometry, n = normalGeometry, blood = smoothstep(.4, .45, B.z).mul(not(smoothstep(.55, .6, B.z))), fire = smoothstep(.9, .95, B.z), flap = int(A.x.mul(8).add(.5));
      const F = uFlap.element(flap), Hn = uHinge.element(flap), u = A.y, turn = u.mul(F.x).add(u.mul(u).mul(F.y));
      // a great vessel swells after the stroke; the one of a dead side falls in
      const S = B.w.mul(5).add(.5), of = i => T.step(i, S).mul(T.step(S, i + 1)), empty = of(1).mul(grey.x).add(of(2).mul(grey.y)).add(of(3).mul(grey.z)).add(of(4).mul(grey.w));
      const vessel = A.z.mul(6), wave = squeeze(moment(p.y.sub(44).mul(.0045).add(.13))).mul(beat.w), full = p.add(n.mul(vessel).mul(wave.mul(.13).sub(empty.mul(.44))));
      const bulge = n.mul(B.y).mul(squeeze(moment(float(.03))).mul(beat.w).mul(.75).add(tear.y.mul(1.6))).mul(not(blood)).mul(not(fire));
      const moved = mix(full, beaten(full, B.x), A.w).add(bulge).add(n.mul(tear.y).mul(u).mul(1.1));
      const H3 = vec3(Hn.x, Hn.y, Hn.z), hung = folded(moved.sub(H3), F.zw, turn).mul(vec3(1, tear.x.mul(u).mul(.1).add(1), 1)).add(H3);
      const flick = sin(more.x.mul(11).add(p.x.mul(9.1))).mul(.6).add(sin(more.x.mul(17.3).add(p.z.mul(7.7))).mul(.4));
      const drop = blood.mul(B.y).mul(40).mul(tear.w), at = hung.add(vec3(flick.mul(fire).mul(B.y).mul(.09), 0, 0));
      m.positionNode = vec3(at.x, at.y.sub(drop).max(mix(float(-9), float(.05), blood)), at.z);

      // (what goes on to the pixels is packed tightly: a card takes sixteen such numbers in all, and the lamps need some)
      const at0 = varying(vec4(p, smoothstep(60, 165, p.y)), 'vRest'), N0 = varying(n, 'vRestN'), is = varying(vec4(smoothstep(.1, .2, B.z), fire, empty.max(side(p).mul(A.w)), turn), 'vIs'), way = varying(vec4(F.zw, smoothstep(64, 90, p.y), not(smoothstep(26, 70, length(p.sub(T.cameraPosition))))), 'vWay');
      const c0 = texture(maps.c, uv()).rgb, t0 = texture(maps.t, uv()), P0 = at0.xyz, thing = is.x, burning = is.y, own = is.z, turned = is.w, look = way.xy, high = way.z, front = T.faceDirection, back = front.mul(-.5).add(.5); air(m, not(at0.w.mul(.9)), burning);
      let no = normalize(mix(texture(maps.n, uv()).rgb.mul(2).sub(1), N0, thing)), rough = t0.g, tint = float(1);
      if (GRAIN) {                                    // fine grain, laid on from three sides: pores, folds and hair vessels a hand wide
        const w = abs(no).pow(3), k = w.div(w.x.add(w.y).add(w.z)), q = P0.mul(1 / 3.1), a = texture(maps.g, q.zy), b = texture(maps.g, q.xz), d = texture(maps.g, q.xy), near = way.w.mul(not(thing));
        const x = a.xy.mul(2).sub(1), y = b.xy.mul(2).sub(1), z = d.xy.mul(2).sub(1), e = vec3(0, x.y, x.x).mul(k.x).add(vec3(y.x, 0, y.y).mul(k.y)).add(vec3(z.x, z.y, 0).mul(k.z));
        no = normalize(no.add(e.mul(near).mul(.75))); const v = a.z.mul(k.x).add(b.z.mul(k.y)).add(d.z.mul(k.z)).sub(.5).mul(near); tint = v.mul(.85).add(1); rough = rough.sub(v.mul(.22));
      }
      const height = P0.y.sub(10).div(34).clamp(0, 1), L = thudNode(T, moment(height.mul(.05))).mul(more.w).add(.1).mul(beat.z).add(tear.y.mul(2.4)), hush = not(own.mul(.72));
      // inside: wet cords and hollows, seen only when it is open; black blood that has run down it in streaks
      const inner = mix(vec3(.05, .007, .008), vec3(.24, .035, .03), smoothstep(.25, .8, t0.g.add(t0.r).mul(1.1))), round = normalize(P0.xz.sub(vec2(3, .6))), sway = sin(P0.y.mul(.31)), runs = sin(round.x.mul(9).add(round.y.mul(3)).add(sway)).add(sin(round.y.mul(12).sub(round.x.mul(5)).add(sway.mul(.7)))).add(sin(round.x.mul(23).add(round.y.mul(17))).mul(.6)), soaked = tear.z.mul(smoothstep(.8, .3, c0.g.mul(3.4).add(t0.g.mul(.5)))).mul(not(thing.mul(.4))).mul(smoothstep(50, 22, P0.y).mul(.6).add(.3)).mul(smoothstep(-.9, .8, runs)), pale = own.max(tear.z.mul(.85)).mul(not(thing)).mul(.93);
      // (far up all vessels are one bloodless grey, and give no light)
      const skin = mix(mix(mix(c0, ashen(c0), pale), vec3(.17, .115, .10), high.mul(.85)), inner, back.mul(not(thing))).mul(tint);
      m.colorNode = mix(skin, vec3(.017, .0035, .004), soaked);
      m.roughnessNode = mix(rough.add(own.mul(.3)), float(.17), soaked).clamp(.1, 1);
      m.normalNode = T.transformNormalToView(folded(no, look, turned).mul(front));
      const eye = normalize(T.cameraPosition.sub(T.positionWorld)), facing = abs(dot(folded(no, look, turned), eye)), thin = t0.r.mul(not(thing)), through = thin.pow(2.1).mul(facing.mul(.55).add(.45)).mul(hush).mul(not(high));
      const inside = lit(thin, L).mul(through).mul(L).mul(6.5), gape = lit(float(.8), L).mul(back).mul(L).mul(not(thing)).mul(c0.r.mul(2.4).add(t0.r).add(.12)).mul(.8);
      const candle = c0.mul(t0.b).mul(vec3(3, 1.35, .42)).mul(sin(more.x.mul(7.3).add(P0.x)).mul(.12).add(.9)).mul(not(tear.z.mul(.9)));
      m.emissiveNode = mix(inside.mul(not(back)).add(gape).add(candle), vec3(9.5, 4.4, 1.25).mul(sin(more.x.mul(13).add(P0.x.mul(5))).mul(.1).add(.92)), burning).mul(not(tear.z.mul(burning)));
      return m;
    }
    function hose(maps) {
      const m = air(precise(new THREE.MeshStandardNodeMaterial({ metalness: 0 })), float(1)); m.name = 'heart-artery';
      const A = attribute('_a', 'vec4'), B = attribute('uv1', 'vec2'), p = positionGeometry, n = normalGeometry, s = B.x, k = B.y, r = A.x.mul(4), of = i => T.step(i - .5, k).mul(T.step(k, i + .5));
      const on = of(0).mul(alive.x).add(of(1).mul(alive.y)).add(of(2).mul(alive.z)).add(of(3).mul(alive.w)), lives = reached(T, on, s.max(0)).mul(beat.z), when = beat.x.sub(s.sub(NEAR).max(0).mul(beat.y)).add(8), x = fract(when);
      const wave = smoothstep(0, .07, x).mul(not(smoothstep(.1, .34, x))), limp = not(lives), L4 = uLand.element(int(k.add(.5))), swell = p.add(n.mul(r).mul(wave.mul(lives).mul(.15).sub(limp.mul(.2))));
      const sag = vec3(swell.x, swell.y.sub(limp.mul(smoothstep(2.2, 9, p.y)).mul(not(A.y)).mul(.7)), swell.z), tied = mix(sag, beaten(sag, float(0)), A.y);
      // torn off when the Heart bursts: it falls together where it reaches the ground
      const fall = smoothstep(.1, .3, tear.x).mul(smoothstep(0, .25, A.y)), heap = vec3(L4.x.add(tied.x.sub(L4.x).mul(.42)), tied.y.mul(.11).add(.35), L4.z.add(tied.z.sub(L4.z).mul(.42)));
      m.positionNode = mix(tied, heap, fall);
      const c = texture(maps.wc, uv()).rgb, w = texture(maps.wn, uv()), nx = w.r.mul(2).sub(1), ny = w.g.mul(2).sub(1), is = varying(vec4(lives, when, A.z, A.w), 'vIs'), vLive = is.x, shade = is.z, thin = w.b.mul(is.w);
      const L = thudNode(T, fract(is.y)).mul(1.15).add(.085), dead = not(vLive);
      m.colorNode = mix(c, ashen(c).mul(1.15), dead.mul(.94)).mul(shade);
      m.roughnessNode = float(.34).add(dot(c, vec3(.8))).add(dead.mul(.25)).clamp(.2, .95);
      m.normalNode = T.normalMap(vec3(w.r, w.g, T.sqrt(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(.05)).mul(.5).add(.5)), vec2(1.25, 1.25));
      m.emissiveNode = lit(thin, L).mul(thin.pow(1.3)).mul(L).mul(vLive).mul(shade.mul(.7).add(.3)).mul(1.25);
      return m;
    }
    // The red it throws into the air round it.
    function halo() {
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }), R = 58, q = uv().sub(.5).mul(2), d = length(q), far = varying(length(vec3(HEART.x, HEART.y, HEART.z).sub(T.cameraPosition)), 'vFar'); m.name = 'heart-halo';
      m.setupPositionView = () => highp.mul(vec4(HEART.x, HEART.y, HEART.z, 1)).xyz.add(vec3(positionGeometry.xy.mul(R), 0));
      const soft = not(d).max(0), L = thudNode(T, beat.x).mul(more.w).add(.16).mul(beat.z).add(tear.y.mul(3));
      m.colorNode = vec4(vec3(1, .055, .03).mul(soft.pow(2.4).mul(.13).add(soft.pow(6).mul(.2))).mul(L).mul(seen(far)).mul(smoothstep(12, 90, far).mul(.75).add(.25)), 1);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.name = 'heart-halo'; mesh.renderOrder = 4; mesh.frustumCulled = false; return mesh;
    }

    /* ---------- its files ---------- */
    const at = file => stamped(new URL(file, SCRIPT || location.href).href), got = async file => { const r = await fetch(at(file)); if (!r.ok) throw new Error(file + ' ' + r.status); return r; }, pictures = [], meshes = [];
    async function picture(name, { srgb = false, tiled = false } = {}) {
      const t = new THREE.Texture(await createImageBitmap(await (await got('../textures/abyss/heart/' + name + '.webp')).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.name = name; t.flipY = false;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = quality === 'low' ? 1 : 4; if (tiled) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; pictures.push(t); return t;
    }
    // A shape from the file, its places as whole metres again, with only what the shaders read.
    function shape(o) {
      const g = new THREE.BufferGeometry(), a = o.geometry.attributes, n = a.position.count, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = a.position.getX(i) * o.scale.x; p[i * 3 + 1] = a.position.getY(i) * o.scale.y; p[i * 3 + 2] = a.position.getZ(i) * o.scale.z; }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); for (const k of ['normal', 'uv', 'uv1', '_a', '_b']) if (a[k]) g.setAttribute(k, a[k]); g.setIndex(o.geometry.index); g.computeBoundingSphere(); return g;
    }
    function join(list) {                            // several arteries as one draw
      const g = new THREE.BufferGeometry(); let n = 0; const ix = []; for (const q of list) { for (const v of q.index.array) ix.push(v + n); n += q.attributes.position.count; }
      for (const k in list[0].attributes) { const w = k === 'normal' ? 3 : list[0].attributes[k].itemSize, d = new Float32Array(n * w); let o = 0; for (const q of list) { const a = q.attributes[k]; for (let i = 0; i < a.count; i++) for (let j = 0; j < w; j++) d[o++] = a.getComponent(i, j); } g.setAttribute(k, new THREE.BufferAttribute(d, w)); }
      g.setIndex(ix); g.computeBoundingSphere(); return g;
    }
    const draw = (g, m, name) => { const q = new THREE.Mesh(g, m); q.name = name; q.castShadow = false; q.receiveShadow = quality !== 'low'; g.boundingSphere.radius += 14; q.raycast = () => {}; group.add(q); meshes.push(q); q.onAfterRender = () => { q.drawn = true; }; return q; };   // (shown until it has been drawn once, so that its pipeline exists)
    let loading = null, gone = false; const pairs = [], CLOSE = 40;    // metres from an artery's middle within which its fine shape is drawn
    const load = () => loading || (loading = (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]), loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
      const [file, c, n, t, wc, wn, g] = await Promise.all([got('../models/abyss/' + FILE).then(r => r.arrayBuffer()).then(b => loader.parseAsync(b, '')), picture(OWN + 'c-' + SKIN, { srgb: true }), picture(OWN + 'n-' + SKIN), picture(OWN + 't-' + SKIN / 2), picture('wall-c-' + WALL, { srgb: true, tiled: true }), picture('wall-n-' + WALL, { tiled: true }), GRAIN ? picture('grain-512', { tiled: true }) : null]);
      if (gone) { free(); return; }
      const maps = { c, n, t, wc, wn, g }, parts = new Map(); file.scene.traverse(o => { if (o.isMesh) parts.set(o.name, shape(o)); });
      draw(parts.get('heart'), flesh(maps), 'heart'); const wall = hose(maps), tubes = [0, 1, 2, 3].map(k => parts.get('artery' + k));
      if (quality === 'low') { draw(join([tubes[0], tubes[1]]), wall, 'arteries-north'); draw(join([tubes[2], tubes[3]]), wall, 'arteries-south'); }
      else {
        // An artery nobody stands near is drawn in the phones' shape, a fifth of the triangles; both are drawn once behind the curtain.
        const light = await got('../models/abyss/' + TIERS.low[0]).then(r => r.arrayBuffer()).then(b => loader.parseAsync(b, '')); if (gone) { free(); return; } const far = new Map(); light.scene.traverse(o => { if (o.isMesh && o.name !== 'heart') far.set(o.name, shape(o)); });
        tubes.forEach((g, k) => { const line = []; for (let s = ARTERIES[k].from; s <= ARTERIES[k].to; s += 8) { const q = ARTERIES[k].at(s); line.push(q.x, q.z); } pairs.push({ line, near: draw(g, wall, 'artery' + k), far: draw(far.get('artery' + k), wall, 'artery-far' + k), close: true }); });
      }
      const h = halo(); group.add(h); meshes.push(h); h.onAfterRender = () => { h.drawn = true; };
      self.stats.triangles = meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0); self.stats.draws = meshes.length;
    })());
    function free() { gone = true; scene.remove(group); for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } for (const t of pictures) { t.dispose(); if (t.image && t.image.close) t.image.close(); } meshes.length = pictures.length = pairs.length = 0; }

    /* ---------- every frame ---------- */
    let phase = .6, pace = 0, clock = 0, last = .6;
    const dead = [0, 0, 0, 0];
    const self = {
      group, load, free, rate: 52, alive: [1, 1, 1, 1], wound: 0, burst: 0, beat: 0, onBeat: null, stats: { draws: 0, triangles: 0 },
      beatAt: (x, z) => { const d = Math.max(0, Math.hypot(x, z) - NEAR), v = beat.value; let m = v.x - d * v.y; m -= Math.floor(m); return Math.min(1, thud(m)) * v.z; },
      update(eye, dt, night) {
        const rate = Math.min(140, Math.max(45, self.rate)), b = clamp01(self.burst); pace = pace ? pace + (rate - pace) * Math.min(1, dt * .9) : rate; clock = (clock + dt) % 3600;
        // it dies as it tears: a last great stroke, then nothing
        const strong = 1 - ease(.12, .42, b); phase += dt * pace / 60; phase -= Math.floor(phase);
        if (self.onBeat && strong > .05) { if (phase < last) self.onBeat(0); else if (last < DUB && phase >= DUB) self.onBeat(1); } last = phase;
        const push = x => ease(0, .09, x) * (1 - ease(.17, .42, x)), before = x => ease(.82, .92, x) * (1 - ease(.93, 1, x));
        beat.value.set(phase, pace / 60 / SPEED, strong, strong * (1 - ease(0, .06, b) * .4)); self.beat = Math.min(1, thud(phase)) * strong;
        more.value.set(clock, (before(phase) * .075 - push(phase) * .035) * strong, (push(phase) - .5 * push((phase + .72) % 1)) * .42 * strong, .92 + (pace - 45) / 95 * .5);
        // the sides: as many are grey as arteries are dead, or as `wound` says, whichever is more
        let left = self.wound; for (let k = 0; k < 4; k++) { dead[k] = 1 - ease(0, .1, clamp01(self.alive[k])); left -= dead[k]; } for (let k = 0; k < 4 && left > 0; k++) { const add = Math.min(1 - dead[k], left); dead[k] += add; left -= add; }
        grey.value.set(dead[0], dead[1], dead[2], dead[3]); alive.value.set(clamp01(self.alive[0]), clamp01(self.alive[1]), clamp01(self.alive[2]), clamp01(self.alive[3]));
        // tearing open
        tear.value.set(b, ease(.03, .14, b) * (1 - ease(.17, .38, b)), ease(.2, .75, b), ease(.16, .85, b));
        for (let i = 0; i < 5; i++) { const o = OPEN[i], wide = ease(o[2], o[2] + .28, b), hang = ease(o[2] + .26, .95, b); flaps[i].x = wide * (o[0] + (o[1] - o[0]) * hang) + Math.sin(clock * (.5 + i * .09) + i * 2) * .035 * wide; flaps[i].y = wide * (.62 - hang * .3) * o[3]; }
        // gone into the fog altogether: nothing of it is drawn
        const d = Math.hypot(eye.x - HEART.x, eye.z - HEART.z) * scene.fog.density * THIN.value; for (const m of meshes) m.visible = !m.drawn || d - (m.geometry.boundingSphere ? 300 * scene.fog.density * THIN.value : 0) < 2.6;
        for (const p of pairs) {
          let near = 1e9; for (let i = 0; i < p.line.length; i += 2) near = Math.min(near, (p.line[i] - eye.x) ** 2 + (p.line[i + 1] - eye.z) ** 2);
          p.close = Math.sqrt(near) < CLOSE + (p.close ? 4 : 0); if (p.near.drawn && p.far.drawn) { p.near.visible = p.near.visible && p.close; p.far.visible = p.far.visible && !p.close; }
        }
      }
    };
    return self;
  }
  P.heart = heart;
  return P;
});
