/* Grenades, launched shells, rockets and the flamethrower's stream.
   The pure part: the six grenade kinds (GRENADES, in ORDER), the launcher's shell and the rocket (SHOTS), the throw
   (THROW), how a blast's force falls off (falloff) and one ballistic step that bounces off whatever `blocks` says is
   solid (step). The effect: grenades and shells in flight, rockets with a smoke trail, explosions (a fireball, a
   flash of light and a shock ring), lasting zones (burning ground, a smoke cloud, a circle of holy light) and the
   flamethrower's fire. update() returns this frame's events; the game decides what they do to the creatures:
     { type: 'boom', kind, x, y, z, radius, damage, stun, mine, id }   a grenade, shell or rocket going off
     { type: 'zone', kind, x, z, radius, damage, push, mine, id }      a burning or holy zone's tick
     { type: 'stuck', kind, id }                                        a sticky bomb caught on a body
   A partner's throw ('remote') flies and bursts the same way here; only the thrower's own machine deals its damage.
   HollowOrdnance.create({ THREE, scene, quality, effects }). Works with three's WebGPURenderer and plain three in tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowOrdnance = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const finite = (v, d) => Number.isFinite(v) ? v : d;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // radius (m): how far the blast or the zone reaches. damage: at the centre (a blast falls to a quarter at its edge).
  // fuse: seconds from the throw. stun: seconds a creature in reach stands dazed. zone: what stays behind
  // { kind, time (s), every (s between ticks), damage (each tick), push (m/s away from the centre) }.
  // max: how many of each a survivor can carry. colour: the body and the label.
  const GRENADES = Object.freeze({
    frag: Object.freeze({ name: 'Frag grenade', short: 'Frag', radius: 5.5, damage: 11, fuse: 2.3, stun: .5, max: 4, color: 0x4b5a32 }),
    fire: Object.freeze({ name: 'Incendiary', short: 'Fire', radius: 4.6, damage: 2.5, fuse: 1.8, stun: 0, max: 3, color: 0x8a2a14,
      zone: Object.freeze({ kind: 'fire', time: 9, every: .5, damage: .9, push: 0 }) }),
    flash: Object.freeze({ name: 'Flashbang', short: 'Flash', radius: 11, damage: .3, fuse: 1.5, stun: 4.5, max: 3, color: 0x8c9196 }),
    sticky: Object.freeze({ name: 'Sticky bomb', short: 'Sticky', radius: 4.6, damage: 14, fuse: 2.1, stun: .6, max: 3, color: 0x6a5a20, sticky: true }),
    smoke: Object.freeze({ name: 'Smoke', short: 'Smoke', radius: 7, damage: 0, fuse: 1.4, stun: 0, max: 3, color: 0x5a6a6a,
      zone: Object.freeze({ kind: 'smoke', time: 16, every: 1, damage: 0, push: 0 }) }),
    // A reliquary charge: a burst of white-gold light that the dead cannot bear. They are driven out of it and burn.
    holy: Object.freeze({ name: "Saint's light", short: 'Holy', radius: 9, damage: 1.5, fuse: 1.6, stun: 1.2, max: 2, color: 0xd8c07a,
      zone: Object.freeze({ kind: 'holy', time: 12, every: .5, damage: .55, push: 6 }) })
  });
  const ORDER = Object.freeze(['frag', 'fire', 'flash', 'sticky', 'smoke', 'holy']);
  // The launcher's 40 mm shell arcs and bursts on contact; the rocket flies straight, faster, and bursts bigger.
  const SHOTS = Object.freeze({
    shell: Object.freeze({ radius: 4.2, damage: 8.5, stun: .4, speed: 44, gravity: 9, life: 5, color: 0x6a6a40 }),
    rocket: Object.freeze({ radius: 6.5, damage: 17, stun: .8, speed: 58, gravity: .6, life: 4, color: 0x5a6040 })
  });
  // speed m/s along the look, `up` m/s added upward, gravity m/s², bounce (kept vertical speed), friction (kept ground
  // speed per bounce). cooldown: seconds between two throws.
  const THROW = Object.freeze({ speed: 16, up: 4.2, gravity: 15, bounce: .34, friction: .55, cooldown: .8, max: 14 });
  const FLAME = Object.freeze({ speed: 15, life: .55, grow: 2.4 });

  // How much of a blast reaches something `distance` m from its centre: everything inside the inner third takes it
  // whole, the edge a quarter, past the edge nothing.
  function falloff(distance, radius) {
    const d = finite(distance, Infinity), r = finite(radius, 0);
    if (!(r > 0) || d > r) return 0;
    const inner = r / 3;
    if (d <= inner) return 1;
    return 1 - .75 * (d - inner) / (r - inner);
  }

  // One step of a body in flight: b = { x, y, z, vx, vy, vz, g (gravity), bounce, friction, rest }. blocks(x, y, z):
  // is that point solid (the ground below y = 0 always is). Returns 'hit' the first time it touches anything (the
  // caller decides whether that ends it), else null. A body on the ground with almost no speed comes to rest.
  function step(b, dt, blocks) {
    const steps = Math.max(1, Math.ceil(finite(dt, 0) / (1 / 90))), h = finite(dt, 0) / steps;
    let touched = null;
    for (let i = 0; i < steps && !b.rest; i++) {
      b.vy -= finite(b.g, THROW.gravity) * h;
      const nx = b.x + b.vx * h, ny = b.y + b.vy * h, nz = b.z + b.vz * h;
      const solid = (x, y, z) => y <= 0 || (typeof blocks === 'function' && blocks(x, y, z));
      if (!solid(nx, ny, nz)) { b.x = nx; b.y = ny; b.z = nz; continue; }
      touched = 'hit';
      const bounce = finite(b.bounce, THROW.bounce), friction = finite(b.friction, THROW.friction);
      if (ny <= 0 || !solid(nx, b.y, nz)) {
        // The floor (or a ledge): it bounces up, sliding on.
        b.x = nx; b.z = nz; b.y = Math.max(.04, b.y);
        b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * bounce : 0; b.vx *= friction; b.vz *= friction;
        if (Math.abs(b.vy) < .01 && Math.hypot(b.vx, b.vz) < .35) { b.vx = b.vz = b.vy = 0; b.rest = true; }
      } else {
        // A wall: the side it met turns back.
        if (solid(nx, b.y, b.z)) b.vx = -b.vx * bounce;
        if (solid(b.x, b.y, nz)) b.vz = -b.vz * bounce;
        if (!solid(b.x + b.vx * h, b.y, b.z + b.vz * h)) { b.x += b.vx * h; b.z += b.vz * h; }
        b.vy *= .6;
      }
    }
    return touched;
  }

  // Where a throw from `eye` {x, y, z} along `dir` {x, y, z} (need not be unit) starts and how fast: a lob that rises
  // a little more when thrown level. Returns { x, y, z, vx, vy, vz }.
  function launch(eye, dir, speed, up) {
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1, ux = dir.x / l, uy = dir.y / l, uz = dir.z / l;
    const s = finite(speed, THROW.speed), u = finite(up, THROW.up);
    return { x: eye.x + ux * .45, y: eye.y + uy * .45 - .1, z: eye.z + uz * .45, vx: ux * s, vy: uy * s + u, vz: uz * s };
  }

  function sprite(THREE, stops) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d'); if (!c) return null;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function create(options) {
    const o = options || {}, THREE = o.THREE, scene = o.scene;
    if (!THREE || !scene) throw new Error('HollowOrdnance.create needs THREE and a scene');
    let quality = o.quality || 'high', effects = o.effects !== false, disposed = false, time = 0, nextId = 1;
    const owned = [], own = x => { if (x) owned.push(x); return x; };
    const root = new THREE.Group(); root.name = 'ordnance'; scene.add(root);
    // Two shared lights, there from the start so nothing recompiles: the newest blast or flame, and a holy zone.
    const blastLight = new THREE.PointLight(0xffa050, 0, 26, 1.6); root.add(blastLight);
    const holyLight = new THREE.PointLight(0xfff0c0, 0, 20, 1.4); root.add(holyLight);
    const fireTex = own(sprite(THREE, [[0, 'rgba(255,250,230,1)'], [.2, 'rgba(255,190,90,.95)'], [.55, 'rgba(230,80,20,.45)'], [1, 'rgba(90,10,0,0)']]));
    const smokeTex = own(sprite(THREE, [[0, 'rgba(255,255,255,.75)'], [.5, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]));
    const holyTex = own(sprite(THREE, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,240,190,.8)'], [.6, 'rgba(230,200,120,.25)'], [1, 'rgba(200,160,80,0)']]));

    /* ---------- pools ---------- */
    function pool(n, make) { const list = []; for (let i = 0; i < n; i++) { const p = make(i); p.live = false; if (p.obj) { p.obj.visible = false; root.add(p.obj); } list.push(p); } return list; }
    const take = list => list.find(p => !p.live) || list.reduce((a, b) => (a.stamp || 0) < (b.stamp || 0) ? a : b);
    const bodyGeo = own(new THREE.CylinderGeometry(.05, .055, .12, 10)), capGeo = own(new THREE.CylinderGeometry(.03, .03, .05, 8));
    const rocketGeo = own(new THREE.CylinderGeometry(.045, .045, .55, 10).rotateX(Math.PI / 2)), noseGeo = own(new THREE.ConeGeometry(.07, .22, 10).rotateX(-Math.PI / 2));
    const steel = own(new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: .5, metalness: .7 }));
    const kindMats = {};
    for (const id of ORDER) kindMats[id] = own(new THREE.MeshStandardMaterial({ color: GRENADES[id].color, roughness: .7, metalness: .2 }));
    kindMats.shell = own(new THREE.MeshStandardMaterial({ color: SHOTS.shell.color, roughness: .55, metalness: .4 }));
    kindMats.rocket = own(new THREE.MeshStandardMaterial({ color: SHOTS.rocket.color, roughness: .6, metalness: .3 }));
    const fireMat = () => own(new THREE.SpriteMaterial({ map: fireTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const smokeMat = () => own(new THREE.SpriteMaterial({ map: smokeTex, color: 0x6c6a66, transparent: true, depthWrite: false, opacity: .5 }));

    // In flight: a grenade, a shell or a rocket.
    const flying = pool(14, () => {
      const g = new THREE.Group(), body = new THREE.Mesh(bodyGeo, steel), cap = new THREE.Mesh(capGeo, steel), rocket = new THREE.Mesh(rocketGeo, steel), nose = new THREE.Mesh(noseGeo, steel);
      cap.position.y = .08; nose.position.z = -.36; g.add(body, cap, rocket, nose);
      const glow = new THREE.Sprite(fireMat()); glow.scale.setScalar(.5); glow.position.z = .32; g.add(glow);
      return { obj: g, body, cap, rocket, nose, glow, b: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, bounce: 0, friction: 0, rest: false },
        kind: 'frag', shot: false, fuse: 0, age: 0, mine: true, follow: null, stuck: false, id: 0, smokeT: 0, spin: 0 };
    });
    const booms = pool(6, () => {
      const g = new THREE.Group(), ball = new THREE.Sprite(fireMat()), core = new THREE.Sprite(fireMat());
      const ring = new THREE.Mesh(own(new THREE.RingGeometry(.8, 1, 40).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ color: 0xffc890, transparent: true, depthWrite: false, opacity: .6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
      g.add(ball, core, ring);
      return { obj: g, ball, core, ring, t: 0, radius: 1, kind: 'frag', x: 0, y: 0, z: 0 };
    });
    const puffs = pool(160, () => { const s = new THREE.Sprite(smokeMat()); return { obj: s, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, size: 1, grow: 1, alpha: .5, fire: false }; });
    const flames = pool(90, () => { const s = new THREE.Sprite(fireMat()); return { obj: s, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, size: 1, grow: 1, alpha: 1 }; });
    const zones = pool(10, () => {
      const g = new THREE.Group(), column = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: holyTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })));
      const ring = new THREE.Mesh(own(new THREE.RingGeometry(.92, 1, 48).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
      ring.position.y = .05; g.add(column, ring);
      return { obj: g, column, ring, kind: 'smoke', x: 0, z: 0, radius: 1, t: 0, time: 1, tick: 0, every: 1, damage: 0, push: 0, mine: true, id: 0, emit: 0 };
    });
    const events = [];
    let stamp = 0, lightT = 0;

    function emitPuff(x, y, z, opts) {
      const p = take(puffs); p.live = true; p.stamp = ++stamp;
      p.x = x; p.y = y; p.z = z; p.vx = finite(opts.vx, 0); p.vy = finite(opts.vy, .4); p.vz = finite(opts.vz, 0);
      p.t = 0; p.life = finite(opts.life, 2); p.size = finite(opts.size, .6); p.grow = finite(opts.grow, 1); p.alpha = finite(opts.alpha, .5);
      p.obj.material.color.setHex(opts.color || 0x6c6a66); p.obj.visible = true; p.obj.position.set(x, y, z);
      return p;
    }
    function emitFlame(x, y, z, vx, vy, vz, life, size, grow) {
      const f = take(flames); f.live = true; f.stamp = ++stamp;
      f.x = x; f.y = y; f.z = z; f.vx = vx; f.vy = vy; f.vz = vz; f.t = 0; f.life = life; f.size = size; f.grow = grow; f.alpha = 1;
      f.obj.visible = true; f.obj.position.set(x, y, z);
      return f;
    }
    const busy = () => quality === 'low' ? .45 : quality === 'medium' ? .75 : 1;

    /* ---------- throws and shots ---------- */
    // A grenade of `kind` from `eye` along `dir`. opts: { remote, id, strength (0..1, how hard it is thrown) }.
    function throwGrenade(kind, eye, dir, opts) {
      const G = GRENADES[kind]; if (disposed || !G || !eye || !dir) return -1;
      const op = opts || {}, f = take(flying), s = launch(eye, dir, THROW.speed * clamp(finite(op.strength, 1), .3, 1.2), THROW.up);
      Object.assign(f.b, s, { g: THROW.gravity, bounce: THROW.bounce, friction: THROW.friction, rest: false });
      f.live = true; f.stamp = ++stamp; f.kind = kind; f.shot = false; f.fuse = G.fuse; f.age = 0; f.mine = !op.remote; f.follow = null; f.stuck = false;
      f.id = op.id || nextId++; f.smokeT = 0; f.spin = (Math.random() - .5) * 14;
      f.body.visible = f.cap.visible = true; f.rocket.visible = f.nose.visible = false; f.glow.visible = false;
      f.body.material = kindMats[kind]; f.obj.scale.setScalar(1);
      f.obj.position.set(f.b.x, f.b.y, f.b.z); f.obj.visible = true;
      return f.id;
    }
    // A launcher shell or a rocket (`kind` 'shell' | 'rocket') from `muzzle` along `dir`.
    function fire(kind, muzzle, dir, opts) {
      const S = SHOTS[kind]; if (disposed || !S || !muzzle || !dir) return -1;
      const op = opts || {}, f = take(flying), l = Math.hypot(dir.x, dir.y, dir.z) || 1;
      Object.assign(f.b, { x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: dir.x / l * S.speed, vy: dir.y / l * S.speed + (kind === 'shell' ? 2.5 : 0), vz: dir.z / l * S.speed,
        g: S.gravity, bounce: 0, friction: 0, rest: false });
      f.live = true; f.stamp = ++stamp; f.kind = kind; f.shot = true; f.fuse = S.life; f.age = 0; f.mine = !op.remote; f.follow = null; f.stuck = false;
      f.id = op.id || nextId++; f.smokeT = 0; f.spin = 0;
      const rocket = kind === 'rocket';
      f.body.visible = !rocket; f.cap.visible = false; f.rocket.visible = f.nose.visible = rocket; f.glow.visible = rocket;
      f.body.material = kindMats.shell; f.rocket.material = f.nose.material = kindMats.rocket;
      f.obj.scale.setScalar(rocket ? 1 : .8);
      f.obj.position.set(f.b.x, f.b.y, f.b.z); f.obj.visible = true;
      return f.id;
    }
    // One puff of the flamethrower's stream from `muzzle` along `dir` over `range` m.
    function flame(muzzle, dir, range) {
      if (disposed || !muzzle || !dir) return;
      const l = Math.hypot(dir.x, dir.y, dir.z) || 1, r = finite(range, 8), n = effects ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const j = .09, sp = FLAME.speed * (r / 8) * (.85 + Math.random() * .3);
        const dx = dir.x / l + (Math.random() - .5) * j, dy = dir.y / l + (Math.random() - .5) * j + .03, dz = dir.z / l + (Math.random() - .5) * j;
        emitFlame(muzzle.x, muzzle.y, muzzle.z, dx * sp, dy * sp, dz * sp, FLAME.life * (r / 8) * (.8 + Math.random() * .4), .12, FLAME.grow);
      }
      blastLight.position.set(muzzle.x + dir.x / l * 2, muzzle.y + dir.y / l * 2, muzzle.z + dir.z / l * 2);
      lightT = Math.max(lightT, .12); blastLight.userData.level = 6;
    }

    function burst(f, x, y, z) {
      const def = f.shot ? SHOTS[f.kind] : GRENADES[f.kind];
      events.push({ type: 'boom', kind: f.kind, x, y, z, radius: def.radius, damage: def.damage, stun: def.stun || 0, mine: f.mine, id: f.id });
      f.live = false; f.obj.visible = false; f.follow = null;
      const kind = f.kind;
      if (kind === 'smoke') { startZone(GRENADES.smoke, x, z, f.mine, f.id); return; }
      if (kind === 'fire') startZone(GRENADES.fire, x, z, f.mine, f.id);
      if (kind === 'holy') startZone(GRENADES.holy, x, z, f.mine, f.id);
      // The fireball, the ring and the light.
      const b = take(booms); b.live = true; b.stamp = ++stamp; b.t = 0; b.kind = kind; b.radius = def.radius; b.x = x; b.y = Math.max(.3, y); b.z = z;
      b.obj.position.set(x, b.y, z); b.obj.visible = true;
      const tint = kind === 'flash' ? 0xffffff : kind === 'holy' ? 0xfff0c8 : 0xffd0a0;
      b.ball.material.color.setHex(tint); b.core.material.color.setHex(tint); b.ring.material.color.setHex(kind === 'holy' ? 0xffe8a8 : 0xffc890);
      blastLight.position.set(x, b.y + 1, z); blastLight.color.setHex(kind === 'holy' ? 0xfff0c0 : kind === 'flash' ? 0xffffff : 0xffa050);
      blastLight.userData.level = kind === 'flash' ? 90 : kind === 'holy' ? 40 : kind === 'fire' ? 30 : 55; lightT = kind === 'flash' ? .35 : .6;
      // Smoke and dust thrown up.
      const n = Math.round((kind === 'flash' ? 6 : kind === 'rocket' ? 22 : 16) * busy());
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = (1 + Math.random() * 3) * (def.radius / 5);
        emitPuff(x, b.y, z, { vx: Math.cos(a) * s, vy: 1 + Math.random() * 2.5, vz: Math.sin(a) * s, life: 2.5 + Math.random() * 2, size: .8, grow: 1.8, alpha: .45, color: kind === 'holy' ? 0xd8d0b8 : 0x3a3632 });
      }
      if (kind === 'fire' || kind === 'rocket' || kind === 'shell' || kind === 'frag' || kind === 'sticky') {
        const m = Math.round(14 * busy());
        for (let i = 0; i < m; i++) {
          const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4;
          emitFlame(x, b.y, z, Math.cos(a) * s, 1 + Math.random() * 4, Math.sin(a) * s, .35 + Math.random() * .3, .5, 2);
        }
      }
    }

    // A blast with nothing thrown: a vehicle's fuel tank, or a partner's burst seen here. kind: a grenade or a shot.
    function blast(kind, x, y, z, opts) {
      if (disposed || (!GRENADES[kind] && !SHOTS[kind])) return -1;
      const op = opts || {}, id = op.id || nextId++;
      burst({ kind, shot: !!SHOTS[kind], mine: !op.remote, id, live: true, obj: { visible: false }, follow: null }, x, y, z);
      return id;
    }

    function startZone(G, x, z, mine, id) {
      const Z = G.zone, s = take(zones);
      s.live = true; s.stamp = ++stamp; s.kind = Z.kind; s.x = x; s.z = z; s.radius = G.radius; s.t = 0; s.time = Z.time; s.tick = Z.every * .5;
      s.every = Z.every; s.damage = Z.damage; s.push = Z.push; s.mine = mine; s.id = id; s.emit = 0;
      s.obj.position.set(x, 0, z); s.obj.visible = true;
      s.ring.scale.setScalar(G.radius); s.column.scale.set(G.radius * .9, 9, 1); s.column.position.y = 4;
      s.column.visible = Z.kind === 'holy'; s.ring.visible = Z.kind !== 'smoke';
      s.ring.material.color.setHex(Z.kind === 'holy' ? 0xffe8a8 : 0xff6a20);
    }

    /* ---------- per frame ---------- */
    // ctx: { blocks(x, y, z), body(x, y, z, r) -> { follow () -> {x, y, z} | null } | null (a creature at that point),
    // viewer {x, y, z} }. Returns this frame's events (and any blast() since the last frame).
    function update(dt, ctx) {
      if (disposed) { events.length = 0; return []; }
      const c = ctx || {}, h = Math.max(0, finite(dt, 0));
      time += h;
      for (const f of flying) {
        if (!f.live) continue;
        f.age += h;
        if (f.follow) {
          const p = f.follow(); if (p) { f.b.x = p.x; f.b.y = p.y; f.b.z = p.z; } else { f.follow = null; f.b.vx = f.b.vz = 0; f.b.vy = 0; f.b.rest = false; }
        } else if (!f.b.rest) {
          const touched = step(f.b, h, c.blocks);
          // A shell or rocket bursts on whatever it touches; a sticky bomb holds on to a body it meets.
          if (f.shot || f.kind === 'sticky') {
            const hit = typeof c.body === 'function' ? c.body(f.b.x, f.b.y, f.b.z, f.shot ? .35 : .45) : null;
            if (f.shot && (touched || hit)) { burst(f, f.b.x, f.b.y, f.b.z); continue; }
            if (!f.shot && hit && !f.stuck) { f.stuck = true; f.follow = hit.follow || null; events.push({ type: 'stuck', kind: f.kind, id: f.id }); }
          }
        }
        f.fuse -= h;
        if (f.fuse <= 0) { burst(f, f.b.x, Math.max(.15, f.b.y), f.b.z); continue; }
        f.obj.position.set(f.b.x, f.b.y, f.b.z);
        if (f.shot) {
          const v = f.b; f.obj.rotation.set(0, Math.atan2(-v.vx, -v.vz), 0, 'YXZ'); f.obj.rotateX(Math.atan2(v.vy, Math.hypot(v.vx, v.vz)));
          f.smokeT -= h;
          if (f.kind === 'rocket' && f.smokeT <= 0) { f.smokeT = .025 / busy(); emitPuff(v.x - v.vx * .012, v.y, v.z - v.vz * .012, { vy: .25, life: 1.6, size: .25, grow: 1.4, alpha: .45, color: 0xbab4aa }); }
          f.glow.material.opacity = .7 + Math.random() * .3;
        } else if (!f.b.rest && !f.follow) f.obj.rotation.x += f.spin * h;
        // Smoke pours from a smoke grenade a moment before it bursts open, and a lit incendiary sputters.
        if (!f.shot && f.fuse < .5 && (f.kind === 'smoke' || f.kind === 'fire')) { f.smokeT -= h; if (f.smokeT <= 0) { f.smokeT = .05; emitPuff(f.b.x, f.b.y + .1, f.b.z, { vy: .8, life: 1.2, size: .2, grow: 1.5, alpha: .4, color: 0x8a8884 }); } }
      }
      for (const b of booms) {
        if (!b.live) continue;
        b.t += h;
        const k = b.t / (b.kind === 'flash' ? .3 : .8);
        if (k >= 1) { b.live = false; b.obj.visible = false; continue; }
        const r = b.radius * (b.kind === 'flash' ? 1.2 : .7);
        b.ball.scale.setScalar(r * (.3 + .9 * Math.sqrt(k))); b.ball.material.opacity = (1 - k) * (b.kind === 'holy' ? .8 : 1);
        b.core.scale.setScalar(r * .45 * (1 - k)); b.core.material.opacity = 1 - k;
        b.ring.scale.setScalar(b.radius * (.2 + 1.6 * k)); b.ring.material.opacity = .55 * (1 - k); b.ring.position.y = .2 - b.y + .1;
      }
      for (const s of zones) {
        if (!s.live) continue;
        s.t += h;
        const left = s.time - s.t;
        if (left <= 0) { s.live = false; s.obj.visible = false; continue; }
        const fade = clamp(left / 2, 0, 1) * clamp(s.t / .5, 0, 1);
        if (s.every > 0 && s.kind !== 'smoke') {
          s.tick -= h;
          if (s.tick <= 0) { s.tick += s.every; events.push({ type: 'zone', kind: s.kind, x: s.x, z: s.z, radius: s.radius, damage: s.damage, push: s.push, mine: s.mine, id: s.id }); }
        }
        s.emit -= h;
        if (s.kind === 'smoke') {
          // A thick grey cloud that stays: puffs rise and spread inside the radius.
          if (s.emit <= 0 && left > 2) { s.emit = .07 / busy();
            const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * s.radius * .8;
            emitPuff(s.x + Math.cos(a) * d, .4, s.z + Math.sin(a) * d, { vx: Math.cos(a) * .3, vy: .25, vz: Math.sin(a) * .3, life: 4.5, size: 2.4, grow: .7, alpha: .62, color: 0x8e908c }); }
        } else if (s.kind === 'fire') {
          if (s.emit <= 0) { s.emit = .045 / busy();
            const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * s.radius * .9;
            emitFlame(s.x + Math.cos(a) * d, .1, s.z + Math.sin(a) * d, 0, 1.6 + Math.random() * 1.6, 0, .55 + Math.random() * .4, .4 + Math.random() * .4, 1.3);
            if (Math.random() < .25) emitPuff(s.x + Math.cos(a) * d, 1.2, s.z + Math.sin(a) * d, { vy: 1.2, life: 2.2, size: .5, grow: 1.4, alpha: .35, color: 0x2a2624 }); }
          s.ring.material.opacity = .25 * fade;
        } else if (s.kind === 'holy') {
          s.column.material.opacity = (.55 + .15 * Math.sin(time * 6 + s.id)) * fade;
          s.ring.material.opacity = (.5 + .2 * Math.sin(time * 3)) * fade;
          if (s.emit <= 0) { s.emit = .12 / busy();
            const a = Math.random() * Math.PI * 2, d = s.radius * (.85 + Math.random() * .15);
            emitFlame(s.x + Math.cos(a) * d, .1, s.z + Math.sin(a) * d, 0, 2 + Math.random(), 0, 1, .25, 1).obj.material.color.setHex(0xfff0c0); }
        }
      }
      for (const p of puffs) {
        if (!p.live) continue;
        p.t += h; const k = p.t / p.life;
        if (k >= 1) { p.live = false; p.obj.visible = false; continue; }
        const drag = Math.exp(-h * 1.6);
        p.vx *= drag; p.vz *= drag; p.vy *= Math.exp(-h * .8);
        p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
        p.obj.position.set(p.x, p.y, p.z); p.obj.scale.setScalar(p.size * (1 + p.grow * k * 3));
        p.obj.material.opacity = p.alpha * Math.min(1, k * 6) * (1 - k);
      }
      for (const f of flames) {
        if (!f.live) continue;
        f.t += h; const k = f.t / f.life;
        if (k >= 1) { f.live = false; f.obj.visible = false; f.obj.material.color.setHex(0xffffff); continue; }
        f.vy += h * 2.2; f.x += f.vx * h; f.y += f.vy * h; f.z += f.vz * h;
        if (f.y < .05) { f.y = .05; f.vy = Math.abs(f.vy) * .3; f.vx *= .7; f.vz *= .7; }
        if (typeof c.blocks === 'function' && c.blocks(f.x, f.y, f.z)) { f.vx *= -.2; f.vz *= -.2; }
        f.obj.position.set(f.x, f.y, f.z); f.obj.scale.setScalar(f.size * (1 + f.grow * k * 2.5));
        f.obj.material.opacity = (1 - k) * (k < .1 ? k * 10 : 1);
      }
      // The lights: the newest blast or flame, and the nearest holy zone.
      lightT = Math.max(0, lightT - h);
      blastLight.intensity = quality === 'low' ? 0 : (blastLight.userData.level || 0) * clamp(lightT / .3, 0, 1) * (effects ? 1 : .7);
      let holy = null, hd = Infinity;
      for (const s of zones) if (s.live && s.kind === 'holy') { const d = c.viewer ? Math.hypot(s.x - c.viewer.x, s.z - c.viewer.z) : 0; if (d < hd) { hd = d; holy = s; } }
      if (holy && quality !== 'low') { holyLight.position.set(holy.x, 3, holy.z); holyLight.intensity = 14 * clamp((holy.time - holy.t) / 2, 0, 1); } else holyLight.intensity = 0;
      const out = events.slice(); events.length = 0;
      return out;
    }

    /* ---------- questions ---------- */
    const within = (kind, x, z, pad) => zones.some(s => s.live && s.kind === kind && s.t > .4 && Math.hypot(x - s.x, z - s.z) < s.radius + (pad || 0));
    // Is (x, z) inside a smoke cloud (the dead cannot see through it)? Inside holy light?
    const smokeAt = (x, z) => within('smoke', x, z, 0);
    const holyAt = (x, z) => within('holy', x, z, 0);
    // Does the straight line from a to b pass through a smoke cloud?
    function smokeBetween(ax, az, bx, bz) {
      for (const s of zones) {
        if (!s.live || s.kind !== 'smoke' || s.t < .4) continue;
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, k = l2 > 1e-9 ? clamp(((s.x - ax) * dx + (s.z - az) * dz) / l2, 0, 1) : 0;
        if (Math.hypot(ax + dx * k - s.x, az + dz * k - s.z) < s.radius * .85) return true;
      }
      return false;
    }
    function zoneList() { return zones.filter(s => s.live).map(s => ({ kind: s.kind, x: s.x, z: s.z, radius: s.radius, left: s.time - s.t, mine: s.mine, id: s.id })); }
    function active() { return flying.some(f => f.live) || booms.some(b => b.live) || zones.some(s => s.live) || puffs.some(p => p.live) || flames.some(f => f.live); }
    function clear() {
      for (const list of [flying, booms, puffs, flames, zones]) for (const p of list) { p.live = false; if (p.obj) p.obj.visible = false; p.follow = null; }
      blastLight.intensity = holyLight.intensity = 0; lightT = 0; events.length = 0;
    }
    function snapshot() {
      return {
        flying: flying.filter(f => f.live).map(f => ({ kind: f.kind, x: f.b.x, y: f.b.y, z: f.b.z, fuse: f.fuse, stuck: f.stuck, mine: f.mine })),
        zones: zoneList(), booms: booms.filter(b => b.live).length, flames: flames.filter(f => f.live).length, puffs: puffs.filter(p => p.live).length,
        light: blastLight.intensity
      };
    }
    function dispose() {
      if (disposed) return;
      disposed = true; if (root.parent) root.parent.remove(root);
      for (const x of owned) if (x && typeof x.dispose === 'function') x.dispose();
      owned.length = 0;
    }
    return Object.freeze({ throwGrenade, fire, flame, blast, update, smokeAt, holyAt, smokeBetween, zones: zoneList, active, clear, snapshot, dispose,
      setQuality: q => { if (q) quality = q; }, setEffects: on => { effects = on !== false; }, root });
  }

  return Object.freeze({ create, falloff, step, launch, GRENADES, ORDER, SHOTS, THROW, FLAME });
});
