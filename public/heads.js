/* The creatures' faces: sculpted and scanned heads (models/heads/, credits in CREDITS.html there) that replace the
   procedural ones, and what those faces do. Each head carries a "gape" morph that unhinges its jaw far past anything
   human; the mouth moves with the voice, opens silently while it is stared at, and screams into the camera on a kill.
   Heads snap round to find the survivor, cock sideways, and convulse without warning.
   Everything is parented to the visuals.js `head` joint, so hits, wounds and decapitation treat it as the head.
   Until the models arrive (or if they cannot load) the procedural head stays and only the movement applies. */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  // Placement in head-joint space: `scale` and `at` turn a head normalised to height 1 (+z face) into this creature's.
  // eyes: [x, y] of each pupil in normalised space, their radius and colour. hair: strands, longest tip, spread.
  const KINDS = {
    warden: { model: 'skull', scale: [.56, .56, .56], at: [0, -.27, -.03], tint: 0xa7aaa6,
      eyes: { x: .128, y: .676, r: .011, color: 0xd9e2cf, deep: .01 } },
    stalker: { model: 'corpse', scale: [.41, .53, .39], at: [0, -.175, -.018], tint: 0xe4e8e2,
      eyes: { x: .13, y: .531, r: .012, color: 0x050303, deep: -.006 },
      hair: { count: 92, low: -.55, width: .006, parting: .17, seed: 11 } },
    crawler: { model: 'doll', scale: [.42, .42, .40], at: [0, -.13, 0], tint: 0xcfd0cd, front: true,
      eyes: { x: .132, y: .452, r: .012, color: 0xe8efe0, deep: .012 },
      hair: { count: 46, low: -.15, width: .0055, parting: .2, seed: 29 },
      cavity: { at: [-.012, .27, .12], size: [.17, .09, .15], open: [.06, .09] },
      teeth: { x: -.012, half: .078, upper: .318, lower: .258, length: .036, radius: .0085 },
      jaw: { hinge: [.40, -.02], angle: .60, drop: .12 } },
    shrieker: { model: 'hag', scale: [.35, .49, .38], at: [0, -.105, .028], tint: 0xdcd9d6,
      hair: { count: 70, low: -.7, width: .0065, parting: .21, seed: 47 } },
    gravekeeper: { model: 'skull', scale: [.66, .68, .66], at: [0, -.35, -.095], tint: 0x85867c,
      eyes: { x: .128, y: .676, r: .013, color: 0xffb36b, deep: .01 } }
  };
  const SCRIPT = (document.currentScript && document.currentScript.src) || '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const seeded = seed => { let n = 0; return () => hash(seed, n++); };
  const templates = new Map();
  let loading = null, THREE = null;

  const shared = geometry => { geometry.userData.hollowShared = true; return geometry; };

  // Concatenates simple non-indexed geometries (position + normal).
  function merge(parts) {
    const positions = [], normals = [];
    for (const part of parts) {
      const flat = part.index ? part.toNonIndexed() : part;
      positions.push(...flat.attributes.position.array); normals.push(...flat.attributes.normal.array);
      if (flat !== part) flat.dispose();
      part.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return shared(g);
  }

  // Compressed models arrive with interleaved morph data, which has no id: three.js would then take every head part's
  // jaw shape for the same one and share the first it compiled. Plain attributes each get their own. Parts the jaw
  // never moves (eyes) drop theirs.
  function ownMorphs(geometry) {
    const targets = geometry.morphAttributes.position;
    if (!targets || !targets.length) return false;
    let moves = false;
    for (let i = 0; i < targets[0].count && !moves; i++) {
      moves = Math.abs(targets[0].getX(i)) + Math.abs(targets[0].getY(i)) + Math.abs(targets[0].getZ(i)) > 1e-3;
    }
    if (!moves) { geometry.morphAttributes = {}; return false; }
    for (const name of Object.keys(geometry.morphAttributes)) {
      geometry.morphAttributes[name] = geometry.morphAttributes[name].map(attribute => {
        const values = new Float32Array(attribute.count * attribute.itemSize);
        for (let i = 0; i < attribute.count; i++) for (let k = 0; k < attribute.itemSize; k++) {
          values[i * attribute.itemSize + k] = attribute.getComponent(i, k);
        }
        return new THREE.BufferAttribute(values, attribute.itemSize);
      });
    }
    return true;
  }

  // The face's surface depth at (x, y), looking straight back at it.
  function depthAt(meshes, x, y, fallback) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 3), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObjects(meshes, false)[0];
    return hit && hit.point.z > 0 ? hit.point.z : fallback;
  }

  // Lank wet strands: ribbons that lie over the crown and then hang, parted so the face shows through.
  function hair(spec) {
    const rand = seeded(spec.seed), positions = [], centre = [0, .64, -.04], radii = [.345, .375, .43];
    const onSkull = (phi, theta, lift) => [centre[0] + Math.sin(theta) * Math.sin(phi) * (radii[0] + lift),
      centre[1] + Math.cos(theta) * (radii[1] + lift), centre[2] + Math.sin(theta) * Math.cos(phi) * (radii[2] + lift)];
    for (let i = 0; i < spec.count; i++) {
      let phi = (i / spec.count) * TAU - Math.PI + (rand() - .5) * .2;
      // The parting: strands from the front are pushed aside, leaving one side of the face barer than the other.
      const gap = spec.parting * (phi < 0 ? 3.2 : 1.9);
      if (Math.abs(phi) < gap) phi = (phi < 0 ? -1 : 1) * (gap * .55 + rand() * gap * .6);
      const front = Math.abs(phi) < 1.1, lift = .012 + rand() * .03;
      const points = [onSkull(phi, .12 + rand() * .2, 0), onSkull(phi, .7 + rand() * .15, lift), onSkull(phi, 1.2 + rand() * .15, lift),
        onSkull(phi, 1.62, lift + .01)];
      const from = points[points.length - 1], end = spec.low + rand() * (from[1] - spec.low) * .75;
      for (let k = 1; k <= 3; k++) {
        const f = k / 3, sway = Math.sin(i * 2.7 + k * 1.9) * .025 * f;
        points.push([from[0] * (1 + (front ? -.05 : .1) * f) + sway, from[1] + (end - from[1]) * f,
          from[2] + (front ? .05 : -.04) * f + sway * .6]);
      }
      const width = spec.width * (.55 + rand() * .9);
      for (let k = 0; k + 1 < points.length; k++) {
        const a = points[k], b = points[k + 1], w0 = width * (1 - k / points.length * .8), w1 = width * (1 - (k + 1) / points.length * .8);
        const dx = Math.cos(phi) * 1, dz = -Math.sin(phi) * 1;
        const a0 = [a[0] - dx * w0, a[1], a[2] - dz * w0], a1 = [a[0] + dx * w0, a[1], a[2] + dz * w0];
        const b0 = [b[0] - dx * w1, b[1], b[2] - dz * w1], b1 = [b[0] + dx * w1, b[1], b[2] + dz * w1];
        positions.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return shared(g);
  }

  // A row of small uneven human teeth following the face.
  function teethRow(meshes, spec, y, down, seed) {
    const rand = seeded(seed), parts = [];
    for (let i = 0; i < 9; i++) {
      const u = i / 8 * 2 - 1, x = spec.x + u * spec.half + (rand() - .5) * .006;
      if (rand() < .1) continue;
      const length = spec.length * (.65 + rand() * .6), z = depthAt(meshes, x, y + (down ? .035 : -.035), .33) - .018;
      const tooth = new THREE.CylinderGeometry(spec.radius * (.8 + rand() * .4), spec.radius * .45, length, 5);
      if (!down) tooth.rotateZ(Math.PI);
      tooth.rotateZ((rand() - .5) * .3);
      tooth.translate(x, y + u * u * .012 + (down ? -length / 2 : length / 2), z - u * u * .02);
      parts.push(tooth);
    }
    return merge(parts);
  }

  function dress(kind, spec, source) {
    const root = new THREE.Group();
    root.name = 'face';
    root.position.set(...spec.at); root.scale.set(...spec.scale);
    source.updateMatrixWorld(true);
    const meshes = [];
    source.traverse(o => { if (o.isMesh) meshes.push(o); });
    const tint = new THREE.Color(spec.tint);
    for (const original of meshes) {
      // Quantised positions carry their scale on the node: keep that transform with the mesh.
      const material = original.material.clone();
      material.color.multiply(tint); material.metalness = 0; material.roughness = clamp(material.roughness, .38, .85);
      material.metalnessMap = null; material.roughnessMap = null; material.userData.hollowShared = true;
      if (spec.front) material.side = THREE.FrontSide;
      if (/Eyeball/.test(material.name)) { material.emissive = new THREE.Color(0x5c5a4e); material.roughness = .2; }
      // The loaded geometry may already be dressed for another creature (the two skull faces).
      const geometry = original.geometry;
      if (!geometry.userData.hollowShared) ownMorphs(geometry);
      const mesh = new THREE.Mesh(shared(geometry), material);
      original.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.name = 'face:skin';
      mesh.castShadow = false; mesh.receiveShadow = true;
      root.add(mesh);
    }
    root.updateMatrixWorld(true);
    // Measured in the head's own space, before the creature's placement applies.
    const probe = new THREE.Group(), copies = root.children.map(m => m.clone());
    probe.add(...copies); probe.updateMatrixWorld(true);
    if (spec.eyes) {
      const e = spec.eyes, parts = [];
      for (const side of [-1, 1]) {
        const x = side * e.x, z = clamp(depthAt(copies, x, e.y, .3), .24, .5);
        const ball = new THREE.SphereGeometry(e.r, 8, 6);
        ball.translate(x, e.y, z + e.deep);
        parts.push(ball);
      }
      const pupils = new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ color: e.color }));
      pupils.name = 'face:eyes'; root.add(pupils);
    }
    if (spec.hair) {
      const strands = new THREE.Mesh(hair(spec.hair), new THREE.MeshStandardMaterial({ color: 0x0c0906, roughness: .55, metalness: 0, side: THREE.DoubleSide }));
      // Loose: it hangs over the body, so shots pass through it and it does not count towards the head's size.
      strands.name = 'face:hair'; strands.userData.hollowLoose = true; root.add(strands);
    }
    if (spec.cavity) {
      const maw = new THREE.Mesh(shared(new THREE.SphereGeometry(1, 16, 12)), new THREE.MeshBasicMaterial({ color: 0x070101 }));
      maw.name = 'face:maw'; maw.position.set(...spec.cavity.at); maw.scale.set(...spec.cavity.size); root.add(maw);
    }
    if (spec.teeth) {
      const material = new THREE.MeshStandardMaterial({ color: 0xb4a076, roughness: .4, metalness: 0 });
      const upper = new THREE.Mesh(teethRow(copies, spec.teeth, spec.teeth.upper, true, 5), material);
      const lower = new THREE.Mesh(teethRow(copies, spec.teeth, spec.teeth.lower, false, 9), material);
      upper.name = 'face:teeth'; lower.name = 'face:lower';
      root.add(upper, lower);
    }
    return root;
  }

  // Loads the heads once. Resolves to true when at least one is ready.
  function load(three) {
    if (loading) return loading;
    THREE = three;
    loading = (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
      const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
      const base = new URL('models/heads/', SCRIPT || location.href), models = new Map();
      await Promise.all([...new Set(Object.values(KINDS).map(k => k.model))].map(async name => {
        try { models.set(name, (await loader.loadAsync(stamped(new URL(name + '.glb', base).href))).scene); }
        catch (error) { console.warn('[The Hollow] head model skipped:', name, error); }
      }));
      for (const [kind, spec] of Object.entries(KINDS)) if (models.has(spec.model)) templates.set(kind, dress(kind, spec, models.get(spec.model)));
      return templates.size > 0;
    })().catch(error => { console.warn('[The Hollow] head models unavailable:', error); return false; });
    return loading;
  }

  /* ---------- behaviour ---------- */
  // One controller per creature. `group` is its visuals.js model.
  function create(group, kind, seed) {
    const spec = KINDS[kind] || KINDS.stalker, u = group.userData;
    let face = null, skins = [], eyes = null, maw = null, lower = null;
    let gape = 0, stare = 0, lookYaw = 0, lookPitch = 0, aimYaw = 0, aimPitch = 0, nextLook = 0, tilt = 0;
    let burst = 0, nextBurst = 2 + hash(seed, 1) * 6, clock = 0, side = hash(seed, 2) < .5 ? -1 : 1;

    // Swaps the procedural head and jaw for the loaded one. Safe to call again; false until the model is in.
    function attach() {
      if (face) return true;
      const template = templates.get(kind);
      if (!template || !u.head) return false;
      for (const part of [u.head, u.jaw]) if (part) for (const child of part.children) if (child.isMesh) child.visible = false;
      face = template.clone();
      skins = face.children.filter(c => c.name === 'face:skin');
      eyes = face.children.find(c => c.name === 'face:eyes') || null;
      maw = face.children.find(c => c.name === 'face:maw') || null;
      lower = face.children.find(c => c.name === 'face:lower') || null;
      u.head.add(face);
      pose(gape);
      return true;
    }
    function pose(k) {
      for (const mesh of skins) if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length) mesh.morphTargetInfluences[0] = k;
      if (maw) {
        const c = spec.cavity;
        maw.position.y = c.at[1] - c.open[0] * k; maw.scale.y = c.size[1] + c.open[1] * k;
      }
      if (lower) {
        const j = spec.jaw, a = j.angle * k, hy = j.hinge[0], hz = j.hinge[1];
        lower.rotation.x = a;
        lower.position.set(0, hy - (hy * Math.cos(a) - hz * Math.sin(a)) - j.drop * k, hz - (hy * Math.sin(a) + hz * Math.cos(a)) + .03 * k);
      }
    }

    // After HollowMonsterAnim.apply (which rewrites every joint each frame, so offsets here never pile up).
    // s: { voice (0..1 | null), mouth, lunge, chasing, stalking, watched, dead, dormant, kill, still (QA freeze),
    //      effects, lookX, lookY, lookZ }. Returns true on the frame a convulsion starts.
    function update(dt, s) {
      clock += dt;
      let began = false, want;
      const alive = !s.dead && !s.dormant;
      stare = clamp(stare + (alive && s.watched ? dt : -dt * 2.5), 0, 2.2);
      if (s.kill) want = .92 + .08 * Math.sin(clock * 43);
      else if (s.dead) want = u.jaw && !u.jaw.visible ? 1 : .38; // a jaw shot off leaves the mouth hanging open
      else if (s.dormant) want = .05;
      else {
        want = clamp((s.mouth || 0) * .45, 0, 1);
        if (s.voice != null) want = Math.max(want, Math.pow(s.voice, .7));
        want = Math.max(want, smooth(.2, 2, stare) * .95);
        if (s.lunge > .1) want = Math.max(want, .75 + .25 * s.lunge);
        else if (s.chasing) want = Math.max(want, .3 + .06 * Math.sin(clock * 29 + seed));
      }
      gape += (want - gape) * (1 - Math.exp(-dt * (want > gape ? 22 : 7)));
      pose(gape);
      if (eyes) eyes.visible = alive || !!s.kill;

      const head = u.head;
      if (!head || s.dead || s.still) return false;
      if (s.dormant) {
        // A sleeper that is not quite still: one small jerk, now and then.
        const slot = Math.floor(clock / 3.7), phase = clock - slot * 3.7;
        if (s.effects && hash(seed, slot) < .22 && phase < .18) head.rotation.y += (hash(seed + 3, Math.floor(phase * 40)) - .5) * .7;
        return false;
      }
      // Finding you: it does not turn smoothly. The head holds, then is suddenly somewhere else.
      nextLook -= dt;
      if (nextLook <= 0) {
        nextLook = s.chasing ? .09 + Math.random() * .12 : .35 + Math.random() * 1.1;
        let yaw = 0, pitch = 0;
        if (s.lookX != null) {
          group.updateWorldMatrix(true, false);
          const at = group.worldToLocal(look.set(s.lookX, s.lookY, s.lookZ));
          const dy = at.y - (u.headHeight || 2), flat = Math.hypot(at.x, at.z);
          if (flat < 16) { yaw = clamp(Math.atan2(at.x, at.z), -2.3, 2.3); pitch = clamp(Math.atan2(dy, flat), -.7, .55); }
        }
        aimYaw = yaw; aimPitch = pitch;
      }
      const snap = 1 - Math.exp(-dt * 24);
      lookYaw += (aimYaw - lookYaw) * snap; lookPitch += (aimPitch - lookPitch) * snap;
      tilt += (((s.watched || s.stalking) ? side * (.35 + .8 * smooth(0, 1.8, stare)) : 0) - tilt) * (1 - Math.exp(-dt * 2.2));
      if (!s.kill) {
        head.rotation.y += lookYaw * .85;
        head.rotation.x -= lookPitch * .7;
        head.rotation.z += tilt;
      }
      if (!s.effects) return false;
      // Convulsions: the whole head becomes a blur for a moment, the arms jerking with it.
      nextBurst -= dt;
      if (nextBurst <= 0) {
        burst = .22 + Math.random() * .4;
        nextBurst = (s.chasing ? 1.6 : 3.5) + Math.random() * (s.chasing ? 2.5 : 7);
        if (Math.random() < .3) side = -side;
        began = true;
      }
      burst = Math.max(0, burst - dt);
      const force = s.kill ? .2 : burst > 0 ? 1 : 0;
      if (force) {
        const f = Math.floor(clock * 32);
        const n = k => (hash(seed + k, f) - .5) * 2 * force;
        head.rotation.y += n(11) * .55; head.rotation.z += n(12) * .4; head.rotation.x += n(13) * .22;
        if (u.neck) u.neck.rotation.z += n(14) * .12;
        if (!s.kill) {
          if (u.armL) u.armL.rotation.z -= Math.abs(n(15)) * .22;
          if (u.armR) u.armR.rotation.z += Math.abs(n(16)) * .22;
          for (const elbow of u.elbows || []) elbow.rotation.x -= Math.abs(n(17)) * .35;
        }
      }
      return began;
    }
    let look = null;
    function ready(three) { THREE = THREE || three; look = new three.Vector3(); return api; }
    const api = Object.freeze({ attach, update, ready, get gape() { return gape; }, get attached() { return !!face; } });
    return api;
  }

  global.HollowHeads = Object.freeze({
    load, KINDS: Object.freeze(Object.keys(KINDS)),
    create: (three, group, kind, seed) => create(group, kind, seed | 0).ready(three)
  });
})(window);
