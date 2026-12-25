/* The co-op survivor as partners see them: a real rigged operator (two outfits) moved by motion capture, not the
   procedural capsule body. The bodies are Sketchfab models by jeandiz (CC BY 4.0), baked offline into one draw call
   each (scripts/models/survivor.mjs); the motion is Quaternius's Universal Animation Library 1 and 2 (CC0),
   retargeted offline onto their skeleton (scripts/models/survivor-moves.mjs). Credits: models/survivors/CREDITS.html.
   On top of the clips the game lays its own layers every frame: the legs turn toward the way the body moves (played
   backwards for a backpedal) and stay planted while the body turns on the spot until the twist is too much, the
   chest keeps facing the aim, the spine follows the look up and down, the carried weapon rides at the chest with both
   hands put on it by two-bone IK (the support hand goes to the magazine for a reload), fingers close round the grips,
   a shot kicks the chest and a blow twists it. Going down throws the body back off its feet, a revive gets it up
   again, a death drops it; downed, carried across a partner's shoulders, seated, driving, kneeling in a pickup bed and
   reviving are poses of their own.
   dress() takes the procedural survivor (visuals.js makeSurvivor) and keeps its whole interface (weapons, torch,
   animate, fire, flinch, setWeapon, state): until the models arrive and their pipelines are built, or if they never
   are, the procedural body stays. The files load once, lazily, the first time a body is dressed (co-op, or QA); the
   low tier loads lighter bodies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowSurvivors = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smoothstep = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

  // The files under models/survivors/: one body per outfit (lite: the low tier's), and the shared moves.
  const FILES = Object.freeze({ bodies: Object.freeze(['operator-black', 'operator-flora']), moves: 'moves', lite: '-lite' });
  // Ground speed (m/s) each in-place clip's stride covers at its own pace: playback is scaled to the real speed.
  const GAIT = Object.freeze({ walk: 1.45, jog: 3.4, sprint: 6.2, crouch: 1.15 });
  const GROUND = Object.freeze(['idle', 'walk', 'jog', 'sprint', 'crouchIdle', 'crouchWalk', 'slide']);
  // Whole-body poses that take over from the ground clips: [clip, blend rate /s, placement]. Placements: 'stand'
  // (the clip where it is), 'seat' (hips on the seat mark), 'bed' (kneeling on a pickup bed), 'centre' (hips over the
  // body's spot), 'shoulder' (face down across a carrier's shoulders, the body's middle on the spot).
  const POSES = Object.freeze({ down: Object.freeze(['downed', 6, 'stand']), dead: Object.freeze(['dead', 6, 'stand']),
    carried: Object.freeze(['dead', 7, 'shoulder']), sit: Object.freeze(['sit', 6, 'seat']), drive: Object.freeze(['drive', 6, 'seat']),
    kneel: Object.freeze(['kneel', 5, 'bed']), revive: Object.freeze(['kneel', 5, 'centre']) });
  // One-shot moves on the way into or out of a pose: [clip, playback speed].
  const MOVES = Object.freeze({ fall: Object.freeze(['knockback', 1]), rise: Object.freeze(['getUp', 1.15]), die: Object.freeze(['death', 1.1]) });
  // The held kneel: the part of the kneeling clip between kneeling down and getting up (frames at 30 fps), ping-ponged.
  const KNEEL_HOLD = Object.freeze([27, 120]);
  // Seconds between steps for a body nobody can see (not drawn last frame, in the view or a shadow pass).
  const UNSEEN_STEP = 0.2;
  // Where the weapon rides, in the chest's aim frame (x right, y up, -z ahead), resting and aimed: [x, y, z, ax, ay, az].
  const HANDGUNS = Object.freeze(['pistol', 'magnum', 'flare']);
  const MOUNT = Object.freeze({ long: Object.freeze([0.11, -0.12, -0.2, 0.07, -0.03, -0.17]), hand: Object.freeze([0.05, -0.1, -0.34, 0.02, -0.03, -0.38]),
    lmg: Object.freeze([0.12, -0.16, -0.16, 0.08, -0.06, -0.15]) });

  /* ---------- pure: the legs and the poses ---------- */
  // Weights of the ground clips for a speed (m/s) and stance (crouch, slide 0..1), and the stride-matched rates.
  function gait(speed, crouch, slide, out) {
    out = out || {};
    const s = Math.max(0, Number(speed) || 0), c = clamp(Number(crouch) || 0, 0, 1), sl = clamp(Number(slide) || 0, 0, 1);
    const moving = smoothstep(0.08, 0.55, s);
    let walk = 0, jog = 0, sprint = 0;
    if (s <= GAIT.walk) walk = 1;
    else if (s <= GAIT.jog) { const k = smoothstep(GAIT.walk, GAIT.jog, s); walk = 1 - k; jog = k; }
    else { const k = smoothstep(GAIT.jog, GAIT.sprint, s); jog = 1 - k; sprint = k; }
    const stand = (1 - c) * (1 - sl), low = c * (1 - sl);
    out.idle = stand * (1 - moving); out.walk = stand * moving * walk; out.jog = stand * moving * jog; out.sprint = stand * moving * sprint;
    out.crouchIdle = low * (1 - moving); out.crouchWalk = low * moving; out.slide = sl;
    // Stride-matched playback: each clip's pace (the shared phase runs at their weighted cycle rate).
    out.rWalk = clamp(s / GAIT.walk, 0.55, 1.7); out.rJog = clamp(s / GAIT.jog, 0.6, 1.5); out.rSprint = clamp(s / GAIT.sprint, 0.7, 1.35);
    out.rCrouch = clamp(s / GAIT.crouch, 0.5, 1.8);
    return out;
  }
  // Which way the legs face for a velocity in the body's frame (lx right, lz back: forward is -z). yaw: the turn of
  // the hips (rad, + to the left, about +y), dir: 1 forward, -1 a backpedal (the clips play backwards).
  function heading(lx, lz, out) {
    out = out || {};
    const s = Math.hypot(lx, lz);
    if (!(s > 0.25)) { out.yaw = 0; out.dir = 1; out.angle = 0; return out; }
    const a = Math.atan2(lx, -lz);           // 0 ahead, +PI/2 to the right
    out.angle = a;
    if (Math.abs(a) <= 1.75) { out.dir = 1; out.yaw = clamp(-a, -1.25, 1.25) || 0; }
    else { out.dir = -1; out.yaw = clamp(-wrap(a - Math.sign(a) * Math.PI), -1.25, 1.25) || 0; }
    return out;
  }
  // The pose a partner's state asks for (one at a time, by priority), or '' for the ground clips.
  function poseFor(input) {
    const i = input || {};
    if (i.dead) return 'dead';
    if (i.down) return i.carried ? 'carried' : 'down';
    if (i.seat === 'drive' || i.seat === 'sit' || i.seat === 'kneel') return i.seat;
    if (i.revive) return 'revive';
    return '';
  }
  // The one-shot move between two poses, or '': thrown off the feet going down, dropping on a death, getting up.
  // Only from the feet (or a kneel beside a partner): a fall from a seat or a shoulder just blends.
  const LYING = Object.freeze(['down', 'dead', 'carried']), FOOT = Object.freeze(['', 'revive']);
  function moveFor(from, to) {
    if (to === 'down' && FOOT.includes(from)) return 'fall';
    if (to === 'dead' && FOOT.includes(from)) return 'die';
    if (FOOT.includes(to) && (from === 'down' || from === 'dead')) return 'rise';
    return '';
  }
  const handgun = kind => HANDGUNS.includes(kind);
  const mountOf = kind => handgun(kind) ? MOUNT.hand : kind === 'lmg' || kind === 'minigun' ? MOUNT.lmg : MOUNT.long;

  /* ---------- the bodies ---------- */
  function create(THREE, options) {
    const opt = Object.assign({ base: 'models/survivors/', lite: false, root: SCRIPT || (typeof location !== 'undefined' ? location.href : ''), compile: null }, options);
    let loading = null, assets = null, failed = false;
    const waiting = [], dressed = new Set();
    const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
    const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m3 = new THREE.Matrix4(), _m4 = new THREE.Matrix4();
    const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), Z = new THREE.Vector3(0, 0, 1);

    const lit = [], glow = new THREE.Color(0, 0, 0);   // see light()
    function load() {
      if (loading) return loading;
      loading = (async () => {
        const [{ GLTFLoader }, { MeshoptDecoder }, skeleton] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/utils/SkeletonUtils.js')]);
        const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
        const base = new URL(opt.base, opt.root), suffix = opt.lite ? FILES.lite : '';
        const get = name => loader.loadAsync(stamped(new URL(name + '.glb', base).href));
        const [moves, ...bodies] = await Promise.all([get(FILES.moves), ...FILES.bodies.map(b => get(b + suffix))]);
        const clips = new Map();
        for (const c of moves.animations) { if (!(c.duration > 0)) c.duration = 1; clips.set(c.name, c); }
        if (clips.has('kneel')) clips.set('kneel', THREE.AnimationUtils.subclip(clips.get('kneel'), 'kneel', KNEEL_HOLD[0], KNEEL_HOLD[1], 30));
        const scenes = bodies.map(g => {
          g.scene.traverse(o => {
            if (!o.isMesh) return;
            o.castShadow = true; o.receiveShadow = true;
            const m = o.material; if (m.map && m.emissive && !m.emissiveMap) { m.emissiveMap = m.map; m.emissive.copy(glow); lit.push(m); }
            // Culled by a sphere that holds every pose (lying, over a shoulder), not the bind pose's.
            if (o.isSkinnedMesh) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.7);
          });
          return g.scene;
        });
        assets = { scenes, clips, clone: skeleton.clone };
        for (const fn of waiting.splice(0)) fn();
        return true;
      })().catch(error => { failed = true; console.warn('[The Hollow] survivor models unavailable:', error); return false; });
      return loading;
    }

    // Dress a procedural survivor (makeSurvivor) in a rigged body; variant picks the outfit.
    function dress(avatar, variant) {
      const ud = avatar && avatar.userData;
      if (!ud || ud.kind !== 'survivor') return null;
      if (ud.dressed) return ud.dressed;
      const ctl = { ready: false, building: false, avatar, variant: Math.abs(variant | 0), frames: 0, drawn: false, owed: 0, always: false };
      ud.dressed = ctl; dressed.add(ctl);
      const proc = { animate: ud.animate, fire: ud.fire, flinch: ud.flinch };
      ctl.proc = proc;
      // A body that was not drawn last frame (off screen, and no shadow in view) steps a few times a second, carrying
      // the time over, so it is never far behind when it comes back into view; `always` (QA) steps every frame.
      ud.animate = (input, dt) => {
        ctl.last = input || {};
        if (!ctl.ready) return proc.animate(ctl.last, dt || 0);
        ctl.owed += dt || 0;
        const drawn = ctl.drawn; ctl.drawn = false;
        if (!drawn && !ctl.always && ctl.owed < UNSEEN_STEP) return ctl;
        const d = ctl.owed; ctl.owed = 0;
        return step(ctl, ctl.last, d);
      };
      ud.flinch = dirX => { proc.flinch(dirX); if (ctl.ready) ctl.hit = Math.min(1, ctl.hit + 0.8); };
      const attach = () => { try { build(ctl); } catch (error) { console.warn('[The Hollow] survivor body skipped:', error); } };
      if (assets) attach(); else if (!failed) { waiting.push(attach); load(); }
      return ctl;
    }

    function build(ctl) {
      const avatar = ctl.avatar;
      const body = assets.clone(assets.scenes[ctl.variant % assets.scenes.length]);
      body.name = 'survivor-body';
      const bones = {}, list = []; let mesh = null;
      body.traverse(o => { if (o.isBone) { bones[o.name] = o; list.push(o); } if (o.isSkinnedMesh) mesh = o; });
      const need = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
        'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'];
      for (const n of need) if (!bones[n]) throw new Error('survivor body has no ' + n);
      if (!mesh) throw new Error('survivor body has no skinned mesh');
      // Bind-pose facts, read in the model's own frame (no parent yet: its world is its own space).
      body.updateMatrixWorld(true);
      const axis = b => { const c = b.children.find(k => k.isBone); return c ? c.position.clone().normalize() : new THREE.Vector3(0, 1, 0); };
      const length = (a, b) => bones[a].getWorldPosition(_v1).distanceTo(bones[b].getWorldPosition(_v2));
      const hand = side => {
        const H = bones[side + 'Hand'], q = H.getWorldQuaternion(new THREE.Quaternion()), finger = axis(H);
        // A-pose: the palms face the thighs (left hand toward +x, right toward -x in the model's frame).
        const fw = finger.clone().applyQuaternion(q), palm = new THREE.Vector3(side === 'Left' ? -1 : 1, 0, 0);
        palm.addScaledVector(fw, -palm.dot(fw)).normalize();
        const palmLocal = palm.clone().applyQuaternion(q.clone().invert());
        const mid = bones[side + 'HandMiddle1'];
        const centre = (mid ? mid.position.clone().multiplyScalar(0.8) : finger.clone().multiplyScalar(0.07)).addScaledVector(palmLocal, 0.02);
        const fingers = [];
        for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (const k of [1, 2, 3]) {
          const b = bones[side + 'Hand' + f + k]; if (!b) continue;
          const bq = b.getWorldQuaternion(new THREE.Quaternion()), dir = axis(b).applyQuaternion(bq);
          const bend = new THREE.Vector3().crossVectors(dir, palm).normalize().applyQuaternion(bq.clone().invert());
          fingers.push({ bone: b, rest: b.quaternion.clone(), bend, thumb: f === 'Thumb', k });
        }
        return { finger, palm: palmLocal, centre, fingers, upper: length(side + 'Arm', side + 'ForeArm'), fore: length(side + 'ForeArm', side + 'Hand') };
      };
      const hands = { Left: hand('Left'), Right: hand('Right') };
      const mixer = new THREE.AnimationMixer(body), act = {};
      for (const [name, clip] of assets.clips) { const a = mixer.clipAction(clip); a.enabled = true; a.setEffectiveWeight(0); a.play(); act[name] = a; }
      if (act.kneel) act.kneel.setLoop(THREE.LoopPingPong, Infinity);
      for (const m of Object.values(MOVES)) { const a = act[m[0]]; if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
      // Where each pose puts the hips (the model's frame), so the placements can set them on a seat or a shoulder.
      const sample = name => { for (const a of Object.values(act)) a.setEffectiveWeight(0); act[name].setEffectiveWeight(1); act[name].time = 0; mixer.update(0); body.updateMatrixWorld(true); };
      const hipsAt = {}, headAt = {};
      for (const p of Object.values(POSES)) if (act[p[0]] && !hipsAt[p[0]]) {
        sample(p[0]);
        hipsAt[p[0]] = bones.Hips.getWorldPosition(new THREE.Vector3());
        headAt[p[0]] = bones.Head.getWorldPosition(new THREE.Vector3());
      }
      for (const a of Object.values(act)) a.setEffectiveWeight(0);
      // The models face +z; the game's bodies face -z.
      const holder = new THREE.Group(); holder.name = 'survivor-holder'; holder.rotation.y = Math.PI; holder.add(body); holder.visible = false;
      // Friendly marks: the blue strobes that keep a partner from reading as a creature in the dark.
      const strobeMat = new THREE.MeshBasicMaterial({ color: 0x6fb0ff, toneMapped: false, fog: false });
      const strobeGeo = new THREE.BoxGeometry(0.03, 0.018, 0.03);
      const strobe = (bone, x, y, z) => { const m = new THREE.Mesh(strobeGeo, strobeMat); m.position.set(x, y, z); m.castShadow = false; bone.add(m); return m; };
      const headTop = bones.HeadTop_End ? bones.HeadTop_End.position.length() : 0.2;
      strobe(bones.Head, 0, headTop * 0.92, -0.07); strobe(bones.Spine2, 0, 0.16, -0.17);
      avatar.add(holder);
      // Drawn this frame (the view or a shadow pass): the next step is a full one.
      mesh.onBeforeRender = () => { ctl.drawn = true; };
      Object.assign(ctl, { holder, body, bones, list, clean: list.map(b => b.quaternion.clone()), mesh, mixer, act, hands, hipsAt, headAt,
        phase: 0, w: Object.fromEntries(Object.keys(POSES).map(k => [k, 0])), pose: '', move: '', moveT: 0, moveW: 0, moveA: null, dir: 1,
        legWorld: null, turning: false, hit: 0, gait: {}, head: {}, grip: 0, slide: 0, crouchW: 0, t: 0, place: new THREE.Vector3(), placeQ: new THREE.Quaternion() });
      // Pipelines first, then the switch: a body's first sight builds nothing in that frame.
      ctl.building = true;
      let pending = null;
      if (typeof opt.compile === 'function') {
        holder.visible = true; holder.updateMatrixWorld(true);
        try { pending = opt.compile(holder); } catch (error) { pending = null; }
        holder.visible = false;
      }
      Promise.resolve(pending).catch(() => {}).then(() => wear(ctl));
    }

    // The procedural body steps aside: its aim frame (weapons, torch) now rides the rigged chest.
    function wear(ctl) {
      const ud = ctl.avatar.userData;
      ctl.avatar.add(ud.aim);
      ud.hips.visible = false;
      for (const l of ud.legs) { l.foot.visible = false; l.pad.visible = false; l.thigh.visible = false; l.shin.visible = false; }
      for (const a of ud.arms) { a.hand.visible = false; a.upper.visible = false; a.fore.visible = false; }
      ctl.holder.visible = true; ctl.building = false; ctl.ready = true;
      step(ctl, ctl.last || {}, 0);
    }

    // Turn a bone by a world-space rotation (about its own origin).
    function turnWorld(bone, q) {
      bone.parent.getWorldQuaternion(_q3);
      _q2.copy(_q3).invert().multiply(q).multiply(_q3);
      bone.quaternion.premultiply(_q2);
    }
    function setWorldQuat(bone, q) { bone.parent.getWorldQuaternion(_q3); bone.quaternion.copy(_q3.invert().multiply(q)); }
    // Point a bone's axis (toward its child) along a world direction, by the least rotation from where it is.
    function aimBone(bone, axisLocal, dirWorld, weight) {
      bone.getWorldQuaternion(_q1);
      _v4.copy(axisLocal).applyQuaternion(_q1).normalize();
      _q2.setFromUnitVectors(_v4, _v5.copy(dirWorld).normalize());
      if (weight < 1) _q2.slerp(_q3.identity(), 1 - weight);
      _q1.premultiply(_q2); setWorldQuat(bone, _q1);
    }
    // Hand frame in world space from a finger direction and palm normal (world), for a hand's bind axes.
    function handQuat(h, finger, palm, out) {
      const f = _v1.copy(finger).normalize(), p = _v2.copy(palm).addScaledVector(f, -palm.dot(f)).normalize(), s = _v3.crossVectors(f, p);
      _m4.makeBasis(f, p, s);
      const fl = h.finger, pl = _v4.copy(h.palm).addScaledVector(fl, -h.palm.dot(fl)).normalize(), sl = _v5.crossVectors(fl, pl);
      _m3.makeBasis(fl, pl, sl).transpose();
      return out.setFromRotationMatrix(_m4.multiply(_m3)).normalize();
    }
    // Two-bone IK: shoulder bone `upper`, elbow `fore`, wrist `handBone`; wrist to `target` (world), the elbow bent
    // toward `pole` (world direction); the hand then takes world rotation `hq` (if given).
    const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _T = new THREE.Vector3(), _D = new THREE.Vector3(), _B = new THREE.Vector3(), _A = new THREE.Vector3();
    function reach(upper, fore, handBone, h, target, pole, hq, weight) {
      upper.getWorldPosition(_S);
      const l1 = h.upper, l2 = h.fore;
      _D.subVectors(target, _S); const len = _D.length();
      if (len < 1e-5) return;
      _D.divideScalar(len);
      const r = clamp(len, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
      const along = (l1 * l1 - l2 * l2 + r * r) / (2 * r), hgt = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      _B.copy(pole).addScaledVector(_D, -pole.dot(_D)); if (_B.lengthSq() < 1e-8) _B.set(0, -1, 0); _B.normalize();
      _E.copy(_S).addScaledVector(_D, along).addScaledVector(_B, hgt);
      _T.copy(_S).addScaledVector(_D, r);
      aimBone(upper, fore.position, _A.subVectors(_E, _S), weight);
      fore.getWorldPosition(_E);
      aimBone(fore, handBone.position, _A.subVectors(_T, _E), weight);
      if (hq) { if (weight < 1) { handBone.getWorldQuaternion(_q1); _q1.slerp(hq, weight); setWorldQuat(handBone, _q1); } else setWorldQuat(handBone, hq); }
    }
    // Fingers closed round a grip (from straight, by joint), blended over the clip's own hand by `weight`.
    function curl(h, amount, thumb, weight) {
      for (const f of h.fingers) {
        const a = f.thumb ? thumb * (f.k === 1 ? 0.25 : 0.45) : amount * (f.k === 1 ? 0.55 : f.k === 2 ? 0.75 : 0.5);
        _q1.setFromAxisAngle(f.bend, a); _q2.copy(f.rest).multiply(_q1);
        f.bone.quaternion.slerp(_q2, weight);
      }
    }

    // Grip frames in the weapon's own space (x right, y up, -z along the barrel): finger direction, palm normal.
    const GRIP = {
      right: [new THREE.Vector3(0, -0.55, -0.83), new THREE.Vector3(-1, 0, 0)],
      left: [new THREE.Vector3(0.6, 0.05, -0.8), new THREE.Vector3(0.3, 1, 0.05)],
      cup: [new THREE.Vector3(0.15, -0.6, -0.78), new THREE.Vector3(1, 0, 0)]
    };
    const POLE = { Left: new THREE.Vector3(-0.85, -1, 0.35), Right: new THREE.Vector3(0.75, -1, 0.5), carry: new THREE.Vector3(0.6, -0.6, 0.6) };
    const _gq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _grip = new THREE.Vector3(), _pole = new THREE.Vector3();
    const _rq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _chest = new THREE.Vector3(), _right = new THREE.Vector3();
    const _f = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Vector3(), _pq = new THREE.Quaternion(), _pp = new THREE.Vector3();
    const BASE_Q = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);

    // Where a pose puts the holder (avatar space): position into `pos`, rotation into `q`.
    function placement(ctl, name, input, pos, q) {
      const p = POSES[name], hips = ctl.hipsAt[p[0]];
      q.copy(BASE_Q); pos.set(0, 0, 0);
      if (!hips) return;
      const kind = p[2];
      if (kind === 'seat' || kind === 'bed' || kind === 'centre') {
        _v1.copy(hips).applyQuaternion(q);
        const lift = kind === 'seat' ? (input.seatLift === undefined ? 0.54 : input.seatLift) - _v1.y : kind === 'bed' ? (input.kneelLift === undefined ? 0.42 : input.kneelLift) : 0;
        pos.set(-_v1.x, lift, -_v1.z);
      } else if (kind === 'shoulder') {
        // Face down across the shoulders: head toward the avatar's -z, rolled over, the middle on the spot.
        const head = ctl.headAt[p[0]], yaw = Math.atan2(head.x - hips.x, head.z - hips.z);
        q.setFromAxisAngle(UP, Math.PI - yaw); _q1.setFromAxisAngle(Z, Math.PI); q.premultiply(_q1);
        _v1.copy(hips).applyQuaternion(q);
        pos.set(-_v1.x, 0.12 - _v1.y, -_v1.z);
      }
    }

    function step(ctl, input, dt) {
      const ud = ctl.avatar.userData, st = ud.state, B = ctl.bones, w = ctl.w, A = ctl.act;
      dt = clamp(dt, 0, UNSEEN_STEP + 0.05); ctl.t += dt; ctl.frames++;
      // Back to the clips' own pose: the layers below write on top of it every frame, never on last frame's result.
      for (let i = 0; i < ctl.list.length; i++) ctl.list[i].quaternion.copy(ctl.clean[i]);
      const yaw = Number(input.yaw) || 0, vx = Number(input.vx) || 0, vz = Number(input.vz) || 0;
      const lx = vx * Math.cos(yaw) - vz * Math.sin(yaw), lz = vx * Math.sin(yaw) + vz * Math.cos(yaw), speed = Math.hypot(lx, lz);
      const k = rate => ease(rate, dt);
      const pose = poseFor(input);
      // The procedural state the game reads (label height, seated checks) and the timers it owns.
      st.t += dt; st.walk += (smoothstep(0.08, 0.6, speed) - st.walk) * k(10);
      st.run += ((input.run && speed > 1.5 ? 1 : 0) - st.run) * k(6);
      st.crouch += ((input.crouch || pose === 'sit' || pose === 'drive' || pose === 'kneel' ? 1 : 0) - st.crouch) * k(10);
      st.aim += ((input.aim ? 1 : 0) - st.aim) * k(12);
      st.reload += ((input.reload ? 1 : 0) - st.reload) * k(8);
      st.kick *= Math.exp(-dt * 16); st.flinch *= Math.exp(-dt * 7);
      if (st.flash > 0) { st.flash -= dt; if (st.flash <= 0) ud.weapons[st.weapon].userData.muzzleFlash.visible = false; }
      ctl.hit *= Math.exp(-dt * 6);
      // A driver who shoots has the gun up in one hand; the other stays on the wheel.
      ctl.shoot = (ctl.shoot || 0) + ((pose === 'drive' && input.shoot ? 1 : 0) - (ctl.shoot || 0)) * k(12);

      // Pose changes, with their one-shot moves.
      if (pose !== ctl.pose) {
        const mv = moveFor(ctl.pose, pose);
        if (mv && A[MOVES[mv][0]]) {
          if (ctl.moveA && ctl.moveA !== A[MOVES[mv][0]]) ctl.moveA.setEffectiveWeight(0);
          ctl.move = mv; ctl.moveT = 0; ctl.moveA = A[MOVES[mv][0]]; ctl.moveA.reset(); ctl.moveA.timeScale = MOVES[mv][1];
          // A death or a fall from a seat or a kneel starts at once; from the feet it blends in quickly.
          ctl.moveW = mv === 'rise' ? 1 : Math.max(ctl.moveW, 0.35);
          // Already lying when the move starts (a fall seen mid-way): the lying pose snaps in under it.
          if (mv === 'rise') for (const p in w) w[p] = 0;
        } else if (ctl.move === 'rise' && LYING.includes(pose)) { ctl.moveA.setEffectiveWeight(0); ctl.move = ''; ctl.moveA = null; ctl.moveW = 0; }
        ctl.pose = pose;
      }
      let moveOn = 0;
      if (ctl.move) {
        const clip = ctl.moveA.getClip(), dur = clip.duration / MOVES[ctl.move][1];
        ctl.moveT += dt;
        moveOn = ctl.moveT < dur - 0.12 || ctl.move === 'die' && pose === 'dead' ? 1 : 0;
        if (!moveOn && ctl.moveW < 0.01) { ctl.moveA.setEffectiveWeight(0); ctl.move = ''; ctl.moveA = null; }
      }
      ctl.moveW += (moveOn - ctl.moveW) * k(moveOn ? 14 : 7);
      const mw = ctl.move ? ctl.moveW : 0;
      // While a fall or a death plays, its pose waits underneath; a rise climbs into the ground clips.
      for (const p in POSES) {
        const target = p === pose ? 1 : 0;
        w[p] += (target - w[p]) * (ctl.move && mw > 0.5 && target && ctl.move !== 'rise' ? 1 : k(POSES[p][1]));
      }
      let poseSum = 0; for (const p in POSES) poseSum += w[p];
      const ground = Math.max(0, 1 - poseSum);

      // The legs: toward the motion; standing, they stay planted while the body turns until the twist is too much.
      if (ctl.legWorld === null) ctl.legWorld = yaw;
      const moving = smoothstep(0.1, 0.6, speed);
      heading(lx, lz, ctl.head);
      if (speed > 0.3) ctl.dir = ctl.head.dir;
      let legTarget;
      if (pose || mw > 0.3) { ctl.legWorld = yaw; ctl.turning = false; legTarget = yaw; }
      else if (moving > 0.05) { ctl.turning = false; legTarget = yaw + ctl.head.yaw; }
      else {
        const twist = wrap(ctl.legWorld - yaw);
        if (Math.abs(twist) > 0.75) ctl.turning = true;
        if (ctl.turning && Math.abs(twist) < 0.06) ctl.turning = false;
        legTarget = ctl.turning ? yaw : ctl.legWorld;
      }
      ctl.legWorld += wrap(legTarget - ctl.legWorld) * k(moving > 0.05 ? 9 : 7);
      const hipYaw = clamp(wrap(ctl.legWorld - yaw), -1.3, 1.3);
      // Ground clips: weights by speed and stance, one shared stride phase (a turn on the spot takes small steps).
      const gs = Math.max(speed, ctl.turning ? 0.85 : 0);
      ctl.slide += ((input.crouch && speed > 3.2 && !pose ? 1 : 0) - ctl.slide) * k(8);
      ctl.crouchW += ((input.crouch && !pose ? 1 : 0) - ctl.crouchW) * k(9);
      const g = gait(gs, ctl.crouchW, ctl.slide, ctl.gait);
      const strideW = g.walk + g.jog + g.sprint + g.crouchWalk;
      const cycle = (g.walk * g.rWalk / A.walk.getClip().duration + g.jog * g.rJog / A.jog.getClip().duration + g.sprint * g.rSprint / A.sprint.getClip().duration
        + g.crouchWalk * g.rCrouch / A.crouchWalk.getClip().duration) / Math.max(1e-3, strideW);
      ctl.phase = (ctl.phase + dt * cycle * (strideW > 0.01 ? (ctl.turning && moving < 0.05 ? 1 : ctl.dir) : 0) + 1) % 1;
      const gw = ground * (1 - mw);
      const sync = (name, weight) => { const a = A[name]; a.setEffectiveWeight(weight); a.timeScale = 0; a.time = ctl.phase * a.getClip().duration; };
      sync('walk', g.walk * gw); sync('jog', g.jog * gw); sync('sprint', g.sprint * gw); sync('crouchWalk', g.crouchWalk * gw);
      for (const name of ['idle', 'crouchIdle', 'slide']) { A[name].setEffectiveWeight(g[name] * gw); A[name].timeScale = 1; }
      // Poses: their clips weighted by the layer (two poses can share a clip: kneel and revive, dead and carried).
      const clipW = {};
      for (const p in POSES) { const c = POSES[p][0]; clipW[c] = (clipW[c] || 0) + w[p] * (1 - mw); }
      for (const c in clipW) if (A[c]) A[c].setEffectiveWeight(clipW[c]);
      if (ctl.moveA) ctl.moveA.setEffectiveWeight(mw);
      ctl.mixer.update(dt);
      for (let i = 0; i < ctl.list.length; i++) ctl.clean[i].copy(ctl.list[i].quaternion);

      // The pose's place: on a seat, kneeling in a bed, across a carrier's shoulders.
      const H = ctl.holder;
      _pp.set(0, 0, 0); _pq.copy(BASE_Q);
      let acc = ground + mw * (1 - ground);
      for (const p in POSES) {
        const wp = w[p] * (1 - mw);
        if (wp < 1e-3) continue;
        placement(ctl, p, input, _v2, _q2.identity());
        _pp.addScaledVector(_v2, wp); acc += wp; _pq.slerp(_q2, wp / acc);
      }
      H.position.copy(_pp); H.quaternion.copy(_pq);

      // Upper-body layers stand down while lying or carried; seated bodies keep the aim.
      const lying = clamp(w.down + w.dead + w.carried + mw, 0, 1), upright = 1 - lying;
      const handsBusy = clamp(lying + w.drive * (1 - ctl.shoot) + w.revive + (input.carrying ? 1 : 0), 0, 1);
      ctl.avatar.getWorldQuaternion(_wq);
      const right = _right.set(1, 0, 0).applyQuaternion(_wq);
      // Legs toward the motion, chest back toward the aim.
      const turn = hipYaw * gw;
      if (Math.abs(turn) > 1e-4) {
        _rq.setFromAxisAngle(UP, turn); turnWorld(B.Hips, _rq);
        _rq.setFromAxisAngle(UP, -turn * 0.55); turnWorld(B.Spine, _rq);
        _rq.setFromAxisAngle(UP, -turn * 0.45); turnWorld(B.Spine1, _rq);
      }
      // Look up and down through the spine, the rifle blade turning the chest a little to the right; seated, the look
      // turns the chest and head toward where they look.
      const kind = ud.weapons[st.weapon] ? ud.weapons[st.weapon].name : 'rifle', hg = handgun(kind);
      const pitch = clamp(Number(input.pitch) || 0, -1.2, 1.2), look = clamp(Number(input.turn) || 0, -1.4, 1.4) * upright;
      const low = st.run * (1 - st.aim) * (1 - st.reload);
      const lookPitch = pitch * upright * (1 - handsBusy * 0.6);
      const blade = (hg ? 0.12 : 0.38) * (1 - low * 0.5) * upright * (1 - handsBusy);
      for (const [b, share, twist] of [['Spine', 0.25, 0], ['Spine1', 0.3, 0.2], ['Spine2', 0.3, 0.3]]) {
        _rq.setFromAxisAngle(right, -lookPitch * share - st.kick * 0.05 - ctl.hit * 0.1 * upright);
        turnWorld(B[b], _rq);
        const yawTurn = -blade * share + look * twist;
        if (Math.abs(yawTurn) > 1e-4) { _rq.setFromAxisAngle(UP, yawTurn); turnWorld(B[b], _rq); }
      }
      if ((ctl.hit > 0.01 || st.flinch > 0.01) && upright > 0.5) { _rq.setFromAxisAngle(UP, (st.flinchX || 0) * st.flinch * 0.35); turnWorld(B.Spine2, _rq); }
      _rq.setFromAxisAngle(right, -lookPitch * 0.15); turnWorld(B.Neck, _rq);
      if (blade || look) { _rq.setFromAxisAngle(UP, blade * 0.85 + look * 0.5); turnWorld(B.Neck, _rq); }

      // Over a shoulder: the head end and the legs hang down either side, the arms dangle.
      if (w.carried > 0.02) {
        const c = w.carried;
        for (const [b, a] of [['Spine', -0.35], ['Spine1', -0.25], ['Spine2', -0.2], ['Neck', -0.35]]) { _rq.setFromAxisAngle(right, a * c); turnWorld(B[b], _rq); }
        for (const side of ['Left', 'Right']) {
          _rq.setFromAxisAngle(right, 0.75 * c); turnWorld(B[side + 'UpLeg'], _rq);
          _rq.setFromAxisAngle(right, 0.6 * c); turnWorld(B[side + 'Leg'], _rq);
          aimBone(B[side + 'Arm'], B[side + 'ForeArm'].position, DOWN, 0.85 * c);
          aimBone(B[side + 'ForeArm'], B[side + 'Hand'].position, DOWN, 0.9 * c);
        }
      }
      // (No whole-tree matrix update here: every world read below refreshes just its own chain of parents, and the
      // renderer updates the rest. A full pass over the avatar, its holstered guns included, was most of a step.)

      // The weapon rides at the chest, along the look.
      const aim = ud.aim, mount = ud.mount, m = mountOf(kind), a = st.aim;
      B.Spine2.getWorldPosition(_chest); _chest.addScaledVector(UP, 0.07);
      ctl.avatar.worldToLocal(aim.position.copy(_chest));
      aim.rotation.order = 'YXZ';
      aim.rotation.set(lookPitch - low * 0.7 - st.reload * 0.3, low * 0.35 + st.reload * 0.1 + look, 0);
      mount.position.set(m[0] + (m[3] - m[0]) * a, m[1] + (m[4] - m[1]) * a, m[2] + (m[5] - m[2]) * a + 0.05 * st.kick);
      mount.rotation.set(0.09 * st.kick - st.reload * 0.2, 0, st.reload * 0.45);
      const show = handsBusy < 0.5;
      const gun = ud.weapons[st.weapon];
      for (const g2 of ud.weapons) if (g2 !== gun && g2.visible) g2.visible = false;
      if (gun) gun.visible = show;
      ctl.grip += ((show ? 1 : 0) - ctl.grip) * k(10);
      if (gun && ctl.grip > 0.01) {
        gun.getWorldQuaternion(_gq);
        const grips = gun.userData.grips;
        // Firing hand on the grip.
        const hr = ctl.hands.Right;
        handQuat(hr, _f.copy(GRIP.right[0]).applyQuaternion(_gq), _p.copy(GRIP.right[1]).applyQuaternion(_gq), _hq);
        gun.localToWorld(_grip.copy(grips.right));
        _grip.sub(_c.copy(hr.centre).applyQuaternion(_hq));
        _pole.copy(POLE.Right).applyQuaternion(_wq);
        reach(B.RightArm, B.RightForeArm, B.RightHand, hr, _grip, _pole, _hq, ctl.grip);
        curl(hr, 1.25, 0.6, ctl.grip);
        // Support hand on the fore-end (cupping the firing hand on a handgun), or on the magazine for a reload.
        const hl = ctl.hands.Left, frame = hg ? GRIP.cup : GRIP.left;
        handQuat(hl, _f.copy(frame[0]).applyQuaternion(_gq), _p.copy(frame[1]).applyQuaternion(_gq), _hq2);
        gun.localToWorld(_grip.copy(grips.left || grips.right));
        if (st.reload > 0.01 && gun.userData.magazine) {
          gun.userData.magazine.updateWorldMatrix(true, false);
          gun.userData.magazine.localToWorld(_v3.set(0, -0.08 + Math.sin(st.t * 7) * 0.025, 0));
          _grip.lerp(_v3, st.reload);
        }
        _grip.sub(_c.copy(hl.centre).applyQuaternion(_hq2));
        _pole.copy(POLE.Left).applyQuaternion(_wq);
        const both = ctl.grip * (1 - w.drive);
        reach(B.LeftArm, B.LeftForeArm, B.LeftHand, hl, _grip, _pole, _hq2, both);
        curl(hl, 1.0, 0.4, both);
      } else if (input.carrying && upright > 0.5) {
        // Carrying a partner: the right hand up on the body across the shoulders.
        B.RightArm.getWorldPosition(_grip);
        _grip.addScaledVector(UP, 0.2).addScaledVector(right, 0.06).addScaledVector(_v1.set(0, 0, -1).applyQuaternion(_wq), 0.1);
        _pole.copy(POLE.carry).applyQuaternion(_wq);
        reach(B.RightArm, B.RightForeArm, B.RightHand, ctl.hands.Right, _grip, _pole, null, 1);
        curl(ctl.hands.Right, 0.9, 0.5, 1);
      }
      return ctl;
    }

    // Light from nowhere on their own colours, for a level so bright that dark clothes would be a hole in it. null: none.
    function light(color) { if (color ? glow.equals(color) : !glow.getHex()) return; if (color) glow.copy(color); else glow.setRGB(0, 0, 0); for (const m of lit) m.emissive.copy(glow); }
    function snapshot() {
      return { loaded: !!assets, failed, lite: !!opt.lite, dressed: dressed.size, ready: [...dressed].filter(c => c.ready).length,
        clips: assets ? [...assets.clips.keys()] : [] };
    }
    return { load, dress, light, snapshot, get ready() { return !!assets; }, get failed() { return failed; } };
  }

  // What a dressed body is doing, for QA.
  function describe(avatar) {
    const c = avatar && avatar.userData && avatar.userData.dressed;
    if (!c || !c.ready) return { ready: false, building: !!(c && c.building) };
    const weights = {}; for (const k in c.w) if (c.w[k] > 0.01) weights[k] = Math.round(c.w[k] * 100) / 100;
    const V = c.bones.Hips.position.constructor, at = name => { const p = c.bones[name].getWorldPosition(new V()); return [p.x, p.y, p.z]; };
    return { ready: true, pose: c.pose, move: c.move, moveWeight: c.move ? c.moveW : 0, phase: c.phase, dir: c.dir, turning: c.turning, weights, grip: c.grip, frames: c.frames,
      head: at('Head'), hips: at('Hips'), hands: { Left: at('LeftHand'), Right: at('RightHand') }, feet: { Left: at('LeftFoot'), Right: at('RightFoot') }, variant: c.variant };
  }

  return Object.freeze({ FILES, GAIT, POSES, MOVES, MOUNT, UNSEEN_STEP, gait, heading, poseFor, moveFor, handgun, create, describe });
});
