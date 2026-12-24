// The Hollow: the sky over the plain, the light under it, and what stands on its horizon.
//
//   - One dome that follows the eye, drawn after everything solid and behind all of it, so only the sky one sees is paid
//     for. Its clouds are photographed (two skies of polyhaven.com, CC0: scripts/plain/sky.mjs names them, keeps their
//     shapes and throws their light away); here they are lit again at every hour: a sick low sun
//     behind torn cloud, the moon's shadow coming up over the sky from behind the survivor, the last bead of sun, and
//     then a black disc in a corona above a horizon that is evening all round.
//   - The Crown and every landmark beyond the drawn range, as silhouettes in the haze: one draw, placed by the graphics
//     card from their true positions, so it costs the CPU nothing however far one walks.
//   - recipe(night): how the game's lights, fog and exposure stand at any hour. Data only; the game applies it.
//
// P.sky(env) -> { group, load(), use(world), update(eye, dt, night), setQuality(q), recipe(night), sun, sunScreen(cam, to), stats, ... }
// P.haze(env) -> a node: the air's colour where a material looks, to use as fog in place of the scene's one colour.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./horizon.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;

  // The sun stands low, a little west of the avenue that runs north to the gate: whoever drives out drives under it.
  const UP = 14.5 * Math.PI / 180, AZ = 24 * Math.PI / 180, SUN_R = .074;                   // SUN_R: its radius on the sky, far larger than life
  const SUN = Object.freeze([-Math.sin(AZ) * Math.cos(UP), Math.sin(UP), -Math.cos(AZ) * Math.cos(UP)]);
  const COME = Object.freeze({ x: .864, y: .503 });     // whence the moon comes, seen from below: right and above
  const MOON = 1.045;                                // the moon's radius in suns

  /* ---------------------------------------------------------------- the light */
  // How far the light has gone, 0..1: a little while the moon crosses, then nearly all of it in the last fifth.
  const gone = n => .22 * ease(n / .85) + .78 * ease((n - .79) / .195);
  // Linear colours. There is no torch in this game, so nothing near may sink into black: the sky's own light is strong, and
  // the side of a stone that faces away from the sun still shows what it is, by day and at totality.
  const DAY = { sky: [.52, .56, .50], ground: [.48, .40, .26], hemi: 3.4, sun: [1, .80, .48], sunI: 8.5, fog: [.200, .166, .098], density: .0037, thin: .195, exposure: 1.12, body: [1.15, 1.05, .82] };
  const DARK = { sky: [.30, .46, .44], ground: [.26, .20, .12], hemi: 4.4, sun: [.66, .84, .82], sunI: 2.8, fog: [.056, .034, .016], density: .0034, thin: .075, exposure: 1.45, body: [.62, .74, .72] };
  const out = { hemi: { sky: [0, 0, 0], ground: [0, 0, 0], intensity: 0 }, sun: { color: [0, 0, 0], intensity: 0, dir: SUN }, fog: { color: [0, 0, 0], density: 0, thin: 0 }, exposure: 1, body: [0, 0, 0] };   // (body: light the living and the dead are given besides, or their dark clothes are holes in the picture against the sun)
  const mix3 = (o, a, b, k) => { for (let i = 0; i < 3; i++) o[i] = lerp(a[i], b[i], k); }, geo = (a, b, k) => a * Math.pow(b / a, k);
  function recipe(night) {
    const k = gone(clamp01(night));
    mix3(out.hemi.sky, DAY.sky, DARK.sky, k); mix3(out.hemi.ground, DAY.ground, DARK.ground, k); out.hemi.intensity = lerp(DAY.hemi, DARK.hemi, k);
    mix3(out.sun.color, DAY.sun, DARK.sun, k); out.sun.intensity = geo(DAY.sunI, DARK.sunI, k);
    for (let i = 0; i < 3; i++) out.fog.color[i] = geo(DAY.fog[i], DARK.fog[i], k);
    out.fog.density = lerp(DAY.density, DARK.density, k); out.fog.thin = lerp(DAY.thin, DARK.thin, k); out.exposure = lerp(DAY.exposure, DARK.exposure, k); mix3(out.body, DAY.body, DARK.body, k);
    return out;
  }

  // What is still seen of a tall thing `d` metres away, 0..1: stream.js's thin fog up to where the real stones end, and
  // beyond them a haze that never quite closes, so that the Crown can be made out from anywhere on the plain.
  const FAR_DAY = [.42, 5000], FAR_DARK = [.95, 14000];

  // The air's colour in a direction (a unit vector as a node): the fog's colour, brighter toward the low sun and duller
  // away from it by day; at totality the same all round, but for the slow unevenness of the evening. `gone` as above.
  function air(TSL, fog, d, gone) {
    const { mix, exp, sin, float } = TSL, cs = d.x.mul(SUN[0]).add(d.y.mul(SUN[1])).add(d.z.mul(SUN[2]));
    return fog.mul(mix(exp(cs.oneMinus().mul(-2.4)).mul(1.5).add(.72), sin(d.x.mul(2.1).add(d.z.mul(3.3)).add(1)).mul(.22).add(float(1)), gone));
  }
  // For every material's fog: P.haze(env) is a colour node to use where the scene's fog colour would stand. It works
  // from the first frame, whether or not the sky exists yet.
  let goneU = null;
  function haze(env) {
    const { TSL, scene } = env; if (!goneU) goneU = TSL.uniform(0);
    return air(TSL, TSL.reference('color', 'color', scene.fog), TSL.normalize(TSL.positionWorld.sub(TSL.cameraPosition)), goneU);
  }

  /* ---------------------------------------------------------------- the sky */
  function sky(env) {
    const { THREE, TSL, renderer, scene, camera } = env; if (!goneU) goneU = TSL.uniform(0);
    const { Fn, If, vec2, vec3, vec4, float, uint, mix, smoothstep, exp, dot, uniform, positionLocal, pow, atan, length, fract, floor, sin, normalize, texture } = TSL;
    let quality = env.quality || 'high';
    const group = new THREE.Group(); group.name = 'plain-sky'; scene.add(group);
    const U = {
      gone: goneU, moon: uniform(new THREE.Vector2(2, 1)), corona: uniform(0), black: uniform(0), bead: uniform(0), stars: uniform(0), fog: TSL.reference('color', 'color', scene.fog),
      high: uniform(new THREE.Vector2()), low: uniform(new THREE.Vector2()), time: uniform(0), pixel: uniform(.0015)
    };
    const S = new THREE.Vector3(...SUN), side = new THREE.Vector3(0, 1, 0).cross(S).normalize(), up = S.clone().cross(side), node = v => vec3(v.x, v.y, v.z);
    const azSun = Math.atan2(S.z, S.x);
    const make = () => { const t = new THREE.Texture(); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; return t; };
    const cloudTex = make(), scudTex = make(), phoneTex = make(), coronaTex = make(); cloudTex.wrapS = scudTex.wrapS = phoneTex.wrapS = THREE.RepeatWrapping; scudTex.format = coronaTex.format = THREE.RedFormat; cloudTex.format = phoneTex.format = THREE.RGFormat;

    const fall = (a, b, x) => float(1).sub(smoothstep(a, b, x));
    // The clouds lie flat over the plain: wind moves them past overhead and hardly at all at the horizon.
    // (v: fine rows at the horizon and even ones over the zenith, as sky.mjs lays them out: TALL)
    const TALL = .3, over = (d, shift) => { const q = normalize(vec3(d.x.add(shift.x.mul(d.y)), d.y.max(.001), d.z.add(shift.y.mul(d.y)))), w = float(1).sub(q.y).max(0).toVar(); return vec2(fract(atan(q.z, q.x).sub(azSun).div(Math.PI * 2).add(.5)), float(1).sub(TSL.sqrt(w.mul(w.mul(1 - TALL).add(TALL))))); };
    const paint = two => Fn(() => {
      const d = normalize(positionLocal).toVar(), h = d.y.max(0).toVar(), cs = dot(d, node(S)).toVar(), R = SUN_R;
      const px = dot(d, node(side)).negate(), py = dot(d, node(up)), p = vec2(px, py).div(R).toVar();        // in suns, x to the right
      const front = smoothstep(0, .3, cs), rad = length(p).toVar();                                            // rad: distance from the sun, in suns
      // the moon's shadow comes up from behind: the light goes there first, round the sun last
      const k = smoothstep(0, 1, U.gone.mul(1.45).sub(float(.45).mul(cs.mul(.5).add(.5)))).toVar(), light = float(1).sub(k).toVar(); light.mulAssign(light.mul(U.gone.mul(-.5).add(1)));

      const a = texture(two ? cloudTex : phoneTex, over(d, U.high)).level(0).toVar();
      const scud = two ? texture(scudTex, over(d, U.low).add(vec2(.31, 0))).level(0).r : null;
      const t = smoothstep(.0, .92, a.g).toVar();                                                            // 0 a cloud's belly, 1 its lit edge
      const parted = exp(rad.mul(rad).mul(-.012)).mul(k).mul(front);                                          // round the black sun the cloud thins away
      const cover = smoothstep(.0, 1, a.r.sub(parted.mul(.75))).toVar();
      const open = smoothstep(.015, .16, h).mul(float(1).sub(parted)), under = fall(.24, .67, a.g).mul(.45).toVar();
      if (two) under.assign(TSL.max(under, fall(.24, .67, scud).mul(float(1).sub(exp(rad.mul(rad).mul(-.022)).mul(front).mul(.8)))));
      const low = under.mul(open).toVar();                                                                    // the ragged layer beneath (phones: the clouds' own bellies)

      // The afternoon.
      const wide = exp(cs.oneMinus().mul(-2.4)).toVar(), near = exp(cs.oneMinus().mul(-26)).toVar();
      const ang = atan(p.y, p.x).toVar(), beams = !two ? float(.5) : sin(ang.mul(9).add(sin(ang.mul(4).add(1)).mul(1.7)).add(U.time)).mul(sin(ang.mul(23).sub(U.time.mul(1.7)))).mul(.5).add(.5);
      const clear = mix(vec3(.34, .272, .112), vec3(.082, .098, .068), pow(h, float(.46))).mul(wide.mul(1.25).add(.50));
      const lit = vec3(.90, .69, .37).mul(wide.mul(.66).add(.15)).mul(float(1).sub(h.mul(.45))).add(vec3(1.7, 1.08, .46).mul(near)), belly = mix(vec3(.034, .043, .039), vec3(.105, .078, .043), wide);
      const day = mix(clear, mix(belly, lit, pow(t, float(1.5))), cover.mul(.92)).toVar();
      day.addAssign(vec3(1.0, .62, .25).mul(near).mul(beams.sub(1).mul(smoothstep(1, 3, rad)).mul(.11).add(1)).mul(.8));
      day.assign(mix(day, air(TSL, U.fog, d, float(0)), exp(h.mul(-8)).mul(.62)));
      day.assign(mix(day, day.mul(vec3(.30, .315, .30)), low.mul(.8)));

      // The evening all round, and the dark above it.
      const band = exp(h.mul(-19)).toVar(), rose = exp(h.mul(-6.5)), round = sin(d.x.mul(2.1).add(d.z.mul(3.3)).add(1)).mul(.22).add(1);
      const deep = mix(vec3(.0045, .0085, .0082), vec3(.0085, .0135, .0125), exp(cs.oneMinus().mul(-3)));
      const evening = vec3(.74, .335, .060).mul(band).add(vec3(.060, .029, .014).mul(rose)).mul(round);
      const dark = deep.add(evening).toVar();
      const rim = exp(cs.oneMinus().mul(-9)).mul(U.corona);
      const nightCloud = vec3(.0030, .0052, .0050).add(vec3(.013, .021, .020).mul(t)).add(evening.mul(pow(t, float(1.7)).mul(1.25).add(.07))).add(vec3(.10, .135, .13).mul(rim).mul(t.mul(t)));
      dark.assign(mix(dark, nightCloud, cover.mul(.9)));
      dark.assign(mix(dark, dark.mul(.42), low.mul(.7)));
      const veil = float(1).sub(cover.mul(.8)).mul(float(1).sub(low.mul(.6))).toVar();                       // what comes through from beyond
      If(U.stars.greaterThan(.01), () => {
        const g = d.xz.div(d.y.add(1)).mul(62).toVar(), cell = floor(g), id = uint(cell.x.add(512)).add(uint(cell.y.add(512)).mul(uint(1031))).toVar();
        const at = vec2(TSL.hash(id), TSL.hash(id.add(uint(7919)))).mul(.8).add(.1), m = TSL.hash(id.add(uint(104729))).toVar();
        const far = length(fract(g).sub(at)).div(U.pixel.mul(36)).mul(d.y.add(1));
        dark.addAssign(vec3(.62, .80, .78).mul(exp(far.mul(far).negate())).mul(pow(m, float(32)).mul(1.6).add(pow(m, float(8)).mul(.06))).mul(smoothstep(.03, .3, h)).mul(veil).mul(U.stars));
      });
      const c = day.mul(light).mul(mix(vec3(1), vec3(.82, .96, 1), k)).add(dark.mul(k)).toVar();

      // The sun, the moon sliding over it, the corona.
      If(rad.lessThan(7).and(front.greaterThan(.5)), () => {
        const disc = fall(.975, 1.02, rad), moon = fall(MOON - .025, MOON + .02, length(p.sub(U.moon))).toVar();
        const seen = float(1).sub(cover.mul(.55)).mul(float(1).sub(low.mul(.75))).mul(smoothstep(.1, .55, t).mul(.55).add(.45)).mul(fall(.2, 1.3, rad).mul(.35).add(.65));
        c.addAssign(vec3(5.2, 3.9, 2.0).mul(disc).mul(seen).mul(float(1).sub(moon)));
        const w = texture(coronaTex, p.div(10).add(.5)).level(0).r.toVar(), flame = w.mul(w).mul(w);
        c.assign(mix(c, vec3(.0008, .0014, .0014), moon.mul(U.black)));
        c.addAssign(vec3(.86, .98, .95).mul(flame).mul(3).mul(U.corona).mul(veil.mul(.8).add(.2)).mul(float(1).sub(moon)));
        // fires standing on its edge
        const fire = exp(rad.sub(1.08).mul(30).pow(2).negate()).mul(smoothstep(.55, .95, sin(ang.mul(3).add(.6)).mul(sin(ang.mul(8).add(2.1)))));
        c.assign(mix(c, vec3(1.9, .17, .075), fire.mul(U.corona).mul(float(1).sub(moon)).mul(.9)));
        // the last bead of sun, on the side the moon comes from
        const q = length(p.add(vec2(COME.x, COME.y).mul(1.02)));
        c.addAssign(vec3(1, .90, .70).mul(exp(q.mul(q).mul(-24)).mul(18).add(exp(q.mul(-3)).mul(1.6)).mul(float(1).sub(moon)).add(exp(q.mul(-.85)).mul(.14).mul(float(1).sub(moon.mul(.9))))).mul(U.bead));
      });
      return vec4(mix(c, env.haze ? air(TSL, U.fog, d, U.gone) : U.fog, exp(d.y.max(0).mul(-52))), 1);
    })();

    const mats = {};
    for (const [k, two] of [['full', true], ['low', false]]) {
      const m = mats[k] = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.name = 'plain-sky-' + k; m.colorNode = paint(two);
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mats[quality === 'low' ? 'low' : 'full']);
    dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'plain-sky'; group.add(dome);

    /* ---------- the horizon ---------- */
    // Beyond the drawn range the Crown and every landmark stand as silhouettes (horizon.js), in the air's own colours.
    const line = P.horizon(env, { group, air: (d, D) => mix(U.fog, air(TSL, U.fog, d, U.gone), env.haze ? float(1) : smoothstep(1500, 4000, D)) });

    async function bitmap(name, flip) {
      const url = stamped(new URL('../textures/sky/' + name + '.webp', SCRIPT || location.href).href), r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      return createImageBitmap(await r.blob(), { imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    }
    const wanted = new Map();                        // each picture is fetched once, when a quality first needs it
    const image = (t, name) => { if (!wanted.has(name)) wanted.set(name, bitmap(name, true).then(b => { t.image = b; t.needsUpdate = true; })); return wanted.get(name); };
    const pictures = q => Promise.all([image(coronaTex, 'plain-corona'), ...(q === 'low' ? [image(phoneTex, 'plain-2048')] : [image(cloudTex, 'plain-4096'), image(scudTex, 'plain-scud-4096')])]).catch(e => console.warn('[The Hollow] the sky has no clouds:', e.message));
    let clock = 0;
    const size = new THREE.Vector2();
    return {
      group, dome, sun: S, recipe, gone, get stats() { return { draws: line.count ? 2 : 1, horizon: line.count }; }, textures: { clouds: cloudTex, scud: scudTex, phone: phoneTex, corona: coronaTex },
      free() { for (const t of [cloudTex, scudTex, phoneTex, coronaTex]) { t.dispose(); t.image?.close?.(); } dome.geometry.dispose(); for (const k in mats) mats[k].dispose(); line.free(); group.removeFromParent(); },   // everything back, when the level is left
      reset(seconds = 0) { clock = seconds; },                               // where the wind stands
      load: () => Promise.all([pictures(quality), line.load()]),
      use: line.use,
      setQuality(q) { if (q === quality) return; quality = q; pictures(q); dome.material = mats[q === 'low' ? 'low' : 'full']; },
      // Where the sun stands on the screen, for a flare: -1..1 across and up, z 1 in front of the lens and 0 behind it.
      sunScreen(cam, to) { to.copy(S).transformDirection(cam.matrixWorldInverse); const front = to.z < -.02; if (front) to.multiplyScalar(100).applyMatrix4(cam.projectionMatrix); to.z = front ? 1 : 0; return to; },
      update(eye, dt, night) {
        clock += dt;
        const k = gone(night), r = recipe(night);
        dome.position.copy(eye); dome.scale.setScalar(camera.far * .92);
        U.gone.value = k;
        // (the fog's colour is read as the frame is drawn: weather and the Blood Moon bend it, and the horizon must melt into that)
        U.corona.value = ease((night - .925) / .06); U.black.value = ease((night - .88) / .07); U.stars.value = ease((night - .92) / .08);
        U.bead.value = ease((night - .90) / .05) * (1 - ease((night - .955) / .025));
        // first contact at 0, the last bead at .95, wholly covered from .97
        const o = (1 + MOON) * (1 - clamp01(night / .985)); U.moon.value.set(o * COME.x, o * COME.y);
        // (the wind turns back every quarter of an hour: nobody sees that, and nothing ever jumps)
        const w = Math.sin(clock * .0045) * .9, v = Math.sin(clock * .0071) * 1.1;
        U.high.value.set(w * .8, w * .6); U.low.value.set(v * .95, v * .3); U.time.value = clock * .05 % (Math.PI * 200);
        // the horizon
        if (env.plain && env.plain.thin) env.plain.thin.value = r.fog.thin;
        const h = line.look; h.thin.value = r.fog.density * r.fog.thin; h.far.value.set(lerp(FAR_DAY[0], FAR_DARK[0], k), 1 / lerp(FAR_DAY[1], FAR_DARK[1], k)); h.eyes.value = ease((night - .9) / .1);
        h.stone.value.setRGB(lerp(.050, .0035, k), lerp(.046, .0045, k), lerp(.034, .0042, k)); h.lit.value.setRGB(lerp(.050, .0085, k), lerp(.046, .0125, k), lerp(.034, .0122, k));
        line.update(eye); renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y);
      }
    };
  }
  P.sky = sky; P.skyRecipe = recipe; P.haze = haze;
  return P;
});
