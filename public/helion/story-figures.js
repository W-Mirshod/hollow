// The Hollow: whoever walks in Helion, drawn: the Shades and the Eclipsed (creatures.js: unlit, eclipsed) and the weeping ones,
// who are the mourner of creatures.js stopped in four attitudes and turned to plain stone. What they do is worked out by
// public/bloodeclipse.js; this file is only handed their places and their states.
//
//   P.figures(env) -> F      env: THREE, quality(), creepy(), debris(x, y, z); and burst(x, z, size, kind) of stage.js
//     group                  everything it draws
//     load()                 the three bodies: a promise. Whatever is there before they are wears a plain figure
//     born(e), gone(e)       a Shade or the Eclipsed came or went: e gets its g (a Group; g.userData.head: where its face is)
//     show(e, dt, eye, sunny)   a frame of one of them. sunny: the sun is free and burns it
//     stones(list, eye, dt)  a frame of the weeping ones: near ones a body each, those far off all in four draws
//     nearFirst(eye)         who of them wears the full shape and who throws a shadow (a few times a second is enough)
//     frameHead(e)           the head marker on the head as it is held now (the camera of a death looks at it)
//     prewarm(eye)           one of everything deep under the ground, so that nothing is built in play; returns the way back
//     casts                  how many of those near by throw a shadow and move
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const TAU = Math.PI * 2, clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, rand = (a, b) => a + Math.random() * (b - a);
  // What each is drawn as, how high it stands (metres), and how its own painted skin is dressed here.
  const SHAPE = {
    shade: { model: 'unlit', size: 2.3, head: [.07, .02, .1], look: { tint: [1, 1, 1], rough: .8 } },
    eclipsed: { model: 'eclipsed', size: 3.4, head: [.09, .02, .14], look: { tint: [1, 1, 1], rough: .95 } }
  };
  const STONE = 2.2;                                 // metres a weeping one stands
  const BODY = 58, SEEN = { high: 260, medium: 210, low: 130 }, FULL = 13;     // metres: up to which each has a body of its own; up to which they are seen; up to which it wears the full shape

  P.figures = function figures(env) {
    const THREE = env.THREE, HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null, dread = typeof self !== 'undefined' && self.HollowCreatureAI ? self.HollowCreatureAI.createDread(THREE) : null;
    const group = new THREE.Group(), rigs = {}, quality = () => env.quality ? env.quality() : 'high', creepy = () => !env.creepy || env.creepy(); group.name = 'figures';
    let loading = null, statue = null, frameN = 0, casts = 0;
    const seen = [];

    function load() {
      return loading || (loading = (async () => {
        if (!CR) return; const q = quality() === 'low' ? 'low' : 'high';
        const get = name => CR.load(name, q).catch(error => { console.warn('[The Hollow] blood eclipse: ' + name + ' unavailable, using a stand-in:', error); return null; });
        const [shade, eclipsed, mourner] = await Promise.all([get('unlit'), get('eclipsed'), get('mourner')]);
        if (shade) rigs.shade = shade; if (eclipsed) rigs.eclipsed = eclipsed; if (mourner) statue = carve(mourner);
        for (const e of bodies) dress(e); for (const s of figures) s.shown = -1; crowd.forEach((m, i) => { m.geometry = statue ? statue.casts[i].thin : standStone(); }); wept.visible = true;
      })());
    }

    /* ---------------------------------------------------------------- the weeping ones */
    // Three times the same cast: as it was modelled, as it is some way off (the creature's own far shape), and as a figure of a
    // few hundred faces for a whole avenue of them. [clip, how far through it]
    const CASTS = [['idle', 0], ['glide', 0], ['attack2', .6], ['idle', .5]], LEAN = [[0, 0], [.18, .1], [-.08, -.15], [.3, 0]];
    const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _r = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1);
    function carve(rig) {
      const k = STONE / rig.src, casts = []; let src = null, off = null;
      CASTS.forEach(([clip, at], pose) => {
        const b = CR.body(rig), a = b.actions[clip] || b.actions.idle; src = src || b.near[0].material; off = off || b.far.length && b.far[0].material;
        b.model.updateMatrixWorld(true); const head = b.headBone, turn = head ? head.getWorldQuaternion(new THREE.Quaternion()).invert() : new THREE.Quaternion();
        a.play(); a.time = a.getClip().duration * at; b.mixer.update(0); b.model.scale.setScalar(k); b.model.updateMatrixWorld(true);
        const still = mesh => {
          mesh.skeleton.update(); const from = mesh.geometry, n = from.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) {
            mesh.applyBoneTransform(i, _p.fromBufferAttribute(from.attributes.position, i));
            mesh.applyBoneTransform(i, _q.fromBufferAttribute(from.attributes.position, i).addScaledVector(_n.fromBufferAttribute(from.attributes.normal, i), .01));
            _p.applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3); _q.applyMatrix4(mesh.matrixWorld).sub(_p).normalize().toArray(nor, i * 3);
          }
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          geo.setAttribute('uv', from.attributes.uv); geo.setIndex(from.index); geo.computeBoundingSphere(); return geo;
        };
        const full = still(b.near[0]), far = b.far.length ? still(b.far[0]) : full;
        // (alive it floats; a statue stands on what is under it, with whatever hangs lowest of its hem sunk in)
        const low = Float32Array.from({ length: full.attributes.position.count }, (_, i) => full.attributes.position.getY(i)).sort(), up = -low[low.length * .012 | 0]; for (const g of new Set([full, far])) { g.translate(0, up, 0); g.computeBoundingSphere(); }
        const thin = thinned(far, quality() === 'low' ? .16 : .115, LEAN[pose]), cast = { full, far, thin, tears: null, eyes: null, turn };
        if (head) { turn.premultiply(head.getWorldQuaternion(new THREE.Quaternion())); const at = head.getWorldPosition(new THREE.Vector3()); at.y += up; weep(cast, full, at, k); }
        casts.push(cast);
      });
      const stone = m => new THREE.MeshStandardMaterial({ map: washed(m.map), normalMap: m.normalMap, normalScale: m.normalScale, roughnessMap: m.roughnessMap, color: 0xf2ece2, roughness: 1, metalness: 0 }), mat = stone(src);
      return { casts, mat, off: off ? stone(off) : mat };        // (the far shape has a skin of its own)
    }
    // The skin of a grave's bronze angel, washed by the sea: as pale as the marble it stands on, dark only in the folds. The
    // blood on it stays.
    function washed(map) {
      const from = map && map.image, w = from && (from.width || from.videoWidth); if (!w) return map; const h = from.height, c = document.createElement('canvas'); c.width = w; c.height = h;
      try {
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(from, 0, 0); const all = x.getImageData(0, 0, w, h), d = all.data, lift = new Float32Array(256); for (let i = 1; i < 256; i++) lift[i] = 242 * Math.pow(i / 255, .38) / i;
        for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (r > 36 && r > g * 1.8) continue; const l = Math.max(2, r * .3 + g * .59 + b * .11 | 0), k = lift[l] * .5, q = l * k; d[i] = r * k + q; d[i + 1] = g * k + q * .985; d[i + 2] = b * k + q * .95; }
        x.putImageData(all, 0, 0);
      } catch (error) { console.warn('[The Hollow] blood eclipse: the statues keep their dark skin:', error); return map; }
      const out = new THREE.CanvasTexture(c); out.flipY = map.flipY; out.colorSpace = map.colorSpace; out.wrapS = map.wrapS; out.wrapT = map.wrapT; out.anisotropy = map.anisotropy; out.channel = map.channel; return out;
    }
    // The same figure with every point of a box `cell` metres wide drawn into one.
    function thinned(geo, cell, [lean, turn]) {
      const { position, uv } = geo.attributes, at = new Map(), of = new Uint32Array(position.count), pos = [], uvs = [], count = [], idx = [];
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i), key = Math.round(x / cell) + ' ' + Math.round(y / cell) + ' ' + Math.round(z / cell); let n = at.get(key);
        if (n === undefined) { at.set(key, n = count.length); pos.push(0, 0, 0); uvs.push(uv.getX(i), uv.getY(i)); count.push(0); }
        pos[n * 3] += x; pos[n * 3 + 1] += y; pos[n * 3 + 2] += z; count[n]++; of[i] = n;
      }
      for (let n = 0; n < count.length; n++) for (let k = 0; k < 3; k++) pos[n * 3 + k] /= count[n];
      const had = new Set(); for (let i = 0; i < geo.index.count; i += 3) { const a = of[geo.index.getX(i)], b = of[geo.index.getX(i + 1)], c = of[geo.index.getX(i + 2)], key = a + ' ' + b + ' ' + c; if (a === b || b === c || a === c || had.has(key)) continue; had.add(key); idx.push(a, b, c); }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); out.setIndex(idx);
      out.applyMatrix4(_m.makeRotationFromEuler(_e.set(lean, turn, 0))); out.computeVertexNormals(); out.computeBoundingSphere(); return out;
    }
    // Its tears lie on the carved cheeks: two ribbons from the eyes down, found by looking straight at the face. [across at the
    // eye, across at the end], from its head bone, in the file's own metres; down is how far they run.
    const TEARS = { left: [-.043, -.05], right: [.039, .049], eye: .155, down: .125 };
    function weep(cast, geo, head, k) {
      const ray = new THREE.Raycaster(), stone = new THREE.Mesh(geo), pos = [], nor = [], idx = [], out = new THREE.Vector3(0, 0, 1).applyQuaternion(cast.turn), side = new THREE.Vector3(1, 0, 0).applyQuaternion(cast.turn), mid = new THREE.Vector3(), at = new THREE.Vector3(), ROWS = 10; let eyes = 0;
      for (const [from, to] of [TEARS.left, TEARS.right]) {
        let depth = null;
        for (let i = 0; i <= ROWS; i++) {
          const t = i / ROWS; at.set(from + (to - from) * t, TEARS.eye - TEARS.down * t, .4).multiplyScalar(k).applyQuaternion(cast.turn).add(head);
          ray.set(at, _n.copy(out).negate()); const hit = ray.intersectObject(stone, false)[0]; if (!hit || depth !== null && Math.abs(hit.distance - depth) > .04 * k) break;
          depth = hit.distance; if (!i) { mid.add(hit.point); eyes++; }
          const half = (i ? .0062 * (1 - t * .5) : .009) * k, n = pos.length / 3;
          for (const s of [-1, 1]) { at.copy(hit.point).addScaledVector(out, .004 * k).addScaledVector(side, s * half); pos.push(at.x, at.y, at.z); nor.push(out.x, out.y, out.z); }
          if (i) idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
        }
      }
      if (!eyes) return;
      cast.eyes = mid.divideScalar(eyes); cast.tears = new THREE.BufferGeometry(); cast.tears.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cast.tears.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); cast.tears.setIndex(idx);
    }
    // Until the model is there: a shrouded figure with its hands before its face.
    let plainStone = null, grey = null;
    function standStone() {
      if (plainStone) return plainStone; const line = [[.42, 0], [.44, .08], [.36, .5], [.3, .95], [.27, 1.3], [.2, 1.6], [.19, 1.85], [.15, 2.08], [.02, 2.18]].map(([r, y]) => new THREE.Vector2(r, y)); return plainStone = new THREE.LatheGeometry(line, 12);
    }
    const greyOf = () => grey || (grey = new THREE.MeshStandardMaterial({ color: 0x9d968b, roughness: 1 }));
    // Blood, wet: it is the one red thing on them, and it shines by itself a little so that one finds it in the shade.
    const blood = new THREE.MeshStandardMaterial({ color: 0x8c0a06, emissive: 0x7a0500, emissiveIntensity: .9, roughness: .15, metalness: 0, side: THREE.DoubleSide });
    // Those far off, one draw for each attitude.
    const MOST = 64, wept = new THREE.Group(), crowd = CASTS.map(() => { const m = new THREE.InstancedMesh(standStone(), greyOf(), MOST); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; wept.add(m); return m; }); group.add(wept);

    const figures = [];                              // the weeping ones that have a body: never many, made when one comes near them
    const dry = new THREE.PlaneGeometry(0, 0);       // (no tears yet)
    function figure(s) {
      const g = new THREE.Group(), stone = new THREE.Mesh(standStone(), greyOf()), tears = new THREE.Mesh(dry, blood), inner = new THREE.Group(), head = new THREE.Object3D();
      stone.castShadow = quality() === 'high'; stone.receiveShadow = true; tears.visible = false; inner.add(stone, tears); head.position.set(0, STONE * .87, .12); g.add(inner, head); g.userData.head = head; g.userData.headHeight = STONE * .87;
      g.rotation.order = 'YXZ'; Object.assign(s, { g, inner, stone, tears, shown: -1 }); group.add(g); figures.push(s);
    }
    function attitude(s, full) {
      const cast = statue && statue.casts[s.pose % 4], [lean, turn] = LEAN[s.pose % 4]; s.shown = s.pose; s.full = full; s.inner.rotation.set(lean, turn, 0); if (!cast) { s.stone.geometry = standStone(); return; }
      s.stone.geometry = full ? cast.full : cast.far; s.stone.material = full ? statue.mat : statue.off; s.tears.geometry = cast.tears || s.tears.geometry; s.wet = !!cast.tears;
      const head = s.g.userData.head; if (cast.eyes) { head.quaternion.setFromEuler(s.inner.rotation); head.position.copy(cast.eyes).applyQuaternion(head.quaternion); head.quaternion.multiply(cast.turn); }
    }
    const EYES = { at: [.05, .01, .1], size: .07, color: 0xff3a26 };
    let crowdT = 0;
    function stones(list, eye, dt, torch, sees) {
      const reach = SEEN[quality()] || 260, low = quality() === 'low', high = quality() === 'high'; crowdT -= dt; const again = crowdT <= 0; if (again) { crowdT = .12; for (const m of crowd) m.count = 0; }
      for (let i = 0; i < list.length; i++) {
        const s = list[i]; if (!s.ready) continue; const dx = s.pos.x - eye.x, dz = s.pos.z - eye.z, d = Math.sqrt(dx * dx + dz * dz), there = !(s.crumbled > 0), near = there && d < (low ? 18 : BODY); s.off = d;
        if (near) {
          if (!s.g) figure(s); const full = !low && d < (s.full ? FULL + 2 : FULL); if (s.shown !== s.pose || s.full !== full) attitude(s, full);
          s.g.position.set(s.pos.x, s.pos.y, s.pos.z); s.g.rotation.y = s.yaw; s.tears.visible = !!(s.awake && s.wet && d < 45); s.stone.castShadow = high && d < 40; if (dread && torch) dread.shine(s, torch, EYES, 1, sees);
        } else if (there && again && d < reach) { const m = crowd[s.pose % 4]; if (m.count < MOST) { m.setMatrixAt(m.count++, _m.compose(_p.set(s.pos.x, s.pos.y, s.pos.z), _r.setFromEuler(_e.set(0, s.yaw, 0)), _one)); } }
        if (s.g) s.g.visible = near;
      }
      if (again) for (const m of crowd) { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }
    }

    /* ---------------------------------------------------------------- the Shades and the Eclipsed */
    const bodies = [];
    let black = null, spark = null;
    function standIn(S) {
      if (!black) black = new THREE.MeshStandardMaterial({ color: 0x15100f, roughness: .9 });
      const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1.25, 4, 10), black); body.position.y = .9; body.castShadow = true; g.add(body); g.scale.setScalar(S.size / 1.8); return g;
    }
    // What burns about the Eclipsed: the light of the black sun it came out of, seen a long way (a picture, not a lamp).
    function halo() {
      if (!spark) {
        const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, 'rgba(255,90,30,.0)'); r.addColorStop(.34, 'rgba(255,90,30,.12)'); r.addColorStop(.46, 'rgba(255,120,50,1)'); r.addColorStop(.6, 'rgba(255,60,20,.3)'); r.addColorStop(1, 'rgba(255,40,10,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
        const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; spark = new THREE.SpriteMaterial({ map, color: 0xffffff, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      }
      const s = new THREE.Sprite(spark); s.scale.setScalar(3.1); s.raycast = () => {}; return s;
    }
    function dress(e) {
      const S = SHAPE[e.type], rig = rigs[e.type], head = e.g.userData.head; e.inner.clear(); Object.assign(e, { mixer: null, actions: {}, headBone: null, current: null, cr: null, rig: null });
      if (head.parent !== e.g) { e.g.add(head); head.position.set(0, e.stats.head, .16); head.quaternion.identity(); head.scale.setScalar(1); }
      if (e.halo) e.inner.add(e.halo);
      if (!rig) { e.inner.add(standIn(S)); return; }
      const b = CR.body(rig); CR.paint(b, S.look, 'blood:' + e.type); b.model.scale.setScalar(S.size / rig.src); e.inner.add(b.model);
      Object.assign(e, { cr: b, rig, mixer: b.mixer, actions: b.actions, headBone: b.headBone }); CR.anchor(b, e.g, head, S.head); if (e.state !== 'down') e.mixer.update(rand(0, 2));
    }
    function born(e) {
      e.g = new THREE.Group(); e.inner = new THREE.Group(); e.g.add(e.inner); group.add(e.g); const head = new THREE.Object3D(); head.position.set(0, e.stats.head, .16); e.g.add(head); e.g.userData.head = head; e.g.userData.headHeight = e.stats.head;
      if (e.boss) { e.halo = halo(); e.halo.position.set(0, e.stats.head + .1, -.45); } bodies.push(e); dress(e);
    }
    function gone(e) { group.remove(e.g); const i = bodies.indexOf(e); if (i >= 0) bodies.splice(i, 1); }
    function pose(e, name, once) {
      const a = e.actions[name], prev = e.current && e.actions[e.current]; if (!a || e.current === name) return;
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (prev) a.crossFadeFrom(prev, .25, false); e.current = name;
    }
    function nearFirst(eye) {
      casts = 0; if (!CR) return; const q = quality(), reach = HC.farAt(q), most = HC.nearMax(q); seen.length = 0;
      for (const e of bodies) if (e.cr) { e.off = Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z) - (e.boss ? 1e3 : 0); seen.push(e); } seen.sort((a, b) => a.off - b.off);
      seen.forEach((e, i) => {
        CR.setFar(e.cr, i >= most || e.off >= reach); const cast = q === 'high' && i < 6 && e.off < 38; if (cast) casts++; if (e.cr.casts === cast) return;
        e.cr.casts = cast; for (const m of e.cr.near) m.castShadow = cast && !e.cr.far.length; for (const m of e.cr.far) m.castShadow = cast;
      });
      for (const s of figures) if (s.awake && s.g.visible && s.off < 38) casts++;
    }
    const RISES = 1.8, UP = 2.5, FALLS = 5;          // seconds: a Shade out of the salt, the Eclipsed onto its feet, and down from the sun (bloodeclipse.js)
    function show(e, dt, eye, sunny) {
      const S = SHAPE[e.type], st = e.state, f = e.g, off = Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z), has = n => !!e.actions[n], goes = st === 'roam' || st === 'search' || st === 'hunt';
      f.visible = off < 300 && !(st === 'down' && !e.boss && e.t > 4) && !(st === 'gone' && e.t > 2.5); if (!f.visible) return;
      f.position.set(e.pos.x, e.pos.y || 0, e.pos.z); f.rotation.y = e.yaw;
      // How fast it really goes (a guest's go by the host's word).
      const moved = e.px === undefined ? 0 : Math.hypot(e.pos.x - e.px, e.pos.z - e.pz) / Math.max(dt, 1e-3); e.px = e.pos.x; e.pz = e.pos.z; e.spd = (e.spd || 0) + (Math.min(moved, 12) - (e.spd || 0)) * (1 - Math.exp(-dt * 6));
      if (e.boss) { flight(e, dt, st, has, off); return; }
      // Some way off they move as if held and let go, again and again; far off only every third frame.
      const step = dread ? dread.hold(e, f, dt, creepy() && off > 5 && goes) : dt; e.due = (e.due || 0) + step; if (goes && off > 60 && (frameN + e.id) % 3) return; const go = e.due; e.due = 0;
      const climbs = st === 'rise' && has('rise') && e.rig.info.deep;       // (its own clip brings it up out of the ground)
      e.inner.position.y = st === 'rise' && !climbs ? -S.size * (1 - clamp01(e.t / RISES)) : st === 'down' ? -Math.max(0, e.t - (e.mixer ? 1.6 : .8)) * .8 : 0;
      if (e.mixer) {
        // (held off by the light it stands and sways; in the light it writhes)
        const stands = goes && (e.still || e.spd < (/^idle/.test(e.current) ? .3 : .12)), gait = goes && !stands ? HC.gait(e.rig, S.size, Math.max(e.spd, st === 'hunt' ? 1.5 : .4), 'walk', e.current) : null;
        pose(e, st === 'down' ? 'death' : st === 'attack' ? e.id % 2 && has('attack2') ? 'attack2' : 'attack' : st === 'burn' && has('hit') ? 'hit' : climbs ? 'rise' : stands || !gait ? e.id % 2 && has('idle2') ? 'idle2' : 'idle' : gait.clip, st === 'down' || st === 'attack' || climbs);
        const now = e.actions[e.current]; if (now) now.timeScale = gait ? gait.rate : climbs ? now.getClip().duration / RISES : 1; e.mixer.update(go);
      } else e.inner.rotation.x = st === 'down' ? -1.3 * clamp01(e.t * 2) : 0;
      if ((st === 'burn' || sunny) && off < 45 && Math.random() < dt * 9 && env.debris) env.debris(e.pos.x + rand(-.3, .3), (e.pos.y || 0) + rand(.6, 2), e.pos.z + rand(-.3, .3));
    }
    // It comes down out of the sun, folded up, opens on the way (spread out against the light it would look like a cross) and
    // never quite stands on the ground.
    function flight(e, dt, st, has, off) {
      const t = e.t, k = clamp01(t / FALLS), own = !!e.mixer; e.phase = (e.phase || 0) + dt;
      e.inner.position.y = st === 'descend' ? 34 * (1 - k) * (1 - k) + .4 : st === 'down' ? own ? .45 * (1 - clamp01(t / .3)) : -.9 : st === 'rise' && own ? .45 * clamp01((t - 1.6) / .9) : st === 'gone' ? -t * 1.2 : .45 + Math.sin(e.phase * 1.7) * .18;
      e.halo.visible = st !== 'down' && st !== 'gone' && !(st === 'rise' && t < 1.6); e.halo.scale.setScalar(3 + Math.sin(e.phase * 6) * .12 + (st === 'descend' ? 5 * (1 - k) : 0));
      if (!own) { e.inner.rotation.x = st === 'down' ? -.5 : 0; return; }
      if (st === 'attack' && !/^attack/.test(e.current)) e.blow = (e.blow || 0) + 1;
      pose(e, st === 'down' ? 'death' : st === 'attack' ? e.blow % 2 === 0 && has('attack2') ? 'attack2' : 'attack' : (st === 'rise' || st === 'descend') && has('rise') ? 'rise' : st === 'gone' && has('hit') ? 'hit' : has('idle2') ? 'idle2' : 'idle', st === 'down' || st === 'attack' || st === 'rise' || st === 'descend');
      const now = e.actions[e.current]; if (now) now.timeScale = st === 'rise' ? now.getClip().duration / UP : st === 'descend' ? now.getClip().duration / FALLS : st === 'attack' ? now.getClip().duration / 1.6 : 1; e.mixer.update(dt);
    }
    function frameHead(e) {
      const head = e && e.g && e.g.userData.head; if (!head || !e.headBone || head.parent !== e.g) return;         // (it rides on the head bone already)
      e.g.updateMatrixWorld(true); e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------------------------------------------------------------- made ready, given back */
    function prewarm(eye) {
      const staged = [], high = quality() === 'high', put = o => { o.position.set(eye.x, -30, eye.z); o.traverse(m => { if (m.isMesh || m.isSprite) { m.frustumCulled = false; m.visible = true; } }); group.add(o); staged.push(o); };
      for (const type of Object.keys(SHAPE)) { const rig = rigs[type]; if (!rig) continue; const b = CR.body(rig), g = new THREE.Group(); CR.paint(b, SHAPE[type].look, 'blood:' + type); for (const m of [...b.near, ...b.far]) m.castShadow = high; g.add(b.model); if (type === 'eclipsed') g.add(halo()); put(g); }
      if (statue) { const g = new THREE.Group(), c = statue.casts[0]; for (const [geo, mat] of [[c.full, statue.mat], [c.far, statue.off]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = high; m.receiveShadow = true; g.add(m); } if (c.tears) g.add(new THREE.Mesh(c.tears, blood)); put(g); }
      for (const m of crowd) { m.setMatrixAt(0, _m.makeTranslation(eye.x, -30, eye.z)); m.instanceMatrix.needsUpdate = true; m.count = 1; m.visible = true; } crowdT = 0;
      return () => { for (const o of staged) group.remove(o); for (const m of crowd) { m.count = 0; m.visible = false; } };
    }
    // (a new run: the stones of the last one go; the shapes stay)
    function forget() { for (const s of figures) group.remove(s.g); figures.length = 0; crowdT = 0; for (const m of crowd) { m.count = 0; m.visible = false; } }

    return { group, load, born, gone, stones, nearFirst, frameHead, prewarm, forget, show(e, dt, eye, sunny) { show(e, dt, eye, sunny); }, tick() { frameN++; }, get casts() { return casts; }, get dressed() { return !!statue && !!rigs.shade && !!rigs.eclipsed; } };
  };
  return P;
});
