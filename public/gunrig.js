/* First-person gun rigs: real, animated viewmodels (gloved arms holding a detailed gun) for the guns, loaded on demand
   from models/guns/fp/<kind>.glb (built by scripts/models/viewmodel.mjs from the CC-BY rigs credited in
   models/eclipse/CREDITS.html). Each file holds the arms, the gun's moving parts (slide, bolt, magazine, pump,
   cylinder...) and named clips: fire, reload (+ empty), draw, idle, melee, and for some guns pump, bolt, insert.

   Rig space ("view"): the camera at the origin looking down -Z, +X right, +Y up, metres. RIGS[kind] describes the
   source rig (eye point, units) so the pipeline and the game agree on it, and where the muzzle, the ejection port and
   the sight line are (in the source rig's own units at the reference pose `ref`, seconds into its timeline).

   Pure helpers (clip plans, time scales, view-space maths) work without THREE and are unit tested;
   create() is the in-game manager (lazy loading, an LRU of loaded rigs, the animation state machine and the pose:
   hip, aim down sights, sprint, sway, recoil). The procedural guns in visuals.js stay as the fallback while a rig
   downloads, with ?gunmodels=0, or when a file fails. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowGunRig = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DEG = Math.PI / 180;
  // This file's own URL (with its ?v= stamp): the rigs are fetched next to it, stamped the same way.
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  function deepFreeze(o) { for (const k in o) if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]); return Object.freeze(o); }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // The rigs come in centimetre-like units at about 1.4x life size; 0.012 m per unit puts them at a believable distance
  // and keeps the near hand clear of the 4 cm near plane.
  const U = 0.012;
  // src: the raw rig (scripts/models/viewmodel.mjs), uid: its Sketchfab model. eye: where the camera sits in the rig
  // (its units), looking down +Z; pitch: camera pitch there (deg). clips: [from, to] s on the rig's one timeline.
  // muzzle/eject: points at ref; ads: the sight line at ref (at: a point on it at the rear sight, dir: along it,
  // relief: eye to that point, in rig units), sight: 'iron' | 'dot' (glowing reticle) | 'scope' (overlay at full aim),
  // zoom: field of view at full aim (deg). shell: casing kind ejected per shot ('' = none at the shot).
  const RIGS = deepFreeze({
    rifle: { src: 'carbine_anim', uid: '62977bb4c53047a185b9f3a0cdf56b87', title: 'fps animated carbine', author: 'DJMaesen (bumstrum)',
      eye: [0.18, 0.43, -0.30], unit: 0.6, ref: 6.3,
      clips: { fire: [0.03, 0.2], reload: [2.3, 4.4], empty: [0.3, 2.3], draw: [4.8, 5.9], idle: [5.95, 6.75], melee: [6.85, 7.4] },
      muzzle: [-0.005, 0.327, 1.416], eject: [-0.06, 0.33, 0.3], shell: 'rifle',
      ads: { at: [-0.009, 0.466, 0.134], dir: [-0.003, 0.078, 0.9969], relief: 0.4, sight: 'dot', zoom: 50 } },
    pistol: { src: 'pistol_anim_b', uid: 'a8cdd6c2e936484aaf67e1786c8320d9', title: 'fps pistol Animated', author: 'DJMaesen (bumstrum)',
      eye: [8, 21, -13], unit: U, ref: 6.3,
      clips: { fire: [7.53, 7.77], empty: [0.03, 2.1], reload: [2.2, 4.3], draw: [4.75, 5.87], idle: [6.03, 6.73], melee: [6.87, 7.43] },
      muzzle: [-0.933, 18.565, 43.536], eject: [-2.5, 17, 21], shell: 'pistol',
      ads: { at: [-0.457, 17.038, 11.814], dir: [-0.0385, 0.0895, 0.9952], relief: 30, sight: 'iron', zoom: 58 } },
    shotgun: { src: 'shotgun_anim_a', uid: '226237e0f49c4f69a9fc5a78df6a236c', title: 'shotgun animated', author: 'DJMaesen (bumstrum)',
      eye: [9, 22, -15], unit: U, ref: 4.7,
      clips: { fire: [0.03, 0.3], pump: [0.47, 1.1], insert: [1.15, 1.95], reloadEnd: [1.95, 2.95], draw: [3.35, 4.2], idle: [4.43, 5.1], melee: [5.37, 5.97] },
      muzzle: [-1.315, 15.749, 83.43], eject: [-3.5, 14, 20], shell: 'shotgun', shellOn: 'pump',
      ads: { at: [-1.559, 18.59, 28.912], dir: [-0.009, 0.028, 0.9996], relief: 14, sight: 'iron', zoom: 56 } },
    smg: { src: 'smg9_anim', uid: 'e77e2cd81dc048b998fd4652da644eb0', title: 'fps smg9 animated', author: 'DJMaesen (bumstrum)',
      eye: [9, 22, -15], unit: U, ref: 6.35,
      clips: { fire: [0.03, 0.1], empty: [0.23, 2.53], reload: [2.63, 4.33], draw: [4.75, 5.87], idle: [6.23, 6.5], melee: [6.87, 7.33] },
      muzzle: [-0.396, 14.415, 46.882], eject: [-2.3, 16, 22.5], shell: 'pistol',
      ads: { at: [-0.55, 18.888, 4.61], dir: [-0.005, 0.074, 0.9972], relief: 18, sight: 'dot', zoom: 52 } },
    magnum: { src: 'revolver_anim', uid: 'a34b6d0ddc774744bc3567d6afc0878f', title: 'revolver animated', author: 'DJMaesen (bumstrum)',
      eye: [4, 20, -20], unit: U, ref: 9.4,
      clips: { fire: [0.03, 0.43], reload: [0.5, 7.37], draw: [7.85, 8.9], idle: [9.13, 9.67], melee: [9.9, 10.63] },
      muzzle: [-0.198, 17.558, 30.983], eject: [-1.5, 12, 8], shell: '', dump: 6,
      ads: { at: [-0.706, 14.184, 3.197], dir: [-0.0022, 0.1324, 0.9912], relief: 32, sight: 'iron', zoom: 56 } },
    marksman: { src: 'sniper_anim_b', uid: 'b48999a250b2433da59f705c371a49b2', title: 'sniper animated', author: 'DJMaesen (bumstrum)',
      eye: [9, 22, -15], unit: U, ref: 5.45, hide: ['silencer'],
      clips: { fire: [0.03, 0.13], bolt: [0.4, 1.53], reload: [1.73, 3.17], draw: [3.6, 4.8], idle: [5.23, 5.73], melee: [6.07, 6.63] },
      muzzle: [-0.639, 10.505, 86.027], eject: [-3, 11.5, 15], shell: 'rifle', shellOn: 'bolt',
      ads: { at: [-1.099, 16.456, 2.907], dir: [-0.008, 0.097, 0.9952], relief: 10, sight: 'scope', zoom: 17 } },
    lmg: { src: 'lmg_anim_a', uid: 'c02dc6663f344008a502148e751c9974', title: 'lmg animated', author: 'DJMaesen (bumstrum)',
      eye: [9, 22, -15], unit: U, ref: 7.6,
      clips: { fire: [0.03, 0.2], reload: [0.4, 6.0], draw: [6.5, 7.1], idle: [7.4, 7.9], melee: [8.4, 9.13] },
      muzzle: [-0.3, 16.916, 81.791], eject: [-3, 10, 20], shell: 'rifle', ejectDown: true,
      ads: { at: [-0.66, 23.886, 3.824], dir: [0, 0.02, 0.9998], relief: 10, sight: 'iron', zoom: 55 } },
    coach: { src: 'sawnoff_anim', uid: '806f8327bed34fc3b0e3911d01f0566d', title: 'sawnoff animated', author: 'DJMaesen (bumstrum)',
      eye: [9, 18, -15], unit: U, ref: 7.8,
      clips: { fire: [0.03, 0.4], empty: [0.5, 3.47], reload: [3.57, 6.4], draw: [6.8, 7.27], idle: [7.47, 8.2], melee: [8.4, 8.97] },
      muzzle: [0.443, 5.599, 50.684], eject: [0, 3, 6], shell: '', dump: 2, dumpKind: 'shotgun',
      ads: { at: [-0.592, 5.27, 8.86], dir: [-0.0082, 0.0947, 0.9955], relief: 14, sight: 'iron', zoom: 58 } },
    minigun: { src: 'minigun_anim', uid: 'e5dbbb2d2e594ebfac33d82d65a97380', title: 'Minigun animated', author: 'DJMaesen (bumstrum)',
      eye: [0.06, 0.42, -0.75], pitch: -6, unit: 1.1, ref: 1.0, arms: 'own', spin: 'barrels',
      clips: { fire: [0.03, 0.2], idle: [0.25, 2.0], reload: [2.0, 4.3], draw: [4.65, 5.3], melee: [5.3, 6.0] },
      muzzle: [-0.001, -0.019, 0.841], eject: [-0.1, 0, 0], shell: 'rifle', ejectDown: true },
    barrett: { src: 'fifty_anim', uid: '8f9b2ed393f7445995dbb02ff40d462f', title: 'fps 50cal', author: 'DJMaesen (bumstrum)',
      eye: [9, 28, -20], unit: U, ref: 6.2,
      clips: { fire: [0.03, 0.23], empty: [0.43, 2.67], reload: [2.8, 4.37], draw: [4.75, 5.73], idle: [5.77, 6.7], melee: [6.73, 7.2] },
      muzzle: [-0.22, 15.641, 79.878], eject: [-4.2, 15, 5], shell: 'big',
      ads: { at: [-0.56, 25.826, 2.192], dir: [0, 0.082, 0.9966], relief: 10, sight: 'scope', zoom: 11 } },
    launcher: { src: 'glauncher_anim', uid: 'f05bbd6934c84c1eac6053e0513e3b16', title: 'Grenadelauncher animated', author: 'DJMaesen (bumstrum)',
      eye: [9, 22, -15], unit: U, ref: 9.2,
      clips: { fire: [0.07, 0.43], reload: [0.5, 7.07], draw: [7.55, 8.8], idle: [8.97, 9.4], melee: [9.57, 10.03] },
      muzzle: [-0.469, 10.473, 62.031], eject: [0, 10, 10], shell: '',
      ads: { at: [-1.08, 20.703, 20.414], dir: [0, 0.08, 0.9968], relief: 18, sight: 'dot', zoom: 52 } },
    flamer: { src: 'flamer_anim', uid: '642643c436914386b7f4c662246a9cd9', title: 'flamethrower Animated', author: 'DJMaesen (bumstrum)',
      eye: [14.5, 29.6, -17.6], unit: U, ref: 5.3,
      clips: { reload: [0.67, 2.9], draw: [3.3, 4.8], idle: [5.13, 5.5], melee: [5.83, 6.47] },
      muzzle: [0.704, 7.455, 100.667], eject: [0, 8, 30], shell: '' },
    // Guns with no animated rig of their own, held by a donor rig's arms (scripts/models/donor.mjs): uid/title/author
    // name the donor (whose animation they play), gun the static model. ammo: nodes shown only while the gun is loaded.
    auto: { src: 'auto_donor', uid: 'b0b1bae40337449189483f6187cf7af7', title: 'fps AK animated', author: 'DJMaesen (bumstrum)',
      gun: { uid: 'c68a127798084ca7b302d6066bc23a25', title: 'AA-12 Redesign', author: 'Naudaff3D', licence: 'CC BY 4.0' },
      eye: [10, 30, -28], unit: U, ref: 7.0,
      clips: { fire: [0.03, 0.13], empty: [0.3, 3.2], reload: [3.3, 5.0], draw: [5.45, 6.53], idle: [6.87, 7.13], melee: [7.43, 8.07] },
      muzzle: [-0.713, 14.289, 71.666], eject: [-3.137, 16.596, 11.956], shell: 'shotgun',
      ads: { at: [-1.513, 24.724, -3.724], dir: [0, 0, 1], relief: 18, sight: 'dot', zoom: 52 } },
    flare: { src: 'flare_donor', uid: 'cbe1e14b09094a09b8b59deca84e2922', title: 'pistol animated', author: 'DJMaesen (bumstrum)',
      gun: { uid: 'ca3695b7ecaf4e35a8b3f2e1ffb84c2c', title: 'Flare Gun', author: 'soidev', licence: 'CC BY 4.0' },
      eye: [10, 16, -20], unit: U, ref: 6.0,
      clips: { fire: [0.03, 0.27], reload: [0.37, 1.8], draw: [4.23, 5.53], idle: [5.73, 6.37], melee: [6.57, 7.1] },
      muzzle: [-0.123, 8.711, 27.558], eject: [-2.438, 8.022, 5.14], shell: '',
      ads: { at: [-0.204, 11.445, 5.262], dir: [0, 0.0654, 0.9979], relief: 30, sight: 'iron', zoom: 58 } },
    rpg: { src: 'rpg_donor', uid: 'b0b1bae40337449189483f6187cf7af7', title: 'fps AK animated', author: 'DJMaesen (bumstrum)',
      gun: { uid: '01c0fa7bb9e0439cac27264b3119a3fd', title: 'RPG-7', author: 'Tactical_Beard', licence: 'CC BY 4.0' },
      eye: [11, 27, -22], unit: U, ref: 7.0, ammo: ['rocket'],
      clips: { fire: [0.03, 0.13], empty: [0.3, 3.2], reload: [3.3, 5.0], draw: [5.45, 6.53], idle: [6.87, 7.13], melee: [7.43, 8.07] },
      muzzle: [-0.487, 11.333, 38.636], eject: [-0.487, 11.333, 21.536], shell: '',
      ads: { at: [-1.503, 24.19, -0.314], dir: [0, 0, 1], relief: 14, sight: 'iron', zoom: 50 } },
    crossbow: { src: 'crossbow_donor', uid: '8599cf01c0124ad4895865df8a8bdfde', title: 'grenadelauncher animated', author: 'DJMaesen (bumstrum)',
      gun: { uid: 'df1cdde9889348c590c701303496b6d1', title: 'CrossBow ZHNETS', author: 'Andrewbezg', licence: 'CC BY 4.0' },
      eye: [10, 25, -47], unit: U, ref: 6.5, ammo: ['arrow'],
      clips: { fire: [0.03, 0.33], reload: [0.4, 4.77], draw: [4.87, 6.0], idle: [6.37, 6.73], melee: [7.07, 7.5] },
      muzzle: [0.629, 13.115, 67.389], eject: [0.57, 11.87, 18.628], shell: '',
      ads: { at: [0.904, 18.76, -24.57], dir: [0, -0.0077, 1], relief: 10, sight: 'scope', zoom: 24 } },
    nailgun: { src: 'nailgun_donor', uid: 'b0b1bae40337449189483f6187cf7af7', title: 'fps AK animated', author: 'DJMaesen (bumstrum)',
      gun: { uid: '92469b95a180407e87d2eb7dbc12c6f1', title: 'Silent Nail Gun', author: 'kutejnikov', licence: 'CC BY 4.0' },
      eye: [9, 24, -18], unit: U, ref: 7.0,
      clips: { fire: [0.03, 0.13], empty: [0.3, 3.2], reload: [3.3, 5.0], draw: [5.45, 6.53], idle: [6.87, 7.13], melee: [7.43, 8.07] },
      muzzle: [-0.607, 12.9, 41.457], eject: [-3.992, 14.544, -7.514], shell: '',
      ads: { at: [-1.06, 18.811, -19.214], dir: [0, 0, 1], relief: 12, sight: 'iron', zoom: 56 } }
  });
  const KINDS = Object.freeze(Object.keys(RIGS));
  // A reload step: clip name and how many times it plays. The shotgun loads shells one at a time; the bolt-action
  // works its bolt after a new magazine.
  function reloadSteps(kind, empty) {
    const R = RIGS[kind]; if (!R) return [];
    const c = R.clips;
    if (c.insert) return [{ clip: 'insert', reps: 2 }, { clip: c.reloadEnd ? 'reloadEnd' : 'pump', reps: 1 }];
    const steps = [{ clip: empty && c.empty ? 'empty' : c.reload ? 'reload' : 'empty', reps: 1 }];
    if (c.bolt) steps.push({ clip: 'bolt', reps: 1 });
    return steps.filter(s => c[s.clip]);
  }
  // After a shot: the shotgun pumps, the bolt-action works its bolt.
  function fireSteps(kind) {
    const R = RIGS[kind]; if (!R) return [];
    const c = R.clips, steps = [];
    if (c.fire) steps.push({ clip: 'fire', reps: 1 });
    if (c.pump) steps.push({ clip: 'pump', reps: 1 });
    if (c.bolt) steps.push({ clip: 'bolt', reps: 1 });
    return steps;
  }
  const clipLength = (kind, name) => { const r = RIGS[kind] && RIGS[kind].clips[name]; return r ? Math.max(0, r[1] - r[0]) : 0; };
  // Seconds the steps take at natural speed (durations: name -> s, from the loaded clips; else from RIGS).
  function stepsLength(kind, steps, durations) {
    let t = 0;
    for (const s of steps) t += (durations && durations[s.clip] !== undefined ? durations[s.clip] : clipLength(kind, s.clip)) * s.reps;
    return t;
  }
  // Playback rate that fits `steps` into `time` s: never slower than `slow` (a dragged-out animation looks wrong; the
  // idle takes over for the rest) nor faster than `fast`.
  function fitRate(length, time, slow, fast) {
    if (!(length > 0) || !(time > 0)) return 1;
    return clamp(length / time, slow === undefined ? .5 : slow, fast === undefined ? 2.4 : fast);
  }
  // Rig units -> view metres (the same transform the pipeline bakes into the file's 'vm' node).
  function toView(kind, p, out) {
    const R = RIGS[kind], e = R.eye, u = R.unit, a = (R.pitch || 0) * DEG, c = Math.cos(a), s = Math.sin(a);
    const x = -(p[0] - e[0]), y = p[1] - e[1], z = -(p[2] - e[2]);
    out = out || [0, 0, 0];
    out[0] = u * x; out[1] = u * (y * c + z * s); out[2] = u * (-y * s + z * c);
    return out;
  }
  function dirToView(kind, d, out) {
    const R = RIGS[kind], a = (R.pitch || 0) * DEG, c = Math.cos(a), s = Math.sin(a);
    const x = -d[0], y = d[1], z = -d[2], l = Math.hypot(x, y, z) || 1;
    out = out || [0, 0, 0];
    out[0] = x / l; out[1] = (y * c + z * s) / l; out[2] = (-y * s + z * c) / l;
    return out;
  }
  // Column-major 4x4 for the file's 'vm' node: view = unit * Rx(-pitch) * Ry(180) * (p - eye).
  function viewMatrix(kind) {
    const R = RIGS[kind], e = R.eye, u = R.unit, a = (R.pitch || 0) * DEG, c = Math.cos(a), s = Math.sin(a);
    // Columns: images of the unit axes, then the translation.
    const X = [-u, 0, 0], Y = [0, u * c, -u * s], Z = [0, -u * s, -u * c];
    const t = toView(kind, [0, 0, 0]);
    return [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, t[0], t[1], t[2], 1];
  }
  // The aimed pose in view space: rotate the sight line onto -Z (gun upright) and slide it so the rear sight sits
  // `relief` in front of the eye. Returns { position: [x,y,z], quaternion: [x,y,z,w] } for the rig's root.
  function adsPose(kind) {
    const R = RIGS[kind]; if (!R || !R.ads) return null;
    const p = toView(kind, R.ads.at), f = dirToView(kind, R.ads.dir), relief = R.ads.relief * R.unit;
    // Basis of the sight frame in view space: forward f (toward the muzzle), up ~ +Y, right.
    // right = f x (0,1,0); up = right x f.
    const rl = Math.hypot(f[2], f[0]) || 1, rx = -f[2] / rl, ry = 0, rz = f[0] / rl;
    const ux = ry * f[2] - rz * f[1], uy = rz * f[0] - rx * f[2], uz = rx * f[1] - ry * f[0];
    // Rotation M maps right -> +X, up -> +Y, f -> -Z: rows of M are right, up, -f.
    const m = [rx, ry, rz, ux, uy, uz, -f[0], -f[1], -f[2]];
    const q = quatFromRows(m);
    const mp = [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    return { position: [-mp[0], -mp[1], -relief - mp[2]], quaternion: q, relief };
  }
  // Rotation matrix (row-major 3x3) -> quaternion [x, y, z, w].
  function quatFromRows(m) {
    const m11 = m[0], m12 = m[1], m13 = m[2], m21 = m[3], m22 = m[4], m23 = m[5], m31 = m[6], m32 = m[7], m33 = m[8];
    const tr = m11 + m22 + m33; let x, y, z, w;
    if (tr > 0) { const s = .5 / Math.sqrt(tr + 1); w = .25 / s; x = (m32 - m23) * s; y = (m13 - m31) * s; z = (m21 - m12) * s; }
    else if (m11 > m22 && m11 > m33) { const s = 2 * Math.sqrt(1 + m11 - m22 - m33); w = (m32 - m23) / s; x = .25 * s; y = (m12 + m21) / s; z = (m13 + m31) / s; }
    else if (m22 > m33) { const s = 2 * Math.sqrt(1 + m22 - m11 - m33); w = (m13 - m31) / s; x = (m12 + m21) / s; y = .25 * s; z = (m23 + m32) / s; }
    else { const s = 2 * Math.sqrt(1 + m33 - m11 - m22); w = (m21 - m12) / s; x = (m13 + m31) / s; y = (m23 + m32) / s; z = .25 * s; }
    return [x, y, z, w];
  }
  // How many rigs stay loaded at a quality tier (phones keep few: each holds ~4-12 MB of textures).
  const KEEP = Object.freeze({ low: 3, medium: 5, high: 8 });
  // The viewmodel is drawn as if through this vertical field of view, whatever the world's (hip 72, aimed 50-58).
  const VIEW_FOV = 62;
  function squash(worldFov, viewFov) { return Math.tan(worldFov * DEG / 2) / Math.tan((viewFov || VIEW_FOV) * DEG / 2); }
  function adsFov(kind, fallback) { const R = RIGS[kind]; return R && R.ads && R.ads.zoom ? R.ads.zoom : fallback; }
  function scoped(kind) { const R = RIGS[kind]; return !!(R && R.ads && R.ads.sight === 'scope'); }

  /* ---------- in game ---------- */
  function create(opts) {
    const THREE = opts.THREE, parent = opts.parent, renderer = opts.renderer || null, camera = opts.camera || null;
    const fpScene = opts.scene || null;
    const src = opts.script || SCRIPT;
    const QUERY = src.includes('?') ? src.slice(src.indexOf('?')) : '';
    const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
    const baseURL = opts.base || (typeof location !== 'undefined' ? new URL('models/guns/fp/', src || location.href).href : '');
    const off = !!opts.off;
    // The viewmodel's own reflections (visuals.js viewEnvironment): steel reads as steel in a dark place.
    const envMap = opts.envMap || null, envIntensity = opts.envIntensity || 1.35;
    let quality = opts.quality || 'high';
    const rigs = new Map(); // kind -> rig { root, holder, mixer, actions, durations, ... } | { loading: Promise } | { failed: true }
    let loader = null, loaderP = null, armsP = null, armsMaterial = null;
    let active = null, activeKind = null, useT = 0, wanted = [];
    const holder = new THREE.Group(); holder.name = 'viewmodel'; holder.matrixAutoUpdate = true; parent.add(holder);
    // The red dot: 2 MOA with a faint bloom, on the view axis 2 m out (parallax free), over everything in the hands.
    const redDot = (() => {
      let map = null;
      if (typeof document !== 'undefined') {
        const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d');
        const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,190,170,1)'); g.addColorStop(.18, 'rgba(255,40,24,1)'); g.addColorStop(.3, 'rgba(255,24,12,.9)'); g.addColorStop(.42, 'rgba(255,20,10,.25)'); g.addColorStop(1, 'rgba(255,0,0,0)');
        x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
      }
      // (normal blending: an added red would vanish against a bright wall seen through the glass)
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color: 0xffffff, transparent: true, depthTest: false, depthWrite: false,
        toneMapped: false, fog: false }));
      m.material.color.setRGB(1.5, .7, .7);
      m.name = 'red-dot'; m.position.set(0, 0, -2); m.scale.set(.05, .05, 1); m.renderOrder = 20; m.frustumCulled = false; m.visible = false;
      parent.add(m); return m;
    })();
    const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
    const identityQ = new THREE.Quaternion();

    function getLoader() {
      if (loaderP) return loaderP;
      loaderP = (async () => {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
        loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
        return loader;
      })();
      return loaderP;
    }
    // Phones: halve every texture of a rig as it arrives (a 1024 map is 5.6 MB on the GPU, 512 is 1.4 MB).
    function shrink(tex) {
      const img = tex && tex.image; if (!img || !img.width || img.width <= 512) return;
      try {
        const w = Math.max(256, img.width >> 1), h = Math.max(256, img.height >> 1);
        const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        if (img.close) img.close();
        tex.image = c; tex.needsUpdate = true;
      } catch (e) { /* keep it */ }
    }
    function loadArms() {
      if (armsP) return armsP;
      armsP = (async () => {
        const L = await getLoader();
        const gltf = await L.loadAsync(stamped(new URL('arms.glb', baseURL).href));
        gltf.scene.traverse(o => { if (o.isMesh && !armsMaterial) armsMaterial = o.material; });
        if (armsMaterial && envMap) { armsMaterial.envMap = envMap; armsMaterial.envMapIntensity = envIntensity; }
        if (armsMaterial && quality === 'low') for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) shrink(armsMaterial[k]);
        return armsMaterial;
      })().catch(e => { console.warn('[The Hollow] viewmodel arms unavailable:', e); return null; });
      return armsP;
    }
    function find(rootObj, re) { let hit = null; rootObj.traverse(o => { if (!hit && re.test(o.name)) hit = o; }); return hit; }
    // The gun's body: the mesh named base*, held by its animated parent node.
    function gunBase(rootObj) { const m = find(rootObj, /^base/i); return m ? (m.isMesh && m.parent ? m.parent : m) : rootObj; }

    function load(kind) {
      if (off || !RIGS[kind]) return Promise.resolve(null);
      const have = rigs.get(kind);
      if (have) return have.loading || Promise.resolve(have.failed ? null : have);
      const entry = { kind, loading: null };
      rigs.set(kind, entry);
      entry.loading = (async () => {
        const L = await getLoader();
        const R = RIGS[kind];
        const [gltf, arms] = await Promise.all([L.loadAsync(stamped(new URL(kind + '.glb', baseURL).href)), R.arms === 'own' ? null : loadArms()]);
        const rig = build(kind, gltf, arms);
        // Shaders built before it is first drawn, for the first-person scene's lights; detached meanwhile, so frames
        // drawn while it compiles do not show it.
        if (typeof opts.compile === 'function') {
          rig.root.visible = true;
          try { await opts.compile(rig.root); } catch (e) { /* drawn on first use */ }
        } else if (renderer && camera && typeof renderer.compileAsync === 'function') {
          rig.root.visible = true;
          try { await renderer.compileAsync(rig.root, camera, fpScene || undefined); } catch (e) { /* drawn on first use */ }
        }
        rig.root.visible = false; holder.add(rig.root);
        Object.assign(entry, rig, { loading: null });
        trim();
        if (opts.onLoad) opts.onLoad(kind);
        return entry;
      })().catch(e => {
        console.warn('[The Hollow] viewmodel unavailable, keeping the built gun:', kind, e);
        entry.loading = null; entry.failed = true; return null;
      });
      return entry.loading;
    }

    function build(kind, gltf, arms) {
      const R = RIGS[kind];
      const root = gltf.scene; root.name = 'rig:' + kind;
      const materials = new Set(), textures = new Set(), lenses = new Set();
      root.traverse(o => {
        if (!o.isMesh) return;
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
        if (o.isSkinnedMesh && arms && o.material && o.material.name === 'arms' && !o.material.map) o.material = arms;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m !== arms) { materials.add(m); if (envMap) { m.envMap = envMap; m.envMapIntensity = envIntensity; } }
          // Sight glass: the reticle printed on it glows; the glass itself stays dark.
          // Sight glass: dark coated glass from the side; looked through, almost clear (the red dot is drawn on its own).
          // (the sources light their reticles from every side; here only once the eye is behind the sight)
          if (/lens|glass/i.test(o.name) && (m.map || m.emissiveMap)) { m.userData.base = { color: m.color.clone(), opacity: m.opacity, emissive: m.emissiveIntensity }; lenses.add(m); }
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k] && m !== arms) textures.add(m[k]);
        }
      });
      if (quality === 'low') for (const t of textures) shrink(t);
      for (const name of R.hide || []) { const n = find(root, new RegExp('^' + name, 'i')); if (n) n.visible = false; }
      // The round that shows while loaded (the RPG's rocket, the crossbow's bolt): every node named after it.
      const ammo = [];
      if (R.ammo) { const re = new RegExp('^(' + R.ammo.join('|') + ')', 'i'); root.traverse(o => { if (re.test(o.name)) ammo.push(o); }); }
      const mixer = new THREE.AnimationMixer(root), actions = {}, durations = {};
      for (const clip of gltf.animations) {
        const a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
        actions[clip.name] = a; durations[clip.name] = clip.duration;
      }
      const idle = actions.idle || null;
      if (idle) { idle.setLoop(THREE.LoopPingPong, Infinity); idle.clampWhenFinished = false; }
      // Reference pose: where the muzzle, the ejection port and the sights were measured.
      const base = gunBase(root);
      const refAction = idle;
      if (refAction) { refAction.reset().play(); mixer.setTime(clamp(R.ref - R.clips.idle[0], 0, durations.idle || 0)); }
      root.updateMatrixWorld(true);
      const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle';
      const eject = new THREE.Object3D(); eject.name = 'eject';
      const pinTo = (obj, rawPoint) => {
        const v = toView(kind, rawPoint);
        tmpV.set(v[0], v[1], v[2]); root.localToWorld(tmpV); base.worldToLocal(tmpV); obj.position.copy(tmpV); base.add(obj);
      };
      // A point 10 cm down the bore from the muzzle: the flash and the smoke go that way.
      const tip = new THREE.Object3D(); tip.name = 'muzzle-tip';
      const bore = (R.ads && R.ads.dir) || [0, 0, 1], reach = .1 / (R.unit || U);
      pinTo(muzzle, R.muzzle); pinTo(eject, R.eject); pinTo(tip, R.muzzle.map((v, i) => v + bore[i] * reach));
      const wrist = find(root, /^R_wrist/) || base;
      const pivot = new THREE.Vector3(); wrist.updateMatrixWorld(true); wrist.getWorldPosition(pivot); root.worldToLocal(pivot);
      const spin = R.spin ? find(root, new RegExp('^' + R.spin, 'i')) : null;
      const spinAxis = new THREE.Vector3(0, 0, 1);
      if (spin) { spin.userData.q0 = spin.quaternion.clone(); }
      const ads = adsPose(kind);
      const rig = {
        kind, root, mixer, actions, durations, materials, textures, lenses, ammo, muzzle, tip, eject, pivot, base, spin, spinAxis, spinAngle: 0,
        ads: ads && { position: new THREE.Vector3(...ads.position), quaternion: new THREE.Quaternion(...ads.quaternion) },
        one: null, queue: [], oneLeft: 0, lastUse: ++useT
      };
      if (idle) { idle.reset().setEffectiveWeight(1).play(); }
      return rig;
    }

    function disposeRig(entry) {
      if (!entry || !entry.root) return;
      holder.remove(entry.root);
      entry.mixer.stopAllAction(); entry.mixer.uncacheRoot(entry.root);
      entry.root.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); if (o.skeleton && o.skeleton.dispose) o.skeleton.dispose(); });
      for (const m of entry.materials) m.dispose();
      for (const t of entry.textures) t.dispose();
      entry.root = null;
    }
    // Keep at most KEEP[quality] rigs; the oldest unused go (never the one in the hands).
    function trim() {
      const keep = KEEP[quality] || 5;
      const loaded = [...rigs.values()].filter(r => r.root && !r.loading);
      if (loaded.length <= keep) return;
      // Unwanted first, then the least recently used.
      const w = r => wanted.includes(r.kind) ? 1 : 0;
      loaded.sort((a, b) => w(a) - w(b) || a.lastUse - b.lastUse);
      for (const r of loaded) {
        if (loaded.filter(x => x.root).length <= keep) break;
        if (r.kind === activeKind) continue;
        disposeRig(r); rigs.delete(r.kind);
      }
    }

    // ---------- animation ----------
    const FADE = .1;
    function startClip(rig, name, rate, fade) {
      const a = rig.actions[name]; if (!a) return 0;
      for (const k in rig.actions) { const b = rig.actions[k]; if (b !== a && b.isRunning() && b.getEffectiveWeight() > 0) b.fadeOut(fade); }
      a.reset(); a.timeScale = rate; a.setEffectiveWeight(1); a.fadeIn(fade); a.play();
      rig.one = name; rig.oneLeft = (rig.durations[name] || 0) / Math.max(.05, rate);
      return rig.oneLeft;
    }
    // steps: [{clip, reps}] played back to back at `rate`, then the idle.
    function play(rig, steps, rate, fade) {
      rig.queue = [];
      for (const s of steps) for (let i = 0; i < s.reps; i++) if (rig.actions[s.clip]) rig.queue.push(s.clip);
      rig.rate = rate || 1;
      if (!rig.queue.length) return;
      startClip(rig, rig.queue.shift(), rig.rate, fade === undefined ? FADE : fade);
    }
    function toIdle(rig) {
      rig.one = null; rig.queue = [];
      const idle = rig.actions.idle;
      for (const k in rig.actions) { const b = rig.actions[k]; if (b !== idle && b.isRunning()) b.fadeOut(.16); }
      if (idle) { idle.enabled = true; idle.reset(); idle.setEffectiveWeight(1); idle.fadeIn(.16); idle.play(); }
    }
    function advance(rig, dt) {
      if (rig.one) {
        rig.oneLeft -= dt;
        if (rig.oneLeft <= 0) {
          if (rig.queue.length) startClip(rig, rig.queue.shift(), rig.rate, .06);
          else toIdle(rig);
        }
      }
      rig.mixer.update(dt);
    }

    // ---------- the public calls ----------
    function ready(kind) { const r = rigs.get(kind); return !!(r && r.root && !r.loading); }
    // Guns passed over on the way to another are not fetched: a rig still missing loads once its gun has stayed in the
    // hands for SETTLE seconds (the built gun shows meanwhile), so a quick spin through them does not stall the game.
    const SETTLE = .12;
    let settleT = 0;
    function select(kind, drawTime) {
      if (active && active.kind !== kind) { active.root.visible = false; }
      activeKind = kind; active = null;
      const r = rigs.get(kind);
      if (!r || !r.root) { settleT = SETTLE; return false; }
      settleT = 0;
      active = r; r.lastUse = ++useT;
      const len = r.durations.draw || 0;
      if (len) play(r, [{ clip: 'draw', reps: 1 }], fitRate(len, drawTime || .55, .9, 5), 0);
      else toIdle(r);
      return true;
    }
    // Returns when the spent case leaves the port (s from now; at once, or once the pump or the bolt is worked),
    // or -1 when nothing is thrown (a revolver, a break-action, a launcher, no rig in the hands).
    function fire(kind, interval, recoil) {
      const r = active && active.kind === kind ? active : null; if (!r) return -1;
      kick(recoil === undefined ? .02 : recoil, r.ads ? lastAim : 0);
      const steps = fireSteps(kind).filter(s => r.actions[s.clip]);
      if (!steps.length) return RIGS[kind].shell ? 0 : -1;
      const len = stepsLength(kind, steps, r.durations);
      // Never slower than natural; faster when the gun cycles quicker than its clip (the shotgun's pump, the bolt).
      const rate = Math.max(1, fitRate(len, interval * .96, 1, 3));
      play(r, steps, rate, .03);
      const R = RIGS[kind];
      if (!R.shell) return -1;
      if (R.shellOn && r.actions[R.shellOn]) return ((r.durations[steps[0].clip] || 0) + (r.durations[R.shellOn] || 0) * .42) / rate;
      return 0;
    }
    // ---------- recoil: damped springs (back, up, across, roll) struck by each round; they overshoot a touch and settle ----------
    const spring = { z: 0, vz: 0, p: 0, vp: 0, y: 0, vy: 0, r: 0, vr: 0 };
    let lastAim = 0;
    function kick(recoil, aim) {
      // About 3 degrees up and 2 cm back for the carbine at the hip, 11 degrees and 7 cm for the M82; less aimed.
      const s = clamp(.22 + recoil * 5.5, .2, 1.1) * (1 - .55 * clamp(aim || 0, 0, 1)), jit = () => .85 + Math.random() * .3;
      spring.vz += 2.6 * s * jit(); spring.vp += 7.5 * s * jit();
      spring.vy += (Math.random() - .5) * 2.2 * s; spring.vr += (Math.random() - .5) * 5 * s;
    }
    function stepSpring(dt) {
      // w = 24 rad/s, damping ratio .5, in steps of 1/120 s at most (a stiff spring is unstable in long steps)
      const W = 24, Z2 = 2 * .5 * W, n = Math.min(12, Math.ceil(dt * 120));
      const h = dt / Math.max(1, n);
      for (let i = 0; i < n; i++) {
        spring.vz += (-W * W * spring.z - Z2 * spring.vz) * h; spring.z += spring.vz * h;
        spring.vp += (-W * W * spring.p - Z2 * spring.vp) * h; spring.p += spring.vp * h;
        spring.vy += (-W * W * spring.y - Z2 * spring.vy) * h; spring.y += spring.vy * h;
        spring.vr += (-W * W * spring.r - Z2 * spring.vr) * h; spring.r += spring.vr * h;
      }
    }
    function reload(kind, time, empty) {
      const r = active && active.kind === kind ? active : null; if (!r) return;
      const steps = reloadSteps(kind, empty).filter(s => r.actions[s.clip]);
      if (!steps.length) return;
      play(r, steps, fitRate(stepsLength(kind, steps, r.durations), time, .5, 2.4), .12);
    }
    function melee(kind, time) {
      const r = active && active.kind === kind ? active : null; if (!r || !r.actions.melee) return false;
      play(r, [{ clip: 'melee', reps: 1 }], fitRate(r.durations.melee, time || .45, .8, 2.2), .05);
      return true;
    }
    // Cancels a reload (weapon swap, death): back to the idle.
    function settle(kind) { const r = rigs.get(kind); if (r && r.root) toIdle(r); }

    // Per frame. pose: { visible, aim (0-1), run (0-1), sway: {x,y,z,pitch,yaw,roll}, kick (0-1), recoil: {z, pitch, yaw},
    // spin (0-1), worldFov, scopeHide }. Returns true while a rig is in the hands (the built gun then hides).
    const hipQ = new THREE.Quaternion(), poseQ = new THREE.Quaternion(), posePos = new THREE.Vector3(), pivotNow = new THREE.Vector3();
    function update(dt, pose) {
      if (settleT > 0 && (settleT -= dt) <= 0) load(activeKind);
      const r = active;
      if (!r || !r.root || !pose.visible) { if (r && r.root) r.root.visible = false; redDot.visible = false; return false; }
      r.lastUse = useT;
      const R = RIGS[r.kind];
      r.root.visible = !pose.scopeHide;
      advance(r, Math.min(dt, .1));
      if (r.spin && pose.spin !== undefined) {
        r.spinAngle = (r.spinAngle + dt * pose.spin * 42) % (Math.PI * 2);
        r.spin.quaternion.copy(r.spin.userData.q0).multiply(tmpQ.setFromAxisAngle(r.spinAxis, r.spinAngle));
      }
      // Hip -> aimed: slerp toward the sight-line pose.
      const aim = r.ads ? clamp(pose.aim || 0, 0, 1) : 0;
      lastAim = aim;
      stepSpring(Math.min(dt, .1));
      for (const n of r.ammo) n.visible = pose.loaded !== false;
      // The sight's reticle: lit only once the eye is behind it; a red dot shows crisp at the centre of the view.
      const glow = aim > .6 ? Math.min(1, (aim - .6) / .35) : 0;
      for (const m of r.lenses) {
        const b = m.userData.base;
        m.color.copy(b.color).multiplyScalar(.12 + .5 * glow); if (m.transparent) m.opacity = b.opacity * (.5 - .38 * glow);
        m.emissiveIntensity = b.emissive * glow * glow;
      }
      const dotOn = !!(r.ads && RIGS[r.kind].ads.sight === 'dot') && glow > .5 && !pose.scopeHide;
      redDot.visible = dotOn; if (dotOn) redDot.material.opacity = Math.min(1, (glow - .5) * 2);
      posePos.set(0, 0, 0); poseQ.identity();
      if (aim > 0) { posePos.lerp(r.ads.position, aim); poseQ.slerp(r.ads.quaternion, aim); }
      else if (pose.aim > 0) posePos.set(-.02 * pose.aim, .015 * pose.aim, .02 * pose.aim);
      // Sprint: lowered and turned in, about the gun hand.
      const run = clamp(pose.run || 0, 0, 1), sway = pose.sway || {}, rec = pose.recoil || {};
      const swayK = 1 - .7 * aim;
      tmpE.set(-run * .32 + (sway.pitch || 0) * swayK + (rec.pitch || 0) + spring.p, run * .42 + (sway.yaw || 0) * swayK + (rec.yaw || 0) + spring.y,
        run * .12 + (sway.roll || 0) * swayK + spring.r, 'YXZ');
      tmpQ.setFromEuler(tmpE);
      // Rotate about the hand: p' = pivot + q (p - pivot)
      pivotNow.copy(r.pivot).applyQuaternion(poseQ).add(posePos);
      const root = r.root;
      root.quaternion.copy(tmpQ).multiply(poseQ);
      tmpV.copy(posePos).sub(pivotNow).applyQuaternion(tmpQ).add(pivotNow);
      root.position.copy(tmpV);
      root.position.x += run * .05 + (sway.x || 0) * swayK;
      root.position.y += -run * .07 + (sway.y || 0) * swayK;
      root.position.z += (sway.z || 0) * swayK + (rec.z || 0) + spring.z;
      if (R.hip) { root.position.x += R.hip[0] * (1 - aim); root.position.y += R.hip[1] * (1 - aim); root.position.z += R.hip[2] * (1 - aim); }
      // Drawn as through VIEW_FOV whatever the world's field of view.
      const k = pose.worldFov ? squash(pose.worldFov) : 1;
      holder.scale.set(k, k, 1);
      return true;
    }
    // Muzzle in the parent's (fpRig's) space, after the squash.
    // dirOut: down the bore, in the same space (unit length).
    function muzzle(out, dirOut) {
      if (!active || !active.root || !active.root.visible && !active.root.parent) return null;
      active.muzzle.updateWorldMatrix(true, false);
      out.setFromMatrixPosition(active.muzzle.matrixWorld); parent.worldToLocal(out);
      if (dirOut) {
        active.tip.updateWorldMatrix(true, false);
        dirOut.setFromMatrixPosition(active.tip.matrixWorld); parent.worldToLocal(dirOut);
        dirOut.sub(out); if (dirOut.lengthSq() < 1e-10) dirOut.set(0, 0, -1); else dirOut.normalize();
      }
      return out;
    }
    function ejectPort(out, dirOut) {
      if (!active || !active.root) return null;
      active.eject.updateWorldMatrix(true, false);
      out.setFromMatrixPosition(active.eject.matrixWorld); parent.worldToLocal(out);
      if (dirOut) {
        const R = RIGS[active.kind];
        dirOut.set(R.ejectDown ? .35 : .85, R.ejectDown ? -.8 : .5, .18).normalize();
        tmpQ2.copy(active.root.quaternion); dirOut.applyQuaternion(tmpQ2);
      }
      return out;
    }
    function setQuality(q) { if (q === quality) return; quality = q; trim(); }
    // kinds: nearest first. One at a time, and never more than the tier keeps (more would only load and evict in turn).
    function preload(kinds) {
      wanted = kinds.filter(k => RIGS[k]).slice(0, KEEP[quality] || 5);
      const list = wanted;
      (async () => { for (const k of list) { if (list === wanted && !rigs.has(k)) await load(k); } })();
    }
    function snapshot() {
      const r = active;
      return { kind: activeKind, showing: !!(r && r.root && r.root.visible), clip: r ? r.one || 'idle' : null,
        loaded: [...rigs.values()].filter(x => x.root).map(x => x.kind), loading: [...rigs.values()].filter(x => x.loading).map(x => x.kind),
        failed: [...rigs.values()].filter(x => x.failed).map(x => x.kind), keep: KEEP[quality] || 5, off,
        arms: !!armsMaterial, aim: !!(r && r.ads), dot: redDot.visible, kick: +spring.p.toFixed(4) };
    }
    function dispose() { for (const r of rigs.values()) disposeRig(r); rigs.clear(); parent.remove(holder); parent.remove(redDot); active = null; }
    return Object.freeze({ load, preload, ready, select, fire, reload, melee, settle, update, muzzle, ejectPort, setQuality, snapshot, dispose, holder,
      get active() { return active; }, get kind() { return activeKind; },
      // The eye is behind a real sight (iron, dot or scope): the HUD crosshair can step aside.
      get sighted() { return !!(active && active.root && active.ads && lastAim > .8); } });
  }

  return Object.freeze({ RIGS, KINDS, KEEP, VIEW_FOV, reloadSteps, fireSteps, stepsLength, fitRate, clipLength, toView, dirToView,
    viewMatrix, adsPose, squash, adsFov, scoped, create });
});
