// The Folded Town's parts are built of as few boxes as will do: a thinner told to halve them breaks clocks, grilles and
// glazing bars. So their finest levels are not thinned to a number but by so many millimetres (THIN in slim-tables.mjs hands
// them over), and what no eye can reach is left out: the back of a cupboard against its wall, the underside of what stands on
// the ground, the end of a beam within the brick.
import fs from 'node:fs'; import path from 'node:path';
import { THREE, BVH, MeshoptSimplifier, PARTS_DIR, io, country } from '../plain/tools.mjs';

const P = country();
/* ---------- what can be seen at all ---------- */
const GAP = .2, RAYS = [];                            // (GAP: a ray that gets so far in front of a face has come out: a gap of five centimetres and less hides what is in it)
for (let k = 0; k < 22; k++) { const y = .26 + .72 * (k + .5) / 22, r = Math.sqrt(1 - y * y), a = k * 2.39996; RAYS.push([r * Math.cos(a), y, r * Math.sin(a)]); }
// Only what always stands upright on the ground, wherever it stands, has an underside nobody sees.
let stands = null;
function standing() {
  if (stands) return stands; const w = P.world(7), seen = new Map(); stands = new Set();
  for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) for (const { part, data } of w.block(i, j).items) {
    let up = seen.get(part.name) ?? true; for (let o = 0; o < data.length; o += 8) if (Math.abs(data[o + 1]) > .12 || Math.abs(data[o + 5]) + Math.abs(data[o + 6]) > .12) up = false; seen.set(part.name, up);
  }
  for (const [name, up] of seen) if (up && !P.PARTS.get(name).hangs) stands.add(name); return stands;
}
const solid = (p, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p), 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(i), 1)); return new BVH.MeshBVH(g, { indirect: true }); };
// A room's things stand against the walls of its house, which is a part of its own.
async function shell(name) {
  const m = /^(.+)_in(_[a-z])?$/.exec(name), f = m && path.join(PARTS_DIR, m[1] + '.glb'); if (!f || !fs.existsSync(f)) return null;
  const node = (await io().read(f)).getRoot().listNodes().find(n => /@0$/.test(n.getName())), p = [], i = [];
  for (const pr of node.getMesh().listPrimitives()) { const base = p.length / 3; for (const x of pr.getAttribute('POSITION').getArray()) p.push(x); for (const v of pr.getIndices().getArray()) i.push(v + base); }
  return solid(p, i);
}
function cut(name, g, house) {
  const own = solid(g.p, g.i), up = house || standing().has(name), out = [], ray = new THREE.Ray(), [a, b, c, n, u, w] = Array.from({ length: 6 }, () => new THREE.Vector3());
  // (does the ray get out? What it meets from behind it meets from within a solid thing, however far off that is)
  const shut = tree => { const h = tree.raycastFirst(ray, THREE.DoubleSide, 1e-4, 60); return h && (h.distance < GAP || h.face.normal.dot(ray.direction) > 0); };
  const free = () => !(shut(own) || house && shut(house) || up && ray.direction.y < 0 && ray.origin.y > -.03 && ray.origin.y + ray.direction.y * GAP < 0);
  for (let t = 0; t < g.i.length; t += 3) {
    a.fromArray(g.p, g.i[t] * 3); b.fromArray(g.p, g.i[t + 1] * 3); c.fromArray(g.p, g.i[t + 2] * 3); n.copy(b).sub(a).cross(u.copy(c).sub(a)); const area = n.length() / 2; if (area < 1e-9) continue; n.normalize();
    u.set(Math.abs(n.y) < .9 ? 0 : 1, Math.abs(n.y) < .9 ? 1 : 0, 0).cross(n).normalize(); w.copy(n).cross(u);
    const many = Math.min(40, 5 + Math.ceil(area / .05)); let open = 0;
    for (let k = 0; k < many && open < 2; k++) {
      let s = ((k + .5) * .7548777) % 1, r = ((k + .5) * .5698403) % 1; if (s + r > 1) { s = 1 - s; r = 1 - r; } if (k < 3) { s = k === 1 ? .92 : .04; r = k === 2 ? .92 : .04; }
      ray.origin.set(0, 0, 0).addScaledVector(a, 1 - s - r).addScaledVector(b, s).addScaledVector(c, r).addScaledVector(n, .0015);
      // (two rays, not one: one may slip through where two faces do not quite meet)
      for (let q = 0; q < RAYS.length && open < 2; q++) { const [x, y, z] = RAYS[q]; ray.direction.set(0, 0, 0).addScaledVector(u, x).addScaledVector(n, y).addScaledVector(w, z); if (free()) open++; }
    }
    // (nobody sees the sheets that hang over a ceiling, but the moon does: without them it shines along the top of every wall, house.mjs, shell())
    if (open > 1 || n.y < -.98 && area > 9 && Math.min(a.y, b.y, c.y) > 1.5) out.push(g.i[t], g.i[t + 1], g.i[t + 2]);
  }
  return out.length >= 12 ? out : g.i;
}

/* ---------- thinning by error ---------- */
// What a corner's lean, tint and place on its surface are worth in metres.
const LEAN = .012, TINT = .15, PLACE = .1;
function thin(g, error, size, far) {
  const V = g.l.length, p = Float32Array.from(g.p), at = new Float32Array(V * 8), lock = new Uint8Array(V), place = new Map();
  for (let v = 0; v < V; v++) {
    for (let k = 0; k < 3; k++) { at[v * 8 + k] = g.n[v * 3 + k]; at[v * 8 + 3 + k] = g.c[v * 4 + k]; } at[v * 8 + 6] = g.uv[v * 2]; at[v * 8 + 7] = g.uv[v * 2 + 1];
    const k = Math.round(p[v * 3] * 2e3) + ' ' + Math.round(p[v * 3 + 1] * 2e3) + ' ' + Math.round(p[v * 3 + 2] * 2e3), q = place.get(k); if (!q) place.set(k, { l: g.l[v], mixed: false, list: [v] }); else { q.list.push(v); if (q.l !== g.l[v]) q.mixed = true; }
  }
  for (const q of place.values()) if (q.mixed) for (const v of q.list) lock[v] = 2;                 // (the border between two surfaces holds)
  // (corners stay where they were built: moved to where they would fit best, their tints stray)
  const [left] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(g.i), p, 3, at, 8, [LEAN, LEAN, LEAN, TINT, TINT, TINT, PLACE, PLACE].map(x => x / size * (far ? .4 : 1)), lock, 0, error / size, error > .012 ? ['Permissive', 'Regularize', 'Prune'] : ['Permissive', 'Regularize']);
  return { ...g, i: whole(g, Array.from(left), error * (far ? 24 : 8), far ? error * error * 50 : 1e9) };
}
// A wire, an aerial, a clock's hand is thinner than the error allowed and would be gone from end to end. So every piece that
// lost most of its surface, and is long enough to be missed or (from afar) wide enough, as a pale lintel on dark brick is, gets
// all its own faces back.
function whole(g, left, long, wide) {
  const place = new Map(), up = [], root = v => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, at = new Int32Array(g.l.length);
  for (let v = 0; v < at.length; v++) { const k = Math.round(g.p[v * 3] * 2e3) + ' ' + Math.round(g.p[v * 3 + 1] * 2e3) + ' ' + Math.round(g.p[v * 3 + 2] * 2e3); let j = place.get(k); if (j === undefined) { j = up.length; up.push(j); place.set(k, j); } at[v] = j; }
  for (let t = 0; t < g.i.length; t += 3) { const a = root(at[g.i[t]]), b = root(at[g.i[t + 1]]), c = root(at[g.i[t + 2]]); up[b] = a; up[root(c)] = a; }
  const pieces = new Map(), piece = v => { const r = root(at[v]); let q = pieces.get(r); if (!q) pieces.set(r, q = { was: 0, is: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); return q; };
  const area = (i, t) => { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], u = [0, 1, 2].map(k => g.p[b + k] - g.p[a + k]), w = [0, 1, 2].map(k => g.p[c + k] - g.p[a + k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); };
  for (let t = 0; t < g.i.length; t += 3) { const q = piece(g.i[t]); q.was += area(g.i, t); for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) { const x = g.p[g.i[t + e] * 3 + k]; if (x < q.lo[k]) q.lo[k] = x; if (x > q.hi[k]) q.hi[k] = x; } }
  for (let t = 0; t < left.length; t += 3) piece(left[t]).is += area(left, t);
  const lost = new Set([...pieces.values()].filter(q => q.is < q.was * .7 && (q.was > wide || Math.max(...q.hi.map((v, k) => v - q.lo[k])) > long))); if (!lost.size) return left;
  const out = []; for (let t = 0; t < left.length; t += 3) if (!lost.has(piece(left[t]))) out.push(left[t], left[t + 1], left[t + 2]);
  for (let t = 0; t < g.i.length; t += 3) if (lost.has(piece(g.i[t]))) out.push(g.i[t], g.i[t + 1], g.i[t + 2]); return out;
}
// Tints in the grain pack.mjs writes them in, a 42nd. Each number by itself brought to the nearest, a dark red turns orange and
// a dark brown olive; so of the eight ways to round the three the one is taken that keeps light and hue, as the eye has them.
const SEEN = Float32Array.from({ length: 44 }, (_, k) => (k / 42) ** .45), rounded = new Map();
function grain(c) {
  const o = c.map(v => Math.round(v * 42) / 42);
  for (let v = 0; v < c.length; v += 4) {
    const key = (Math.round(c[v] * 2e3) * 4096 + Math.round(c[v + 1] * 2e3)) * 4096 + Math.round(c[v + 2] * 2e3); let best = rounded.get(key);
    if (!best) {
      const f = [0, 1, 2].map(k => Math.min(42, Math.max(0, c[v + k] * 42))), e = f.map(x => (x / 42) ** .45); let least = 1e9;
      for (let way = 0; way < 8; way++) {
        const q = f.map((x, k) => Math.min(42, Math.floor(x) + (way >> k & 1))), [r, g, b] = q.map((x, k) => SEEN[x] - e[k]), bad = r * r * .6 + g * g * 1.2 + b * b * .2 + (r - g) ** 2 + (g - b) ** 2 * .7 + (r - b) ** 2 * .7; if (bad < least) { least = bad; best = q; }
      }
      rounded.set(key, best);
    }
    for (let k = 0; k < 3; k++) o[v + k] = best[k] / 42;
  }
  return o;
}
// g: one welded level (slim.mjs: { p, n, uv, c, w, l, i }), error: how many metres it may stray, finish: what slim.mjs does to
// it last, far: it is only ever seen from hundreds of metres off, where a tint or a pipe is easily spared.
export async function light(name, g, error, finish, far = false) {
  g = { ...g, c: grain(g.c), i: cut(name, g, await shell(name)) }; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < g.p.length; v++) { const k = v % 3; if (g.p[v] < lo[k]) lo[k] = g.p[v]; if (g.p[v] > hi[k]) hi[k] = g.p[v]; }
  const o = finish(thin(g, error, Math.max(...hi.map((v, k) => v - lo[k]), .01), far)); return o.i.length < 36 ? finish(g) : o;
}
