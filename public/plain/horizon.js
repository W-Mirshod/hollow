// The Hollow: what stands on the horizon. Beyond the range where things are drawn, every tall part that is fixed to a world
// (its border, its landmarks' towers) stands as a silhouette in the haze: one draw, placed by the graphics card from true
// positions, so it costs the CPU nothing however far one walks. Things take over from their silhouettes as one comes near.
//
//   P.horizon(env, { group, air, skip, front, glow }) -> { load(), use(world), update(eye), look, count, free() }
//
// env: { THREE, TSL, renderer, scene, camera, plain (the world's stream) }. air: (direction, metres: nodes) -> the colour of
// the sky and haze there (the fog's colour when left out); skip: (a fixed thing) -> true to leave it out.
// front: (a fixed thing) -> true if it is a piece of a wall: only ever its front is shown, as narrow as it looks from there.
// glow: ({ at, D, seed, mark }) -> light to add where the shape is (lit windows): metres across and up on it, metres away,
// its own 0..1 and what mark(a fixed thing) said, 0 or more. (Not for things with eyes.)
// look: uniforms. thin: the density of the thin fog up to where the real things end (scene.fog.density x stream.thin); far:
// (a, 1 / metres): how much is still seen beyond, and how fast that fades; stone, lit: their colour far off, and near, as the
// light leaves it; eyes: how much the eyes burn of those that have some (part.eyes), 0..1.
// Its pictures: textures/sky/<realm>-outlines.webp and .json, drawn from the parts' own files by
//   PLAIN_REALM=<realm> node scripts/plain/sky.mjs outlines        (every macro part of 9 m and more, unless part.skyline is false)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;

  function horizon(P, env, { group: parent, air = null, skip = () => false, front: walled = null, glow = null, mark = null } = {}) {
    const { THREE, TSL, renderer, scene, camera } = env, { uniform } = TSL, group = parent || new THREE.Group(); if (!parent) scene.add(group);
    const U = { eye: uniform(new THREE.Vector3()), depth: uniform(2000), pixel: uniform(.0015) }, fog = TSL.reference('color', 'color', scene.fog);
    const look = { thin: uniform(.0007), far: uniform(new THREE.Vector2(.4, 1 / 5000)), stone: uniform(new THREE.Color(.05, .05, .05)), lit: uniform(new THREE.Color(.05, .05, .05)), eyes: uniform(0) };
    // Only the order (far ones first, so that they cover each other rightly) is the CPU's work: a sort of some thirteen
    // hundred numbers every time the eye has moved forty metres.
    const STEP = 40;                                 // metres walked between two sorts
    let line = null, things = [], sorted = null, forWorld = null, atX = 1e9, atZ = 1e9, outlines = null, flat = null;
    // scripts/plain/sky.mjs drew them: each tall part seen from its front and from its side, one below the other.
    async function loadOutlines() {
      const at = new URL('../textures/sky/' + P.id + '-outlines', SCRIPT || location.href).href, info = await (await fetch(stamped(at + '.json'))).json(), r = await fetch(stamped(at + '.webp')); if (!r.ok) throw new Error(at + ' ' + r.status);
      const picture = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const { w, h } = info, n = info.names.length * 2 + 1, data = new Uint8Array(w * h * n).fill(255, w * h * (n - 1));   // (the last: a plain block, for a part without a picture)
      const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h * (n - 1)) : Object.assign(document.createElement('canvas'), { width: w, height: h * (n - 1) }), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(picture, 0, 0); const px = x.getImageData(0, 0, w, h * (n - 1)).data;
      for (let k = 0; k < n - 1; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[(k * h + h - 1 - j) * w + i] = px[((k * h + j) * w + i) * 4];
      const tex = new THREE.DataArrayTexture(data, w, h, n); tex.format = THREE.RedFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.NoColorSpace; tex.name = P.id + '-outlines';
      tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
      outlines = { tex, kinds: new Map(info.names.map((name, i) => [name, { i, box: info.box[i], eye: info.eyes[name] }])), blank: n - 1 };
    }
    function horizon(world) {
      const batches = env.plain && env.plain.batches;
      things = world.fixed.filter(f => !skip(f) && f.part.macro && f.part.size[1] * f.s >= 9 && f.part.skyline !== false).map(f => {
        const o = outlines.kinds.get(f.part.name), [w, h, d] = f.part.size, [x0, x1, top, deep] = o ? o.box : [-w / 2, w / 2, h, d / 2], e = o && o.eye;
        // c: which picture, how far the thing itself is drawn, then its eyes (aside, up) or how far it leans and -1
        return { x: f.x, z: f.z, part: f.part, bt: batches && batches.get(f.part), a: [f.x, f.z, f.y, f.yaw], b: [x0 * f.s, x1 * f.s, top * f.s, deep * f.s], c: [o ? o.i * 2 + (walled && walled(f) ? .25 : 0) : -1, 0, e ? e[0] * f.s : Math.tan(f.tz), e ? e[1] * f.s : -1 - (mark ? mark(f) : 0)] };
      });
      if (line) { group.remove(line.mesh); line.mesh.geometry.dispose(); line = null; }
      if (!things.length) return;
      sorted = new Float64Array(things.length);
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const at = ['hA', 'hB', 'hC'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(things.length * 4), 4); g.setAttribute(n, a); return a; });
      g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const mesh = new THREE.Mesh(g, flat || (flat = silhouettes(outlines.tex, [...outlines.kinds.values()].some(o => o.eye)))); mesh.frustumCulled = false; mesh.renderOrder = -20; mesh.name = P.id + '-horizon'; group.add(mesh);
      line = { mesh, at };
      for (let i = 0; i < 6; i++) arrange(camera.position);                  // (so that the first sort on the way is not the engine's first)
      atX = 1e9;
    }
    // seeing: whether any of them has eyes (no pixel is asked about eyes where nobody has any).
    function silhouettes(tex, seeing) {
      const { Fn, If, vec2, vec3, vec4, float, mix, smoothstep, exp, dot, length, texture, attribute, positionGeometry, varying, abs, sin, cos, max, min } = TSL;
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }); m.name = P.id + '-horizon';
      m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation;
      const A = attribute('hA', 'vec4'), B = attribute('hB', 'vec4'), C = attribute('hC', 'vec4'), q = positionGeometry;
      const rel = A.xy.sub(U.eye.xz), D = length(rel), dir = rel.div(D), far = C.y;
      // its front or its side, whichever is nearer to what one sees, as wide as it is from there
      const cw = cos(A.w), sw = sin(A.w), face = dot(vec2(sw, cw), dir).negate(), turn = cw.mul(dir.x).sub(sw.mul(dir.y)), high = B.z.mul(q.y), eyed = TSL.step(0, C.w), sideways = TSL.step(abs(face), abs(turn).mul(.999)).mul(walled ? TSL.step(TSL.fract(max(C.x, 0)), .2) : 1);
      const sgn = v => TSL.step(0, v).mul(2).sub(1), across = q.x.mul(2).sub(1);
      const front = mix(B.x, B.y, q.x).sub(high.mul(C.z).mul(float(1).sub(eyed))).mul(face).add(across.mul(abs(turn).mul(B.w).mul(.6).mul(sgn(face))));
      const aside = across.mul(B.w).mul(turn).add(across.mul(abs(face).mul(B.y.sub(B.x)).mul(.3).mul(sgn(turn))));
      const x = mix(front, aside, sideways);
      // (the real thing sinks into the ground over the last tenth of its range: this stands behind it by then)
      const shown = smoothstep(.76, .87, D.div(far));
      const R = U.depth.mul(min(D.div(12000), 1).mul(.16).add(.74)), k = R.div(D);
      const P0 = vec3(dir.x.mul(R).sub(dir.y.mul(x).mul(k)), A.z.add(high).sub(U.eye.y).mul(k), dir.y.mul(R).add(dir.x.mul(x).mul(k)));
      m.positionNode = P0.mul(TSL.step(.001, shown));
      const clearD = D.mul(look.thin), clear = max(exp(clearD.mul(clearD).negate()), look.far.x.mul(exp(D.mul(look.far.y).negate())));
      const vUv = varying(q.xy, 'hUv'), vKind = varying(TSL.select(C.x.lessThan(0), float(outlines.blank), C.x.add(sideways)), 'hKind').setInterpolation('flat'), vShow = varying(shown, 'hShown'), vClear = varying(clear.mul(mix(float(1), smoothstep(-6, 40, A.z.add(high)).mul(.5).add(.5), smoothstep(1200, 4000, D))), 'hClear');
      const size = R.mul(U.pixel), vPx = varying(vec2(x, high).mul(k).div(size), 'hPx');                // where one is on it, in pixels from its foot
      const vEye = varying(vec3(C.z.mul(k).div(size), C.w.mul(k).div(size), max(face, 0).mul(eyed).mul(shown)), 'hEye');
      const sky = varying(air ? air(vec3(dir.x, 0, dir.y), D) : fog, 'hSky');
      const stone = varying(mix(look.lit, look.stone, smoothstep(900, 2800, D)), 'hStone');                    // near ones as the light leaves them, so that the hand-over does not show; far ones only dark
      const lights = glow && { at: varying(vec2(x, high), 'hAt'), D: varying(D, 'hFar'), seed: varying(TSL.fract(A.x.mul(.0137).add(A.y.mul(.0071))), 'hSeed').setInterpolation('flat'), mark: varying(C.w.negate().sub(1), 'hMark').setInterpolation('flat') };
      m.colorNode = Fn(() => {
        const a = texture(tex, vUv).depth(TSL.int(vKind.add(.5))).r.sub(.5).mul(1.6).add(.5).clamp(0, 1).mul(vShow).toVar(), c = mix(sky, stone, vClear).mul(a).toVar();
        if (seeing) { const e = vec2(abs(vPx.x).sub(vEye.x), vPx.y.sub(vEye.y)), d2 = dot(e, e); c.addAssign(vec3(1, .095, .02).mul(exp(d2.mul(-2.4)).mul(3).add(exp(d2.mul(-.45)).mul(.035))).mul(vEye.z).mul(vClear.mul(.7).add(.3)).mul(look.eyes)); }
        // (no lights are reckoned for the air beside a shape, half of what is drawn here)
        if (lights) If(a.greaterThan(0), () => { c.addAssign(glow(lights).mul(a)); });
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
      atX = eye.x; atZ = eye.z; tier = env.plain && env.plain.quality;
    }
    const size = new THREE.Vector2(); let tier = null, gone = false;
    return {
      group, look, get count() { return line ? line.mesh.geometry.instanceCount : 0; },
      load: () => loadOutlines().then(() => { if (gone) outlines.tex.dispose(); }).catch(e => console.warn('[The Hollow] the horizon is empty:', P.id, e.message)),
      use(world) { forWorld = world; if (outlines) { horizon(world); forWorld = null; } },
      update(eye) {
        if (forWorld && outlines) { horizon(forWorld); forWorld = null; }
        U.eye.value.copy(eye); U.depth.value = camera.far * .9; renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y);
        if (line) { line.mesh.position.copy(eye); if ((eye.x - atX) ** 2 + (eye.z - atZ) ** 2 > STEP * STEP || (env.plain && env.plain.quality) !== tier) arrange(eye); }
      },
      free() { gone = true; if (line) { group.remove(line.mesh); line.mesh.geometry.dispose(); line = null; } if (flat) flat.dispose(); if (outlines) outlines.tex.dispose(); if (!parent && group.parent) group.parent.remove(group); }
    };
  }
  Plain.tool(P => ({ horizon: (env, o) => horizon(P, env, o) }));
  return Plain;
});
