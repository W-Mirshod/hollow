'use strict';
// gunfx.js: what a shot leaves (flash, brass, holes, smoke, the scope) and the feel of sustained fire.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const THREE = require('three');
const FX = require('../public/gunfx.js');
const RULES = require('../public/systems.js');

const W = id => RULES.WEAPONS.find(w => w.id === id);
const seq = values => { let i = 0; return () => values[i++ % values.length]; };

test('every gun has a flash, smoke, case and hole entry; every case kind is sized like the real round', () => {
  for (const w of RULES.WEAPONS) {
    const g = FX.GUNS[w.id];
    assert.ok(g, w.id);
    for (const k of ['size', 'plume', 'smoke', 'hole']) assert.ok(Number.isFinite(g[k]) && g[k] >= 0, `${w.id}.${k}`);
    if (g.shell) assert.ok(FX.CASES[g.shell], `${w.id} shell ${g.shell}`);
  }
  // A 9 mm case is about 19 x 10 mm, a 5.56 case 45 x 9.6, a .50 BMG 99 x 20, a 12-gauge hull 70 x 21.
  assert.ok(FX.CASES.pistol.len < FX.CASES.rifle.len && FX.CASES.rifle.len < FX.CASES.big.len);
  for (const c of Object.values(FX.CASES)) assert.ok(c.len > .015 && c.len < .11 && c.dia > .008 && c.dia < .025);
  // No casing from the guns that throw none at the shot; the revolver and the coach gun drop theirs on reloading.
  for (const id of ['magnum', 'coach', 'launcher', 'rpg', 'flamer', 'crossbow', 'flare']) assert.equal(FX.GUNS[id].shell, '', id);
  assert.deepEqual(Object.keys(FX.DUMPS).sort(), ['coach', 'magnum']);
  // Pools grow with the tier.
  assert.ok(FX.TIERS.low.cases < FX.TIERS.medium.cases && FX.TIERS.medium.cases < FX.TIERS.high.cases);
  assert.ok(FX.TIERS.low.holes < FX.TIERS.medium.holes && FX.TIERS.medium.holes < FX.TIERS.high.holes);
});

test('recoil: a burst climbs every round and walks sideways in a repeatable pattern; aimed and crouched kick less', () => {
  const rifle = W('rifle'), half = () => .5;
  const ks = Array.from({ length: 12 }, (_, n) => FX.recoilKick(rifle, n, { random: half }));
  assert.ok(ks.every(k => k.pitch > 0), 'always climbs');
  assert.ok(ks[0].pitch > ks[8].pitch, 'the first rounds climb hardest');
  const yaws = ks.map(k => Math.sign(k.yaw));
  assert.ok(yaws.includes(1) && yaws.includes(-1), 'walks both ways');
  // Same round, same shooter: the same kick (with the same luck).
  assert.deepEqual(FX.recoilKick(rifle, 5, { random: half }), FX.recoilKick(rifle, 5, { random: half }));
  const hip = FX.recoilKick(rifle, 0, { random: half }).pitch;
  assert.ok(FX.recoilKick(rifle, 0, { random: half, aiming: true }).pitch < hip * .7);
  assert.ok(FX.recoilKick(rifle, 0, { random: half, crouching: true }).pitch < hip);
  // The M82 kicks far harder than the carbine; a semi-automatic jumps at random rather than walking.
  assert.ok(FX.recoilKick(W('barrett'), 0, { random: half }).pitch > hip * 10);
  const pistolYaws = [0, .25, .75, 1].map(r => FX.recoilKick(W('pistol'), 0, { random: () => r }).yaw);
  assert.ok(Math.min(...pistolYaws) < 0 && Math.max(...pistolYaws) > 0);
  // Sustained fire of 30 rounds climbs a believable amount (a few degrees to about 15).
  const climb = Array.from({ length: 30 }, (_, n) => FX.recoilKick(rifle, n, { random: half }).pitch).reduce((a, b) => a + b, 0);
  assert.ok(climb > .05 && climb < .3, `climb ${climb}`);
});

test('spread bloom: grows with each round of a burst, settles in a pause, never for a shotgun', () => {
  const rifle = W('rifle');
  let b = 0;
  for (let i = 0; i < 10; i++) b = FX.bloomStep(b, rifle, .115, true);
  assert.ok(b > .2 && b <= 1, `bloom ${b}`);
  const wide = FX.bloomSpread(b);
  assert.ok(wide > 1.3 && wide <= 2.6);
  for (let i = 0; i < 30; i++) b = FX.bloomStep(b, rifle, .05, false);
  assert.ok(b < .05, 'settled');
  assert.equal(FX.bloomStep(0, W('shotgun'), .1, true), 0);
  assert.equal(FX.bloomSpread(0), 1);
});

test('aim sensitivity follows the zoom: red dots and irons keep the aimed rate, scopes slow down with their power', () => {
  assert.equal(FX.aimSensitivity(55, .62), .62);
  assert.equal(FX.aimSensitivity(58, .62), .62);
  const m24 = FX.aimSensitivity(17, .62), m82 = FX.aimSensitivity(11, .62);
  assert.ok(m24 < .62 * .35 && m24 > .62 * .2, `m24 ${m24}`);
  assert.ok(m82 < m24);
});

// A minimal world: a scene, the first-person rig (an object at the eye), a muzzle and a port the tests move.
function world(quality, o = {}) {
  const scene = new THREE.Scene(), fp = new THREE.Group(); scene.add(fp);
  fp.position.set(0, 1.6, 0); fp.updateMatrixWorld(true);
  const smoke = [];
  const fx = FX.create({ THREE, scene, fpParent: fp, quality, document: null,
    muzzle: o.noRig ? null : (out, dir) => { out.set(.1, -.1, -.8); if (dir) dir.set(0, 0, -1); return out; },
    port: (out, dir) => { out.set(.08, -.06, -.4); if (dir) dir.set(.85, .5, .15).normalize(); return out; },
    smoke: (x, y, z, dir, amount) => smoke.push({ x, y, z, amount }) });
  return { scene, fp, fx, smoke };
}
const run = (fx, seconds, o) => { for (let t = 0; t < seconds; t += 1 / 60) fx.update(1 / 60, o); };

test('a shot: the flash shows on the barrel for at least one frame, smoke puffs from the muzzle, brass flies and lands', () => {
  const { fx, smoke, scene } = world('medium');
  fx.shot('rifle', { eject: 0, interval: .115, ground: 0, velocity: { x: 0, y: 0, z: 0 } });
  // Even when the game's flash timer has already run out (a slow frame), the flash is drawn once.
  fx.update(.05, { flash: false, rig: true, ground: 0 });
  assert.equal(fx.snapshot().flash, true);
  fx.update(.05, { flash: false, rig: true, ground: 0 });
  assert.equal(fx.snapshot().flash, false);
  assert.ok(smoke.length >= 1 && smoke[0].y > 1 && smoke[0].z < 0, 'smoke at the muzzle, ahead of the eye');
  const s0 = fx.snapshot();
  assert.equal(s0.cases.flying + s0.cases.lying, 1);
  run(fx, 2, { ground: 0 });
  const s1 = fx.snapshot();
  assert.equal(s1.cases.lying, 1, 'landed and lying');
  const brass = scene.getObjectByName('gunfx:brass-necked');
  assert.equal(brass.count, 1, 'a rifle case is bottlenecked');
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  brass.getMatrixAt(0, m); p.setFromMatrixPosition(m);
  assert.ok(p.y > 0 && p.y < .02, `on the floor (${p.y})`);
  assert.ok(p.x > 0, 'thrown to the right of the shooter');
  // It lies a while, then is gone.
  run(fx, FX.TIERS.medium.stay + 2, { ground: 0 });
  assert.equal(fx.snapshot().cases.lying, 0);
});

test('the shotgun ejects on the pump, later; the revolver drops its six on reloading; nothing allocates past the pool', () => {
  const { fx, scene } = world('low');
  fx.shot('shotgun', { eject: .4, ground: 0 });
  assert.equal(fx.snapshot().cases.pending, 1);
  run(fx, .3, { ground: 0 });
  assert.equal(fx.snapshot().cases.flying, 0);
  run(fx, .2, { ground: 0 });
  assert.equal(fx.snapshot().cases.flying, 1);
  assert.equal(scene.getObjectByName('gunfx:hulls').count, 1, 'a red hull');
  assert.equal(scene.getObjectByName('gunfx:brass').count, 1, 'with its brass head');
  fx.dump('magnum', { count: 6, delay: .5 });
  run(fx, .6, { ground: 0 });
  assert.equal(fx.snapshot().cases.flying + fx.snapshot().cases.lying, 7);
  // A long burst: the low tier keeps at most its pool, the oldest recycled.
  for (let i = 0; i < 40; i++) { fx.shot('lmg', { eject: 0, ground: 0 }); fx.update(1 / 60, { ground: 0 }); }
  const s = fx.snapshot();
  assert.ok(s.cases.flying + s.cases.lying <= FX.TIERS.low.cases);
  fx.clear();
  assert.equal(fx.snapshot().cases.flying + fx.snapshot().cases.lying + fx.snapshot().cases.pending, 0);
});

test('bullet holes: placed on the surface, facing out of it, in a ring pool by tier; bad input is ignored', () => {
  const { fx, scene } = world('low');
  fx.hole(2, 1.2, -3, 0, 0, 1, .05);
  const holes = scene.getObjectByName('gunfx:holes');
  assert.equal(holes.count, 1);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  holes.getMatrixAt(0, m); m.decompose(p, q, sc);
  assert.ok(p.z > -3 && p.z < -2.98, 'just off the wall');
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  assert.ok(n.z > .999, 'facing out');
  assert.ok(sc.x > .035 && sc.x < .075);
  fx.hole(NaN, 0, 0, 0, 1, 0, .05); fx.hole(0, 0, 0, 0, 0, 0, .05); fx.hole(0, 0, 0, 0, 1, 0, 0);
  assert.equal(fx.snapshot().holes, 1);
  for (let i = 0; i < 100; i++) fx.hole(i * .1, 0, 0, 0, 1, 0, .05);
  assert.equal(fx.snapshot().holes, FX.TIERS.low.holes);
  fx.setQuality('high');
  for (let i = 0; i < 200; i++) fx.hole(i * .1, 0, 0, 0, 1, 0, .05);
  assert.equal(fx.snapshot().holes, FX.TIERS.high.holes);
});

test('no rig in the hands: no flash is drawn, but brass still flies from a stand-in port', () => {
  const { fx } = world('medium', { noRig: true });
  fx.shot('auto', { eject: 0, ground: 0 });
  fx.update(.016, { flash: true, rig: false, ground: 0 });
  const s = fx.snapshot();
  assert.equal(s.flash, false);
  assert.equal(s.cases.flying, 1);
});

test('game.js wires the effects in: the flash, brass and holes per round, the dumps, the scope, quality and resets', () => {
  const src = require('node:fs').readFileSync(path.join(__dirname, '../public/game.js'), 'utf8');
  assert.match(src, /gunFx\.shot\(w\.id,\{eject:rigOn\?eject:0/);
  assert.match(src, /bulletHole\(_o,_d,wallDistance,w\)/);
  assert.match(src, /gunFx\.dump\(w\.id/);
  assert.match(src, /scope:scoped&&rigOn/);
  assert.match(src, /gunFx\.setQuality\(level\)/);
  assert.match(src, /if\(gunFx\)gunFx\.clear\(\)/);
  assert.match(src, /GFX\.aimSensitivity\(camera\.fov,\.62\)/);
  // Behind a real sight the HUD crosshair steps aside (the hit marker stays).
  assert.match(src, /classList\.toggle\('sighted',rigOn&&!!gunRig&&gunRig\.sighted\)/);
  const css = require('node:fs').readFileSync(path.join(__dirname, '../public/styles.css'), 'utf8');
  assert.match(css, /#cross\.sighted \.reticle-arm \{ opacity: 0; \}/);
  const rig = require('node:fs').readFileSync(path.join(__dirname, '../public/gunrig.js'), 'utf8');
  assert.match(rig, /get sighted\(\) \{ return !!\(active && active\.root && active\.ads && lastAim > \.8\); \}/);
  const boot = require('node:fs').readFileSync(path.join(__dirname, '../public/boot.mjs'), 'utf8');
  assert.match(boot, /'gunrig\.js', 'gunfx\.js'/);
  const atm = require('node:fs').readFileSync(path.join(__dirname, '../public/atmosphere.mjs'), 'utf8');
  assert.match(atm, /function smoke\(x, y, z, o\)/);
});
