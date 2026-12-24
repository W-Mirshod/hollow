/* The shot, seen in first person: the muzzle flash on the real barrel (gunrig.js), brass thrown from the ejection port
   that bounces and lies where it lands, bullet holes where rounds strike, smoke left hanging at the muzzle
   (atmosphere's smoke()), the sniper scope's view, and the recoil pattern and spread bloom of sustained fire.
   Everything is pooled and sized by quality tier; a shot allocates nothing. The pure parts (recoilKick, bloomStep,
   sizes) are exported for tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowGunFX = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function deepFreeze(o) { for (const k in o) if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]); return Object.freeze(o); }

  // Muzzle flash per gun: size (m, the star across), plume (m, along the bore), brake (side blasts of a muzzle brake),
  // smoke (puff amount), shell (what flies from the port: see CASES), hole (bullet hole across, m).
  const GUNS = deepFreeze({
    pistol: { size: .24, plume: .3, smoke: .5, shell: 'pistol', hole: .055 },
    smg: { size: .21, plume: .28, smoke: .35, shell: 'pistol', hole: .052 },
    rifle: { size: .3, plume: .5, smoke: .45, shell: 'rifle', hole: .062 },
    shotgun: { size: .46, plume: .62, smoke: 1.3, shell: 'shotgun', hole: .034 },
    magnum: { size: .4, plume: .46, smoke: .9, shell: '', hole: .072 },
    marksman: { size: .34, plume: .56, smoke: .8, shell: 'rifle', hole: .068 },
    lmg: { size: .32, plume: .52, smoke: .5, shell: 'rifle', hole: .064 },
    coach: { size: .5, plume: .64, smoke: 1.6, shell: '', hole: .036 },
    minigun: { size: .27, plume: .44, smoke: .3, shell: 'rifle', hole: .062 },
    barrett: { size: .4, plume: .38, brake: .62, smoke: 1.8, shell: 'big', hole: .12 },
    launcher: { size: .5, plume: .42, smoke: 1.6, shell: '', hole: 0 },
    auto: { size: .44, plume: .58, smoke: 1, shell: 'shotgun', hole: .034 },
    nailgun: { size: 0, plume: 0, smoke: 0, shell: '', hole: .036 },
    flare: { size: .3, plume: .36, smoke: 1.2, shell: '', hole: 0 },
    crossbow: { size: 0, plume: 0, smoke: 0, shell: '', hole: 0 },
    rpg: { size: .7, plume: .3, smoke: 2.5, shell: '', hole: 0 },
    flamer: { size: 0, plume: 0, smoke: 0, shell: '', hole: 0 }
  });
  // Spent cases (m): length, diameter, a bottleneck (rifle), a plastic hull with a brass head (shotgun shell).
  const CASES = deepFreeze({
    pistol: { len: .019, dia: .0099 },
    rifle: { len: .045, dia: .0096, neck: true },
    big: { len: .099, dia: .0204, neck: true },
    shotgun: { len: .07, dia: .0208, hull: true },
    magnum: { len: .033, dia: .0116 }
  });
  // Pools per quality tier: cases in the air or on the floor, bullet holes, how long a case lies (s).
  const TIERS = deepFreeze({ low: { cases: 12, holes: 24, stay: 4, plume: false }, medium: { cases: 28, holes: 64, stay: 9, plume: true }, high: { cases: 48, holes: 128, stay: 16, plume: true } });
  // Revolver and coach gun: what falls out when they are opened to reload (count, case kind, when in the reload 0-1).
  const DUMPS = deepFreeze({ magnum: { count: 6, shell: 'magnum', at: .22 }, coach: { count: 2, shell: 'shotgun', at: .3 } });

  // ---------- the feel of sustained fire (pure) ----------
  // The view's kick for the n-th round of a burst (0 = first), in radians. Climbs every shot; an automatic gun also
  // wanders left and right in its own repeatable pattern, a semi-automatic one jumps a little at random.
  const PHASE = { rifle: .4, smg: 1.9, lmg: 3.1, minigun: 4.4, auto: 5.2, nailgun: 2.6, flamer: 0 };
  function recoilKick(w, n, o) {
    o = o || {};
    const rnd = typeof o.random === 'function' ? o.random : Math.random;
    const base = (w.recoil || 0) * .35 * (o.aiming ? .65 : 1) * (o.crouching ? .8 : 1);
    // The first rounds of a burst climb hardest, then the gun settles into the shooter's grip.
    const climb = base * (n < 3 ? 1.15 : .85 + .15 * Math.exp(-(n - 3) / 6)) * (.92 + .16 * rnd());
    let yaw;
    if (w.automatic) yaw = base * .5 * Math.sin(n * .55 + (PHASE[w.id] || 0)) + base * .18 * (rnd() * 2 - 1);
    else yaw = base * .28 * (rnd() * 2 - 1);
    return { pitch: climb, yaw };
  }
  // Spread bloom 0-1: each round adds, a pause lets it settle. Shotguns throw a pattern and do not bloom.
  // (Held down, the carbine settles near 0.3, half as wide again; the M249 near 0.55; a quick pistol near 0.15.)
  function bloomStep(bloom, w, dt, fired) {
    let b = bloom * Math.exp(-dt * 3.5);
    if (fired && (w.pellets || 1) === 1) b += (w.recoil || 0) * (w.automatic ? 7 : 4);
    return clamp(b, 0, 1);
  }
  // How much wider a round goes at a bloom (1 = no wider).
  const bloomSpread = b => 1 + clamp(b, 0, 1) * 1.6;
  // Look sensitivity through a sight: scaled with the zoom, so a scoped view tracks like an unscoped one.
  // (Iron sights and red dots zoom to about 55 degrees: they keep `base`; a 17 degree scope turns about a third as fast.)
  function aimSensitivity(fov, base) {
    const k = Math.tan((fov || 55) * Math.PI / 360) / Math.tan(55 * Math.PI / 360);
    return (base || .62) * Math.min(1, k);
  }

  // ---------- textures (painted once, on the first shot) ----------
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // (No canvas at all, as in a test under Node: the textures stay blank.)
  function canvas(w, h) {
    const c = typeof document !== 'undefined' && document.createElement ? Object.assign(document.createElement('canvas'), { width: w, height: h })
      : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : null;
    return [c, c && c.getContext('2d')];
  }
  // A 2x2 atlas of flash stars seen down the bore: a white-hot core and four to seven ragged petals.
  function paintStars() {
    const [c, x] = canvas(256, 256), r = rng(7);
    if (!x) return null;
    x.globalCompositeOperation = 'lighter';
    for (let v = 0; v < 4; v++) {
      const cx = (v % 2) * 128 + 64, cy = (v >> 1) * 128 + 64;
      const petals = 4 + Math.floor(r() * 4), turn = r() * TAU;
      for (let i = 0; i < petals; i++) {
        const a = turn + i / petals * TAU + (r() - .5) * .5, len = 34 + r() * 26, wid = .12 + r() * .1;
        for (let k = 0; k < 3; k++) {
          const l = len * (1 - k * .22), g = x.createLinearGradient(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l);
          g.addColorStop(0, 'rgba(255,244,214,1)'); g.addColorStop(.4, 'rgba(255,190,90,.85)'); g.addColorStop(1, 'rgba(255,110,30,0)');
          x.fillStyle = g; x.beginPath(); x.moveTo(cx, cy);
          const aa = a + (r() - .5) * .1;
          x.lineTo(cx + Math.cos(aa - wid) * l * .45, cy + Math.sin(aa - wid) * l * .45);
          x.lineTo(cx + Math.cos(aa) * l, cy + Math.sin(aa) * l);
          x.lineTo(cx + Math.cos(aa + wid) * l * .45, cy + Math.sin(aa + wid) * l * .45);
          x.closePath(); x.fill();
        }
      }
      const core = x.createRadialGradient(cx, cy, 0, cx, cy, 36);
      core.addColorStop(0, 'rgba(255,255,248,1)'); core.addColorStop(.3, 'rgba(255,238,184,1)'); core.addColorStop(.65, 'rgba(255,160,60,.5)'); core.addColorStop(1, 'rgba(255,90,20,0)');
      x.fillStyle = core; x.beginPath(); x.arc(cx, cy, 36, 0, TAU); x.fill();
      for (let i = 0; i < 14; i++) { // hot specks of unburnt powder
        const a = r() * TAU, d = 8 + r() * 44, s = .6 + r() * 1.6;
        x.fillStyle = `rgba(255,${200 + Math.floor(r() * 50)},140,${.5 + r() * .5})`; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, 0, TAU); x.fill();
      }
    }
    return c;
  }
  // A 2x2 atlas of flame plumes seen side on: the muzzle at the left edge, burning out to the right.
  function paintPlumes() {
    const [c, x] = canvas(256, 128), r = rng(11);
    if (!x) return null;
    x.globalCompositeOperation = 'lighter';
    for (let v = 0; v < 4; v++) {
      const ox = (v % 2) * 128, oy = (v >> 1) * 64;
      x.save(); x.beginPath(); x.rect(ox, oy, 128, 64); x.clip();
      for (let i = 0; i < 46; i++) {
        const t = Math.pow(r(), .8), px = ox + 4 + t * 112, spread = 3 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 20 * (.6 + r() * .5);
        const py = oy + 32 + (r() - .5) * spread * 1.1, rad = (1 - t) * 10 + 4 + r() * 6;
        const hot = 1 - t, g = x.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, `rgba(255,${Math.floor(200 + 55 * hot)},${Math.floor(120 + 110 * hot)},${.28 + .3 * hot})`);
        g.addColorStop(1, 'rgba(255,90,20,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
      }
      const core = x.createLinearGradient(ox, 0, ox + 60, 0);
      core.addColorStop(0, 'rgba(255,250,230,.85)'); core.addColorStop(1, 'rgba(255,200,120,0)');
      x.fillStyle = core; x.beginPath(); x.ellipse(ox + 18, oy + 32, 20, 5, 0, 0, TAU); x.fill();
      x.restore();
    }
    return c;
  }
  // A bullet hole: torn black centre, a chipped ring, cracks and the soot of the strike, on transparent.
  function paintHole() {
    const [c, x] = canvas(128, 128), r = rng(23);
    if (!x) return null;
    const soot = x.createRadialGradient(64, 64, 6, 64, 64, 62);
    soot.addColorStop(0, 'rgba(14,12,10,.75)'); soot.addColorStop(.35, 'rgba(18,16,14,.35)'); soot.addColorStop(1, 'rgba(20,18,16,0)');
    x.fillStyle = soot; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(8,7,6,.8)'; x.lineCap = 'round';
    for (let i = 0, n = 6 + Math.floor(r() * 4); i < n; i++) {
      let a = r() * TAU, d = 10, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d;
      x.lineWidth = 1.6; x.beginPath(); x.moveTo(px, py);
      const len = 18 + r() * 30;
      while (d < len) { d += 4 + r() * 5; a += (r() - .5) * .5; px = 64 + Math.cos(a) * d; py = 64 + Math.sin(a) * d; x.lineTo(px, py); x.lineWidth = Math.max(.5, x.lineWidth * .85); }
      x.stroke();
    }
    x.fillStyle = 'rgba(30,27,24,.85)'; x.beginPath();
    for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU, d = 15 + r() * 7; if (!i) x.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); else x.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); }
    x.closePath(); x.fill();
    x.fillStyle = 'rgba(0,0,0,1)'; x.beginPath();
    for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, d = 8 + r() * 4; if (!i) x.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); else x.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); }
    x.closePath(); x.fill();
    return c;
  }

  // ---------- the scope's view (DOM: drawn over the world while a scoped gun is fully aimed) ----------
  function makeScope(doc, host) {
    if (!doc || !doc.createElement) return null;
    const el = doc.createElement('div'); el.id = 'scopeView'; el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity 70ms linear;display:none;contain:strict';
    // Black all round a round eyepiece, the lens edge in shadow; a duplex reticle with mil dots; a red centre on the M82.
    el.innerHTML = '<div class="scope-ring" style="position:absolute;left:50%;top:50%;width:84vmin;height:84vmin;margin:-42vmin 0 0 -42vmin;border-radius:50%;' +
      'box-shadow:0 0 0 200vmax #000,inset 0 0 6vmin 2.4vmin rgba(0,0,0,.92),inset 0 0 1.2vmin .4vmin rgba(0,0,0,.9);background:radial-gradient(circle at 38% 32%,rgba(170,200,220,.06),rgba(0,0,0,0) 42%)"></div>' +
      '<svg viewBox="-100 -100 200 200" style="position:absolute;left:50%;top:50%;width:84vmin;height:84vmin;margin:-42vmin 0 0 -42vmin;overflow:visible">' +
      '<g fill="#050505" stroke="none"><rect x="-100" y="-1.3" width="66" height="2.6"/><rect x="34" y="-1.3" width="66" height="2.6"/><rect x="-1.3" y="34" width="2.6" height="66"/><rect x="-1.3" y="-100" width="2.6" height="66"/></g>' +
      '<g stroke="#050505" stroke-width=".42" fill="none"><line x1="-34" y1="0" x2="34" y2="0"/><line x1="0" y1="-34" x2="0" y2="34"/></g>' +
      '<g fill="#050505">' + [-28, -21, -14, -7, 7, 14, 21, 28].map(d => `<circle cx="${d}" cy="0" r=".9"/><circle cx="0" cy="${d}" r=".9"/>`).join('') + '</g>' +
      '<circle class="scope-dot" cx="0" cy="0" r=".75" fill="#ff2a14" style="display:none"/></svg>';
    (host || doc.body).appendChild(el);
    let on = false, red = false;
    return {
      el,
      set(show, o) {
        o = o || {};
        if (show !== on) { on = show; el.style.display = show ? 'block' : 'none'; el.style.opacity = show ? '1' : '0'; }
        if (!show) return;
        if (!!o.red !== red) { red = !!o.red; el.querySelector('.scope-dot').style.display = red ? '' : 'none'; }
        // The eyepiece drifts against the reticle with the breath and the hands (vmin).
        const dx = clamp(o.dx || 0, -4, 4), dy = clamp(o.dy || 0, -4, 4);
        el.firstChild.style.transform = `translate(${dx.toFixed(2)}vmin,${dy.toFixed(2)}vmin)`;
      },
      dispose() { el.remove(); }
    };
  }

  function create(opts) {
    const THREE = opts.THREE, scene = opts.scene, fp = opts.fpParent;
    let tier = TIERS[opts.quality] ? opts.quality : 'high', T = TIERS[tier];
    const envMap = opts.envMap || null;
    const tmpV = new THREE.Vector3(), tmpD = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = new THREE.Vector3();
    const tmpE = new THREE.Euler(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    const random = Math.random;
    const texture = img => { const t = img ? new THREE.CanvasTexture(img) : new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; return t; };

    // ---- muzzle flash (first-person layer, carried at the rig's muzzle) ----
    let flashGroup = null, star = null, halo = null, plumeA = null, plumeB = null, brakeL = null, brakeR = null, starTex = null, plumeTex = null;
    function haloTexture() {
      const [c, x] = canvas(64, 64);
      if (x) { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,150,.9)'); g.addColorStop(.35, 'rgba(255,150,60,.3)'); g.addColorStop(1, 'rgba(255,90,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
      return texture(c && x ? c : null);
    }
    let flashKind = '', flashFrames = 0, flashOn = false, warming = false;
    function flashParts() {
      if (flashGroup) return;
      starTex = texture(paintStars()); starTex.repeat.set(.5, .5);
      plumeTex = texture(paintPlumes()); plumeTex.repeat.set(.5, .5);
      const mat = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const quad = new THREE.PlaneGeometry(1, 1), side = new THREE.PlaneGeometry(1, 1); side.translate(.5, 0, 0);
      flashGroup = new THREE.Group(); flashGroup.name = 'gunfx:flash'; flashGroup.visible = false;
      star = new THREE.Mesh(quad, mat(starTex)); star.renderOrder = 3;
      halo = new THREE.Mesh(quad, mat(haloTexture())); halo.renderOrder = 2; halo.material.opacity = .5;
      const plume = new THREE.Group(), pm = mat(plumeTex);
      plumeA = new THREE.Mesh(side, pm); plumeB = new THREE.Mesh(side, pm); plumeB.rotation.x = Math.PI / 2; plume.add(plumeA, plumeB); plume.name = 'plume';
      const brake = new THREE.Group(); brake.name = 'brake';
      brakeL = new THREE.Mesh(side, pm); brakeR = new THREE.Mesh(side, pm); brake.add(brakeL, brakeR);
      for (const m of [star, halo, plumeA, plumeB, brakeL, brakeR]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false; }
      flashGroup.add(star, plume, brake, halo); fp.add(flashGroup);
    }
    const muzzlePos = new THREE.Vector3(), muzzleDir = new THREE.Vector3(0, 0, -1);
    function placeFlash() {
      if (!opts.muzzle || !opts.muzzle(muzzlePos, muzzleDir)) return false;
      const g = GUNS[flashKind]; if (!g || !g.size) return false;
      flashGroup.position.copy(muzzlePos);
      // The star faces the eye: in the camera's frame that is the identity, turned about the view axis.
      star.quaternion.setFromAxisAngle(Z, star.userData.roll || 0);
      const plume = flashGroup.children[1], brake = flashGroup.children[2];
      plume.visible = T.plume && g.plume > 0;
      if (plume.visible) plume.quaternion.setFromUnitVectors(X, muzzleDir);
      brake.visible = T.plume && !!g.brake;
      if (brake.visible) {
        // Side blasts out of the brake, square to the bore and level with the sights.
        tmpD.crossVectors(muzzleDir, Y).normalize();
        brakeR.quaternion.setFromUnitVectors(X, tmpD); brakeL.quaternion.setFromUnitVectors(X, tmpD.negate());
        brakeR.position.copy(muzzleDir).multiplyScalar(-.03); brakeL.position.copy(brakeR.position);
      }
      return true;
    }
    function startFlash(kind) {
      const g = GUNS[kind]; if (!g || !g.size || !opts.muzzle) return;
      flashParts();
      flashKind = kind; flashFrames = 1;
      const s = g.size * (.8 + random() * .45);
      star.scale.set(s, s, 1); star.userData.roll = random() * TAU; halo.scale.set(s * 2.4, s * 2.4, 1);
      starTex.offset.set((random() < .5 ? 0 : .5), (random() < .5 ? 0 : .5));
      plumeTex.offset.set((random() < .5 ? 0 : .5), (random() < .5 ? 0 : .5));
      const L = g.plume * (.75 + random() * .5), wd = g.size * (.45 + random() * .2);
      plumeA.scale.set(L, wd, 1); plumeB.scale.set(L, wd, 1);
      plumeA.rotation.x = random() * .6; plumeB.rotation.x = Math.PI / 2 + random() * .6;
      if (g.brake) { const b = g.brake * (.8 + random() * .4); brakeL.scale.set(b, g.size * .5, 1); brakeR.scale.set(b, g.size * .5, 1); }
    }

    // ---- brass ----
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29a52, metalness: .92, roughness: .3, envMap, envMapIntensity: 1.25 });
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x8e1d16, metalness: .05, roughness: .55, envMap, envMapIntensity: .6 });
    // A straight case, and a bottlenecked one (shoulder at 70%, neck 72% across), both one unit long about their y axis.
    const straight = new THREE.CylinderGeometry(.5, .5, 1, 8, 1);
    const necked = new THREE.LatheGeometry([[0, -.5], [.5, -.5], [.5, .18], [.37, .3], [.36, .5], [0, .5]].map(p => new THREE.Vector2(p[0], p[1])), 8);
    const MAXC = TIERS.high.cases;
    function instanced(geo, mat, name) {
      const m = new THREE.InstancedMesh(geo, mat, MAXC); m.name = name; m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
    }
    const brassStraight = instanced(straight, brassMat, 'gunfx:brass'), brassNecked = instanced(necked, brassMat, 'gunfx:brass-necked'), hulls = instanced(straight, hullMat, 'gunfx:hulls');
    const cases = []; // { kind, pos, vel, q, spin(axis*rate), age, rest, ground, bounced }
    for (let i = 0; i < MAXC; i++) cases.push({ live: false, kind: 'pistol', pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), spin: new THREE.Vector3(), age: 0, rest: -1, ground: 0, bounces: 0, born: 0 });
    let caseSerial = 0;
    const pending = []; // scheduled ejections { at, kind, count, dump }
    let clock = 0;
    function freeCase() {
      let best = null;
      for (let i = 0; i < T.cases; i++) { const c = cases[i]; if (!c.live) return c; if (!best || c.born < best.born) best = c; }
      return best;
    }
    const portPos = new THREE.Vector3(), portDir = new THREE.Vector3(), fpQ = new THREE.Quaternion(), fpPos = new THREE.Vector3(), fpScale = new THREE.Vector3();
    function spawnCase(shell, o) {
      const C = CASES[shell]; if (!C) return;
      if (!(opts.port && opts.port(portPos, portDir))) { portPos.set(.12, -.1, -.34); portDir.set(.85, .5, .15).normalize(); }
      fp.updateWorldMatrix(true, false);
      fp.matrixWorld.decompose(fpPos, fpQ, fpScale);
      const c = freeCase(); if (!c) return;
      c.live = true; c.kind = shell; c.age = 0; c.rest = -1; c.bounces = 0; c.born = ++caseSerial;
      c.pos.copy(portPos).applyMatrix4(fp.matrixWorld);
      if (o.dump) {
        // Dropped from the open cylinder or the broken breech: a short fall, a slow tumble.
        c.pos.y -= .05; tmpD.set((random() - .5) * .4, -.5 - random() * .4, (random() - .5) * .3).applyQuaternion(fpQ);
      } else {
        tmpD.copy(portDir).applyQuaternion(fpQ).multiplyScalar(2.1 + random() * 1.4);
        tmpD.x += (random() - .5) * .5; tmpD.y += random() * .6; tmpD.z += (random() - .5) * .5;
      }
      c.vel.copy(tmpD);
      if (o.velocity) { c.vel.x += o.velocity.x || 0; c.vel.y += o.velocity.y || 0; c.vel.z += o.velocity.z || 0; }
      // Thrown end over end about an axis across the port.
      c.q.copy(fpQ).multiply(tmpQ.setFromEuler(tmpE.set(random() * TAU, random() * TAU, Math.PI / 2)));
      c.spin.set(random() - .5, random() - .5, random() - .5).normalize().multiplyScalar(18 + random() * 22);
      c.ground = Number.isFinite(o.ground) ? o.ground : 0;
    }
    function writeCases() {
      let ns = 0, nn = 0, nh = 0;
      for (let i = 0; i < T.cases; i++) {
        const c = cases[i]; if (!c.live) continue;
        const C = CASES[c.kind];
        // Lying cases sink out of sight at the end of their stay.
        const sink = c.rest >= 0 ? clamp((c.rest - T.stay) / 1.2, 0, 1) : 0;
        tmpV.copy(c.pos); tmpV.y -= sink * C.dia * 1.2;
        if (C.hull) {
          // The red hull, and its brass head at the bottom end.
          tmpS.set(C.dia, C.len * .8, C.dia); tmpD.set(0, C.len * .1, 0).applyQuaternion(c.q).add(tmpV);
          tmpM.compose(tmpD, c.q, tmpS); hulls.setMatrixAt(nh++, tmpM);
          tmpS.set(C.dia * 1.04, C.len * .2, C.dia * 1.04); tmpD.set(0, -C.len * .4, 0).applyQuaternion(c.q).add(tmpV);
          tmpM.compose(tmpD, c.q, tmpS); brassStraight.setMatrixAt(ns++, tmpM);
        } else {
          tmpS.set(C.dia, C.len, C.dia); tmpM.compose(tmpV, c.q, tmpS);
          if (C.neck) brassNecked.setMatrixAt(nn++, tmpM); else brassStraight.setMatrixAt(ns++, tmpM);
        }
      }
      brassStraight.count = ns; brassNecked.count = nn; hulls.count = nh;
      brassStraight.instanceMatrix.needsUpdate = brassNecked.instanceMatrix.needsUpdate = hulls.instanceMatrix.needsUpdate = true;
    }
    function stepCases(dt) {
      let any = false;
      for (let i = 0; i < T.cases; i++) {
        const c = cases[i]; if (!c.live) continue; any = true;
        c.age += dt;
        if (c.rest >= 0) { c.rest += dt; if (c.rest > T.stay + 1.2) c.live = false; continue; }
        const C = CASES[c.kind], r = C.dia * .5;
        c.vel.y -= 9.8 * dt; c.vel.multiplyScalar(Math.exp(-dt * .35));
        c.pos.addScaledVector(c.vel, dt);
        const sl = c.spin.length();
        if (sl > 1e-3) { tmpQ.setFromAxisAngle(tmpD.copy(c.spin).divideScalar(sl), sl * dt); c.q.premultiply(tmpQ); }
        if (c.pos.y < c.ground + r) {
          c.pos.y = c.ground + r;
          if (opts.onBounce && !c.bounces) opts.onBounce(c.kind, c.pos);
          c.bounces++;
          c.vel.y = Math.abs(c.vel.y) * (.32 - c.bounces * .06); c.vel.x *= .55; c.vel.z *= .55; c.spin.multiplyScalar(.5);
          if (Math.abs(c.vel.y) < .35 || c.bounces >= 4) {
            // Down on its side, turned any way, a little roll left in it.
            c.rest = 0; c.vel.set(0, 0, 0);
            c.q.setFromEuler(tmpE.set(Math.PI / 2, random() * TAU, 0, 'YXZ'));
          }
        }
        if (c.age > 6) c.rest = Math.max(c.rest, 0);
      }
      return any;
    }

    // ---- bullet holes (world, ring pool) ----
    let holeTex = null, holeMesh = null, holeHead = 0, holeCount = 0;
    function holeParts() {
      if (holeMesh) return;
      holeTex = texture(paintHole());
      const mat = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      holeMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, TIERS.high.holes);
      holeMesh.name = 'gunfx:holes'; holeMesh.count = 0; holeMesh.frustumCulled = false; holeMesh.castShadow = holeMesh.receiveShadow = false; holeMesh.renderOrder = 1;
      scene.add(holeMesh);
    }
    const nrm = new THREE.Vector3();
    function hole(x, y, z, nx, ny, nz, size) {
      if (!(size > 0) || ![x, y, z, nx, ny, nz].every(Number.isFinite)) return;
      holeParts();
      nrm.set(nx, ny, nz); if (nrm.lengthSq() < 1e-6) return; nrm.normalize();
      const i = holeHead % T.holes; holeHead = (holeHead + 1) % T.holes; holeCount = Math.min(T.holes, holeCount + 1);
      tmpQ.setFromUnitVectors(Z, nrm).multiply(tmpQ2.setFromAxisAngle(Z, random() * TAU));
      const s = size * (.85 + random() * .35);
      tmpV.set(x, y, z).addScaledVector(nrm, .004 + (i % 5) * .0006);
      tmpM.compose(tmpV, tmpQ, tmpS.set(s, s, 1)); holeMesh.setMatrixAt(i, tmpM);
      holeMesh.count = holeCount; holeMesh.instanceMatrix.needsUpdate = true;
    }

    // ---- scope ----
    const scope = opts.document === null ? null : makeScope(opts.document || (typeof document !== 'undefined' ? document : null), opts.host);

    // ---- the public calls ----
    // A round fired: the flash, the smoke, the case (now, or `eject` s later for a pump or a bolt; < 0 for none).
    let smokeGate = 0, lastShot = -9;
    function shot(kind, o) {
      o = o || {};
      const g = GUNS[kind]; if (!g) return;
      if (o.flash !== false) startFlash(kind);
      // The first round puffs; sustained fire does not puff every round: the smoke builds and comes out in breaths.
      const first = clock - lastShot > .4; lastShot = clock;
      smokeGate += g.smoke * (o.interval && o.interval < .12 ? .45 : 1);
      if (opts.smoke && g.smoke > 0 && (first || smokeGate >= .3) && opts.muzzle && opts.muzzle(muzzlePos, muzzleDir)) {
        fp.updateWorldMatrix(true, false);
        tmpV.copy(muzzlePos).applyMatrix4(fp.matrixWorld);
        fp.matrixWorld.decompose(fpPos, fpQ, fpScale); tmpD.copy(muzzleDir).applyQuaternion(fpQ);
        opts.smoke(tmpV.x, tmpV.y, tmpV.z, tmpD, Math.min(2.5, Math.max(g.smoke, smokeGate)));
        smokeGate = 0;
      }
      if (g.shell && o.eject !== undefined && o.eject >= 0) {
        if (o.eject < .01) spawnCase(g.shell, o);
        else pending.push({ at: clock + o.eject, shell: g.shell, count: 1, dump: false, ground: o.ground, velocity: o.velocity ? { x: o.velocity.x, y: o.velocity.y, z: o.velocity.z } : null });
      }
    }
    // The revolver's cylinder or the coach gun's breech opened: its spent cases fall out `delay` s from now.
    function dump(kind, o) {
      o = o || {};
      const d = DUMPS[kind]; if (!d) return;
      const n = Math.max(0, Math.min(d.count, Number.isFinite(o.count) ? o.count : d.count));
      if (n) pending.push({ at: clock + (o.delay || 0), shell: d.shell, count: n, dump: true, ground: o.ground, velocity: null });
    }
    // QA: hold the last flash on screen, freeze the brass where it is (for screenshots).
    let holdFlash = false, frozen = false;
    const qa = Object.freeze({ hold(on) { holdFlash = !!on; }, freeze(on) { frozen = !!on; } });
    function update(dt, o) {
      o = o || {};
      if (frozen) dt = 0;
      clock += dt;
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i]; if (clock < p.at) continue;
        pending.splice(i, 1);
        for (let k = 0; k < p.count; k++) spawnCase(p.shell, { dump: p.dump, ground: Number.isFinite(o.ground) ? o.ground : p.ground, velocity: p.velocity });
      }
      // The flash: on while the game says so, and for at least one drawn frame after the shot.
      const want = !!flashGroup && (o.flash || flashFrames > 0 || holdFlash) && o.rig !== false;
      flashOn = want && placeFlash();
      if (flashGroup) flashGroup.visible = flashOn || warming;
      if (flashFrames > 0 && !o.paused && !frozen) flashFrames--;
      if (stepCases(dt) || brassStraight.count || brassNecked.count || hulls.count) writeCases();
      if (scope) scope.set(!!o.scope, o.scopeOpts);
    }
    function clear() {
      for (const c of cases) c.live = false; pending.length = 0;
      writeCases();
      holeHead = holeCount = 0; if (holeMesh) { holeMesh.count = 0; }
      if (flashGroup) flashGroup.visible = false;
      if (scope) scope.set(false);
    }
    // While on, the flash is drawn with every frame (under a curtain): its pictures and shaders are ready before the first shot.
    function prewarm(on) {
      flashParts(); warming = !!on; flashGroup.visible = warming;
      if (warming) for (const m of flashGroup.children) m.visible = true;
    }
    function setQuality(q) {
      if (!TIERS[q] || q === tier) return;
      tier = q; T = TIERS[q];
      for (let i = T.cases; i < MAXC; i++) cases[i].live = false;
      if (holeCount > T.holes) { holeCount = T.holes; holeHead = 0; if (holeMesh) holeMesh.count = holeCount; }
      writeCases();
    }
    function snapshot() {
      let flying = 0, lying = 0; for (const c of cases) if (c.live) { if (c.rest >= 0) lying++; else flying++; }
      return { tier, flash: flashOn, flashKind, cases: { flying, lying, pending: pending.reduce((n, p) => n + p.count, 0), pool: T.cases },
        holes: holeCount, holePool: T.holes, scope: !!(scope && scope.el.style.display === 'block') };
    }
    function dispose() {
      clear();
      for (const m of [brassStraight, brassNecked, hulls, holeMesh]) if (m) { scene.remove(m); m.geometry.dispose(); }
      brassMat.dispose(); hullMat.dispose();
      if (holeMesh) { holeMesh.material.dispose(); holeTex.dispose(); }
      if (flashGroup) { fp.remove(flashGroup); star.geometry.dispose(); plumeA.geometry.dispose(); star.material.dispose(); halo.material.dispose(); if (halo.material.map) halo.material.map.dispose(); plumeA.material.dispose(); starTex.dispose(); plumeTex.dispose(); }
      if (scope) scope.dispose();
    }
    return Object.freeze({ shot, dump, hole, update, clear, prewarm, setQuality, snapshot, dispose, qa });
  }

  return Object.freeze({ GUNS, CASES, TIERS, DUMPS, recoilKick, bloomStep, bloomSpread, aimSensitivity, create });
});
