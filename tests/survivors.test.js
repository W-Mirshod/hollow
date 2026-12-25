'use strict';
// Partner bodies (public/survivors.js): the pure leg and pose rules, the files it loads, and how game.js wires it in.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../public/survivors');

const ROOT = path.join(__dirname, '..');
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b} (±${eps})`);
const GROUND = ['idle', 'walk', 'jog', 'sprint', 'crouchIdle', 'crouchWalk', 'slide'];
const sum = g => GROUND.reduce((a, k) => a + g[k], 0);

test('the ground clips always add up to one body, whatever the speed and stance', () => {
  for (const speed of [0, 0.05, 0.3, 0.8, 1.45, 2, 3.4, 5, 6.2, 9, -1, NaN])
    for (const crouch of [0, 0.3, 1]) for (const slide of [0, 0.5, 1]) {
      const g = S.gait(speed, crouch, slide);
      near(sum(g), 1, 1e-9, `speed ${speed} crouch ${crouch} slide ${slide}`);
      for (const k of GROUND) assert.ok(g[k] >= 0 && g[k] <= 1, k);
    }
  assert.equal(S.gait(0, 0, 0).idle, 1, 'standing still idles');
  assert.equal(S.gait(1.2, 0, 0).walk, 1, 'a walk walks');
  assert.equal(S.gait(S.GAIT.jog, 0, 0).jog, 1, 'a jog jogs');
  assert.equal(S.gait(S.GAIT.sprint, 0, 0).sprint, 1, 'a sprint sprints');
  const mid = S.gait(2.4, 0, 0);
  assert.ok(mid.walk > 0 && mid.jog > 0, 'between walk and jog both play');
  assert.equal(S.gait(0, 1, 0).crouchIdle, 1, 'crouched and still');
  assert.equal(S.gait(1, 1, 0).crouchWalk, 1, 'crouch walking');
  assert.equal(S.gait(5, 1, 1).slide, 1, 'sliding');
});

test('each stride plays at the pace the body really covers ground', () => {
  near(S.gait(S.GAIT.walk, 0, 0).rWalk, 1, 1e-9, 'walk at its own pace');
  near(S.gait(S.GAIT.jog, 0, 0).rJog, 1, 1e-9, 'jog at its own pace');
  near(S.gait(S.GAIT.walk * 1.3, 0, 0).rWalk, 1.3, 1e-9, 'a brisk walk plays faster');
  assert.ok(S.gait(0.2, 0, 0).rWalk >= 0.55 && S.gait(20, 0, 0).rSprint <= 1.35, 'held to believable paces');
});

test('the legs turn toward the motion and backpedal instead of turning round', () => {
  assert.deepEqual(S.heading(0, -2), { yaw: 0, dir: 1, angle: 0 }, 'straight ahead');
  assert.deepEqual(S.heading(0.1, 0.1), { yaw: 0, dir: 1, angle: 0 }, 'barely moving: no turn');
  const right = S.heading(2, 0);
  assert.equal(right.dir, 1); near(right.yaw, -1.25, 1e-9, 'a strafe right turns the hips right, as far as a hip turns');
  const leftish = S.heading(-1, -1);
  assert.equal(leftish.dir, 1); near(leftish.yaw, Math.PI / 4, 1e-9, 'ahead-left: hips 45° left');
  const back = S.heading(0, 2);
  assert.equal(back.dir, -1, 'straight back is a backpedal'); near(back.yaw, 0, 1e-9, 'facing ahead');
  const backRight = S.heading(1, 1);
  assert.equal(backRight.dir, -1); near(backRight.yaw, Math.PI / 4, 1e-9, 'back-right: hips toward ahead-left, stepping back');
});

test('one pose at a time, by priority, from a partner\'s state', () => {
  assert.equal(S.poseFor({}), '');
  assert.equal(S.poseFor(null), '');
  assert.equal(S.poseFor({ revive: true }), 'revive');
  assert.equal(S.poseFor({ seat: 'kneel', revive: true }), 'kneel', 'a seat beats a revive');
  assert.equal(S.poseFor({ seat: 'nonsense' }), '', 'unknown seats stand');
  assert.equal(S.poseFor({ down: true, seat: 'drive' }), 'down', 'down beats a seat');
  assert.equal(S.poseFor({ down: true, carried: true }), 'carried');
  assert.equal(S.poseFor({ carried: true }), '', 'carried means nothing unless down');
  assert.equal(S.poseFor({ dead: true, down: true, carried: true }), 'dead', 'death beats everything');
  for (const p of Object.keys(S.POSES)) assert.ok(Array.isArray(S.POSES[p]) && typeof S.POSES[p][0] === 'string', p);
});

test('going down throws the body off its feet, a death drops it, a revive gets it up, other changes blend', () => {
  assert.equal(S.moveFor('', 'down'), 'fall');
  assert.equal(S.moveFor('revive', 'down'), 'fall', 'downed while reviving someone');
  assert.equal(S.moveFor('sit', 'down'), '', 'no fall out of a seat');
  assert.equal(S.moveFor('carried', 'down'), '', 'dropped from a shoulder just lies down');
  assert.equal(S.moveFor('', 'dead'), 'die');
  assert.equal(S.moveFor('down', 'dead'), '', 'bleeding out on the ground: already lying');
  assert.equal(S.moveFor('down', ''), 'rise');
  assert.equal(S.moveFor('dead', ''), 'rise', 'brought back from the grave');
  assert.equal(S.moveFor('down', 'carried'), '');
  assert.equal(S.moveFor('', 'sit'), '');
  assert.equal(S.moveFor('', ''), '');
  for (const m of Object.values(S.MOVES)) assert.ok(typeof m[0] === 'string' && m[1] > 0);
});

test('handguns ride further out than long guns', () => {
  for (const k of ['pistol', 'magnum', 'flare']) assert.equal(S.handgun(k), true, k);
  for (const k of ['rifle', 'shotgun', 'lmg', 'smg', undefined]) assert.equal(S.handgun(k), false, String(k));
  assert.ok(S.MOUNT.hand[2] < S.MOUNT.long[2], 'a pistol is held out at arm\'s length');
});

// The GLB's JSON chunk.
function glb(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'glTF', path.basename(file) + ' is a binary glTF');
  const len = b.readUInt32LE(12);
  return { size: b.length, json: JSON.parse(b.toString('utf8', 20, 20 + len)) };
}

test('the bodies: one skinned mesh, one material, 66 joints, small enough to load on a phone', () => {
  const dir = path.join(ROOT, 'public/models/survivors');
  for (const body of S.FILES.bodies) for (const suffix of ['', S.FILES.lite]) {
    const name = body + suffix + '.glb', { size, json } = glb(path.join(dir, name));
    assert.ok(size < (suffix ? 600e3 : 1.1e6), `${name}: ${size} bytes`);
    assert.equal(json.meshes.length, 1, name + ': one mesh');
    assert.equal(json.meshes[0].primitives.length, 1, name + ': one draw call');
    assert.equal(json.materials.length, 1, name + ': one material');
    assert.equal(json.skins.length, 1, name + ': one skin');
    assert.equal(json.skins[0].joints.length, 66, name + ': the full Mixamo skeleton');
    assert.ok(!json.animations || json.animations.length === 0, name + ': no animation of its own');
    const names = new Set(json.nodes.map(n => n.name));
    for (const bone of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
      'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftHandMiddle1', 'RightHandIndex1'])
      assert.ok(names.has(bone), `${name}: ${bone}`);
    assert.ok(json.extensionsRequired.includes('EXT_meshopt_compression') && json.extensionsUsed.includes('EXT_texture_webp'), name + ': packed');
    assert.ok(json.textures.length <= 3, name + ': base, normal and metal-roughness only');
  }
});

test('the moves hold every clip the bodies play', () => {
  const { size, json } = glb(path.join(ROOT, 'public/models/survivors', S.FILES.moves + '.glb'));
  assert.ok(size < 700e3, 'moves.glb: ' + size + ' bytes');
  const clips = new Set(json.animations.map(a => a.name));
  const needed = new Set([...GROUND, ...Object.values(S.POSES).map(p => p[0]), ...Object.values(S.MOVES).map(m => m[0])]);
  for (const c of needed) assert.ok(clips.has(c), 'clip ' + c);
  assert.ok(!json.meshes || json.meshes.length === 0, 'no mesh in the moves');
});

test('the credits name the artists and licences', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/models/survivors/CREDITS.html'), 'utf8');
  for (const s of ['jeandiz', 'S.W.A.T. Operator', 'FSB Operator', 'creativecommons.org/licenses/by/4.0', 'Quaternius', 'Universal Animation Library',
    '9e82fabf26194896b5ad4a364d864eab', '43a561e941704eefb1ab0614be4f0049']) assert.ok(html.includes(s), s);
  for (const f of S.FILES.bodies) assert.ok(html.includes(f + '.glb'), f);
  // The menu's Credits link opens the Eclipse page; it has to lead on to these.
  const menu = fs.readFileSync(path.join(ROOT, 'public/models/eclipse/CREDITS.html'), 'utf8');
  assert.ok(menu.includes('href="../survivors/CREDITS.html"'));
});

test('the game boots survivors.js before game.js, preloads and checks it', () => {
  const boot = fs.readFileSync(path.join(ROOT, 'public/boot.mjs'), 'utf8');
  const order = JSON.parse(boot.match(/BOOT_ORDER = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  assert.ok(order.includes('survivors.js') && order.indexOf('survivors.js') < order.indexOf('game.js'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.check, 'node scripts/check.mjs');   // it finds every script by itself
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /<link rel="preload" href="survivors\.js" as="script">/);
});

test('game.js dresses partners lazily, lighter on the low tier, compiled before they show, and can be turned off', () => {
  const g = fs.readFileSync(path.join(ROOT, 'public/game.js'), 'utf8');
  assert.match(g, /HollowSurvivors\.create\(THREE,\{lite:qualityLevel==='low',/);
  assert.match(g, /compile:o=>typeof renderer\.compileAsync==='function'&&!graphicsDown\?renderer\.compileAsync\(o,camera,scene\):null/);
  assert.match(g, /get\('survivors'\)!=='0'/, '?survivors=0 keeps the procedural bodies');
  assert.match(g, /function claimRig\(r\)\{[^\n]*dressRig\(o\);return o;\}/, 'a partner is dressed when they first show up');
  assert.doesNotMatch(g.match(/function makeRig\(\)\{[\s\S]*?\n\}/)[0], /dressRig/, 'the boot avatar is not dressed (no download in solo)');
  // The partner's state reaches the body.
  assert.match(g, /down:!!R\.dn&&!dying,carried:!!R\.cb,seat,shoot:t-\(R\.shotAt\?\?-9\)<1\.4,revive:!!R\.rg,carrying:!!R\.cr&&!R\.cv,dead:dying/);
  assert.match(g, /seatPose\(rv,R\.rd\[1\]\)/);
  assert.match(g, /function seatPose\(v,i\)\{if\(i===0\)return 'drive';/);
  // A rigged body lies in its own pose: no tipping of the avatar root.
  assert.match(g, /a\.rotation\.set\(rigged\?0:-Math\.PI\/2\+\.06,yaw,0\)/);
  // QA hooks.
  assert.match(g, /survivor:survivorQA,/);
  assert.match(g, /survivors:survivorSnapshot\(\),/);
});

test('a body nobody can see steps a few times a second, carrying the time over; QA benches full steps', () => {
  assert.ok(S.UNSEEN_STEP > 0 && S.UNSEEN_STEP <= 0.25, 'off screen, at least four steps a second');
  const src = fs.readFileSync(path.join(ROOT, 'public/survivors.js'), 'utf8');
  assert.match(src, /mesh\.onBeforeRender = \(\) => \{ ctl\.drawn = true; \};/, 'drawn in the view or a shadow pass');
  assert.match(src, /if \(!drawn && !ctl\.always && ctl\.owed < UNSEEN_STEP\) return ctl;/);
  assert.match(src, /const d = ctl\.owed; ctl\.owed = 0;\s*return step\(ctl, ctl\.last, d\);/, 'the skipped time is carried into the next step');
  assert.match(src, /dt = clamp\(dt, 0, UNSEEN_STEP \+ 0\.05\)/, 'a carried step is not cut short');
  assert.doesNotMatch(src.match(/function step\(ctl, input, dt\) \{[\s\S]*?\n    \}\n/)[0], /\.updateMatrixWorld\(true\)/, 'no whole-tree matrix pass in a step');
  const g = fs.readFileSync(path.join(ROOT, 'public/game.js'), 'utf8');
  assert.match(g, /c=o\.avatar\.userData\.dressed;if\(c\)c\.always=true;/);
});
