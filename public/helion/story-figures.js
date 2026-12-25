// The Hollow: whoever walks in Helion, drawn: the Shades and the Eclipsed (creatures.js: unlit, eclipsed). What they do is
// worked out by public/bloodeclipse.js; this file is only handed their places and their states.
//
//   P.figures(env) -> F      env: THREE, quality(), creepy(), debris(x, y, z); and burst(x, z, size, kind) of stage.js
//     group                  everything it draws
//     load()                 the two bodies: a promise. Whatever is there before they are wears a plain figure
//     born(e), gone(e)       a Shade or the Eclipsed came or went: e gets its g (a Group; g.userData.head: where its face is)
//     show(e, dt, eye, sunny)   a frame of one of them. sunny: the sun is free and burns it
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

  P.figures = function figures(env) {
    const THREE = env.THREE, HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null, dread = typeof self !== 'undefined' && self.HollowCreatureAI ? self.HollowCreatureAI.createDread(THREE) : null;
    const group = new THREE.Group(), rigs = {}, quality = () => env.quality ? env.quality() : 'high', creepy = () => !env.creepy || env.creepy(); group.name = 'figures';
    let loading = null, frameN = 0, casts = 0;
    const seen = [];

    function load() {
      return loading || (loading = (async () => {
        if (!CR) return; const q = quality() === 'low' ? 'low' : 'high';
        const get = name => CR.load(name, q).catch(error => { console.warn('[The Hollow] blood eclipse: ' + name + ' unavailable, using a stand-in:', error); return null; });
        const [shade, eclipsed] = await Promise.all([get('unlit'), get('eclipsed')]);
        pools.shade.length = pools.eclipsed.length = 0;   // (made of the files of another quality)
        if (shade) rigs.shade = shade; if (eclipsed) rigs.eclipsed = eclipsed;
        for (const e of bodies) dress(e);
      })());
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
    // Bodies are made ahead, behind the curtain (prewarm), and go back into their pool: none is cloned in a fight.
    const pools = { shade: [], eclipsed: [] };
    function dressed(type) { const b = CR.body(rigs[type]); CR.paint(b, SHAPE[type].look, 'blood:' + type); return b; }
    function dress(e) {
      const S = SHAPE[e.type], rig = rigs[e.type], head = e.g.userData.head; e.inner.clear(); Object.assign(e, { mixer: null, actions: {}, headBone: null, current: null, cr: null, rig: null });
      if (head.parent !== e.g) { e.g.add(head); head.position.set(0, e.stats.head, .16); head.quaternion.identity(); head.scale.setScalar(1); }
      if (e.halo) e.inner.add(e.halo);
      if (!rig) { e.inner.add(standIn(S)); return; }
      const b = pools[e.type].pop() || dressed(e.type); b.model.scale.setScalar(S.size / rig.src); e.inner.add(b.model);
      Object.assign(e, { cr: b, rig, mixer: b.mixer, actions: b.actions, headBone: b.headBone }); CR.anchor(b, e.g, head, S.head); if (e.state !== 'down') e.mixer.update(rand(0, 2));
    }
    function born(e) {
      e.g = new THREE.Group(); e.inner = new THREE.Group(); e.g.add(e.inner); group.add(e.g); const head = new THREE.Object3D(); head.position.set(0, e.stats.head, .16); e.g.add(head); e.g.userData.head = head; e.g.userData.headHeight = e.stats.head;
      if (e.boss) { e.halo = halo(); e.halo.position.set(0, e.stats.head + .1, -.45); } bodies.push(e); dress(e);
    }
    function gone(e) {
      group.remove(e.g); const i = bodies.indexOf(e); if (i >= 0) bodies.splice(i, 1); if (!e.cr) return; const head = e.g.userData.head; if (head.parent !== e.g) e.g.add(head);
      e.cr.mixer.stopAllAction(); e.cr.model.removeFromParent(); pools[e.type].push(e.cr); e.cr = e.mixer = null;
    }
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
    }
    const RISES = 1.8, UP = 2.5, FALLS = 5, AGAIN = 1.42, CALL = 2.2, RUSH = [1.35, .85];          // seconds: a Shade out of the salt, the Eclipsed onto its feet, down from the sun, its second blow, its call, its rush until the arms come down and after (bloodeclipse.js)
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
      const strikes = st === 'attack' || st === 'again' || st === 'rush', calls = st === 'call' && has('scream');
      if (strikes && e.struckAs !== st) e.blow = (e.blow || 0) + 1; e.struckAs = strikes ? st : '';      // (the second blow comes from the other side)
      pose(e, st === 'down' ? 'death' : strikes ? e.blow % 2 === 0 && has('attack2') ? 'attack2' : 'attack' : calls ? 'scream' : (st === 'rise' || st === 'descend') && has('rise') ? 'rise' : st === 'gone' && has('hit') ? 'hit' : has('idle2') ? 'idle2' : 'idle', st === 'down' || strikes || calls || st === 'rise' || st === 'descend');
      const now = e.actions[e.current]; if (now) now.timeScale = st === 'rise' ? now.getClip().duration / UP : st === 'descend' ? now.getClip().duration / FALLS : strikes ? now.getClip().duration / (st === 'again' ? AGAIN : 1.6) * (st !== 'rush' ? 1 : t < RUSH[0] ? .7 / RUSH[0] : .9 / RUSH[1]) : calls ? now.getClip().duration / CALL : 1; e.mixer.update(dt);
    }
    function frameHead(e) {
      const head = e && e.g && e.g.userData.head; if (!head || !e.headBone || head.parent !== e.g) return;         // (it rides on the head bone already)
      e.g.updateMatrixWorld(true); e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------------------------------------------------------------- made ready, given back */
    function prewarm(eye) {
      const staged = [], ready = [], high = quality() === 'high', put = o => { o.position.set(eye.x, -30, eye.z); o.traverse(m => { if (m.isMesh || m.isSprite) { m.frustumCulled = false; m.visible = true; } }); group.add(o); staged.push(o); };
      for (const type of Object.keys(SHAPE)) {
        const rig = rigs[type]; if (!rig) continue; const pool = pools[type], n = type === 'eclipsed' ? 1 : quality() === 'low' ? 9 : 14; while (pool.length < n) pool.push(dressed(type));
        for (const b of pool.splice(0)) { const g = new THREE.Group(); for (const m of [...b.near, ...b.far]) m.castShadow = high; g.add(b.model); if (type === 'eclipsed') g.add(halo()); put(g); ready.push({ b, pool }); }
      }
      return () => {
        for (const o of staged) group.remove(o);
        for (const { b, pool } of ready) { b.model.removeFromParent(); b.casts = null; b.isFar = true; CR.setFar(b, false); CR.cull(b, true); for (const m of [...b.near, ...b.far]) m.castShadow = false; pool.push(b); }
      };
    }

    return { group, load, born, gone, nearFirst, frameHead, prewarm, show(e, dt, eye, sunny) { show(e, dt, eye, sunny); }, tick() { frameN++; }, get casts() { return casts; }, get dressed() { return !!rigs.shade && !!rigs.eclipsed; } };
  };
  return P;
});
