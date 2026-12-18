// The Hollow: the bestiary. Rigged, skinned and animated creatures every level shares (models/creatures/*.glb),
// built offline by scripts/creatures (see its README): realistic scanned and sculpted bodies, motion-captured gaits
// (100STYLE) and hand-keyed actions (Quaternius UAL) retargeted onto each creature's own skeleton in Blender, or the
// creature's own animation cut into clips here. Sources and licences: models/creatures/CREDITS.html.
// Each file comes twice: the full one (a near mesh and a far one sharing the skeleton) and a phone one (the far mesh
// alone, smaller textures). Nothing loads until a level asks for a creature; files and clips are cached for all.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowCreatures = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // height: the creature's height in its file (metres, or the file's own units); turn: yaw that faces it down +Z;
  // offset: file units that centre it over its feet; take: clips cut from its own animation, [take, from, to] in
  // seconds (or [take] for all of it); speeds: ground speed (file units a second) of a clip at 1x, where the file's
  // own figure is wrong or missing; wings: bones that beat (about their own x, up for +); curl: the tail's bones,
  // which curl under the body (about their own x); head: the head bone, where its name does not say so; eyes: where
  // they are from the head bone ([half their spacing, up, forward], file units), null for a creature that has none;
  // root: the bone that carries a take's walk (its travel is taken out), where it is not named hips, pelvis, root or body.
  const ROSTER = Object.freeze({
    // A gaunt, rotted walker with a drooping skull: shambling drag-foot gait, slumped idle. The horde.
    // (The sprint's own figure from the planted foot overshoots its flight phase: speeds below are the measured stride.)
    hollowed: Object.freeze({ name: 'The Hollowed', height: 1.88, lod: true, speeds: Object.freeze({ sprint: 3.93 }), head: /^Bone005/, eyes: Object.freeze([.033, .08, .1]) }),
    // Lanky, blade-armed, a grin of teeth: stalks bent double on its toes, then sprints.
    grinner: Object.freeze({ name: 'The Grinner', height: 2.05, lod: true, speeds: Object.freeze({ run: 5.6 }), eyes: Object.freeze([.08, .108, .105]) }),
    // A hunched sow-headed brute with dragging claws; heavy gait, beats its chest. Its mother is the same, grown huge.
    sow: Object.freeze({ name: 'The Sow', height: 2.2, lod: true, speeds: Object.freeze({ sprint: 4.55 }), eyes: Object.freeze([.087, -.057, .097]) }),
    // Tall, flayed and pale, a bare yellowed skull: the stiff walk of something that has all night.
    pale: Object.freeze({ name: 'The Pale', height: 2.3, lod: true, speeds: Object.freeze({ sprint: 5.17 }), eyes: Object.freeze([.048, .005, .11]) }),
    // A horned, black-hided hound with a crown of red tendrils, eyeless under its armoured skull.
    hound: Object.freeze({ name: 'Hell hound', height: 2073, turn: Math.PI / 2, offset: Object.freeze([-219, 0, 0]),
      take: Object.freeze({ idle: ['IddleBreathing'], idle2: ['IddleLook'], walk: ['Walk'], attack: ['AttackStance'], attack2: ['AttackStance'], scream: ['Roar'] }),
      speeds: Object.freeze({ walk: 1259 }), eyes: null }),
    // A pod-bodied, skull-faced thing on four stilt legs with a beard of red feelers: the Colossus, grown to a house.
    // Its take: a striding run, a pounce, standing tall, a hopping walk; the stride serves as its walk, slowed right down.
    beast: Object.freeze({ name: 'The Colossus', height: 1.05, turn: Math.PI,
      take: Object.freeze({ idle: [0, 3.2, 4.0], walk: [0, .333, 1.167], attack: [0, 2.4, 3.3], attack2: [0, 5.6, 6.5] }),
      speeds: Object.freeze({ walk: 1.9 }) }),
    // A winged insectoid with pincers and a stinger. Its own take is a crawl, not a loop, so it flies in its rest
    // pose and the game beats its wings and curls its sting (flap, curl).
    flier: Object.freeze({ name: 'Carrion wasp', height: 1.4, turn: -.41, offset: Object.freeze([.1, 0, 1.45]),
      take: Object.freeze({}), wings: /^wingbase\d[lr]_\d+$/i, curl: /^(abdomenbase|abdomen|stinger)_\d+$/i }),
    // The night town's own (Who is alive?): each comes with its own animation, cut into clips here.
    // A skinless, eyeless thing that walks hunched with its arms hanging, all wet muscle: the Lurker.
    // (Its takes walk on the spot: the speeds are measured off its stride.)
    flayed: Object.freeze({ name: 'The Flayed', height: 2.26, lod: false,
      take: Object.freeze({ idle: ['3199_Idle'], walk: ['3199_Walk'], run: ['3199_Run'], attack: ['3199_Attack'], hit: ['3199_Hurt'], death: ['3199_Die'] }),
      speeds: Object.freeze({ walk: .93, run: 3.05 }), eyes: null }),
    // A starved, grey-skinned dead man in torn trousers: shambles, then runs flat out. The Grinner.
    walker: Object.freeze({ name: 'The Walker', height: 2, lod: false, root: /Pelvis/,
      take: Object.freeze({ idle: ['Idle'], walk: ['Walk'], walk2: ['Walk1'], run: ['Run'], attack: ['Attack'], death: ['FallingBack'], death2: ['FallingForward'] }),
      eyes: Object.freeze([.032, .07, .1]) }),
    // A long, red, eyeless crawler all jaw and teeth, low on its long arms: the tunnels' hound.
    crawler: Object.freeze({ name: 'The Crawler', height: 1.7, lod: false,
      take: Object.freeze({ idle: ['939_Rig|939_Idle'], walk: ['939_Rig|939_Walking'], run: ['939_Rig|939_Running'], attack: ['939_Rig|939_Attack1'],
        attack2: ['939_Rig|939_Attack2'], death: ['939_Rig|939_Die'] }),
      speeds: Object.freeze({ walk: .96, run: 5 }), eyes: null }),
    // A grey giant with a stone club, heavy-footed: the Butcher. Its takes share one timeline ([take, from, to]).
    brute: Object.freeze({ name: 'The Brute', height: 173, lod: false, head: /^cave_troll_Hub003Bone001_068$/,
      take: Object.freeze({ idle: ['idle', 3.5, 6.467], idle2: ['idle_break', .033, 3.5], walk: ['walk', 6.567, 10.533], run: ['run', 10.6, 13.233],
        attack: ['attack1', 13.333, 15], attack2: ['attack2', 15.1, 17.267], hit: ['take_damage', 17.333, 18.267], death: ['death', 18.267, 20.2] }),
      speeds: Object.freeze({ walk: 25, run: 51 }), eyes: null })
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

    // A clip out of a long take, sampled at 30 a second, with the walk's travel taken out of the hips (the game moves
    // the body itself); `travel` keeps it. userData.speed: how fast the take walked, in file units a second.
    function cut(rig, clip, name, from, to, travel, root = /hips|pelvis|root|body/) {
      const tracks = [], up = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), base = new THREE.Vector3(), scale = new THREE.Vector3();
      let speed = 0;
      for (const track of clip.tracks) {
        const size = track.getValueSize(), interpolant = track.createInterpolant();
        const count = Math.max(2, Math.round((to - from) * 30) + 1), times = new Float32Array(count), values = new Float32Array(count * size);
        for (let i = 0; i < count; i++) {
          times[i] = (to - from) * i / (count - 1);
          const s = interpolant.evaluate(from + times[i]);
          for (let k = 0; k < size; k++) values[i * size + k] = s[k];
        }
        const parsed = THREE.PropertyBinding.parseTrackName(track.name);
        if (!travel && parsed.propertyName === 'position' && root.test(parsed.nodeName)) {
          const node = rig.getObjectByName(parsed.nodeName);
          if (node && node.parent) {
            node.parent.getWorldQuaternion(q); up.set(0, 1, 0).applyQuaternion(q.invert()).normalize();
            v.fromArray(values, (count - 1) * 3).sub(base.fromArray(values, 0)); v.addScaledVector(up, -v.dot(up));
            speed = Math.max(speed, v.length() * node.parent.getWorldScale(scale).x / Math.max(1e-3, to - from));
            base.copy(node.position);
            for (let i = 0; i < count; i++) {
              v.fromArray(values, i * 3).sub(base);
              const lift = v.dot(up); v.copy(up).multiplyScalar(lift).add(base).toArray(values, i * 3);
            }
          }
        }
        tracks.push(new track.constructor(track.name, times, values));
      }
      const out = new THREE.AnimationClip(name, to - from, tracks);
      out.userData = { speed };
      return out;
    }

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
        // Facing +Z, centred over its feet, in the file's own units.
        const scene = new THREE.Group(), pivot = new THREE.Group();
        scene.name = 'creature:' + name; pivot.rotation.y = R.turn || 0;
        if (R.offset) model.position.set(R.offset[0], R.offset[1], R.offset[2]);
        pivot.add(model); scene.add(pivot); scene.updateMatrixWorld(true);
        // The baked clips carry their names and ground speeds (the armature's extras); a take is cut here.
        let speeds = {};
        model.traverse(o => { if (o.userData && typeof o.userData.hollow === 'string') { try { speeds = JSON.parse(o.userData.hollow).speeds || speeds; } catch (e) { /* none */ } } });
        const clips = {};
        if (R.take) {
          for (const [clip, spec] of Object.entries(R.take)) {
            const src = typeof spec[0] === 'number' ? gltf.animations[spec[0]] : gltf.animations.find(a => a.name === spec[0]);
            if (!src) continue;
            clips[clip] = spec.length > 2 ? cut(model, src, clip, spec[1], spec[2], clip === 'death', R.root) : cut(model, src, clip, 0, src.duration, clip === 'death', R.root);
          }
        } else for (const a of gltf.animations) { a.userData = { speed: speeds[a.name] || 0 }; clips[a.name] = a; }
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
        return { name, scene, clips, src: R.height, info: R, low: quality === 'low' };
      })();
      p.catch(() => cache.delete(key));
      cache.set(key, p);
      return p;
    }

    // One living copy: its own skeleton, mixer and actions over the shared geometry, materials and clips.
    function body(rig) {
      const model = cloneSkinned(rig.scene);
      const mixer = new THREE.AnimationMixer(model), actions = {};
      for (const [n, c] of Object.entries(rig.clips)) actions[n] = mixer.clipAction(c);
      const near = [], far = [], wings = [], curl = [], info = rig.info;
      let headBone = null;
      model.traverse(o => {
        if (o.isMesh) (o.userData.far && !rig.low ? far : near).push(o);
        if (!o.isBone) return;
        if (!headBone && (info.head ? info.head.test(o.name) : /head/i.test(o.name) && !/nub|end|top/i.test(o.name))) headBone = o;
        // Mirrored rigs: the same turn about each wing's own x raises left and right alike.
        if (info.wings && info.wings.test(o.name)) wings.push({ bone: o, rest: o.quaternion.clone() });
        if (info.curl && info.curl.test(o.name)) curl.push({ bone: o, rest: o.quaternion.clone() });
      });
      return { model, mixer, actions, headBone, near, far, wings, curl, info, isFar: false };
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
    // Wings beat: a, how far they are raised (-.6 swept down .. 1 straight up), from the rest pose.
    const _q = new THREE.Quaternion(), _ax = new THREE.Vector3(1, 0, 0);
    function flap(b, a) {
      _q.setFromAxisAngle(_ax, a);
      for (const w of b.wings) w.bone.quaternion.copy(w.rest).multiply(_q);
    }
    // The tail curls under the body: k 0 (rest) .. 1 (the sting thrust forward), shared along its bones.
    function curl(b, k) {
      _q.setFromAxisAngle(_ax, -k * 1.4 / Math.max(1, b.curl.length));
      for (const c of b.curl) c.bone.quaternion.copy(c.rest).multiply(_q);
    }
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
          // Embers: its own texture glowing through in this colour (the burnt).
          if (look.ember != null && src.map) { mat.emissiveMap = src.map; mat.emissive.set(look.ember); mat.emissiveIntensity = 1.4; }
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
    shared = { THREE, load, body, setFar, cull, flap, curl, paint, cut, anchor, wear, ROSTER, NAMES };
    return shared;
  }

  return { ROSTER, NAMES, GAITS, file, farAt, nearMax, pace, gait, create };
});
