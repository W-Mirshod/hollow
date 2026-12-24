// The Hollow: the Climb, the border of The Hollow Heart (the petrified dead who climbed over one another toward a light
// that was not there), and the Stair, the way out through it.
//
// All of them are two emaciated adults, as Rodin made his Gates: the same body again and again, set into a dozen attitudes,
// mirrored, turned, buried in the next. The bodies are our own (the Cinder and the Lurker, public/models/creatures); here
// they are starved, bent, thinned and robbed of everything nobody can see. A slab is composed by hand from its giants down;
// what is left open fills with smaller ones.
//
//   node scripts/abyss/build/climb.mjs [name ...]
import path from 'node:path';
import { Shape, S, carve, box, lathe, sheet, put, warp, normals, boxUV, thin, compact, rng, noise, fbm, clamp, lerp, smooth, build } from '../kit.mjs';
const { THREE, BVH, io, REPO } = await import('../../plain/tools.mjs');

const TAU = Math.PI * 2, V3 = THREE.Vector3, Q = THREE.Quaternion, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), mul = (a, k) => a.map((v, i) => v * (Array.isArray(k) ? k[i] : k));

/* ---------------------------------------------------------------- the body */
// A creature as it stands: corners welded (its skin's seams are of no use here), teeth and eyes taken out (stone has
// hollows there), every corner with its bones. { p, n, i, bones: [index, weight ...four a corner], joints }.
async function readBody(file) {
  const root = (await io().read(path.join(REPO, 'public/models/creatures', file))).getRoot(), node = root.listNodes().find(n => n.getMesh()), pr = node.getMesh().listPrimitives()[0], A = k => pr.getAttribute(k), from = pr.getIndices();
  const skin = node.getSkin(), ibm = skin.getInverseBindMatrices(), nodes = skin.listJoints(), joints = nodes.map((j, i) => ({ name: j.getName(), up: nodes.findIndex(q => q.listChildren().includes(j)), at: new V3().setFromMatrixPosition(new THREE.Matrix4().fromArray(ibm.getElement(i, [])).invert()) }));
  const ids = new Map(), map = [], m = { p: [], n: [], uv: [], i: [], j: [], w: [] }, e = [];
  for (let v = 0; v < A('POSITION').getCount(); v++) {
    const p = A('POSITION').getElement(v, []), n = A('NORMAL').getElement(v, []), key = p.map(q => Math.round(q * 4e3)).join(); let k = ids.get(key);
    if (k === undefined) { ids.set(key, k = m.p.length / 3); m.p.push(...p); m.n.push(0, 0, 0); m.uv.push(0, 0); m.j.push(...A('JOINTS_0').getElement(v, e)); m.w.push(...A('WEIGHTS_0').getElement(v, e)); }
    for (let q = 0; q < 3; q++) m.n[k * 3 + q] += n[q]; map.push(k);
  }
  for (let t = 0; t < from.getCount(); t += 3) { const q = [0, 1, 2].map(k => map[from.getScalar(t + k)]); if (q[0] !== q[1] && q[1] !== q[2] && q[2] !== q[0]) m.i.push(...q); }
  // loose pieces smaller than a fist go
  const own = Int32Array.from({ length: m.p.length / 3 }, (_, k) => k), find = k => { while (own[k] !== k) k = own[k] = own[own[k]]; return k; };
  for (let t = 0; t < m.i.length; t += 3) { own[find(m.i[t])] = find(m.i[t + 1]); own[find(m.i[t + 1])] = find(m.i[t + 2]); }
  const reach = new Map(); for (let v = 0; v < own.length; v++) { const k = find(v), b = reach.get(k) || [9, 9, 9, -9, -9, -9]; for (let q = 0; q < 3; q++) { b[q] = Math.min(b[q], m.p[v * 3 + q]); b[q + 3] = Math.max(b[q + 3], m.p[v * 3 + q]); } reach.set(k, b); }
  const big = v => { const b = reach.get(find(v)); return Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > .3; }; m.i = m.i.filter((_, k) => big(m.i[k - k % 3]));
  return Object.assign(m, { joints, byName: new Map(joints.map((j, k) => [j.name, k])) });
}
// Hunger: flesh taken off haunch, thigh, arm and calf, the furrow of the back cut deep and its bones raised in it.
function starve(m) {
  const less = { pelvis: .024, thigh: .02, calf: .013, upperarm: .012, lowerarm: .006, spine_01: .014 }, take = m.joints.map(j => less[j.name.replace(/_[lr]$/, '')] || 0), o = { ...m, p: m.p.slice() };
  for (let v = 0; v < m.p.length / 3; v++) {
    let k = 0; for (let q = 0; q < 4; q++) k += take[m.j[v * 4 + q]] * m.w[v * 4 + q]; const [x, y, z] = m.p.slice(v * 3, v * 3 + 3), l = Math.hypot(...m.n.slice(v * 3, v * 3 + 3)) || 1, n = m.n.slice(v * 3, v * 3 + 3).map(c => c / l);
    if (n[2] < -.1 && y > .06 && y < .62) { const a = Math.abs(x); k += .03 * Math.exp(-(((a - .035) / .028) ** 2)) - (a < .03 ? .012 * (.5 + .5 * Math.cos(y * 95)) : 0) - .02 * Math.exp(-(((a - .13) / .05) ** 2) - ((y - .46) / .09) ** 2); }
    for (let q = 0; q < 3; q++) o.p[v * 3 + q] -= n[q] * k;
  }
  o.n = new Array(m.p.length).fill(0); const a = new V3(), b = new V3(), c = new V3();
  for (let t = 0; t < o.i.length; t += 3) { a.fromArray(o.p, o.i[t] * 3); b.fromArray(o.p, o.i[t + 1] * 3).sub(a); c.fromArray(o.p, o.i[t + 2] * 3).sub(a); b.cross(c); for (let q = 0; q < 3; q++) { const v = o.i[t + q] * 3; o.n[v] += b.x; o.n[v + 1] += b.y; o.n[v + 2] += b.z; } }
  return o;
}
const BODIES = { cinder: starve(await readBody('cinder.glb')), lurker: await readBody('lurker.glb') };

// Bends the body: a pose names where each limb points, in the body's own frame (x outward from its middle on either side,
// y up, z the way it faces), and how the back, neck and head bend (radians: forward, to its left, to its left side).
//   { spine: [f, t, s], head: [f, t, s], jaw, L: [upper arm, forearm, hand], R: [...], l: [thigh, calf, foot], r: [...] }
// The mesh comes out 2 units high when it stands, its hips at the origin; `marks` tells where its joints went.
const CHAIN = { arm: ['upperarm', 'lowerarm', 'hand'], leg: ['thigh', 'calf', 'foot'] }, NEXT = { upperarm: ['lowerarm'], lowerarm: ['lowerarmb', 'hand'], lowerarmb: ['hand'], thigh: ['calf'], calf: ['foot'], foot: ['ball'] };
function pose(o, BODY) {
  const J = BODY.joints, id = n => BODY.byName.get(n), turn = J.map(() => new Q()), at = J.map(() => new V3()), done = J.map(() => false), eul = (f, t, s) => new Q().setFromEuler(new THREE.Euler(f, t, -s, 'YXZ'));
  const aim = {}; for (const [side, s, arm, leg] of [['l', 1, o.L, o.l], ['r', -1, o.R, o.r]]) { for (const [names, dirs] of [[CHAIN.arm, arm], [CHAIN.leg, leg]]) (dirs || []).forEach((d, k) => { aim[names[k] + '_' + side] = new V3(d[0] * s, d[1], d[2]).normalize(); }); }
  const rest = (n, side) => n === 'hand' ? new V3(side === 'l' ? .06 : -.06, -.98, -.18).normalize() : J[id(NEXT[n].find(q => BODY.byName.has(q + '_' + side)) + '_' + side)].at.clone().sub(J[id(n + '_' + side)].at).normalize();
  const set = k => {
    if (done[k]) return; done[k] = true; const j = J[k], u = j.up, [n, side] = [j.name.replace(/_[lr]$/, ''), j.name.slice(-1)];
    if (u < 0) { at[k].set(0, 0, 0); return; } set(u);
    at[k].copy(j.at).sub(J[u].at).applyQuaternion(turn[u]).add(at[u]); turn[k].copy(turn[u]);
    const s = o.spine || [0, 0, 0], h = o.head || [0, 0, 0];
    if (/^spine/.test(n)) turn[k].multiply(eul(s[0] / 3, s[1] / 3, s[2] / 3)); else if (n === 'neck_01') turn[k].multiply(eul(h[0] * .5, h[1] * .4, h[2] * .5)); else if (n === 'Head') turn[k].multiply(eul(h[0] * .5, h[1] * .6, h[2] * .5)); else if (n === 'jaw') turn[k].multiply(eul(o.jaw || 0, 0, 0));
    else if (n === 'clavicle') { const d = aim['upperarm_' + side]; if (d) { const lift = clamp(d.y * .5 + .35, 0, .62), f = clamp(d.z * .3, -.2, .3); turn[k].multiply(eul(0, (side === 'l' ? -1 : 1) * f, (side === 'l' ? -1 : 1) * lift)); } }
    else { const d = aim[n === 'lowerarmb' ? 'lowerarm_' + side : j.name]; if (d) turn[k].premultiply(new Q().setFromUnitVectors(rest(n, side).applyQuaternion(turn[u]), d)); }
  };
  J.forEach((_, k) => set(k));
  const m = { p: new Array(BODY.p.length), n: new Array(BODY.n.length), uv: BODY.uv.slice(), i: BODY.i.slice() }, v = new V3(), a = new V3(), n = new V3(), b = new V3();
  for (let k = 0; k < BODY.p.length / 3; k++) {
    a.set(0, 0, 0); b.set(0, 0, 0); let w = 0;
    for (let q = 0; q < 4; q++) { const g = BODY.w[k * 4 + q]; if (!g) continue; const j = BODY.j[k * 4 + q]; w += g; a.addScaledVector(v.fromArray(BODY.p, k * 3).sub(J[j].at).applyQuaternion(turn[j]).add(at[j]), g); b.addScaledVector(n.fromArray(BODY.n, k * 3).applyQuaternion(turn[j]), g); }
    a.divideScalar(w).toArray(m.p, k * 3); b.normalize().toArray(m.n, k * 3);
  }
  m.marks = Object.fromEntries(J.map((j, k) => [j.name, at[k].toArray()])); return m;
}
// Their attitudes. Those with their backs to us climb; the others have turned round, fall, or have given up.
const POSES = {
  still: { jaw: .4 },
  // on the wall: the right hand far up, the left holding on, one knee drawn high
  climb: { spine: [-.2, .1, .22], head: [-.75, -.3, .1], jaw: .1, R: [[.12, .95, .25], [-.05, 1, .1], [0, 1, .15]], L: [[.75, .15, .6], [.1, .75, .65], [-.2, .9, .4]], r: [[.12, -1, .05], [.05, -1, -.12], [.2, -.8, .5]], l: [[.75, .28, .6], [.15, -.95, -.1], [.3, -.5, .8]] },
  // stretched to the last inch, both hands over the head
  stretch: { spine: [-.28, 0, 0], head: [-.9, .15, 0], jaw: .35, L: [[.22, 1, .12], [.02, 1, .05], [.1, 1, .3]], R: [[.3, .9, .3], [.12, .95, .3], [0, 1, .2]], l: [[.22, -.95, .18], [.12, -.98, -.2], [.1, -.95, .3]], r: [[.1, -1, -.1], [.1, -.95, -.35], [.1, -.98, .1]] },
  // hangs by one hand, the other arm already dead
  hang: { spine: [-.05, .15, -.35], head: [.35, .35, -.3], jaw: .3, L: [[-.05, 1, .1], [.05, 1, 0], [.05, 1, .25]], R: [[.35, -.93, .12], [.15, -.98, .15], [.1, -1, 0]], l: [[.12, -1, .05], [.05, -1, -.1], [.05, -1, .15]], r: [[.2, -.9, .4], [.12, -.85, -.55], [.1, -.9, -.2]] },
  // turned from the wall and falling, chest to the sky
  fall: { spine: [-.95, .1, .1], head: [-.9, .2, .1], jaw: .5, L: [[.85, .5, -.2], [.8, .55, .25], [.6, .6, .5]], R: [[.75, .75, -.05], [.35, .9, .25], [.2, .85, .5]], l: [[.35, -.55, .75], [.15, -.95, -.3], [.1, -.9, .3]], r: [[.4, -.85, .35], [.3, -.7, -.65], [.2, -.9, -.2]] },
  // cries out to whoever stands below, one arm toward him
  call: { spine: [.42, -.1, .12], head: [-.35, .1, .12], jaw: .5, L: [[.35, -.15, .95], [.12, -.1, 1], [0, 0, 1]], R: [[.75, -.4, .2], [-.35, .1, .95], [-.9, .2, .3]], l: [[.35, -.6, .7], [.2, -.95, -.2], [.1, -.4, .9]], r: [[.35, -.95, -.05], [.2, -.9, -.35], [.2, -.6, .7]] },
  // both arms raised, face up: what they saw, or thought they saw
  plead: { spine: [-.32, 0, .06], head: [-.95, 0, .1], jaw: .4, L: [[.55, .8, .35], [.1, .98, .3], [0, .9, .5]], R: [[.65, .6, .5], [.2, .9, .45], [.05, .85, .6]], l: [[.3, -.35, .9], [.15, -.98, -.1], [.1, -.4, .9]], r: [[.25, -.95, .1], [.15, -.85, -.5], [.1, -.8, .5]] },
  // carries those above on neck and hands
  bear: { spine: [.75, 0, .1], head: [.55, .1, 0], jaw: 0, L: [[.85, .1, -.35], [-.2, .95, -.15], [-.3, .7, -.6]], R: [[.85, .25, -.3], [-.15, .95, -.05], [-.3, .7, -.6]], l: [[.45, -.45, .8], [.1, -.98, -.2], [.15, -.3, .95]], r: [[.4, -.75, .5], [.15, -.85, -.5], [.15, -.4, .9]] },
  // holds on to the one before, face pressed to his back
  cling: { spine: [.2, .1, -.1], head: [.1, .9, .15], jaw: .05, L: [[.55, .1, .85], [-.55, .25, .8], [-.95, .1, .25]], R: [[.55, .35, .75], [-.45, .6, .65], [-.9, .3, .2]], l: [[.45, .1, .9], [.1, -.9, .25], [.1, -.7, .7]], r: [[.3, -.75, .6], [.15, -.9, -.4], [.1, -.8, .5]] },
  // has sat down and hidden his face
  grieve: { spine: [.65, 0, .05], head: [.6, 0, .05], jaw: 0, L: [[.35, -.45, .85], [-.35, .85, .3], [-.45, .85, -.2]], R: [[.35, -.4, .85], [-.35, .88, .25], [-.45, .85, -.2]], l: [[.25, .12, .95], [.02, -.98, .1], [.1, -.2, 1]], r: [[.35, .3, .9], [.05, -.98, -.05], [.1, -.2, 1]] },
  // lies on his face, one arm still ahead
  lie: { spine: [-.12, .1, .12], head: [-.25, .75, .1], jaw: .2, L: [[.3, .95, .05], [-.05, 1, .05], [-.1, 1, .1]], R: [[.7, .05, .1], [.1, .95, .15], [-.1, 1, .1]], l: [[.25, -1, .02], [.1, -1, -.02], [.1, -1, 0]], r: [[.7, -.55, .3], [-.15, -1, .05], [0, -1, .1]] },
  // on his back, spent: head hanging, arms open
  spent: { spine: [-.45, 0, .1], head: [-.7, .5, .1], jaw: .45, L: [[.9, .2, -.1], [.65, .7, .1], [.5, .8, .2]], R: [[.75, -.5, -.05], [.6, -.6, .3], [.5, -.6, .3]], l: [[.3, -.85, .45], [.1, -.9, -.4], [.1, -.9, .2]], r: [[.35, -.95, .1], [.15, -1, -.05], [.1, -.9, .3]] },
  // kneels and holds something out in both hands
  offer: { spine: [.25, 0, .05], head: [.25, .1, .05], jaw: .1, L: [[.15, -.6, .8], [-.18, -.1, 1], [-.2, .1, 1]], R: [[.15, -.65, .75], [-.18, -.05, 1], [-.2, .1, 1]], l: [[.3, -.5, .85], [.05, -.35, -.95], [0, -.9, -.4]], r: [[.35, -.45, .85], [.08, -.4, -.9], [0, -.9, -.4]] },
  // stands upright and leans over to his left, both arms over his head: half of a gate
  arch: { spine: [.05, 0, .3], head: [.5, .3, .15], jaw: .1, L: [[.6, .8, .12], [.62, .78, .08], [.75, .65, .15]], R: [[-.12, 1, .15], [-.55, .83, .12], [-.72, .68, .2]], l: [[-.07, -1, .05], [-.05, -1, -.05], [0, -1, .1]], r: [[.1, -1, .1], [.02, -1, -.12], [.05, -1, .1]] },
  // twisted half round, reaching sideways for another's hand
  twist: { spine: [-.05, .7, .3], head: [-.45, .5, .1], jaw: .3, L: [[.9, .45, .1], [.85, .55, .15], [.8, .6, .1]], R: [[.6, .5, .55], [-.25, .85, .5], [-.4, .8, .3]], l: [[.45, -.8, .4], [.2, -.95, -.25], [.1, -.7, .6]], r: [[.3, -.9, .3], [.2, -.8, -.6], [.1, -.9, .1]] }
};
const posed = new Map(), body = (name, who) => { const k = name + who; let m = posed.get(k); if (!m) posed.set(k, m = pose(POSES[name], BODIES[who])); return m; };

/* ---------------------------------------------------------------- many bodies in one stone */
// One of them: an attitude, where its hips are, its height in metres standing, how it is turned (yaw 0: it faces us; roll:
// its head goes to our left), `flip` for its mirror image, who: which of the two (the Cinder's cracked skin takes 600
// triangles at least), stout: how much thicker, n: about how many triangles of it will be seen, fine: how many times as
// many the whole body has. It is thinned whole, before the unseen is cut away: a torn skin thins badly.
const light = new Map();
function lightBody(name, who, n) { const k = name + who + n; let m = light.get(k); if (!m) light.set(k, m = thin(body(name, who), n, .03)); return m; }
function figure(name, { x = 0, y = 0, z = 0, h = 1.75, yaw = 0, pitch = 0, roll = 0, flip = false, who = 'cinder', stout = 1, n = 600, fine = 1.7 } = {}) {
  const s = h / 2 * stout, m = put(lightBody(name, who, Math.min(9000, Math.max(200, Math.round(n * fine / 50) * 50))), { at: [x, y, z], rot: [pitch, yaw, roll], scale: [flip ? -s : s, h / 2, s] });
  return { m, x, y, z, h, n, name };
}
// What of these meshes anybody standing at one of `eyes` could see: the rest is cut away, all but one ring of triangles more.
function seen(meshes, eyes) {
  const p = [], idx = [], g = new THREE.BufferGeometry(); for (const m of meshes) { const b = p.length / 3; for (const v of m.p) p.push(v); for (const v of m.i) idx.push(v + b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); const bvh = new BVH.MeshBVH(g, { maxLeafTris: 6 }), ray = new THREE.Ray(), E = eyes.map(e => new V3(...e)), a = new V3(), b = new V3(), c = new V3(), n = new V3(), q = new V3(), d = new V3();
  return meshes.map(m => {
    const T = m.i.length / 3, on = new Uint8Array(T); let last = 0;
    for (let t = 0; t < T; t++) {
      a.fromArray(m.p, m.i[t * 3] * 3); b.fromArray(m.p, m.i[t * 3 + 1] * 3); c.fromArray(m.p, m.i[t * 3 + 2] * 3); n.copy(q.copy(b).sub(a)).cross(d.copy(c).sub(a)); const size = Math.sqrt(n.length()); n.normalize(); q.copy(a).add(b).add(c).divideScalar(3).addScaledVector(n, size * .02 + .002);
      for (let k = 0; k < E.length && !on[t]; k++) { const e = (k + last) % E.length; d.copy(E[e]).sub(q); const far = d.length(); if (d.dot(n) < far * .04) continue; ray.origin.copy(q); ray.direction.copy(d).divideScalar(far); if (!bvh.raycastFirst(ray, THREE.FrontSide, 0, far)) { on[t] = 1; last = e; } }
    }
    const v = new Uint8Array(m.p.length / 3); for (let t = 0; t < T; t++) if (on[t]) for (let k = 0; k < 3; k++) v[m.i[t * 3 + k]] = 1; for (let t = 0; t < T; t++) if (v[m.i[t * 3]] && v[m.i[t * 3 + 1]] || v[m.i[t * 3 + 1]] && v[m.i[t * 3 + 2]] || v[m.i[t * 3]] && v[m.i[t * 3 + 2]]) on[t] = 1;
    const i = []; for (let t = 0; t < T; t++) if (on[t]) i.push(m.i[t * 3], m.i[t * 3 + 1], m.i[t * 3 + 2]); return compact({ ...m, i });
  });
}
// A piece of one: only what hangs on these bones. (Where it was cut it is open: that end goes into the ground.)
function limb(name, who, bones) {
  const m = body(name, who), b = BODIES[who], on = v => { let best = 0, k = 0; for (let q = 0; q < 4; q++) if (b.w[v * 4 + q] > best) { best = b.w[v * 4 + q]; k = b.j[v * 4 + q]; } return bones.includes(b.joints[k].name); }, i = [];
  for (let t = 0; t < m.i.length; t += 3) if (on(m.i[t]) && on(m.i[t + 1]) && on(m.i[t + 2])) i.push(m.i[t], m.i[t + 1], m.i[t + 2]); return Object.assign(compact({ ...m, i }), { marks: m.marks });
}
const enlarge = (m, k) => ({ ...m, uv: m.uv.map(v => v / k) });
// Adds a mesh to a shape and notes what it was: its texture laid on from the side each face looks to, `grain` times as large
// as life (0: it brings its own), and how many triangles it keeps at the second and at the third level.
function lay(s, spans, m, layer, tint, grain = 1, keep = [0, 0]) {
  if (!m.i.length) return; const from = s.groups.get(layer)?.p.length || 0, q = grain ? enlarge(boxUV(m), grain) : m; s.add(q, layer, { tint }); spans.push({ m, layer, grain, keep, from, to: from + q.p.length });
}
// The same shape at a further level: every piece thinned by itself, with the colours and the shade it has at the first.
function further(s, spans, level) {
  const o = new Shape(), key = (l, k) => Math.round(l[k] * 1e3) + ',' + Math.round(l[k + 1] * 1e3) + ',' + Math.round(l[k + 2] * 1e3);
  for (const q of spans) {
    const n = q.keep[level - 1], g = s.groups.get(q.layer), at = new Map(), c = []; if (!n) continue;
    for (let k = q.from; k < q.to; k += 3) at.set(key(g.p, k), k / 3 * 4); for (let k = 0; k < q.m.p.length; k += 3) { const v = at.get(key(q.m.p, k)) ?? q.from / 3 * 4; c.push(g.c[v], g.c[v + 1], g.c[v + 2], g.c[v + 3]); }
    const m = thin({ ...q.m, c }, n, [.12, .5][level - 1]); o.add(q.grain ? enlarge(boxUV(m), q.grain) : m, q.layer);
  }
  return o;
}

/* ---------------------------------------------------------------- a wall of the dead */
const PI = Math.PI, ATTITUDES = ['climb', 'climb', 'climb', 'stretch', 'stretch', 'hang', 'cling', 'twist', 'plead', 'fall', 'bear', 'call', 'spent', 'grieve'], BACK = { climb: 1, stretch: .8, hang: .5, cling: .8, twist: .4, bear: .4, spent: .1 };
// Stone that was flesh: pale on what stands proud and looks up to the light of the vault, dark and cold in the folds and
// below, streaked by what ran down. `proud`: 0 in the depth of it, 1 on its highest places; size: 1 for the great slabs.
const stoneTint = (seed, proud = () => .8, pale = 1, size = 1) => (x, y, z, nx, ny, nz) => {
  x /= size; y /= size; z /= size; const run = noise(x * .5, y * .045, z * .5, seed + 3), patch = fbm(x / 9, y / 13, z / 9, seed + 4, 3), up = clamp(ny * .5 + .5), p = clamp(proud(x, y, z)), k = pale * lerp(.5, 1.32, p) * lerp(.62, 1.26, up) * (1 + patch * .4) * (1 + clamp(run - .1) * .6);
  return mul(mix([.8, 1.0, 1.06], [.98, 1.08, 1.12], p), k);
};
// o: { seed, w                    how wide it is
//      top(x), face(x, y)         the rock's upper edge, and how far it comes forward (skin: its mesh, when it is no plain wall)
//      grown(y), crest: [how many reach up from the upper edge, height from, to, triangles]    how tall the dead are at a height
//      giants: [[attitude, how], ...]                        set by hand
//      more: [[count, y from, y to, how large, triangles]]   the others, each where most of the rock is still bare
//      wide(y)                    how much larger than life the surface is there: `dead`, nine metres a repeat, bodies as large as life
//      clear(x, y, height)        true where none of the others may stand
//      thicket                    from which size on they are overgrown by it from the hips down, as if they stood in the smaller dead
//      out: [from, to]           how far those stand off the rock, in their own heights
//      eyes, rock: triangles of the rock at each level, keep(f, k): what a figure keeps at the second and third
//      proud(x, y, z), dim        what of the rock is light, and how much less than the bodies it has of it
//      size                       metres of light and shade: 1 for the great slabs }
function wall(o) {
  const { seed, w, top, face: D, giants, grown, wide, size = 1 } = o, R = rng(seed), items = [], tall = Math.max(top(0), top(-w / 2), top(w / 2)) * 1.45, scale = Math.log(wide(1) / wide(0));
  const rock = o.skin || warp(sheet((u, v) => [(u - .5) * w, v, 0], 22, 42, { double: false }), (x, v) => { const y = v * top(x); return [x, y, D(x, y)]; }, 180); for (let k = 0; k < rock.p.length / 3; k++) { const x = rock.p[k * 3], y = rock.p[k * 3 + 1]; rock.uv[k * 2] = x / wide(y); rock.uv[k * 2 + 1] = scale > 1e-5 ? Math.log(wide(y) / wide(0)) / (wide(1) - wide(0)) : y / wide(0); }
  // (where a figure falls on the face, in squares: each new one takes the barest place of a dozen it is shown)
  const cell = w / 48, nx = 48, ny = Math.ceil(tall / cell), held = new Float32Array(nx * ny), falls = (f, fn) => { const been = new Set(); for (let k = 0; k < f.m.p.length; k += 3) { const i = Math.floor((f.m.p[k] + w / 2) / cell), j = Math.floor(f.m.p[k + 1] / cell), q = j * nx + i; if (been.has(q)) continue; been.add(q); fn(i < 0 || j < 0 || i >= nx || j >= ny ? -1 : q); } return been.size; };
  const set = (name, g) => Object.assign(figure(name, { ...g, z: g.z ?? D(g.x, g.y) + (g.out ?? .05) * g.h }), { pale: g.pale }), keep = f => { falls(f, q => { if (q >= 0) held[q]++; }); items.push(f); }, tip = giants[0][1];
  const barest = (tries, make) => { let best = null, most = -1e9; for (let t = 0; t < tries; t++) { const f = make(); if (!f) continue; let on = 0; const all = falls(f, q => { on += q < 0 ? 1.4 : Math.min(2, held[q]); }), v = 1 - on / all; if (v > most) { most = v; best = f; } } if (best) keep(best); };
  const turned = name => (R() < (BACK[name] || 0) ? PI : 0) + R.range(-.6, .6), one = () => ({ flip: R() < .5, who: 'lurker', stout: R.range(1.1, 1.5) });
  for (const [name, g] of giants) keep(set(name, { n: 390, ...g }));
  const [crest, h0, h1, nc] = o.crest; for (let c = 0; c < crest; c++) barest(10, () => { const x = R.range(-w / 2 + cell * 2, w / 2 - cell * 2), h = R.range(h0, h1), name = R.pick(['stretch', 'climb', 'plead', 'stretch', 'twist', 'climb']); return set(name, { x, y: top(x) - h * R.range(-.06, .2), h, yaw: turned(name), roll: R.range(-.35, .35), n: nc, out: .02, ...one() }); });
  for (const [count, y0, y1, big, n] of o.more) for (let c = 0; c < count; c++) barest(14, () => {
    const y = lerp(y0, y1, (c + R()) / count), h = grown(y) * big * R.range(.85, 1.25), x = R.range(-w / 2 + cell * 3, w / 2 - cell * 3), name = R.pick(ATTITUDES); if (y + h * .35 > top(x) || o.clear && o.clear(x, y, h)) return null;
    return set(name, { x, y, h, yaw: turned(name), roll: Math.atan2(-(tip.x - x), Math.max(tall * .2, tip.y - y)) * .6 + R.range(-.5, .5), pitch: R.range(-.1, .2), out: R.range(...(o.out || [0, .08])), n, ...one() });
  });
  const shown = seen([rock, ...items.map(f => f.m)], o.eyes), s = new Shape(), spans = [];
  lay(s, spans, thin(rock, o.rock[0], .02), 'dead', stoneTint(seed, o.proud, .95 * (o.dim ?? 1), size), 0, o.rock.slice(1));
  items.forEach((f, k) => {
    let m = shown[k + 1]; if (!m.i.length) return; m = thin(m, Math.round(f.n * 1.15), .06); const near = o.keep(f, k < giants.length), pale = f.pale || lerp(.46, .64, R()), bare = [], thick = [], q = [0, 0, 0];
    for (let t = 0; t < m.i.length; t += 3) { for (let c = 0; c < 3; c++) q[c] = (m.p[m.i[t] * 3 + c] + m.p[m.i[t + 1] * 3 + c] + m.p[m.i[t + 2] * 3 + c]) / 3; (f.h > o.thicket && noise(q[0] / (f.h * .16), q[1] / (f.h * .2), q[2] / (f.h * .16), seed + k) * .9 - (q[1] - f.y) / (f.h * .32) > .25 ? thick : bare).push(m.i[t], m.i[t + 1], m.i[t + 2]); }
    const share = thick.length / m.i.length, part = near.map(v => Math.round(v * share)), tint = stoneTint(seed, (x, y, z) => .22 + (z * size - D(x * size, y * size)) / f.h * 3.6, pale * 1.12, size);     // (light on what they hold out, dark where they are still in the rock)
    lay(s, spans, compact({ ...m, i: bare }), 'bone', (...a) => mul(tint(...a), [.86, 1, 1.16]), o.grain ? o.grain(f.h) : .8 + f.h / 20, near.map((v, c) => v - part[c])); if (thick.length) lay(s, spans, compact({ ...m, i: thick }), 'dead', stoneTint(seed, () => .7, pale * 2.1, size), wide(f.y) * .8, part);
  });
  s.shade({ rays: 40, reach: 11 * size, dark: .22, ground: !!o.ground, bias: .12 * size });
  const all = [s, further(s, spans, 1), further(s, spans, 2)], k = Math.min(1, 126 / s.bounds.max[1]);     // (the kit keeps a tower's places in 256ths of a metre: nothing over 128 m)
  if (k < 1) for (const l of all) for (const g of l.groups.values()) for (let v = 1; v < g.p.length; v += 3) g.p[v] *= k;
  return all;
}

/* ---------------------------------------------------------------- the great slabs */
const FAR_EYES = []; for (const [z, xs] of [[4, [-16, 0, 16]], [14, [-30, -8, 8, 30]], [45, [-60, -20, 20, 60]], [150, [-170, -60, 60, 170]], [600, [-900, -300, 0, 300, 900]]]) for (const x of xs) FAR_EYES.push([x, 2, z + 4], ...(z > 10 && z < 100 ? [[x * .8, 14, z]] : []));
// The rock behind them: upright at the foot, swelling out, drawn in at the waist, and hanging over at the top like a wave.
const wave = y => 1.6 * smooth(4, 26, y) - 2.2 * smooth(26, 62, y) + 8.5 * smooth(58, 122, y) ** 1.4;
// 48 m wide, its hands at 115 to 128 m. tops: how high the rock stands at its left side, in the middle and at its right.
function slab({ seed, tops, giants, crest = 4, w = 48 }) {
  const face = (x, y) => wave(y) + noise(x / 12, y / 26, 1, seed) * lerp(.8, 3, smooth(2, 16, y)) + noise(x / 6, y / 9, 2, seed) * 1.1 * smooth(0, 9, y) - .8 - 7 * smooth(w / 2 - 6 + noise(y / 9, x > 0 ? 3 : 8, 0, seed) * 4, w / 2, Math.abs(x));
  return wall({
    seed, w, giants, face, top: x => { const k = x / (w / 2); return lerp(tops[1], k < 0 ? tops[0] : tops[2], Math.abs(k)) + noise(x / 5, seed, 0, 5) * 7; }, grown: y => 2.6 + y * .11 + (y / 21) ** 2, wide: y => 1 + y / 62,
    crest: [crest, 20, 34, 200], more: [[9, 26, 84, 1.15, 260], [10, 14, 44, 1.35, 230], [17, 4.5, 20, 1.4, 125]], out: [.07, .2], thicket: 27, eyes: FAR_EYES, proud: (x, y, z) => .3 + (z - wave(y)) * .09,
    rock: [720, 170, 44], keep: (f, led) => f.h > 24 ? [58, led ? 15 : 8] : f.h > 11 ? [24, 0] : [8, 0]
  });
}
const L = 'lurker', B = PI, SLABS = {
  // one stands on another's shoulders and has both hands flat against the vault
  climb_slab_a: { seed: 11, tops: [86, 94, 82], giants: [
    ['stretch', { x: -4, y: 97, h: 42, yaw: B + .25, roll: .04 }], ['climb', { x: 14, y: 82, h: 38, yaw: B - .3, roll: .22, who: L }], ['plead', { x: -17, y: 74, h: 36, yaw: .35, roll: -.1, out: .1 }], ['bear', { x: 0, y: 57, h: 38, yaw: .15, out: .08 }],
    ['hang', { x: 17, y: 50, h: 30, yaw: .4, roll: -.1 }], ['climb', { x: -15, y: 44, h: 29, yaw: B + .4, roll: -.25, flip: true, who: L }], ['fall', { x: 6, y: 35, h: 24, yaw: -.3, roll: .7, out: .12 }]] },
  // one has let go: he hangs head down before all the others, and two of them still reach after him
  climb_slab_b: { seed: 23, tops: [96, 84, 90], giants: [
    ['fall', { x: 3, y: 72, h: 46, yaw: .25, roll: 2.55, out: .2, n: 800 }], ['climb', { x: -15, y: 94, h: 38, yaw: B + .5, roll: .3 }], ['call', { x: 16, y: 88, h: 36, yaw: -.35, pitch: .35, roll: .25, who: L, out: .1 }], ['stretch', { x: -17, y: 58, h: 30, yaw: B - .2, roll: -.3, who: L }],
    ['plead', { x: 15, y: 47, h: 32, yaw: -.2, roll: .15, out: .1 }], ['plead', { x: -8, y: 36, h: 25, yaw: .3, roll: -.2, who: L, out: .1 }]] },
  // a ladder of men from the lower right to the upper left, each hand at the next one's foot
  climb_slab_c: { seed: 37, tops: [98, 86, 74], giants: [
    ['stretch', { x: -15, y: 99, h: 38, yaw: B - .2, roll: .12, who: L }], ['climb', { x: -6, y: 77, h: 34, yaw: B + .2, roll: .42 }], ['climb', { x: 5, y: 57, h: 31, yaw: B - .1, roll: .5, who: L }], ['stretch', { x: 14, y: 39, h: 27, yaw: B + .2, roll: .5 }],
    ['hang', { x: 17, y: 74, h: 34, yaw: .5, roll: -.15, who: L }], ['grieve', { x: -16, y: 52, h: 34, yaw: .3, out: .1 }], ['spent', { x: -14, y: 33, h: 24, yaw: .2, roll: .6, out: .08 }]] },
  // one so large that the rest climb on him; he holds them up on neck and hands and does not look
  climb_slab_d: { seed: 41, tops: [80, 86, 88], giants: [
    ['bear', { x: 0, y: 58, h: 66, yaw: .12, out: .09, n: 1200 }], ['stretch', { x: -9, y: 98, h: 34, yaw: B + .2, roll: .1 }], ['climb', { x: 12, y: 95, h: 35, yaw: B - .2, roll: -.1, who: L }], ['plead', { x: 2, y: 88, h: 28, yaw: .2, roll: .1, who: L, out: .12 }],
    ['cling', { x: -17, y: 47, h: 26, yaw: B + .4, roll: -.3 }], ['climb', { x: 17, y: 42, h: 27, yaw: B - .5, roll: .3, flip: true }]] },
  // one sat down half way and hid his face; they go up past him on both hands
  climb_slab_e: { seed: 53, tops: [90, 78, 92], giants: [
    ['grieve', { x: 1, y: 70, h: 62, yaw: -.12, out: .12, n: 1100 }], ['climb', { x: -17, y: 90, h: 37, yaw: B + .3, roll: -.1, who: L }], ['stretch', { x: 17, y: 93, h: 38, yaw: B - .2, roll: .08 }], ['climb', { x: 18, y: 62, h: 28, yaw: B - .5, roll: .2 }],
    ['stretch', { x: -18, y: 57, h: 28, yaw: B + .2, roll: -.2, who: L }], ['call', { x: -5, y: 35, h: 25, yaw: .2, out: .1 }], ['hang', { x: 10, y: 36, h: 24, yaw: -.3, roll: .2, who: L }]] },
  // a row of them all come to the same height, all their hands against the vault
  climb_slab_f: { seed: 67, tops: [76, 80, 78], crest: 2, giants: [
    ['stretch', { x: -19, y: 90, h: 35, yaw: B + .3, roll: -.06, who: L }], ['stretch', { x: -9, y: 95, h: 37, yaw: B, roll: .05 }], ['plead', { x: 2, y: 91, h: 38, yaw: .1, roll: -.04, out: .1 }], ['stretch', { x: 12, y: 96, h: 36, yaw: B - .2, roll: .08, who: L }], ['stretch', { x: 21, y: 88, h: 33, yaw: B - .3, roll: -.1 }],
    ['bear', { x: -11, y: 56, h: 36, yaw: .2, out: .08 }], ['bear', { x: 11, y: 54, h: 37, yaw: -.2, flip: true, out: .08 }], ['twist', { x: 0, y: 38, h: 26, yaw: .2, out: .08, who: L }]] },
  // two of them, one on either side, stretch out a hand to each other across the whole face, and do not reach
  climb_slab_g: { seed: 71, tops: [97, 78, 95], giants: [
    ['twist', { x: -15, y: 78, h: 48, yaw: .1, roll: -.1, out: .12, n: 800 }], ['twist', { x: 16, y: 72, h: 46, yaw: -.1, roll: .1, flip: true, out: .12, n: 800, who: L }], ['stretch', { x: -14, y: 103, h: 32, yaw: B + .1, who: L }], ['climb', { x: 15, y: 101, h: 31, yaw: B - .2 }],
    ['climb', { x: -3, y: 46, h: 28, yaw: B + .1, roll: .15 }], ['spent', { x: 9, y: 36, h: 25, yaw: -.2, roll: -.7, out: .1 }]] },
  // one leans far out of the rock and calls to whoever stands below
  climb_slab_h: { seed: 83, tops: [84, 92, 86], giants: [
    ['call', { x: 2, y: 69, h: 58, yaw: .1, pitch: .3, out: .1, n: 1100 }], ['climb', { x: -14, y: 95, h: 36, yaw: B + .2, roll: .1 }], ['stretch', { x: 9, y: 101, h: 34, yaw: B - .2, roll: .1, who: L }], ['hang', { x: 19, y: 74, h: 34, yaw: .4, roll: -.1, who: L }],
    ['cling', { x: -17, y: 56, h: 30, yaw: B + .5, roll: -.2, who: L }], ['fall', { x: -10, y: 36, h: 24, yaw: .3, roll: -.8, out: .12 }], ['climb', { x: 15, y: 42, h: 27, yaw: B - .3, roll: .3 }]] },
  // two hold each other fast, and are climbed over
  climb_slab_i: { seed: 97, tops: [78, 90, 80], giants: [
    ['cling', { x: -6, y: 76, h: 48, yaw: 1.25, roll: -.06, out: .12, n: 850 }], ['cling', { x: 7, y: 74, h: 46, yaw: -1.3, roll: .05, out: .12, n: 850, who: L }], ['plead', { x: 1, y: 104, h: 28, yaw: .1, out: .1 }], ['stretch', { x: -19, y: 88, h: 34, yaw: B + .3, roll: -.15, who: L }], ['climb', { x: 19, y: 86, h: 34, yaw: B - .3, roll: .15 }],
    ['hang', { x: -15, y: 45, h: 28, yaw: .2, roll: .2 }], ['stretch', { x: 13, y: 41, h: 28, yaw: B + .2, roll: .25, who: L }]] },
  // the last who came: spent, laid back over the heads of the others, his arms open
  climb_slab_j: { seed: 103, tops: [92, 82, 80], giants: [
    ['spent', { x: 2, y: 84, h: 50, yaw: .1, roll: -1.35, pitch: -.15, out: .22, n: 900 }], ['stretch', { x: -17, y: 98, h: 36, yaw: B + .2, roll: .05 }], ['bear', { x: -8, y: 60, h: 36, yaw: .1, out: .1 }], ['bear', { x: 11, y: 58, h: 36, yaw: -.15, out: .1, flip: true }], ['climb', { x: 18, y: 88, h: 30, yaw: B - .2, roll: -.2, who: L }],
    ['climb', { x: 0, y: 37, h: 26, yaw: B - .2, roll: -.2, who: L }]] }
};


/* ---------------------------------------------------------------- the foot, as large as life */
const NEAR_EYES = []; for (const [z, xs] of [[2.5, [-8, -5, -2, 0, 2, 5, 8]], [5, [-11, -6, 0, 6, 11]], [14, [-22, -9, 0, 9, 22]], [60, [-60, 0, 60]]]) for (const x of xs) NEAR_EYES.push([x, z < 6 && x % 2 ? 1.1 : 1.7, z]);
// Twelve metres of it: a slope of bodies against the slab. Its back is at z 0, its foremost bodies come to z 1.9: a survivor
// is stopped at two metres. Those in front are set by hand and kept fine: one stands right before them.
function foot({ seed, giants, high = 5.4, w = 12.4 }) {
  const face = (x, y) => .55 - y * .27 + noise(x / 2.6, y / 3, 1, seed) * .3 + noise(x / 1.1, y / 1.3, 2, seed) * .12 - 2 * smooth(w / 2 - 1.5, w / 2, Math.abs(x)) ** 1.5;
  return wall({
    seed, w, giants: giants.map(([n, g]) => [n, { h: 1.8, n: 500, out: .3, ...g }]), face, top: x => high - 1.3 * (Math.abs(x) / (w / 2)) ** 2 - 2.8 * smooth(w / 2 - 1.6, w / 2, Math.abs(x)) + noise(x / 1.6, seed, 0, 5) * .7, grown: y => 1.75 + Math.max(0, y - 2) * .16, wide: () => .9,
    crest: [5, 2, 2.6, 190], more: [[11, .9, 3, 1, 220], [15, 1.6, 5.4, 1, 140]], out: [.05, .28], thicket: 9, eyes: NEAR_EYES, proud: (x, y, z) => -.1 + noise(x / 2, y / 2, 3, seed) * .2, dim: .62, ground: true, size: .16, grain: h => h / 1.8,
    rock: [420, 130, 40], keep: (f, led) => led ? [130, 26] : f.y < 3 ? [60, 14] : [34, 8]
  });
}
const FEET = {
  // backs, and one who has turned round
  climb_foot_a: { seed: 5, giants: [
    ['call', { x: .6, y: 1, z: .8, yaw: -.1 }], ['climb', { x: -1, y: 1.35, yaw: B + .2 }], ['stretch', { x: 2.1, y: 1.05, yaw: B - .2, roll: .1, who: L }], ['climb', { x: 3.7, y: 1.2, yaw: B - .5, flip: true }], ['cling', { x: -2.6, y: .95, yaw: B + .5 }], ['hang', { x: -4.2, y: 1.5, yaw: .3, roll: .1, who: L }],
    ['grieve', { x: 4.9, y: .5, z: .95, yaw: -.3 }], ['lie', { x: -1.9, y: .2, z: 1.35, yaw: .2, pitch: 1.5, roll: 1.45 }]] },
  // some went on their knees and kept a light in their hands
  climb_foot_b: { seed: 17, giants: [
    ['offer', { x: -.9, y: .52, z: .95, yaw: .25 }], ['offer', { x: .8, y: .5, z: 1.05, yaw: -.2, who: L }], ['offer', { x: 2.5, y: .54, z: .85, yaw: -.5, flip: true }], ['plead', { x: -2.6, y: .95, z: .85, yaw: .3 }], ['stretch', { x: .1, y: 1.7, yaw: B + .2, who: L }], ['climb', { x: 1.9, y: 1.9, yaw: B - .2 }], ['climb', { x: -1.7, y: 2, yaw: B + .3, flip: true }],
    ['grieve', { x: -4.5, y: .5, z: .9, yaw: .4, who: L }], ['stretch', { x: 4.5, y: 1.05, yaw: B - .3, roll: .1 }]] },
  // the first who lay down, and those who went up over them
  climb_foot_c: { seed: 29, giants: [
    ['climb', { x: .4, y: 1.7, yaw: B, out: .34 }], ['lie', { x: 1.9, y: .24, z: 1.25, pitch: 1.45, roll: -1.35, yaw: -.2 }], ['spent', { x: -1.6, y: .34, z: 1.05, pitch: -1.35, roll: 1.2, yaw: .3 }], ['spent', { x: .2, y: .72, z: .75, pitch: -1.2, roll: -1.3, who: L }], ['lie', { x: -3.7, y: .3, z: 1.15, pitch: 1.4, roll: 1.6, yaw: .3, who: L }], ['climb', { x: -2.2, y: 1.5, yaw: B + .4, flip: true, who: L }],
    ['stretch', { x: 2.6, y: 1.65, yaw: B - .2, roll: .15 }], ['cling', { x: 4.6, y: 1, yaw: B - .7, flip: true }], ['fall', { x: -4.6, y: 1.9, yaw: .3, roll: .4, out: .3 }]] },
  // they have turned back, and hold out their hands to whoever comes
  climb_foot_d: { seed: 31, giants: [
    ['call', { x: -.4, y: 1, z: .78, yaw: .1, who: L }], ['call', { x: 1.6, y: 1.35, z: .55, yaw: -.25, flip: true }], ['plead', { x: -2.1, y: .98, z: .8, yaw: .2 }], ['call', { x: 3.4, y: .95, z: .8, yaw: -.3 }], ['fall', { x: .5, y: 2.3, yaw: .1, roll: .15, out: .3 }], ['twist', { x: -3.9, y: 1.1, z: .8, yaw: .2, who: L }],
    ['plead', { x: 2.7, y: 2.2, yaw: -.2, who: L }], ['grieve', { x: 5, y: .48, z: .9, yaw: -.4 }], ['hang', { x: -1.6, y: 2.5, yaw: .2, roll: -.2 }]] },
  // two carry, two stand on them, and one on those
  climb_foot_e: { seed: 43, high: 5.9, giants: [
    ['bear', { x: -1.1, y: .88, z: .85, yaw: .15 }], ['bear', { x: 1.2, y: .9, z: .8, yaw: -.2, flip: true, who: L }], ['stretch', { x: -.7, y: 2.75, z: .55, yaw: B + .1, roll: -.06 }], ['climb', { x: 1.1, y: 2.7, z: .5, yaw: B - .2, roll: .1, who: L }], ['stretch', { x: .2, y: 4.5, z: .1, h: 1.95, yaw: B, who: L }],
    ['cling', { x: 2.9, y: .95, yaw: B - .5, flip: true }], ['climb', { x: 4.5, y: 1.3, yaw: B - .3 }], ['grieve', { x: -3.1, y: .5, z: .95, yaw: .3 }], ['hang', { x: -4.5, y: 1.5, yaw: .2, roll: .15, who: L }]] },
  // the ground has risen over the first of them: they stand in it to the chest
  climb_foot_f: { seed: 59, giants: [
    ['stretch', { x: -.5, y: .05, z: 1.05, h: 2.3, yaw: .3 }], ['plead', { x: 1.5, y: -.05, z: 1.1, h: 2.2, yaw: -.2, who: L }], ['twist', { x: -2.7, y: .1, z: 1, h: 2.1, yaw: .1 }], ['stretch', { x: 3.4, y: .1, z: .9, h: 2.2, yaw: B + .3, who: L }], ['climb', { x: .5, y: 1.9, yaw: B + .1, out: .32 }], ['climb', { x: -1.8, y: 2, yaw: B - .2, flip: true, who: L }],
    ['call', { x: 2.5, y: 1.7, yaw: -.2, out: .3 }], ['cling', { x: 5, y: .95, yaw: B - .5 }], ['fall', { x: -4.6, y: 1.5, yaw: .3, roll: -.3, out: .3 }]] }
};

/* ---------------------------------------------------------------- what fell */
const GROUND_EYES = [[2, 1.7, 3], [-3, 1.7, 2], [-2, 1.7, -3], [3, 1.7, -2], [0, 6, 0], [9, 1.7, 0], [-9, 1.7, 0], [0, 1.7, 9], [0, 1.7, -9], [1, 3, 1]];
// Bodies or pieces of them by themselves on the ground, seen from every side.
function loose(seed, list, { size = .16, grain = 1, keep = [.26, .08], pale = .46, reach = 1.6 } = {}) {
  const low = m => ({ ...m, p: m.p.map((v, k) => k % 3 === 1 ? Math.max(v, -.12) : v) }), shown = seen(list.map(f => f.m), GROUND_EYES), s = new Shape(), spans = [];
  list.forEach((f, k) => { const m = low(thin(shown[k], f.n, .04)), tint = stoneTint(seed + k, () => .8, pale, size); lay(s, spans, m, 'bone', (...a) => mul(tint(...a), f.dark ? [.16, .19, .2] : mix([.62, .72, .8], [.86, 1, 1.16], smooth(-.05, .5, a[1]))), grain, keep.map(q => Math.round(f.n * q))); });
  s.shade({ rays: 40, reach, dark: .25, ground: true, bias: .02 }); return [s, further(s, spans, 1), further(s, spans, 2)];
}
const piece = (name, who, bones, { at, rot = [0, 0, 0], spin = 0, h, n, from = bones[0] }) => { const m = limb(name, who, bones), o = m.marks[from]; return { m: put(put(put(m, { at: o.map(v => -v) }), { rot: [0, spin, 0] }), { at, rot, scale: h / 2 }), n }; };
const FALLEN = {
  climb_fallen_a: () => loose(3, [figure('lie', { y: .2, z: 0, pitch: 1.5, yaw: .1, n: 1100, h: 1.8, fine: 2 })]),
  // he was dragging the other
  climb_fallen_b: () => loose(9, [figure('climb', { x: .25, y: .27, z: .35, pitch: 1.42, n: 800, h: 1.8, fine: 2 }), figure('spent', { x: -.45, y: .22, z: .25, pitch: -1.42, yaw: 2.6, n: 800, h: 1.8, who: L, fine: 2 })]),
  // a giant's hand come up out of the ground, and one that lies open
  climb_hand_a: () => loose(13, [piece('stretch', L, ['lowerarmb_l', 'hand_l'], { at: [0, -1.5, -.2], rot: [.14, 0, -.12], spin: .6, h: 21, n: 1300 })], { size: .5, grain: 2.4, reach: 3 }),
  climb_hand_b: () => loose(15, [piece('stretch', 'cinder', ['lowerarm_r', 'hand_r'], { at: [0, -.3, -2.4], rot: [1.5, 0, 0], spin: 2.9, h: 19, n: 1300 })], { size: .5, grain: 2.4, reach: 3 }),
  // a giant sunk to the chin, his face to the vault, the mouth still open
  climb_head: () => loose(21, [piece('still', 'cinder', ['Head', 'jaw', 'neck_01'], { at: [0, .3, -.1], rot: [-.55, 0, .16], h: 21, n: 2300, from: 'Head' }), { m: carve(S.ellipsoid([.66, .95, .6], [0, 1.0, -.22]), [-1, -.2, -1], [1, 2.2, .6], .16, 160), n: 160, dark: true }], { size: .5, grain: 2.6, reach: 3 })
};

/* ---------------------------------------------------------------- the Stair */
// Its measures, all from its foot at (0, 0), north being -z, the way it runs. climb.js knows the same ones.
const RISE = 14, RUN = [-2, -42], BACK_WALL = -48.6, CRACK = { w: 3.2, h: 44 };
const ramp = t => { const r = .05; t = clamp(t); return t < r ? t * t / (2 * r * (1 - r)) : t > 1 - r ? 1 - (1 - t) ** 2 / (2 * r * (1 - r)) : (t - r / 2) / (1 - r); }, stairY = z => RISE * ramp((RUN[0] - z) / (RUN[0] - RUN[1]));
// Half the width of the cleft at each height: upright to over a man's head at its top, then the two sides lean together.
const gap = y => 5.2 - 1.2 * smooth(16, 48, y) - 1.6 * smooth(40, 74, y) - 2.4 * smooth(66, 91, y);

// The mouth of it, 44 m wide, its hands at 118 m: two who stand on either side as tall as the cliff and lean over it, their arms together.
function gate() {
  const w = 44, seed = 131, face = (x, y) => wave(y) * .7 - .5 + noise(x / 12, y / 26, 1, seed) * lerp(.4, 2.6, smooth(2, 16, y)) + noise(x / 6, y / 9, 2, seed) * smooth(0, 9, y) - .8 - 7 * smooth(w / 2 - 5, w / 2, Math.abs(x)) - 1.3 * Math.exp(-(((Math.abs(x) - gap(y)) / 1.1) ** 2)) * smooth(96, 84, y);
  const top = x => 99 - 11 * (Math.abs(x) / 22) + noise(x / 5, seed, 0, 5) * 6, half = s => warp(sheet((u, v) => [s * u, v, 0], 11, 44, { double: false }), (x, v) => { const y = v * 99, X = s * lerp(gap(y), w / 2, Math.abs(x)), Y = v * top(X); return [X, Y, face(X, Y)]; }, 180);
  const l = half(-1), r = half(1), k = r.p.length / 3; for (let t = 0; t < l.i.length; t += 3) [l.i[t + 1], l.i[t + 2]] = [l.i[t + 2], l.i[t + 1]];
  const skin = normals({ p: [...r.p, ...l.p], n: [...r.n, ...l.n], uv: [...r.uv, ...l.uv], i: [...r.i, ...l.i.map(v => v + k)] }, 180);
  return wall({
    seed, w, face, top, skin, clear: (x, y, h) => Math.abs(x) < gap(y) + h * .3, giants: [
      ['arch', { x: -15.6, y: 44.5, z: -.9, h: 86, yaw: .16, n: 1500, pale: .42 }], ['arch', { x: 16.4, y: 35, z: -1.3, h: 67, yaw: -.24, flip: true, n: 1500, pale: .3 }],
      ['stretch', { x: 1, y: 103, h: 32, yaw: PI, out: .04 }], ['climb', { x: -10, y: 97, h: 30, yaw: PI + .3, roll: -.2, who: L }], ['climb', { x: 12, y: 98, h: 31, yaw: PI - .3, roll: .1 }], ['plead', { x: -19, y: 78, h: 30, yaw: .3, roll: -.2, who: L }], ['stretch', { x: 19.5, y: 74, h: 29, yaw: PI - .4, roll: .1, who: L }]],
    grown: y => 2.6 + y * .11 + (y / 23) ** 2, wide: y => 1 + y / 62, crest: [3, 18, 28, 200], more: [[8, 26, 84, 1.1, 240], [9, 13, 44, 1.2, 200], [16, 3, 16, 1.2, 120]], out: [.07, .2], thicket: 27, eyes: FAR_EYES, proud: (x, y, z) => .3 + (z - wave(y) * .7) * .09,
    rock: [900, 230, 70], keep: (f, led) => f.h > 60 ? [720, 150] : f.h > 24 ? [70, led ? 16 : 0] : f.h > 11 ? [30, 0] : [10, 0]
  });
}
// One of its two sides, 50 m long, facing the other: seen from the stair between them, and from the front along them.
function cleft() {
  const w = 50, seed = 149, face = (x, y) => 5.2 - gap(y) + noise(x / 7, y / 15, 1, seed) * lerp(.35, .9, smooth(8, 30, y)) + noise(x / 3, y / 5, 2, seed) * .25 - 1.6 * smooth(w / 2 - 1.5, w / 2, Math.abs(x)) - .3, eyes = [];
  for (const x of [-20, -12, -4, 4, 12, 20]) for (const y of [2, 9, 16]) eyes.push([x, y, 6.5]); for (const e of [-1, 1]) for (const x of [28, 40, 80, 300]) eyes.push([e * x, 1.7, 5.2], [e * x, 1.7, 8.5]);
  return wall({
    seed, w, face, top: () => 95, giants: [
      ['hang', { x: 14, y: 44, h: 16, yaw: .5, out: .02, n: 420 }], ['stretch', { x: -10, y: 52, h: 18, yaw: PI + .3, n: 420, who: L }], ['call', { x: 2, y: 34, h: 13, yaw: -.3, out: -.01, n: 420 }], ['plead', { x: -18, y: 32, h: 12, yaw: .4, out: 0, n: 360, who: L }], ['stretch', { x: 19, y: 66, h: 19, yaw: PI - .3, n: 360 }]],
    grown: y => 1.9 + y * .13, wide: y => .9 + y / 62, crest: [0], more: [[14, 20, 74, 1.2, 150], [20, 9, 34, 1.15, 110], [26, 1.3, 17, 1.05, 130]], out: [0, .05], thicket: 30, eyes, proud: (x, y, z) => .1 + noise(x / 5, y / 7, 3, seed) * .3, dim: .8, size: .4, grain: h => h / 1.9,
    rock: [700, 220, 60], keep: (f, led) => led ? [90, 16] : f.y > 20 ? [34, 6] : [22, 0]
  });
}
// The end of it: a wall across the cleft, split from the landing up. They stand before the split with their hands on its lips.
function crackWall() {
  const seed = 167, w = 13, half = (y, s) => { const t = (y - RISE) / CRACK.h, v = CRACK.w / 2 * Math.min(1, .78 + t * 1.4) * Math.sqrt(clamp((1 - t) * 1.6)) + noise(y / 3.1, s, 0, seed) * .22 * smooth(1, .8, t); return y < RISE - .3 || t >= 1 ? 0 : Math.max(.02, v); };
  const side = s => { const m = warp(sheet((u, v) => [u, v, 0], 6, 56, { double: false }), (u, v) => { const y = 10 + v * 84, a = half(y, s), k = u ** 1.6; return [s * lerp(a, w / 2, k) + noise(y / 7, 9, 0, seed) * .5 * (1 - k), y, noise(u * 3 + s, y / 5, 1, seed) * .5 * k - 1.1 * (1 - k) ** 3]; }, 180); if (s < 0) for (let t = 0; t < m.i.length; t += 3) [m.i[t + 1], m.i[t + 2]] = [m.i[t + 2], m.i[t + 1]]; return normals(m, 180); };
  const s = new Shape(), spans = [], eyes = [[0, 15.7, 5], [-2, 15.7, 3], [2, 15.7, 3], [0, 6, 24], [0, 2, 48], [-1, 2, 90], [1, 2, 300]], q = (name, x, y, o = {}) => figure(name, { x, y, z: .5, h: 1.85, n: 420, yaw: PI, ...o });
  const men = [q('stretch', -1.75, 15, { roll: -.12, yaw: PI + .5 }), q('climb', 1.95, 15.3, { roll: .1, yaw: PI - .4, who: L }), q('stretch', -2.3, 17.8, { h: 2.4, who: L, yaw: PI + .4, roll: -.1 }), q('climb', 2.5, 18.4, { h: 2.6, flip: true, yaw: PI - .5 }), q('grieve', -3.4, 14.5, { yaw: .5, z: 1.1 }), q('plead', 3.5, 15, { yaw: -.5, z: .9, who: L }),
    q('stretch', -2.6, 24, { h: 6, yaw: PI + .3, roll: -.15 }), q('climb', 2.9, 26, { h: 7, who: L, yaw: PI - .3, roll: .1 }), q('hang', -2.5, 35, { h: 8, yaw: .4, who: L }), q('stretch', 2.5, 40, { h: 9, yaw: PI - .2, roll: .12 }), q('climb', -2, 50, { h: 10, yaw: PI + .2, roll: -.2 }), q('stretch', 1.4, 61, { h: 12, yaw: PI, who: L })];
  const shown = seen([side(1), side(-1), ...men.map(f => f.m)], eyes); for (const m of shown.slice(0, 2)) lay(s, spans, m, 'dead', stoneTint(seed, () => .4, .8, .3), .7, [110, 34]);
  men.forEach((f, k) => { const t = stoneTint(seed + k, () => .85, .5, .2); lay(s, spans, thin(shown[k + 2], Math.round(f.n * 1.15), .05), 'bone', (...a) => mul(t(...a), [.86, 1, 1.16]), f.h / 1.9, [70, 14]); });
  // the dark behind it, until there is a day to come in
  lay(s, spans, sheet((u, v) => [(u - .5) * 9, 12 + v * 50, -4.2], 1, 1, { width: 9, height: 50, double: false }), 'rock', () => [.1, .14, .16], 0, [2, 2]);
  s.shade({ rays: 40, reach: 5, dark: .22, ground: false, bias: .03 }); return [s, further(s, spans, 1), further(s, spans, 2)];
}
// The steps: worn treads cut through the mass of them, and across every one the back of one who lay down there. On both sides, those who reached for
// whoever went up. On the first of them the candles, long dead.
function stair() {
  const seed = 181, R = rng(seed), N = 38, rows = [], eyes = [[0, 1.7, 40], [-9, 1.7, 20], [9, 1.7, 20]], s = new Shape(), spans = [];
  for (let z = 7; z > -48; z -= 5) for (const x of [-2.4, 0, 2.4]) eyes.push([x, stairY(z) + 1.7, z]);
  const tread = k => k < 0 ? 0 : stairY(RUN[0] - (k + .5) / N * 40), at = k => RUN[0] - k / N * 40;
  rows.push([.6, -.2], [at(0) + .1, -.02]); for (let k = 0; k < N; k++) rows.push([at(k), tread(k - 1)], [at(k) - .07, tread(k)]); rows.push([at(N), RISE], [BACK_WALL - 1.4, RISE]);
  const across = u => (u - .5) * (5.4 + 6 * Math.abs(2 * u - 1)), steps = normals(warp(sheet((u, v) => [across(u), v * (rows.length - 1), 0], 14, rows.length - 1, { double: false }), (x, j) => { const [z, y] = rows[Math.round(j)], worn = Math.exp(-((x / 2) ** 2)), inner = j > 1 && z > BACK_WALL; return [x, y + (inner ? noise(x * .9, z * .8, 1, seed) * .07 - worn * .1 + .55 * smooth(3.9, 5.6, Math.abs(x)) : 0), z + (inner ? noise(x * .7, Math.round(z), 5, seed) * .3 - worn * .1 : 0)]; }), 34), men = [];
  // one lies across every step, his back worn with it: now to the left, now to the right, so that the feet go from one to the next
  for (let k = 0; k < N - 1; k++) { const x = [-2.1, 1.3, -.3, 2.6, -1.2, .5][k % 6] + R.range(-.5, .5), z = at(k) - R.range(.1, .35); men.push(figure(R.pick(['lie', 'lie', 'spent', 'lie', 'hang', 'stretch']), { x, z, y: tread(k) - R.range(.02, .09), h: 2, stout: 1.3, pitch: 1.5 + R.range(-.06, .06), yaw: (R() < .5 ? 1 : -1) * 1.57 + R.range(-.3, .3), flip: R() < .5, who: L, n: 160 })); }
  for (let k = 0; k < 15; k++) { const e = k % 2 ? 1 : -1, z = -1.2 - k * 2.9 + R.range(-.4, .4), name = ['call', 'plead', 'grieve', 'climb', 'twist', 'cling', 'offer'][k % 7]; men.push(figure(name, { x: e * R.range(4.7, 5), z, y: stairY(z) + (name === 'grieve' ? .62 : name === 'offer' ? .7 : .95), h: 1.85, yaw: -e * (1.2 + R.range(-.5, .4)) + (BACK[name] === 1 ? PI : 0), flip: e < 0, who: L, n: 190 })); }
  for (let k = 0; k < 22; k++) { const e = k % 2 ? 1 : -1, z = -1 - k * 2 + R.range(-.4, .4), who = R() < .6 ? L : 'cinder', p = piece(R.pick(['stretch', 'plead']), who, ['upperarm_l', 'lowerarm_l', 'lowerarmb_l', 'hand_l'], { at: [e * 5.05, stairY(z) + R.range(.5, 2.5), z], rot: [R.range(-.5, .5), 0, e * R.range(.7, 1.5)], spin: R() * TAU, h: R.range(1.9, 2.5), n: 90 }); men.push({ ...p, h: 1.9, arm: true }); }
  const shown = seen([steps, ...men.map(f => f.m)], eyes), low = (x, y, z) => clamp((y - stairY(z)) * .8 + .5);
  const worn = thin(shown[0], 1300, .01), flat = [], front = []; for (let t = 0; t < worn.i.length; t += 3) { const q = worn.i.slice(t, t + 3); (q.reduce((a, v) => a + worn.n[v * 3 + 1], 0) > 1.6 ? flat : front).push(...q); }
  const paved = (pale, mid) => (x, y, z) => mul([.9, 1.02, 1.05], pale + mid * Math.exp(-((x / 2.2) ** 2)) + fbm(x / 1.6, y, z / 1.6, seed, 3) * .3);
  lay(s, spans, compact({ ...worn, i: flat }), 'stone', paved(.42, .26), 1.3, [260, 60]); lay(s, spans, compact({ ...worn, i: front }), 'dead', paved(1.5, .3), .45, [220, 40]);
  men.forEach((f, k) => { const m = shown[k + 1], t = stoneTint(seed + k, low, .62, .16); if (m.i.length) lay(s, spans, thin(m, Math.round(f.n * 1.15), .05), 'bone', (...a) => mul(t(...a), [.86, 1, 1.16]), 1, f.arm ? [18, 5] : [44, 9]); });
  for (let k = 0; k < 28; k++) {
    const e = R() < .5 ? -1 : 1, z = R.range(-5.6, .9), x = e * R.range(1.7, 4.3), y = z > at(0) ? 0 : tread(Math.floor((at(0) - z) / 40 * N)), h = R.range(.05, .3) * (R() < .3 ? 1.5 : 1), r = R.range(.028, .055), old = R.range(.42, .62);
    s.add(put(lathe([[r * 1.9, 0], [r * 1.15, .02], [r, h], [r * .55, h - .012], [0, h - .03]], 5), { at: [x, y - .015, z], rot: [R.range(-.09, .09), 0, R.range(-.09, .09)] }), 'wax', { tint: (px, py) => mul([.95, 1, 1.02], old * lerp(.7, 1.1, clamp((py - y) / h))) });
    s.add(put(box(.008, .03, .008), { at: [x, y + h - .045, z], rot: [.2, k, 0] }), 'wax', { tint: [.05, .05, .05] });
  }
  s.shade({ rays: 40, reach: 1.7, dark: .24, ground: false, bias: .02 }); return [s, further(s, spans, 1), further(s, spans, 2)];
}

const parts = {
  ...Object.fromEntries(Object.entries(SLABS).map(([n, o]) => [n, () => slab(o)])),
  ...Object.fromEntries(Object.entries(FEET).map(([n, o]) => [n, () => foot(o)])),
  ...FALLEN, climb_gate: gate, climb_cleft: cleft, climb_crack: crackWall, climb_stair: stair
};
await build(parts);
