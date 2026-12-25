// The Hollow: the bestiary. Rigged, skinned and animated creatures every level shares (models/creatures/*.glb),
// our own designs, built offline by scripts/creatures (see its README): each was painted as a picture, turned into a 3D
// body, painted from the picture again and rigged, then given motion-captured gaits (100STYLE), actions (Quaternius UAL)
// and motion of its own. How and with what: models/creatures/CREDITS.html.
// Each file comes twice: the full one (a near mesh and a far one sharing the skeleton) and a phone one (the far mesh
// alone, smaller textures). Nothing loads until a level asks for a creature; files and clips are cached for all.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowCreatures = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // height: the creature's height in its file (metres); fly: it hangs in the air (its clips are idle, fly, glide, dive);
  // deep: its rise starts under the ground (a level adds no sinking of its own);
  // speeds: ground speed (metres a second) of a clip at 1x, where the file's own figure is wrong; head: the head bone;
  // eyes: where they are from the head bone ([half their spacing, up, forward], metres), null for a creature that has none.
  const ROSTER = Object.freeze({
    // The Eclipse: its horde, its fliers, and what comes at the end.
    // A long-haired corpse in the faded suit it was buried in, coat and chest torn open: arms out, a stiff rocking walk.
    burial: Object.freeze({ name: 'The Buried', height: 1.86, lod: true, head: /^Head$/, eyes: Object.freeze([.038, .09, .185]) }),
    // Bald, flayed, its ribs laid bare to the spine: drags a leg, bends low when it runs.
    ribcage: Object.freeze({ name: 'The Opened', height: 1.92, lod: true, head: /^Head$/, eyes: Object.freeze([.037, .104, .14]) }),
    // A bloated grave corpse, its belly split into one great mouth of splintered ribs. Wades.
    glutton: Object.freeze({ name: 'The Glutton', height: 2.3, lod: true, deep: true, head: /^Head$/, eyes: null }),
    // A skinned hound on four dead men's forearms, sewn on with black thread, a man's skull drawn out into its snout.
    fetch: Object.freeze({ name: 'The Fetch', height: 1.9, lod: true, deep: true, head: /^Head$/, eyes: null }),
    // Burned alive and still running, embers in its cracks, all its teeth bare.
    cinder: Object.freeze({ name: 'The Cinder', height: 2, lod: true, deep: true, head: /^Head$/, eyes: Object.freeze([.044, .108, .154]) }),
    // A mass grave that stood up and walks, grown to a house: the boss of the plain.
    congregation: Object.freeze({ name: 'The Congregation', height: 8.5, lod: true, deep: true, head: /^Head$/, eyes: Object.freeze([.164, .455, .085]) }),
    // A drowned bride hanging in the air, her jaw torn down to her collarbones.
    shroud: Object.freeze({ name: 'The Shroud', height: 2.5, lod: true, fly: true, head: /^Head$/, eyes: null }),
    // A parody of an angel: flayed, its legs withered into a tail, wings of its own stretched skin.
    seraph: Object.freeze({ name: 'The Seraph', height: 1.9, lod: true, fly: true, head: /^Head$/, eyes: null }),
    // Many screaming faces on one swollen body, on four ragged wings and six thin arms; it opens its great mouth and dives.
    choir: Object.freeze({ name: 'The Choir', height: 2.8, lod: true, fly: true, head: /^Head$/, eyes: Object.freeze([.1, .16, .57]) }),
    // A torn-off head that flies on wings of its own skin, one eye white, the other a hole, its spine for a tail.
    severed: Object.freeze({ name: 'The Severed', height: .9, lod: true, fly: true, head: /^Head$/, eyes: null }),
    // A graveyard angel of stone with three heads: two weep, the middle one opens its mouth. Grinds, stops, grinds.
    mourner: Object.freeze({ name: 'The Mourner', height: 1.7, lod: true, fly: true, head: /^Head$/, eyes: null }),
    // Blood Eclipse.
    // A shadow that has grown flesh: one upright mouth for a face, a second pair of arms folded on its heart.
    unlit: Object.freeze({ name: 'The Unlit', height: 2.2, lod: true, deep: true, head: /^Head$/, eyes: null }),
    // A dead high priest, his face burnt away, a halo of bones turning round what is left: the boss.
    eclipsed: Object.freeze({ name: 'The Eclipsed', height: 3.5, lod: true, head: /^Head$/, eyes: null }),
    // The Hollow Heart.
    // A starved monk with his head forced up into the cracked bell; its weight swings him.
    ringer: Object.freeze({ name: 'The Bellringer', height: 2.25, lod: true, deep: true, head: /^Head$/, eyes: Object.freeze([.06, .304, .195]) }),
    // Bloated and white, belly to the floor, on limbs bent back like a spider's.
    drowned: Object.freeze({ name: 'The Drowned', height: 1.15, lod: true, deep: true, head: /^Head$/, eyes: Object.freeze([.061, .285, .171]) }),
    // Bones caked in ash, its toothed jaw split in two like horns, both arms worn down to blades.
    ashen: Object.freeze({ name: 'The Ashen', height: 1.85, lod: true, deep: true, head: /^Head$/, eyes: null }),
    // The heart's boss: a calm white face split in two, a belly like a birdcage and the arms reaching out of it.
    mother: Object.freeze({ name: 'The Hollow Mother', height: 5.6, lod: true, head: /^Head$/, eyes: null }),
    // The night town (Who is alive?).
    // Too long, two elbows to an arm, its skin tied in a knot over its skull, a mouth full of needles; it puts the lamps out.
    lurker: Object.freeze({ name: 'The Lurker', height: 2.2, lod: true, deep: true, head: /^Head$/, eyes: Object.freeze([.036, .166, .112]) }),
    // His face cut off and nailed back on upside down over a raw grin from ear to ear; knives for fingers. Skips.
    grin: Object.freeze({ name: 'The Grinner', height: 1.85, lod: true, deep: true, head: /^Head$/, eyes: null }),
    // Something between a man and a rat, long and hairless; its whole face is one hole full of human teeth.
    sewer: Object.freeze({ name: 'The Sewer Hound', height: 1.4, lod: true, deep: true, head: /^Head$/, eyes: null }),
    // Aproned in skin, dragging its cleaver: the boss of the town.
    butcher: Object.freeze({ name: 'The Butcher', height: 2.9, lod: true, head: /^Head$/, eyes: Object.freeze([.081, .088, .397]) }),
    // Every level.
    // Very tall, in a rotten overcoat, with one patient smile. It never hurries.
    follower: Object.freeze({ name: 'The Follower', height: 2.6, lod: true, head: /^Head$/, eyes: Object.freeze([.053, .128, .15]), speeds: Object.freeze({ walk: 1.3, walk2: 1.7, run: 4.3, sprint: 6 }) })
  });
  const NAMES = Object.freeze(Object.keys(ROSTER));

  // Which file a creature loads at a quality tier: phones get the far mesh alone, with smaller textures.
  function file(name, quality) {
    if (!ROSTER[name]) throw new Error('unknown creature ' + name);
    return 'models/creatures/' + name + (quality === 'low' ? '_lo' : '') + '.glb';
  }
  // The far mesh takes over past this distance (metres), sooner on the medium tier; phones only have the far one.
  // (A 2 m body 20 m off is a hundred pixels tall at 1080p: the far mesh's 3,500 triangles hold up there.)
  function farAt(quality) { return quality === 'high' ? 20 : quality === 'medium' ? 14 : 0; }
  // How many bodies at once may wear the full mesh: the nearest ones (a horde of a hundred stays affordable).
  function nearMax(quality) { return quality === 'high' ? 8 : quality === 'medium' ? 5 : 0; }
  // The gait for a body moving at v m/s: of its walk, run and sprint (whichever it has), the one whose own pace is
  // nearest (by ratio), held a little past the halfway mark so it does not flicker; and the rate that keeps its feet
  // on the ground. walk: the walk to use ('walk2' for variety); last: the gait it had; min/max: rate limits.
  const GAITS = ['walk', 'run', 'sprint'];
  function gait(rig, size, v, walk, last, min = .3, max = 2.3) {
    let best = null, bestD = Infinity, held = null, heldD = Infinity;
    const at = Math.max(.05, v);
    for (const g of GAITS) {
      const name = g === 'walk' && walk && rig && rig.clips[walk] ? walk : g, p = pace(rig, name, size);
      if (!(p > 0)) continue;
      const d = Math.abs(Math.log(at / p));
      if (d < bestD) { best = [name, p]; bestD = d; }
      if (name === last) { held = [name, p]; heldD = d; }
    }
    if (held && heldD < bestD + .18) best = held;
    if (!best) return { clip: walk && rig && rig.clips[walk] ? walk : 'walk', rate: 1, pace: 0 };
    return { clip: best[0], rate: Math.max(min, Math.min(max, at / best[1])), pace: best[1] };
  }
  // Ground speed of a clip at the size a creature is drawn (m/s), from the file's figure; 0 for a clip on the spot
  // (under a twentieth of its height a second: an idle's sway, not a gait).
  function pace(rig, clip, size) {
    const c = rig && rig.clips[clip], s = c && c.userData && c.userData.speed;
    return rig && rig.src > 0 && s > rig.src * .05 ? s * size / rig.src : 0;
  }

  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;

  let shared = null;
  // One loader for the whole game (three is the page's own); files, clips and their promises are shared by levels.
  function create(THREE) {
    if (shared && shared.THREE === THREE) return shared;
    const cache = new Map();
    let tools = null;
    const getTools = () => tools || (tools = Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/utils/SkeletonUtils.js')]).then(([{ GLTFLoader }, { MeshoptDecoder }, skeleton]) => {
      const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
      return { loader, clone: skeleton.clone };
    }));
    let cloneSkinned = null;

    function load(name, quality) {
      const key = name + (quality === 'low' ? '_lo' : '');
      if (cache.has(key)) return cache.get(key);
      const R = ROSTER[name];
      const p = (async () => {
        const t = await getTools();
        cloneSkinned = t.clone;
        const base = new URL('./', SCRIPT || (typeof location !== 'undefined' ? location.href : 'http://localhost/'));
        const gltf = await t.loader.loadAsync(stamped(new URL(file(name, quality), base).href));
        const model = gltf.scene;
        const scene = new THREE.Group();   // (built facing +Z, centred over its feet)
        scene.name = 'creature:' + name; scene.add(model); scene.updateMatrixWorld(true);
        // The clips carry their names and ground speeds (the armature's extras).
        let speeds = {};
        model.traverse(o => { if (o.userData && typeof o.userData.hollow === 'string') { try { speeds = JSON.parse(o.userData.hollow).speeds || speeds; } catch (e) { /* none */ } } });
        const clips = {};
        for (const a of gltf.animations) { a.userData = { speed: speeds[a.name] || 0 }; clips[a.name] = a; }
        if (R.speeds) for (const [k, v] of Object.entries(R.speeds)) if (clips[k]) clips[k].userData.speed = v;
        scene.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = false;
          o.userData.far = /_lod$/.test(o.name);
          if (o.userData.far && quality !== 'low') o.visible = false;
          // Culled by a fixed sphere round the posed body, with room for every clip's reach (not refitted per frame).
          if (o.isSkinnedMesh) { o.computeBoundingSphere(); o.boundingSphere.radius *= 1.6; o.frustumCulled = true; }
          else o.frustumCulled = false;
        });
        return { name, scene, clips, src: R.height, info: R, low: quality === 'low', skull: skullOf(scene, R) };
      })();
      p.catch(() => cache.delete(key));
      cache.set(key, p);
      return p;
    }

    // The ball round the skin that hangs on the head bone, in that bone's own space: where a shot at the head lands.
    function skullOf(scene, info) {
      let mesh = null; scene.traverse(o => { if (o.isSkinnedMesh && (!mesh || o.userData.far)) mesh = o; });
      const i = mesh && info.head ? mesh.skeleton.bones.findIndex(b => info.head.test(b.name)) : -1; if (i < 0) return null;
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes, v = new THREE.Vector3(), box = new THREE.Box3();
      const into = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[i], mesh.bindMatrix);
      for (let n = 0; n < position.count; n++) {
        let w = 0; for (let k = 0; k < 4; k++) if (skinIndex.getComponent(n, k) === i) w += skinWeight.getComponent(n, k);
        if (w > .6) box.expandByPoint(v.fromBufferAttribute(position, n).applyMatrix4(into));
      }
      if (box.isEmpty()) return null;
      const size = box.getSize(v), r = (size.x + size.y + size.z) / 6;   // (half its mean width)
      return { at: box.getCenter(new THREE.Vector3()), r };
    }
    // How far along a shot (o, unit d) it meets the creature's head where the head really is, or -1. A level's own test
    // takes a body for an upright post over its feet: a crawler's face hangs out in front of that and rears up over it.
    const _c = new THREE.Vector3();
    // grow: how much larger than the skull itself the target is.
    function headAt(b, rig, o, d, max, grow = 1) {
      if (!b || !b.headBone || !rig || !rig.skull) return -1;
      b.headBone.updateWorldMatrix(true, false);
      const r = rig.skull.r * grow * b.headBone.getWorldScale(_c).x; _c.copy(rig.skull.at).applyMatrix4(b.headBone.matrixWorld).sub(o);
      const t = _c.dot(d); if (t < 0) return -1;
      const gap = _c.lengthSq() - t * t; if (gap > r * r) return -1;
      const at = Math.max(0, t - Math.sqrt(r * r - gap)); return at < max ? at : -1;
    }

    // One living copy: its own skeleton, mixer and actions over the shared geometry, materials and clips.
    function body(rig) {
      const model = cloneSkinned(rig.scene);
      const mixer = new THREE.AnimationMixer(model), actions = {};
      for (const [n, c] of Object.entries(rig.clips)) actions[n] = mixer.clipAction(c);
      const near = [], far = [], info = rig.info;
      let headBone = null;
      model.traverse(o => {
        if (o.isMesh) (o.userData.far && !rig.low ? far : near).push(o);
        if (!o.isBone) return;
        if (!headBone && (info.head ? info.head.test(o.name) : /head/i.test(o.name) && !/nub|end|top/i.test(o.name))) headBone = o;
      });
      return { model, mixer, actions, headBone, near, far, info, isFar: false };
    }
    // The far mesh or the near one (phone files have only the far one, already shown).
    function setFar(b, want) {
      want = want && b.far.length > 0;
      if (want === b.isFar) return;
      b.isFar = want;
      for (const m of b.near) m.visible = !want;
      for (const m of b.far) m.visible = want;
    }
    // Frustum culling on (a live body) or off (one drawn out of sight to build its shaders).
    function cull(b, on) { for (const m of b.near) m.frustumCulled = on; for (const m of b.far) m.frustumCulled = on; }
    // Plain dressing for levels lit by torches and lamps: the creature's own maps, never metal, multiplied by a tint
    // (an [r, g, b] or a hex), with its own glow kept when glow is set. One material per source and look, shared.
    const paints = new Map(), sources = new WeakMap();
    function paint(b, look = {}, key = '') {
      for (const m of [...b.near, ...b.far]) {
        if (!sources.has(m)) sources.set(m, m.material);
        const src = sources.get(m), id = src.uuid + '|' + key;
        let mat = paints.get(id);
        if (!mat) {
          mat = new THREE.MeshStandardMaterial({ map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null,
            aoMap: src.aoMap || null, roughness: look.rough != null ? look.rough : .85, metalness: 0, side: src.side,
            transparent: !!src.transparent, opacity: src.opacity, depthWrite: !src.transparent, alphaTest: src.alphaTest || 0 });
          if (src.normalMap) mat.normalScale.copy(src.normalScale);
          const t = look.tint;
          if (Array.isArray(t)) mat.color.setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace); else if (t != null) mat.color.set(t); else mat.color.copy(src.color);
          if (look.glow && src.emissiveMap) { mat.emissiveMap = src.emissiveMap; mat.emissive.copy(src.emissive); mat.emissiveIntensity = look.glow; }
          paints.set(id, mat);
        }
        m.material = mat;
      }
    }
    // Hang the game's head marker (where its eyeshine and death camera look) on the creature's head bone, square to
    // the body (gr) and a metre to the metre, so it moves with the head: placed so that the marker's own eye offset
    // `at` ([half spacing, up, forward], metres) lands on the creature's eyes (ROSTER eyes), else at the head bone.
    // Returns the eyes' half spacing in metres (0 if unknown), or -1 without a head bone (the marker stays put).
    const _q3 = new THREE.Quaternion(), _s2 = new THREE.Vector3();
    function anchor(b, gr, head, at) {
      const bone = b.headBone; if (!bone || !head) return -1;
      gr.updateMatrixWorld(true);
      const gs = gr.getWorldScale(_s2).x, k = b.model.getWorldScale(_s).x / gs, eyes = b.info.eyes;
      const p = gr.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
      if (eyes) { p.y += eyes[1] * k - (at ? at[1] : 0); p.z += eyes[2] * k - (at ? at[2] : 0); }
      bone.worldToLocal(gr.localToWorld(p)); head.position.copy(p);
      head.quaternion.copy(bone.getWorldQuaternion(_q2).invert()).multiply(gr.getWorldQuaternion(_q3));
      head.scale.setScalar(gs / bone.getWorldScale(_s).x);
      bone.add(head);
      return eyes ? eyes[0] * k : 0;
    }
    // Dress one of game.js's monsters (a visuals.js figure posed by monster-anim.js: m.g, m.anim) in a creature. The
    // figure keeps its joints, its place and its stop-motion but draws nothing; the creature stands in it upright and
    // plays its own clips by what the figure does (its gait by its speed, a blow when it strikes, its death). Its head
    // joint moves onto the creature's head, so the kill camera and the eyeshine find the new face.
    // opts: size (metres tall), look and key (paint), eyes drawn in eyeMat (or an unlit eyeColor) where ROSTER says
    // they are, eyeSize (metres), glint (the game's eyeshine offset from the head joint, metres).
    // step(dt, close): after the figure is posed each frame; close, while it holds a kill (its whole pose is kept).
    const _v = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3();
    function wear(m, rig, opts = {}) {
      const g = m.g, u = g.userData, b = body(rig), size = opts.size || rig.src, k = size / rig.src;
      paint(b, opts.look || {}, opts.key || 'wear:' + rig.name);
      const holder = new THREE.Group(); holder.name = 'creature:' + rig.name; holder.rotation.order = 'ZXY';
      b.model.scale.setScalar(k); holder.add(b.model);
      const old = new Set();
      const hide = () => {
        const walk = o => { if (o === holder) return; if ((o.isMesh || o.isSprite || o.isLine || o.isPoints) && o.visible) { o.visible = false; old.add(o); } for (const c of o.children) walk(c); };
        for (const c of g.children) walk(c);
      };
      hide(); g.scale.set(1, 1, 1); g.add(holder);
      if (b.headBone) {
        // The figure's head marker moves onto the creature's face; the cold eyes go in its sockets.
        const at = opts.glint || [0, 0, 0], head = new THREE.Object3D(); head.name = 'creatureHead';
        holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0);
        const half = anchor(b, holder, head, at);
        const eyeMat = opts.eyeMat || (opts.eyeColor != null ? new THREE.MeshBasicMaterial({ color: opts.eyeColor }) : null);
        if (eyeMat && half > 0) {
          const geo = new THREE.SphereGeometry(opts.eyeSize || .018, 8, 6);
          for (const side of [-1, 1]) { const eye = new THREE.Mesh(geo, eyeMat); eye.position.set(side * half, at[1], at[2]); eye.frustumCulled = false; head.add(eye); }
        }
        u.head = head; m.glint = undefined;
      }
      let acc = 0, current = null, blowT = 0, blow = 0, wasAtk = false, n = 0;
      function play(name, once) {
        const a = b.actions[name]; if (!a || current === name) return a;
        const prev = current && b.actions[current];
        a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play();
        if (prev) a.crossFadeFrom(prev, .2, false);
        current = name; return a;
      }
      function step(dt, close) {
        // Upright on the ground under the figure, whatever its root leans or bobs (while it holds a kill, all of it).
        if (close) { holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); }
        else {
          holder.rotation.set(-g.rotation.x, 0, -g.rotation.z);
          holder.position.copy(_v.set(0, -g.position.y, 0).applyQuaternion(_q2.copy(g.quaternion).invert()));
        }
        // Something new hung on the figure (a head, a glint) stays hidden.
        if ((++n & 31) === 0) hide();
        // A held frame of its stop-motion holds the body too; the time comes back when it moves on.
        if (!close && m.stutAcc > 0) { acc += dt; return; }
        dt += acc; acc = 0;
        const s = m.anim && m.anim.snapshot ? m.anim.snapshot() : null, has = name => !!b.actions[name];
        const atk = !!(s && s.attack);
        if (atk && !wasAtk) { blow++; blowT = .65; }
        wasAtk = atk; blowT = Math.max(0, blowT - dt);
        let a = null;
        if (m.dead || m.dormant || (s && s.dead)) a = play(has('death') ? 'death' : 'idle', true);
        else if (s && s.rising && has('rise')) { a = play('rise', true); a.time = Math.min(1, s.rise) * a.getClip().duration; a.timeScale = 0; }
        else if (blowT > 0 || (close && blowT <= 0 && current && /^attack/.test(current))) {
          a = play(blow % 2 && has('attack2') ? 'attack2' : 'attack', true);
          if (a) a.timeScale = a.getClip().duration / .9;
        } else if (s && s.stagger > .5 && has('hit')) a = play('hit', true);
        else {
          const v = close ? 0 : u.speed || 0;
          if (v > .2) { const st = gait(rig, size, v, has('walk2') && m.state === 'stalk' ? 'walk2' : 'walk', current); a = play(st.clip); if (a) a.timeScale = st.rate; }
          else { a = play(has('idle') ? 'idle' : 'walk'); if (a) a.timeScale = 1; }
        }
        b.mixer.update(dt);
      }
      return { body: b, holder, old, step };
    }
    shared = { THREE, load, body, headAt, setFar, cull, paint, anchor, wear, ROSTER, NAMES };
    return shared;
  }

  return { ROSTER, NAMES, GAITS, file, farAt, nearMax, pace, gait, create };
});
