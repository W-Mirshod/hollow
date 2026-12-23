// The Hollow: draws the plain of The Eclipse round the survivor. Blocks ahead are made a little at a time (never more
// than a couple of milliseconds in a frame) before they come out of the fog, and dropped once they are far behind.
//
// How it stays smooth however far one goes:
//   - every shape shares a handful of materials (array textures: tileable surfaces, and props' own skins), so a new kind
//     of thing coming near never builds a pipeline mid-walk;
//   - each shape and level of detail is one instanced draw. The list of what is in view is rebuilt from the blocks'
//     packed arrays when the survivor has moved or turned enough to matter (about a third of a millisecond);
//   - things rise out of the ground over the last stretch of fog instead of popping in;
//   - matrices are worked out near a local origin and in 64 bits on the CPU, so nothing trembles ten kilometres out.
//
// HollowPlain.stream({ THREE, TSL, renderer, scene, land, quality }) ->
//   { group, load(), use(world), update(eye, forward, dt), setQuality(q), night (uniform 0..1), masks, wrap, stats, loaded }
// land: the landscape kit (landscape.mjs). Shapes: models/plain/kit.glb, nodes '<part>@<lod>#<tile|atlas>', and kit.json.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const BLOCK = P.BLOCK, WINDOW = 1024, TILES = WINDOW / BLOCK;   // the ground masks: a window of 8 x 8 blocks, wrapped

  // range: how much of each part's own distance is drawn. lod: at how many of its own sizes a shape gives way to the next
  // coarser one. near: metres within which nothing is culled by the view (its shadow may fall into it). view: metres of
  // blocks kept. tile, atlas: texture sizes.
  const TIERS = Object.freeze({
    high: Object.freeze({ range: 1, lod: [9, 26], near: 64, view: 440, tile: 1024, atlas: 512, lamps: 160 }),
    medium: Object.freeze({ range: .82, lod: [6.5, 19], near: 50, view: 380, tile: 1024, atlas: 512, lamps: 120 }),
    low: Object.freeze({ range: .62, lod: [0, 11], near: 22, view: 300, tile: 512, atlas: 256, lamps: 60 })
  });
  const BUDGET = 1.6;                                // milliseconds a frame for making blocks and painting their ground

  function stream(env) {
    const { THREE, TSL, renderer, scene, land } = env;
    const { Fn, attribute, positionGeometry, normalLocal, positionLocal, uv, vec2, vec3, vec4, float, int, mix, sin, cos, smoothstep, texture, varying, uniform, time, length, exp, output, fract, normalize } = TSL;
    const group = new THREE.Group(); group.name = 'plain';
    let quality = env.quality || 'high', tier = TIERS[quality] || TIERS.high, world = null, loaded = false, loading = null;
    const origin = new THREE.Vector3();              // the local origin all instances are measured from (whole kilometres and a bit)
    const eyeU = uniform(new THREE.Vector3()), night = uniform(0);
    const wrap = uniform(new THREE.Vector2());       // the local origin inside the 1024 m window the masks and ground repeat in

    /* ---------- materials ---------- */
    const highp = TSL.highpModelViewMatrix;
    const precise = m => { if (highp) m.setupPositionView = () => highp.mul(positionLocal).xyz; return m; };
    const fogColor = TSL.reference('color', 'color', scene.fog), fogDensity = TSL.reference('density', 'float', scene.fog);
    // Towers and the Crown stand through the fog: it thickens far more slowly for them.
    const THIN = uniform(.34);
    const thinFog = out => { const d = TSL.positionView.length().mul(fogDensity).mul(THIN); return vec4(mix(out.rgb, fogColor, float(1).sub(exp(d.mul(d).negate())).min(.965)), out.a); };
    const farU = TSL.userData('far', 'float');       // metres at which this part is gone (set on each mesh)

    // Places one instance: iA = x, y, z from the local origin, scale; iB = yaw, tilt x, tilt z, seed.
    function placed(macro) {
      return Fn(() => {
        const a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'), flex = attribute('_layer', 'vec2').y;
        const away = length(a.xz.sub(eyeU.xz));
        // it comes up out of the ground over the last tenth of its range
        const grow = float(1).sub(smoothstep(farU.mul(.88), farU, away)).toVar();
        const c = cos(b.x), s = sin(b.x), cx = cos(b.y), sx = sin(b.y), cz = cos(b.z), sz = sin(b.z);
        const turn = v => {                           // YXZ, as THREE.Euler: roll, then pitch, then yaw
          const r = vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z);
          const p = vec3(r.x, r.y.mul(cx).sub(r.z.mul(sx)), r.y.mul(sx).add(r.z.mul(cx)));
          return vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s)));
        };
        normalLocal.assign(turn(normalLocal));
        const g = positionGeometry.toVar();
        if (!macro) {                                 // cloth, reeds and hanging things stir (flex: the vertex's freedom, 0..1)
          const w = sin(time.mul(1.7).add(b.w.mul(40)).add(a.x.mul(.3))).add(sin(time.mul(.61).add(b.w.mul(17))).mul(.8));
          g.x.addAssign(w.mul(flex).mul(.09)); g.z.addAssign(sin(time.mul(1.1).add(b.w.mul(23))).mul(flex).mul(.07));
        }
        const at = turn(g.mul(a.w)).mul(vec3(1, grow, 1));
        return at.add(vec3(a.x, a.y.mul(grow), a.z));
      })();
    }
    // One material per texture set and detail; `flat` drops the normal map (far shapes).
    function solid(arr, { flat = false, macro = false } = {}) {
      const m = precise(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 }));
      m.name = 'plain-' + (macro ? 'macro' : flat ? 'far' : 'near');
      m.positionNode = placed(macro);
      const layer = varying(attribute('_layer', 'vec2').x, 'vLayer').setInterpolation('flat'), seed = varying(attribute('iB', 'vec4').w, 'vSeed').setInterpolation('flat');
      const tint = varying(attribute('color', 'vec4').mul(vec4(2, 2, 2, 1)), 'vTint');   // (stored halved, so a tint may brighten)
      const L = int(layer.add(.5));
      const col = arr ? texture(arr.color, uv()).depth(L) : vec4(.5, .5, .5, 1), det = arr ? texture(arr.detail, uv()).depth(L) : vec4(.5, .5, .85, 1);
      // no two alike: each its own shade, a little warmer or colder
      const shade = seed.mul(.34).add(.83), warm = fract(seed.mul(7.31)).sub(.5).mul(.1);
      const base = col.rgb.mul(tint.rgb).mul(vec3(shade.mul(float(1).add(warm)), shade, shade.mul(float(1).sub(warm))));
      m.colorNode = base;
      m.roughnessNode = det.b.mul(.75).add(.25);
      if (!flat && arr) {
        const x = det.r.mul(2).sub(1), y = det.g.mul(2).sub(1), z = TSL.sqrt(TSL.max(float(.02), float(1).sub(x.mul(x)).sub(y.mul(y))));
        m.normalNode = TSL.normalMap(vec3(det.r, det.g, z.mul(.5).add(.5)), float(1));
      }
      m.emissiveNode = base.mul(tint.a).mul(night.mul(5).add(.8));
      if (macro) { m.setupFog = (builder, out) => { output.assign(out); return thinFog(output); }; m.customProgramCacheKey = () => 'plain-macro-' + m.id; }
      return m;
    }
    let mats = null;
    function makeMaterials(tile, atlas) {
      mats = {
        tile: [solid(tile), solid(tile, { flat: true }), solid(tile, { macro: true })],
        atlas: [solid(atlas), solid(atlas, { flat: true }), solid(atlas, { macro: true })]
      };
    }

    /* ---------- shapes ---------- */
    const shapes = new Map();                        // part name -> [lod0, lod1, lod2], each [{ geometry, set }]
    function standIn(p) {                            // until its shape is in the kit: a block of its size
      const [w, h, d] = p.size, g = new THREE.BoxGeometry(w, h, d); g.translate(0, p.name === 'shroud_hung' ? -h / 2 : h / 2, 0);
      const n = g.attributes.position.count, layer = new Float32Array(n * 2), color = new Float32Array(n * 4).fill(.31);
      for (let i = 0; i < n; i++) color[i * 4 + 3] = 0;
      g.setAttribute('_layer', new THREE.BufferAttribute(layer, 2)); g.setAttribute('color', new THREE.BufferAttribute(color, 4));
      return [[{ geometry: g, set: 'tile' }]];
    }
    const CAP = [64, 260, 2600];
    const batches = new Map();                       // part -> { lods: [{ meshes, a, b, n, cap }], far, d1, d2 }
    function batch(p) {
      let bt = batches.get(p); if (bt) return bt;
      const lods = (shapes.get(p.name) || standIn(p)).map((list, lod, all) => {
        const cap = p.macro ? 1400 : p.max || (all.length === 1 ? CAP[2] : CAP[Math.min(lod, 2)]);
        const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage);
        const meshes = list.map(({ geometry, set }) => {
          const g = new THREE.InstancedBufferGeometry();
          for (const k of ['position', 'normal', 'uv', 'color', '_layer']) g.setAttribute(k, geometry.attributes[k]);
          if (geometry.index) g.setIndex(geometry.index);
          g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0;
          g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
          const m = new THREE.Mesh(g, mats[set][p.macro ? 2 : lod === 0 || lod === 1 && all.length > 2 ? 0 : 1]);
          m.name = p.name + '@' + lod; m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false;
          m.castShadow = !!p.shadow; m.receiveShadow = true; m.userData.far = p.far;
          group.add(m); return m;
        });
        return { meshes, a, b, n: 0, cap, was: -1, sum: 0, sumWas: -1 };
      });
      const size = Math.max(...p.size);
      bt = { part: p, lods, size, far: p.far, d1: 0, d2: 0 };
      batches.set(p, bt); reach(bt);
      return bt;
    }
    function reach(bt) {
      const p = bt.part, n = bt.lods.length;
      bt.far = p.macro ? p.far * (quality === 'low' ? .75 : 1) : Math.min(p.far * tier.range, tier.view - 40);
      const k = Math.min(1, 14 / Math.max(3, bt.size)) * .6 + .4;    // big shapes change sooner, in their own sizes
      bt.d1 = n > 1 ? bt.size * tier.lod[0] * k : 1e9; bt.d2 = n > 2 ? bt.size * tier.lod[1] * k : 1e9;
      for (const l of bt.lods) for (const m of l.meshes) { m.userData.far = bt.far; m.castShadow = !!p.shadow && quality !== 'low'; }
    }

    // A shape as the GPU takes it best: plain arrays, one use each, whatever the file packed them as.
    function own(src, matrix) {
      const g = new THREE.BufferGeometry(), a = src.attributes, n = a.position.count, v = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(matrix);
      const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), st = new Float32Array(n * 2), col = new Uint8Array(n * 4), lay = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(a.position, i).applyMatrix4(matrix).toArray(pos, i * 3);
        v.fromBufferAttribute(a.normal, i).applyMatrix3(turn).normalize(); nor[i * 4] = v.x * 127; nor[i * 4 + 1] = v.y * 127; nor[i * 4 + 2] = v.z * 127;
        st[i * 2] = a.uv.getX(i); st[i * 2 + 1] = a.uv.getY(i); lay[i * 2] = a._layer.getX(i); lay[i * 2 + 1] = a._layer.getY(i);
        col[i * 4] = a.color.getX(i) * 255; col[i * 4 + 1] = a.color.getY(i) * 255; col[i * 4 + 2] = a.color.getZ(i) * 255; col[i * 4 + 3] = a.color.getW(i) * 255;
      }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(st, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('_layer', new THREE.BufferAttribute(lay, 2)); g.setIndex(src.index); src.dispose();
      return g;
    }
    async function load() {
      if (loading) return loading;
      return loading = (async () => {
        const base = new URL('../models/plain/', SCRIPT || location.href);
        let info = null, gltf = null;
        try {
          info = await (await fetch(stamped(new URL('kit.json', base).href))).json();
          const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
          const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
          gltf = await loader.loadAsync(stamped(new URL('kit.glb', base).href));
        } catch (error) { console.warn('[The Hollow] the plain has no shapes yet, plain blocks stand in:', error.message || error); }
        const sets = async (list, size) => list && list.length && land ? land.layers(list.map(n => 'plain/' + n), size).catch(e => { console.warn('[The Hollow] plain surfaces unavailable:', e); return null; }) : null;
        const [tile, atlas] = await Promise.all([sets(info && info.layers.tile, tier.tile), sets(info && info.layers.atlas, tier.atlas)]);
        makeMaterials(tile, atlas);
        if (gltf) {
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse(o => {
            if (!o.isMesh) return;
            const m = /^(.+)@(\d)#(tile|atlas)/.exec(o.userData.name || o.name) || /^(.+)@(\d)#(tile|atlas)/.exec(o.parent && (o.parent.userData.name || o.parent.name) || ''); if (!m) return;
            const g = own(o.geometry, o.matrixWorld);
            let list = shapes.get(m[1]); if (!list) shapes.set(m[1], list = []);
            (list[+m[2]] || (list[+m[2]] = [])).push({ geometry: g, set: m[3] });
          });
          for (const [name, list] of shapes) shapes.set(name, list.filter(Boolean));
        }
        for (const p of P.PARTS.values()) batch(p);
        makeLamps();
        loaded = true; dirty = true;
      })();
    }

    /* ---------- lamps: a glow for each candle, lantern and window ---------- */
    let lamps = null; const LAMP_COLORS = [[1, .52, .16], [1, .1, .04], [.62, .8, 1], [.45, 1, .55]];
    function makeLamps() {
      const N = TIERS.high.lamps, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
      g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
      const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
      g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), off = uv().sub(.5), r = off.length().mul(2);
      const flick = varying(sin(time.mul(9).add(iA.x.mul(3))).mul(.12).add(sin(time.mul(23).add(iA.z))  .mul(.08)).add(.85), 'vFlick');
      m.setupPositionView = () => (highp || TSL.modelViewMatrix).mul(vec4(iA.xyz, 1)).xyz.add(vec3(positionGeometry.xy.mul(iA.w), 0));
      const fade = varying(exp(length(iA.xz.sub(eyeU.xz)).mul(fogDensity).mul(.8).pow(2).negate()), 'vLampFade');
      const soft = float(1).sub(r).max(0), core = soft.pow(6).mul(2.4).add(soft.pow(2).mul(.34));
      m.colorNode = varying(iB.xyz, 'vLamp').mul(core).mul(flick).mul(fade).mul(night.mul(.9).add(.25));
      m.customProgramCacheKey = () => 'plain-lamps';
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.name = 'plain-lamps';
      group.add(mesh); lamps = { mesh, a, b };
    }

    /* ---------- the ground's masks: a wrapped window of the world round the survivor ---------- */
    const maskTex = () => {
      const t = new THREE.DataTexture(new Uint8Array(WINDOW * WINDOW * 4), WINDOW, WINDOW, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
    };
    const maskA = maskTex(), maskB = maskTex();
    const patch = [0, 1].map(() => { const t = new THREE.DataTexture(new Uint8Array(BLOCK * BLOCK * 4), BLOCK, BLOCK, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; return t; });
    const SHOWN = (WINDOW - BLOCK) / 2 - 1;           // metres: farther blocks would share a place in the window with nearer ones
    const painted = new Array(TILES * TILES).fill(null), to = new THREE.Vector2();
    let bulk = true;                                 // the first fill goes in one upload of the whole window
    const slot = b => (((b.bz % TILES) + TILES) % TILES) * TILES + (((b.bx % TILES) + TILES) % TILES);
    function paint(b) {
      const { a, b: c } = world.masks(b), s = slot(b), tx = s % TILES, tz = (s - tx) / TILES;
      if (bulk) {
        for (const [t, src] of [[maskA, a], [maskB, c]]) for (let j = 0; j < BLOCK; j++) t.image.data.set(src.subarray(j * BLOCK * 4, (j + 1) * BLOCK * 4), ((tz * BLOCK + j) * WINDOW + tx * BLOCK) * 4);
      } else {
        [[maskA, a], [maskB, c]].forEach(([t, src], i) => {
          patch[i].image.data.set(src); patch[i].needsUpdate = true;
          renderer.initTexture(t); renderer.initTexture(patch[i]);
          renderer.copyTextureToTexture(patch[i], t, null, to.set(tx * BLOCK, tz * BLOCK));
        });
      }
      painted[s] = b; b.masks = null;                 // (painted again from its list if it ever comes back)
    }

    /* ---------- which blocks ---------- */
    let active = [], wanted = [], unpainted = [], at = { bx: 1e9, bz: 1e9 }, dirty = true;
    const last = { x: 1e9, z: 1e9, fx: 0, fz: 0 };
    const stats = { blocks: 0, waiting: 0, instances: 0, triangles: 0, draws: 0, refills: 0, refillMs: 0, makeMs: 0, worstMake: 0, clipped: 0 };
    const edgeDistance = (bx, bz, x, z) => Math.hypot(Math.max(bx * BLOCK - x, 0, x - (bx + 1) * BLOCK), Math.max(bz * BLOCK - z, 0, z - (bz + 1) * BLOCK));
    // The blocks needed from here, nearest first (those ahead before those behind).
    function plan(eye, fwd) {
      const ahead = tier.view + 70, n = Math.ceil(ahead / BLOCK), bx0 = Math.floor(eye.x / BLOCK), bz0 = Math.floor(eye.z / BLOCK), have = new Set(active);
      const list = [];
      for (let bx = bx0 - n; bx <= bx0 + n; bx++) for (let bz = bz0 - n; bz <= bz0 + n; bz++) {
        const d = edgeDistance(bx, bz, eye.x, eye.z); if (d > ahead) continue;
        list.push({ bx, bz, d: d - ((bx + .5) * BLOCK - eye.x) * fwd.x * .15 - ((bz + .5) * BLOCK - eye.z) * fwd.z * .15 });
      }
      list.sort((a, b) => a.d - b.d);
      const keep = [], missing = [];
      for (const w of list) { let b = null; for (const h of have) if (h.bx === w.bx && h.bz === w.bz) { b = h; break; } if (b) keep.push(b); else missing.push(w); }
      if (keep.length !== active.length) { active = keep; unpainted = unpainted.filter(b => keep.includes(b)); dirty = true; }
      // (what the window lost to a nearer block and needs again)
      for (const b of active) if (painted[slot(b)] !== b && !unpainted.includes(b)) unpainted.push(b);
      wanted = missing;
    }
    function make(limit, eye) {
      const t0 = performance.now(); let n = 0;
      while (wanted.length) {
        if (n && performance.now() - t0 > limit) break;
        const w = wanted.shift(), b = world.block(w.bx, w.bz);
        active.push(b); unpainted.push(b); dirty = true; n++;
      }
      // their ground, once they are near enough for the wrapped window to hold them
      for (let i = 0; i < unpainted.length; i++) {
        if (n && performance.now() - t0 > limit) break;
        const b = unpainted[i]; if (edgeDistance(b.bx, b.bz, eye.x, eye.z) > SHOWN) continue;
        unpainted.splice(i--, 1); if (painted[slot(b)] !== b) { paint(b); n++; }
      }
      const ms = performance.now() - t0; stats.makeMs = ms; if (limit < 1e3) stats.worstMake = Math.max(stats.worstMake, ms);
    }

    /* ---------- the list of what is in view ---------- */
    let macroOf = null, macros = [];
    const HALF_VIEW = Math.cos(Math.min(3.1, .96 + .32));   // half of a wide view and a margin to turn in before the next refill
    function refill(eye, fwd) {
      const t0 = performance.now(), ox = origin.x, oz = origin.z, ex = eye.x, ez = eye.z, near = tier.near, tall = eye.y > 12;
      for (const bt of batches.values()) for (const l of bt.lods) { l.n = 0; l.sum = 0; }
      let clipped = 0;
      const place = (bt, x, y, z, s, yaw, tx, tz, seed) => {
        const dx = x - ex, dz = z - ez, d2 = dx * dx + dz * dz, far = bt.far; if (d2 > far * far) return;
        const d = Math.sqrt(d2);
        if (d > near + bt.size && (dx * fwd.x + dz * fwd.z) < (d * HALF_VIEW - bt.size) && !tall) return;
        const span = d / s, l = bt.lods[span < bt.d1 ? 0 : span < bt.d2 ? Math.min(1, bt.lods.length - 1) : bt.lods.length - 1];
        if (l.n >= l.cap) { clipped++; return; }
        const i = l.n++ * 4, a = l.a.array, b = l.b.array;
        a[i] = x - ox; a[i + 1] = y; a[i + 2] = z - oz; a[i + 3] = s; b[i] = yaw; b[i + 1] = tx; b[i + 2] = tz; b[i + 3] = seed;
        l.sum = (l.sum * 31 + x * 64 + z * 8 + yaw) % 1e9;
      };
      for (const b of active) {
        const gap = edgeDistance(b.bx, b.bz, ex, ez);
        for (const it of b.items) {
          const bt = batches.get(it.part); if (!bt || gap > bt.far) continue;
          for (let i = 0, v = it.data; i < v.length; i += 8) place(bt, b.x0 + v[i], v[i + 1], b.z0 + v[i + 2], v[i + 3], v[i + 4], v[i + 5], v[i + 6], v[i + 7]);
        }
      }
      if (macroOf !== world) { macroOf = world; macros = world.fixed.filter(f => f.part.macro).map(f => ({ ...f, bt: batches.get(f.part) })); }
      for (const f of macros) place(f.bt, f.x, f.y, f.z, f.s, f.yaw, f.tx, f.tz, f.seed);
      let instances = 0, triangles = 0, draws = 0;
      for (const bt of batches.values()) for (const l of bt.lods) {
        const fresh = l.n !== l.was || l.sum !== l.sumWas || moved;
        if (fresh && l.n) for (const at of [l.a, l.b]) { at.clearUpdateRanges(); at.addUpdateRange(0, l.n * 4); at.needsUpdate = true; }
        l.was = l.n; l.sumWas = l.sum;
        for (const m of l.meshes) { m.visible = l.n > 0; m.geometry.instanceCount = l.n; if (l.n) { draws++; triangles += l.n * (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }
        instances += l.n;
      }
      moved = false;
      if (lamps) {
        let n = 0; const list = [];
        for (const b of active) for (const v of b.lamps) { const d = Math.hypot(v.x - ex, v.z - ez); if (d < 330) list.push([d, v]); }
        list.sort((p, q) => p[0] - q[0]);
        for (const [, v] of list) { if (n >= tier.lamps) break; const c = LAMP_COLORS[v.color] || LAMP_COLORS[0]; lamps.a.setXYZW(n, v.x - ox, v.y, v.z - oz, v.size * 1.6); lamps.b.setXYZW(n, c[0], c[1], c[2], 0); n++; }
        lamps.mesh.geometry.instanceCount = n; lamps.mesh.visible = n > 0; lamps.a.needsUpdate = lamps.b.needsUpdate = true;
      }
      dirty = false; last.x = ex; last.z = ez; last.fx = fwd.x; last.fz = fwd.z;
      Object.assign(stats, { blocks: active.length, waiting: wanted.length, instances, triangles: Math.round(triangles), draws, clipped, refillMs: performance.now() - t0 }); stats.refills++;
    }
    let moved = true;
    // The local origin: the 1024 m window's corner nearest the survivor. Everything is measured from it.
    function rebase(eye) {
      const x = Math.round(eye.x / WINDOW) * WINDOW, z = Math.round(eye.z / WINDOW) * WINDOW;
      if (x === origin.x && z === origin.z && !moved) return;
      origin.set(x, 0, z); moved = dirty = true;
      for (const c of group.children) if (!c.matrixAutoUpdate) { c.position.set(x, 0, z); c.updateMatrix(); c.matrixWorldNeedsUpdate = true; }
    }

    const _f = { x: 0, z: -1 };
    function update(eye, forward, dt) {
      if (!world || !loaded) return;
      const l = Math.hypot(forward.x, forward.z); if (l > .05) { _f.x = forward.x / l; _f.z = forward.z / l; }
      rebase(eye);
      eyeU.value.set(eye.x - origin.x, eye.y, eye.z - origin.z);
      const bx = Math.floor(eye.x / 32), bz = Math.floor(eye.z / 32);
      if (bx !== at.bx || bz !== at.bz) { at.bx = bx; at.bz = bz; plan(eye, _f); }
      if (wanted.length || unpainted.length) {
        // Arriving somewhere new (the level's start, a jump): everything near at once. Otherwise a slice a frame.
        const arriving = active.length < 4;
        make(arriving ? 1e9 : BUDGET, eye);
        if (bulk && arriving) { bulk = false; maskA.needsUpdate = maskB.needsUpdate = true; }
      }
      const step = (eye.x - last.x) ** 2 + (eye.z - last.z) ** 2, turn = _f.x * last.fx + _f.z * last.fz;
      if (dirty || step > 6.25 || turn < .985) refill(eye, _f);
    }
    function use(w) { world = w; active = []; wanted = []; unpainted = []; painted.fill(null); bulk = true; at.bx = at.bz = 1e9; moved = dirty = true; macroOf = null; stats.worstMake = 0; }
    function setQuality(q) {
      if (q === quality || !TIERS[q]) return;
      quality = q; tier = TIERS[q]; for (const bt of batches.values()) reach(bt);
      at.bx = 1e9; dirty = true;
    }
    return {
      group, load, use, update, setQuality, night, stats, eye: eyeU, origin, thin: THIN,
      masks: { a: maskA, b: maskB, size: WINDOW },
      materials: () => mats, batches, get loaded() { return loaded; }, get active() { return active; }, get quality() { return quality; }, precise
    };
  }
  P.stream = stream; P.TIERS = TIERS;
  return P;
});
