/* The second wave of weapons' own effects: the flare pistol's flare, the crossbow's bolts and the gun-butt bash.
   The pure part: where a flare is on its way (arc), which creature a bash reaches (meleePick), what it does to it
   (meleeDamage) and the tuning (FLARE, BOLTS, MELEE). The effect: flares that fly from the muzzle, stick in what they
   hit or lie burning on the floor with a red glow and one shared light (the flare nearest the viewer), and bolts that
   lie where they landed until someone walks over them. update() reports when a burning flare pulses (the game lures
   creatures to it) and allocates nothing. Works with three's WebGPURenderer and plain three in tests.
   HollowArsenal.create({ THREE, scene, quality, effects }). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowArsenal = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const finite = (v, d) => Number.isFinite(v) ? v : d;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // A flare flies at `speed` m/s with a slight drop, burns for `burn` s and pulses a lure every `pulse` s that draws
  // awake creatures within `lure` m. A flare that hits a creature sticks and burns it: `ignite` damage every `every` s,
  // `ticks` times. At most `max` flares burn at once; the oldest goes out first.
  const FLARE = Object.freeze({ speed: 38, drop: .9, burn: 28, pulse: 2.5, lure: 16, max: 4,
    ignite: Object.freeze({ damage: .5, every: .6, ticks: 6 }), light: 11, range: 15 });
  // Bolts lie where they landed (at most `max`, the oldest goes); walking within `reach` m picks them up.
  const BOLTS = Object.freeze({ max: 8, reach: 1.3 });
  // The bash: within `range` m of the eye and `cone` radians of where the survivor looks. A sleeping body is finished
  // off outright (`takedown`); an awake one takes `damage`, staggers and is shoved back. A boss only takes `damage`.
  const MELEE = Object.freeze({ range: 1.9, cone: .62, damage: 1.4, takedown: 40, cooldown: .6, swing: .32, stagger: .55, knock: 2.4 });

  // Where a flare is `t` s after leaving `from` for `to` (both {x, y, z}), into `out`: a straight line that sags by
  // FLARE.drop at most in the middle, and is at `to` once it gets there. Returns whether it has arrived.
  function arc(from, to, t, out) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, length = Math.hypot(dx, dy, dz);
    const k = length > 1e-6 ? clamp(finite(t, 0) * FLARE.speed / length, 0, 1) : 1;
    const sag = FLARE.drop * Math.min(1, length / 20) * 4 * k * (1 - k);
    out.x = from.x + dx * k; out.y = from.y + dy * k - sag; out.z = from.z + dz * k;
    return k >= 1;
  }

  // The creature a bash from `origin` {x, z}, looking along `dir` {x, z} (need not be unit), reaches: the nearest
  // body whose edge is within MELEE.range and whose centre is within MELEE.cone of the look. bodies: [{x, z, radius,
  // dead}]. Returns its index, or -1.
  function meleePick(origin, dir, bodies, range = MELEE.range, cone = MELEE.cone) {
    const length = Math.hypot(dir.x, dir.z);
    if (!(length > 1e-9) || !Array.isArray(bodies)) return -1;
    const ux = dir.x / length, uz = dir.z / length, cos = Math.cos(cone);
    let best = -1, bestDistance = Infinity;
    bodies.forEach((body, index) => {
      if (!body || body.dead) return;
      const dx = body.x - origin.x, dz = body.z - origin.z, distance = Math.hypot(dx, dz), radius = finite(body.radius, .35);
      if (distance - radius > range || distance >= bestDistance) return;
      // Pressed up against it, any facing reaches; otherwise its centre must be inside the cone.
      if (distance > radius + .15 && (dx * ux + dz * uz) / distance < cos) return;
      best = index; bestDistance = distance;
    });
    return best;
  }

  // What a bash does: a sleeping creature (not a boss) is finished; anything else takes the blow.
  function meleeDamage(target) {
    if (!target) return 0;
    if (target.boss) return MELEE.damage;
    return target.dormant ? Math.max(MELEE.takedown, finite(target.hp, 0)) : MELEE.damage;
  }

  function glowTexture(THREE) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    if (!c) return null;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,245,235,1)'); g.addColorStop(.18, 'rgba(255,120,80,.9)'); g.addColorStop(.5, 'rgba(220,30,10,.35)'); g.addColorStop(1, 'rgba(120,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function create(options) {
    const o = options || {}, THREE = o.THREE, scene = o.scene;
    if (!THREE || !scene) throw new Error('HollowArsenal.create needs THREE and a scene');
    let quality = o.quality || 'high', effects = o.effects !== false, disposed = false;
    const owned = [], root = new THREE.Group();
    root.name = 'arsenal';
    scene.add(root);
    const own = x => { owned.push(x); return x; };
    // One shared light, there from the start so no material recompiles when the first flare is lit.
    const light = new THREE.PointLight(0xff3a1e, 0, FLARE.range, 1.6);
    light.color.setHex(0xff3a1e, THREE.LinearSRGBColorSpace);
    root.add(light);
    const glow = own(glowTexture(THREE));
    const coreGeometry = own(new THREE.SphereGeometry(.035, 8, 6)), coreMaterial = own(new THREE.MeshBasicMaterial({ color: 0xfff0e8 }));
    const glowMaterial = own(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const flares = [];
    for (let i = 0; i < FLARE.max; i++) {
      const g = new THREE.Group(), core = new THREE.Mesh(coreGeometry, coreMaterial), sprite = new THREE.Sprite(glowMaterial.clone());
      own(sprite.material);
      sprite.scale.setScalar(.9);
      g.add(core, sprite); g.visible = false; root.add(g);
      flares.push({ g, sprite, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 }, t: 0, age: 0, landed: false,
        live: false, follow: null, stuck: 0, pulse: 0, stamp: 0, remote: false });
    }
    // Bolts: a dark shaft with pale vanes, lying or stuck where they stopped.
    const shaftGeometry = own(new THREE.CylinderGeometry(.006, .006, .42, 5)), vaneGeometry = own(new THREE.BoxGeometry(.002, .034, .07));
    const shaftMaterial = own(new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: .55, metalness: .4 })), vaneMaterial = own(new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: .8 }));
    const bolts = [];
    for (let i = 0; i < BOLTS.max; i++) {
      const g = new THREE.Group(), shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
      shaft.rotation.x = Math.PI / 2;
      g.add(shaft);
      for (const angle of [0, Math.PI / 2]) { const vane = new THREE.Mesh(vaneGeometry, vaneMaterial); vane.position.z = .17; vane.rotation.z = angle; g.add(vane); }
      g.visible = false; root.add(g);
      bolts.push({ g, x: 0, z: 0, live: false, stamp: 0 });
    }
    const events = [];
    let stamp = 0, time = 0;

    // A flare from `from` to `to` ({x, y, z}). follow: optional () => {x, y, z} | null, where the creature it hit is
    // now (it stays stuck there while that returns a point, for at most the ignite time). remote: a partner's flare.
    function flare(from, to, opts) {
      if (disposed || !from || !to) return -1;
      const options = opts || {};
      let slot = flares.find(f => !f.live);
      if (!slot) slot = flares.reduce((a, b) => a.stamp < b.stamp ? a : b);
      Object.assign(slot.from, { x: finite(from.x, 0), y: finite(from.y, 1.5), z: finite(from.z, 0) });
      Object.assign(slot.to, { x: finite(to.x, 0), y: finite(to.y, 0), z: finite(to.z, 0) });
      slot.t = 0; slot.age = 0; slot.landed = false; slot.live = true; slot.stuck = 0; slot.pulse = 0; slot.stamp = ++stamp;
      slot.follow = typeof options.follow === 'function' ? options.follow : null; slot.remote = !!options.remote;
      arc(slot.from, slot.to, 0, slot.at);
      slot.g.position.set(slot.at.x, slot.at.y, slot.at.z); slot.g.visible = true;
      return flares.indexOf(slot);
    }
    // A bolt at `at` {x, y, z} pointing along `dir` {x, y, z}; on the floor when lying (y near 0).
    function bolt(at, dir) {
      if (disposed || !at) return -1;
      let slot = bolts.find(b => !b.live);
      if (!slot) slot = bolts.reduce((a, b) => a.stamp < b.stamp ? a : b);
      slot.live = true; slot.stamp = ++stamp; slot.x = finite(at.x, 0); slot.z = finite(at.z, 0);
      const y = Math.max(.02, finite(at.y, .02));
      slot.g.position.set(slot.x, y, slot.z);
      const d = dir || { x: 0, y: 0, z: -1 }, yaw = Math.atan2(-finite(d.x, 0), -finite(d.z, -1));
      // Lying on the floor it rests flat at a slight angle; stuck in a wall it keeps the angle it flew in at.
      const pitch = y < .1 ? .05 : Math.asin(clamp(finite(d.y, 0), -1, 1));
      slot.g.rotation.set(pitch, yaw, 0, 'YXZ');
      slot.g.visible = true;
      return bolts.indexOf(slot);
    }
    // Walking within BOLTS.reach of (x, z) takes every bolt there. Returns how many.
    function pickupBolts(x, z) {
      let taken = 0;
      for (const b of bolts) if (b.live && Math.hypot(b.x - x, b.z - z) < BOLTS.reach) { b.live = false; b.g.visible = false; taken++; }
      return taken;
    }
    // dt: simulation time; viewer {x, y, z}: the camera, for the shared light. Returns this frame's events (reused):
    // { type: 'land' | 'lure' | 'out', x, z, remote }.
    function update(dt, viewer) {
      events.length = 0;
      if (disposed) return events;
      const step = Math.max(0, finite(dt, 0));
      time += step;
      let nearest = null, nearestDistance = Infinity;
      for (const f of flares) {
        if (!f.live) continue;
        f.age += step;
        if (!f.landed) {
          f.t += step;
          if (arc(f.from, f.to, f.t, f.at)) {
            f.landed = true;
            events.push({ type: 'land', x: f.at.x, z: f.at.z, remote: f.remote });
          }
        } else if (f.follow && f.stuck < FLARE.ignite.every * FLARE.ignite.ticks) {
          f.stuck += step;
          const p = f.follow();
          if (p) { f.at.x = p.x; f.at.y = p.y; f.at.z = p.z; } else f.follow = null;
        } else {
          f.follow = null;
          // Falls to the floor and lies there.
          f.at.y = Math.max(.04, f.at.y - step * 6);
        }
        if (f.landed) {
          f.pulse -= step;
          if (f.pulse <= 0) { f.pulse = FLARE.pulse; events.push({ type: 'lure', x: f.at.x, z: f.at.z, remote: f.remote }); }
        }
        const left = FLARE.burn - f.age;
        if (left <= 0) { f.live = false; f.g.visible = false; events.push({ type: 'out', x: f.at.x, z: f.at.z, remote: f.remote }); continue; }
        // A sputtering flicker that dies down in the last few seconds.
        const flicker = .78 + .14 * Math.sin(time * 37 + f.stamp) + .08 * Math.sin(time * 91 + f.stamp * 3), fade = clamp(left / 3, 0, 1);
        f.g.position.set(f.at.x, f.at.y, f.at.z);
        f.sprite.material.opacity = flicker * fade;
        f.sprite.scale.setScalar((f.landed ? .9 : .45) * (effects ? 1 : .7) * (.9 + .2 * flicker));
        f.level = flicker * fade;
        if (viewer) {
          const d = Math.hypot(f.at.x - viewer.x, f.at.z - viewer.z);
          if (d < nearestDistance) { nearest = f; nearestDistance = d; }
        } else if (!nearest) nearest = f;
      }
      if (nearest && quality !== 'low' && nearestDistance < FLARE.range * 1.5) {
        light.position.set(nearest.at.x, nearest.at.y + .15, nearest.at.z);
        light.intensity = FLARE.light * nearest.level * (effects ? 1 : .8);
      } else light.intensity = 0;
      return events;
    }
    function clear() {
      for (const f of flares) { f.live = false; f.g.visible = false; f.follow = null; }
      for (const b of bolts) { b.live = false; b.g.visible = false; }
      light.intensity = 0; events.length = 0;
    }
    function setQuality(level) { if (level) quality = level; }
    function setEffects(on) { effects = on !== false; }
    function active() { return flares.some(f => f.live) || bolts.some(b => b.live); }
    function snapshot() {
      return {
        flares: flares.filter(f => f.live).map(f => ({ x: f.at.x, y: f.at.y, z: f.at.z, landed: f.landed, age: f.age, stuck: !!f.follow, remote: f.remote })),
        bolts: bolts.filter(b => b.live).map(b => ({ x: b.x, z: b.z })),
        light: light.intensity
      };
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      if (root.parent) root.parent.remove(root);
      for (const x of owned) if (x && typeof x.dispose === 'function') x.dispose();
      owned.length = 0;
    }
    return Object.freeze({ flare, bolt, pickupBolts, update, clear, setQuality, setEffects, active, snapshot, dispose, light, root });
  }

  return Object.freeze({ create, arc, meleePick, meleeDamage, FLARE, BOLTS, MELEE });
});
