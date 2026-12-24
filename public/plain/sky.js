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
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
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
      gone: goneU, moon: uniform(new THREE.Vector2(2, 1)), corona: uniform(0), black: uniform(0), thin: uniform(.0007), far: uniform(new THREE.Vector2(.4, 1 / 5000)), stone: uniform(new THREE.Color()), lit: uniform(new THREE.Color()), eyes: uniform(0), eye: uniform(new THREE.Vector3()), depth: uniform(2000), bead: uniform(0), stars: uniform(0), fog: TSL.reference('color', 'color', scene.fog),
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
    // Everything tall that is fixed to the world, as flat shapes standing at their true bearing and height just this side
    // of the sky. Only the order (far ones first, so that they cover each other rightly) is the CPU's work: a sort of
    // some thirteen hundred numbers every time the eye has moved forty metres.
    const STEP = 40;                                 // metres walked between two sorts
    let line = null, things = [], sorted = null, forWorld = null, atX = 1e9, atZ = 1e9, atQ = '', outlines = null;
    // scripts/plain/sky.mjs drew them: each tall part seen from its front and from its side, one below the other.
    async function loadOutlines() {
      const at = new URL('../textures/sky/plain-outlines.json', SCRIPT || location.href).href, info = await (await fetch(stamped(at))).json(), picture = await bitmap('plain-outlines', false);
      const { w, h } = info, n = info.names.length * 2 + 1, data = new Uint8Array(w * h * n).fill(255, w * h * (n - 1));   // (the last: a plain block, for a part without a picture)
      const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h * (n - 1)) : Object.assign(document.createElement('canvas'), { width: w, height: h * (n - 1) }), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(picture, 0, 0); const px = x.getImageData(0, 0, w, h * (n - 1)).data;
      for (let k = 0; k < n - 1; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[(k * h + h - 1 - j) * w + i] = px[((k * h + j) * w + i) * 4];
      const tex = new THREE.DataArrayTexture(data, w, h, n); tex.format = THREE.RedFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.NoColorSpace; tex.name = 'plain-outlines';
      tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
      outlines = { tex, kinds: new Map(info.names.map((name, i) => [name, { i, box: info.box[i], eye: info.eyes[name] }])), blank: n - 1 };
    }
    function horizon(world) {
      const batches = env.plain && env.plain.batches;
      things = world.fixed.filter(f => f.part.macro && f.part.size[1] * f.s >= 9 && f.part.name !== 'wire' && f.part.name !== 'crown_foot' && !f.part.name.startsWith('crown_carving')).map(f => {
        const o = outlines.kinds.get(f.part.name), [w, h, d] = f.part.size, [x0, x1, top, deep] = o ? o.box : [-w / 2, w / 2, h, d / 2], e = o && o.eye;
        // c: which picture, how far the thing itself is drawn, then its eyes (aside, up) or how far it leans and -1
        return { x: f.x, z: f.z, part: f.part, bt: batches && batches.get(f.part), a: [f.x, f.z, f.y, f.yaw], b: [x0 * f.s, x1 * f.s, top * f.s, deep * f.s], c: [o ? o.i * 2 : -1, 0, e ? e[0] * f.s : Math.tan(f.tz), e ? e[1] * f.s : -1] };
      });
      if (line) { group.remove(line.mesh); line.mesh.geometry.dispose(); line = null; }
      if (!things.length) return;
      sorted = new Float64Array(things.length);
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const at = ['hA', 'hB', 'hC'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(things.length * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
      g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const mesh = new THREE.Mesh(g, flat || (flat = silhouettes(outlines.tex))); mesh.frustumCulled = false; mesh.renderOrder = -20; mesh.name = 'plain-horizon'; group.add(mesh);
      line = { mesh, at };
      for (let i = 0; i < 6; i++) arrange(camera.position);                  // (so that the first sort on the way is not the engine's first)
      atX = 1e9;
    }
    let flat = null;
    function silhouettes(tex) {
      const { attribute, positionGeometry, varying, abs, cos, max, min } = TSL;
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }); m.name = 'plain-horizon';
      m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation;
      const A = attribute('hA', 'vec4'), B = attribute('hB', 'vec4'), C = attribute('hC', 'vec4'), q = positionGeometry;
      const rel = A.xy.sub(U.eye.xz), D = length(rel), dir = rel.div(D), far = C.y;
      // its front or its side, whichever is nearer to what one sees, as wide as it is from there
      const phi = A.w.sub(atan(dir.x.negate(), dir.y.negate())), face = cos(phi), turn = sin(phi), high = B.z.mul(q.y), eyed = TSL.step(0, C.w), sideways = TSL.step(abs(face), abs(turn).mul(.999));
      const sgn = v => TSL.step(0, v).mul(2).sub(1), across = q.x.mul(2).sub(1);
      const front = mix(B.x, B.y, q.x).sub(high.mul(C.z).mul(float(1).sub(eyed))).mul(face).add(across.mul(abs(turn).mul(B.w).mul(.6).mul(sgn(face))));
      const aside = across.mul(B.w).mul(turn).add(across.mul(abs(face).mul(B.y.sub(B.x)).mul(.3).mul(sgn(turn))));
      const x = mix(front, aside, sideways);
      // (the real thing sinks into the ground over the last tenth of its range: this stands behind it by then)
      const shown = smoothstep(.76, .87, D.div(far));
      const R = U.depth.mul(min(D.div(12000), 1).mul(.16).add(.74)), k = R.div(D);
      const P0 = vec3(dir.x.mul(R).sub(dir.y.mul(x).mul(k)), A.z.add(high).sub(U.eye.y).mul(k), dir.y.mul(R).add(dir.x.mul(x).mul(k)));
      m.positionNode = P0.mul(TSL.step(.001, shown));
      const clearD = D.mul(U.thin), clear = max(exp(clearD.mul(clearD).negate()), U.far.x.mul(exp(D.mul(U.far.y).negate())));
      const vUv = varying(q.xy, 'hUv'), vKind = varying(TSL.select(C.x.lessThan(0), float(outlines.blank), C.x.add(sideways)), 'hKind').setInterpolation('flat'), vShow = varying(shown, 'hShown'), vClear = varying(clear.mul(mix(float(1), smoothstep(-6, 40, A.z.add(high)).mul(.5).add(.5), smoothstep(1200, 4000, D))), 'hClear');
      const size = R.mul(U.pixel), vPx = varying(vec2(x, high).mul(k).div(size), 'hPx');                // where one is on it, in pixels from its foot
      const vEye = varying(vec3(C.z.mul(k).div(size), C.w.mul(k).div(size), max(face, 0).mul(eyed).mul(shown)), 'hEye');
      const sky = varying(mix(U.fog, air(TSL, U.fog, vec3(dir.x, 0, dir.y), U.gone), env.haze ? float(1) : smoothstep(1500, 4000, D)), 'hSky');
      const stone = varying(mix(U.lit, U.stone, smoothstep(900, 2800, D)), 'hStone');                    // near ones as the light leaves them, so that the hand-over does not show; far ones only dark
      m.colorNode = Fn(() => {
        const a = texture(tex, vUv).depth(TSL.int(vKind.add(.5))).r.sub(.5).mul(1.6).add(.5).clamp(0, 1).mul(vShow).toVar(), c = mix(sky, stone, vClear).mul(a).toVar();
        const e = vec2(abs(vPx.x).sub(vEye.x), vPx.y.sub(vEye.y)), d2 = dot(e, e);
        c.addAssign(vec3(1, .095, .02).mul(exp(d2.mul(-2.4)).mul(3).add(exp(d2.mul(-.45)).mul(.035))).mul(vEye.z).mul(vClear.mul(.7).add(.3)).mul(U.eyes));
        return vec4(c, a);
      })();
      return m;
    }
    // Far ones first.
    function arrange(eye) {
      const n = things.length;
      for (let i = 0; i < n; i++) { const t = things[i], d = Math.hypot(t.x - eye.x, t.z - eye.z), far = t.c[1] = t.bt ? t.bt.far : t.part.far; sorted[i] = d < far * .76 - STEP ? 1e9 + i : Math.floor(30000 - d) * 4096 + i; }
      sorted.sort();
      let m = 0; const [A, B, C] = line.at;
      for (; m < n; m++) { const v = sorted[m]; if (v >= 1e9) break; const t = things[v % 4096], o = m * 4; for (let k = 0; k < 4; k++) { A.array[o + k] = t.a[k]; B.array[o + k] = t.b[k]; C.array[o + k] = t.c[k]; } }
      for (const a of line.at) { a.clearUpdateRanges(); a.addUpdateRange(0, m * 4); a.needsUpdate = true; } line.mesh.geometry.instanceCount = m; line.mesh.visible = m > 0;
      atX = eye.x; atZ = eye.z; atQ = quality;
    }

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
      group, dome, sun: S, recipe, gone, get stats() { return { draws: line ? 2 : 1, horizon: line ? line.mesh.geometry.instanceCount : 0 }; }, textures: { clouds: cloudTex, scud: scudTex, phone: phoneTex, corona: coronaTex },
      reset(seconds = 0) { clock = seconds; },                               // where the wind stands
      load: () => Promise.all([pictures(quality), loadOutlines().catch(e => console.warn('[The Hollow] the horizon is empty:', e.message))]),
      use(world) { forWorld = world; if (outlines) { horizon(world); forWorld = null; } },
      setQuality(q) { if (q === quality) return; quality = q; pictures(q); dome.material = mats[q === 'low' ? 'low' : 'full']; },
      // Where the sun stands on the screen, for a flare: -1..1 across and up, z 1 in front of the lens and 0 behind it.
      sunScreen(cam, to) { to.copy(S).transformDirection(cam.matrixWorldInverse); const front = to.z < -.02; if (front) to.multiplyScalar(100).applyMatrix4(cam.projectionMatrix); to.z = front ? 1 : 0; return to; },
      update(eye, dt, night) {
        clock += dt;
        if (forWorld && outlines) { horizon(forWorld); forWorld = null; }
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
        const rho = r.fog.density * r.fog.thin; if (env.plain && env.plain.thin) env.plain.thin.value = r.fog.thin;
        U.thin.value = rho; U.far.value.set(lerp(FAR_DAY[0], FAR_DARK[0], k), 1 / lerp(FAR_DAY[1], FAR_DARK[1], k)); U.eyes.value = ease((night - .9) / .1);
        U.stone.value.setRGB(lerp(.050, .0035, k), lerp(.046, .0045, k), lerp(.034, .0042, k)); U.lit.value.setRGB(lerp(.050, .0085, k), lerp(.046, .0125, k), lerp(.034, .0122, k)); U.eye.value.copy(eye); U.depth.value = camera.far * .9;
        if (line) { line.mesh.position.copy(eye); if ((eye.x - atX) ** 2 + (eye.z - atZ) ** 2 > STEP * STEP || atQ !== quality) arrange(eye); }
        renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y);
      }
    };
  }
  P.sky = sky; P.skyRecipe = recipe; P.haze = haze;
  return P;
});
