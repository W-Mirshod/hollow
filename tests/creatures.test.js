'use strict';
// The bestiary (public/creatures.js): every creature ships in a full and a phone file, credited, within its budget.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../public/creatures.js');

const DIR = path.join(__dirname, '..', 'public');
const credits = fs.readFileSync(path.join(DIR, 'models', 'creatures', 'CREDITS.html'), 'utf8');

test('each creature ships a full file and a lighter phone file, credited', () => {
  assert.ok(C.NAMES.length >= 7);
  for (const name of C.NAMES) {
    const hi = path.join(DIR, C.file(name, 'high')), lo = path.join(DIR, C.file(name, 'low'));
    assert.equal(C.file(name, 'medium'), C.file(name, 'high'));
    assert.match(C.file(name, 'low'), /_lo\.glb$/);
    const hiSize = fs.statSync(hi).size, loSize = fs.statSync(lo).size;
    assert.ok(hiSize < 1.5 * 1024 * 1024, `${name}: ${hiSize} bytes`);
    assert.ok(loSize < 1024 * 1024 && loSize < hiSize, `${name} phone file: ${loSize} bytes`);
    assert.ok(credits.includes(name + '.glb:'), name + ' has no credit');
    // A real glTF binary: magic, version 2, and the creature's own declared length.
    const head = Buffer.alloc(12); const fd = fs.openSync(lo, 'r'); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd);
    assert.equal(head.toString('ascii', 0, 4), 'glTF');
    assert.equal(head.readUInt32LE(4), 2);
    assert.equal(head.readUInt32LE(8), loSize);
  }
  assert.throws(() => C.file('zombie', 'high'));
});

// What is inside a creature's file: its skeleton, its meshes and its clips.
function inside(file) {
  const b = fs.readFileSync(file), g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const names = g.nodes.map(n => n.name || '');
  return { bones: Math.max(0, ...(g.skins || []).map(s => s.joints.length)), names, clips: g.animations.map(a => a.name),
    meshes: g.nodes.filter(n => n.mesh !== undefined).map(n => ({ name: n.name, parts: g.meshes[n.mesh].primitives.length,
      tris: g.meshes[n.mesh].primitives.reduce((sum, p) => sum + g.accessors[p.indices].count / 3, 0) })) };
}

test('a creature is light enough for a crowd: one mesh near, one far, few bones', () => {
  for (const name of C.NAMES) for (const quality of ['high', 'low']) {
    const it = inside(path.join(DIR, C.file(name, quality))), near = it.meshes.filter(m => !/_lod$/.test(m.name)), far = it.meshes.filter(m => /_lod$/.test(m.name));
    assert.equal(near.length, quality === 'high' ? 1 : 0, `${name} ${quality}`);
    assert.equal(far.length, 1, `${name} ${quality}`);
    for (const m of it.meshes) assert.equal(m.parts, 1, `${name} ${m.name}: one material each`);
    if (near.length) assert.ok(near[0].tris <= 24000, `${name}: ${near[0].tris} triangles`);
    assert.ok(far[0].tris <= 5500, `${name} far: ${far[0].tris} triangles`);
    assert.ok(it.bones > 0 && it.bones <= 36, `${name}: ${it.bones} bones`);
  }
});

test('a creature is sized by its height in the file, has its head, and its clips are named for the game', () => {
  for (const name of C.NAMES) {
    const R = C.ROSTER[name], it = inside(path.join(DIR, C.file(name, 'high')));
    assert.ok(R.height > 0, name);
    assert.ok(it.names.some(n => R.head.test(n.replace(/[.\[\]:/]/g, '').replace(/\s/g, '_'))), name + ' has no bone for its head');
    for (const clip of it.clips) assert.match(clip, /^(idle2?|walk2?|run|sprint|attack2?|hit|death2?|rise|scream|fly|glide|dive)$/, `${name}.${clip}`);
    for (const clip of R.fly ? ['idle', 'fly', 'glide', 'dive', 'attack2', 'death'] : ['idle', 'walk', 'attack', 'hit', 'death', 'rise']) assert.ok(it.clips.includes(clip), `${name} has no ${clip}`);
  }
});

test('the far mesh takes over sooner on weaker tiers, and only the nearest few wear the full one', () => {
  assert.ok(C.farAt('high') > C.farAt('medium'));
  assert.equal(C.farAt('low'), 0);
  assert.ok(C.nearMax('high') > C.nearMax('medium'));
  assert.equal(C.nearMax('low'), 0);
});

test('a clip walks as fast as the creature is drawn', () => {
  const rig = { src: 2, clips: { walk: { userData: { speed: 1 } }, idle: { userData: { speed: 0 } }, sway: { userData: { speed: .05 } } } };
  assert.equal(C.pace(rig, 'walk', 4), 2);
  assert.equal(C.pace(rig, 'walk', 1), .5);
  assert.equal(C.pace(rig, 'idle', 4), 0);
  assert.equal(C.pace(rig, 'sway', 4), 0, 'an idle that drifts is not a gait');
  assert.equal(C.pace(rig, 'run', 4), 0);
  assert.equal(C.pace(null, 'walk', 4), 0);
});

test('a body walks, runs or sprints, whichever gait is nearest its speed, and keeps its feet on the ground', () => {
  const clip = speed => ({ userData: { speed } });
  const rig = { src: 2, clips: { walk: clip(.5), walk2: clip(.6), run: clip(1.5), sprint: clip(5), idle: clip(0) } };
  assert.equal(C.gait(rig, 2, .5).clip, 'walk');
  assert.equal(C.gait(rig, 2, .5).rate, 1);
  assert.equal(C.gait(rig, 2, 1.4).clip, 'run');
  assert.equal(C.gait(rig, 2, 4.4).clip, 'sprint');
  assert.ok(Math.abs(C.gait(rig, 2, 4.4).rate - .88) < 1e-9);
  // Drawn twice the size, every pace doubles.
  assert.equal(C.gait(rig, 4, 1).clip, 'walk');
  assert.equal(C.gait(rig, 2, .55, 'walk2').clip, 'walk2');
  // Held a little past the halfway mark (no flicker between two gaits), then it changes.
  const mid = Math.sqrt(.5 * 1.5);
  assert.equal(C.gait(rig, 2, mid * 1.05, 'walk', 'walk').clip, 'walk');
  assert.equal(C.gait(rig, 2, mid * 1.05, 'walk', null).clip, 'run');
  assert.equal(C.gait(rig, 2, mid * 1.3, 'walk', 'walk').clip, 'run');
  // Rates stay within reason; a rig with no measured gait just walks.
  assert.equal(C.gait(rig, 2, 40).rate, 2.3);
  assert.equal(C.gait(rig, 2, .01).rate, .3);
  assert.deepEqual(C.gait({ src: 1, clips: { walk: clip(0) } }, 1, 2), { clip: 'walk', rate: 1, pace: 0 });
});

test('a shot at the head lands where the head is, not over the feet', async () => {
  const THREE = await import('three'), CR = C.create(THREE);
  const bone = new THREE.Object3D(), body = { headBone: bone }, rig = { skull: { at: new THREE.Vector3(0, .1, 0), r: .2 } };
  bone.position.set(0, 1.3, .9);   // a crawler, reared up, its face well in front of it
  const eye = new THREE.Vector3(0, 1.4, 3), at = new THREE.Vector3(0, 0, -1);
  assert.ok(Math.abs(CR.headAt(body, rig, eye, at, 50) - 1.9) < 1e-6, 'the near side of its head');
  assert.equal(CR.headAt(body, rig, eye, at, 1), -1, 'a wall in front of it stops the shot');
  assert.equal(CR.headAt(body, rig, eye, new THREE.Vector3(0, 0, 1), 50), -1, 'it is behind the gun');
  assert.equal(CR.headAt(body, rig, new THREE.Vector3(0, 1.8, 3), at, 50), -1, 'over its head');
  assert.equal(CR.headAt({}, rig, eye, at, 50), -1, 'the stand-in body has no head bone');
});
